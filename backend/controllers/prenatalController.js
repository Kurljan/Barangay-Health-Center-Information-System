'use strict';
const Prenatal = require('../models/PrenatalPatient');
const { createAuditLog } = require('../middleware/audit');
const { escapeRegex } = require('../utils/regexHelper');
const { syncPrenatalScheduleToGoogle } = require('../utils/googleCalendar');
const { triggerAutoDriveBackup } = require('../utils/googleDrive');
const { hydratePrenatalRecords } = require('../utils/normalizedSync');

/**
 * Get all prenatal patient records with filters
 * GET /api/prenatal
 */
async function getPrenatalRecords(req, res) {
  try {
    const { search = '', status = 'all', archived = 'false', page = 1, limit = 20 } = req.query;
    const andClauses = [{ archived: archived === 'true' }];

    if (status === 'Active') {
      andClauses.push({ status: 'Active' });
      andClauses.push({ lmp: { $exists: true, $nin: ['', null] } });
    } else if (status === 'Pending' || status === 'pending') {
      andClauses.push({ status: { $ne: 'Delivered' } });
      andClauses.push({
        $or: [
          { lmp: null },
          { lmp: { $exists: false } },
          { lmp: '' }
        ]
      });
    } else if (status === 'High-Risk') {
      andClauses.push({
        $or: [
          { status: 'High-Risk' },
          { highRisk: true }
        ]
      });
    } else if (status !== 'all') {
      andClauses.push({ status });
    }

    if (search && search.trim()) {
      const searchRegex = new RegExp(escapeRegex(search.trim()), 'i');
      andClauses.push({
        $or: [
          { name: searchRegex },
          { firstName: searchRegex },
          { lastName: searchRegex },
          { familySerialNo: searchRegex },
          { address: searchRegex },
        ]
      });
    }

    const filter = andClauses.length > 1 ? { $and: andClauses } : andClauses[0];

    const [total, rawRecords] = await Promise.all([
      Prenatal.countDocuments(filter),
      Prenatal.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit))
        .lean()
    ]);

    const records = await hydratePrenatalRecords(rawRecords).catch(() => rawRecords);
    res.json({ records, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Get single prenatal patient record by ID
 * GET /api/prenatal/:id
 */
async function getPrenatalRecordById(req, res) {
  try {
    const doc = await Prenatal.findById(req.params.id).lean();
    if (!doc) return res.status(404).json({ error: 'Record not found.' });
    const [record] = await hydratePrenatalRecords([doc]).catch(() => [doc]);
    res.json({ record });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Register new prenatal patient
 * POST /api/prenatal
 */
const { resolvePurok } = require('../utils/normalizer');
const { syncPrenatalCollections } = require('../utils/normalizedSync');

async function createPrenatalRecord(req, res) {
  try {
    const mi = req.body.middleInitial && req.body.middleInitial !== 'N/A' ? ` ${req.body.middleInitial}.` : '';
    const fullName = `${req.body.firstName || ''}${mi} ${req.body.lastName || ''}`.trim() || req.body.name;
    const data = { ...req.body, name: fullName, createdBy: req.user.username };
    if (data.purok || data.address) {
      const { purokId, purokName } = await resolvePurok(data.purok || data.address).catch(() => ({}));
      if (purokId) data.purokId = purokId;
      if (purokName && !data.purok) data.purok = purokName;
    }
    const record = await Prenatal.create(data);
    await syncPrenatalCollections(record).catch(() => {});

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'create',
      target: `Prenatal: ${record.name || fullName}`,
      details: `Registered prenatal patient (Family Serial No: ${record.familySerialNo || 'N/A'})`,
    });

    let calendarSync = null;
    if (record.nextVisitDate) {
      try {
        calendarSync = await syncPrenatalScheduleToGoogle(record);
      } catch (calErr) {
        console.warn('Google Calendar prenatal sync warning:', calErr.message);
      }
    }

    triggerAutoDriveBackup(req.user);
    triggerAutoDriveBackup(req.user);
    res.status(201).json({ record, calendarSync });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Update prenatal patient details
 * PUT /api/prenatal/:id
 */
async function updatePrenatalRecord(req, res) {
  try {
    const updateData = { ...req.body };
    if (updateData.firstName || updateData.lastName) {
      const mi = updateData.middleInitial && updateData.middleInitial !== 'N/A' ? ` ${updateData.middleInitial}.` : '';
      updateData.name = `${updateData.firstName || ''}${mi} ${updateData.lastName || ''}`.trim();
    }

    if (updateData.purok || updateData.address) {
      const { purokId, purokName } = await resolvePurok(updateData.purok || updateData.address).catch(() => ({}));
      if (purokId) updateData.purokId = purokId;
      if (purokName && !updateData.purok) updateData.purok = purokName;
    }

    const record = await Prenatal.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });
    if (!record) return res.status(404).json({ error: 'Record not found.' });
    await syncPrenatalCollections(record).catch(() => {});

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: `Prenatal: ${record.name}`,
      details: `Updated prenatal record`,
    });

    // Auto-sync to Google Calendar & Google Tasks when a prenatal schedule (nextVisitDate) is booked
    let calendarSync = null;
    if (updateData.nextVisitDate && String(updateData.nextVisitDate).trim()) {
      try {
        calendarSync = await syncPrenatalScheduleToGoogle(record);
      } catch (e) {
        console.warn('[Google Calendar] Prenatal schedule sync warning:', e.message);
      }
    }

    triggerAutoDriveBackup(req.user);
    res.json({ record, calendarSync });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Add prenatal visit log
 * POST /api/prenatal/:id/visits
 */
async function addVisit(req, res) {
  try {
    const record = await Prenatal.findById(req.params.id);
    if (!record) return res.status(404).json({ error: 'Patient not found.' });

    const visit = req.body;
    record.visits.push(visit);

    // Auto-sync schedule if provided
    if (visit.nextVisitDate) {
      record.nextVisitDate = visit.nextVisitDate;
      if (visit.targetVisitLabel) record.targetVisitLabel = visit.targetVisitLabel;
      if (visit.scheduledVisitNotes) record.scheduledVisitNotes = visit.scheduledVisitNotes;
    }

    // Auto-sync IFA supplementation if tablets given in this visit
    if (visit.ironFolicTablets && Number(visit.ironFolicTablets) > 0) {
      const vLabel = (visit.trimester || '1st') + ' Trimester Visit';
      record.ironFolicAcid = record.ironFolicAcid || [];
      const existingIFA = record.ironFolicAcid.find(x => x.visitLabel === vLabel);
      if (existingIFA) {
        existingIFA.tabletsGiven = (existingIFA.tabletsGiven || 0) + Number(visit.ironFolicTablets);
        existingIFA.date = visit.date;
      } else {
        record.ironFolicAcid.push({ visitLabel: vLabel, date: visit.date, tabletsGiven: Number(visit.ironFolicTablets) });
      }
    }

    // Auto-sync Calcium Carbonate supplementation if tablets given in this visit
    if (visit.calciumTablets && Number(visit.calciumTablets) > 0) {
      const vLabel = (visit.trimester || '2nd') + ' Trimester Visit';
      record.calciumCarbonate = record.calciumCarbonate || [];
      const existingCalc = record.calciumCarbonate.find(x => x.visitLabel === vLabel);
      if (existingCalc) {
        existingCalc.tabletsGiven = (existingCalc.tabletsGiven || 0) + Number(visit.calciumTablets);
        existingCalc.date = visit.date;
      } else {
        record.calciumCarbonate.push({ visitLabel: vLabel, date: visit.date, tabletsGiven: Number(visit.calciumTablets) });
      }
    }

    // Auto-sync Iodine capsule
    if (visit.iodineGiven && !record.iodineCapsuleDate) {
      record.iodineCapsuleDate = visit.date;
    }

    // Auto-sync Deworming tablet
    if (visit.dewormingGiven && !record.dewormingTabletDate) {
      record.dewormingTabletDate = visit.date;
    }

    // Auto-sync Tetanus Toxoid / Td immunization
    if (visit.tetanusDose) {
      record.immunizations = record.immunizations || [];
      const existingTd = record.immunizations.find(x => x.doseLabel === visit.tetanusDose);
      if (!existingTd) {
        record.immunizations.push({ doseLabel: visit.tetanusDose, dateGiven: visit.date });
      }
    }

    await record.save();
    await syncPrenatalCollections(record).catch(() => {});

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'create',
      target: `Prenatal Visit: ${record.name}`,
      details: `Added prenatal visit log (Date: ${visit.date}, AOG: ${visit.aog || visit.aogWeeks || '—'} wks, BP: ${visit.bp || '—'})`,
    });

    let calendarSync = null;
    if (visit.nextVisitDate && String(visit.nextVisitDate).trim()) {
      try {
        calendarSync = await syncPrenatalScheduleToGoogle(record);
      } catch (e) {
        console.warn('[Google Calendar] Prenatal visit next-schedule sync warning:', e.message);
      }
    }

    triggerAutoDriveBackup(req.user);
    res.status(201).json({ record, calendarSync });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Remove a prenatal visit log
 * DELETE /api/prenatal/:id/visits/:visitId
 */
async function deleteVisit(req, res) {
  try {
    const record = await Prenatal.findById(req.params.id);
    if (!record) return res.status(404).json({ error: 'Patient not found.' });

    record.visits = record.visits.filter(v => v._id.toString() !== req.params.visitId);
    await record.save();
    await syncPrenatalCollections(record).catch(() => {});

    triggerAutoDriveBackup(req.user);
    res.json({ record });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Archive prenatal record
 * PUT /api/prenatal/:id/archive
 */
async function archivePrenatalRecord(req, res) {
  try {
    const record = await Prenatal.findByIdAndUpdate(
      req.params.id,
      { archived: true, status: 'Archived' },
      { new: true }
    );
    if (!record) return res.status(404).json({ error: 'Record not found.' });
    await syncPrenatalCollections(record).catch(() => {});

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'archive',
      target: `Prenatal: ${record.name}`,
      details: `Archived prenatal record`,
    });

    triggerAutoDriveBackup(req.user);
    res.json({ record });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Permanently delete prenatal record
 * DELETE /api/prenatal/:id
 */
async function deletePrenatalRecord(req, res) {
  try {
    const record = await Prenatal.findByIdAndDelete(req.params.id);
    if (!record) return res.status(404).json({ error: 'Record not found.' });
    await syncPrenatalCollections(record).catch(() => {});

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'delete',
      target: `Prenatal: ${record.name}`,
      details: `Permanently deleted prenatal record`,
    });

    triggerAutoDriveBackup(req.user);
    res.json({ message: 'Record permanently deleted.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getPrenatalRecords,
  getPrenatalRecordById,
  createPrenatalRecord,
  updatePrenatalRecord,
  addVisit,
  deleteVisit,
  archivePrenatalRecord,
  deletePrenatalRecord,
};
