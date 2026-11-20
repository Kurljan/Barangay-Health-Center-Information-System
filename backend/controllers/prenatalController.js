'use strict';
const Prenatal = require('../models/PrenatalPatient');
const { createAuditLog } = require('../middleware/audit');
const { escapeRegex } = require('../utils/regexHelper');
const { syncPrenatalScheduleToGoogle } = require('../utils/googleCalendar');
const { triggerAutoDriveBackup } = require('../utils/googleDrive');
const { hydratePrenatalRecords, syncPrenatalCollections, deletePrenatalCollections } = require('../utils/normalizedSync');
const { assertTimestampWriteAllowed, commitWriteTimestamp } = require('../utils/timestampConcurrency');

/**
 * Get all prenatal patient records with filters
 * GET /api/prenatal
 */
async function getPrenatalRecords(req, res) {
  try {
    const { search = '', status = 'all', archived = 'false', page = 1, limit = 20 } = req.query;
    const baseFilter = archived === 'true' ? { archived: true } : { archived: { $ne: true } };

    const rawRecords = await Prenatal.find(baseFilter).sort({ createdAt: -1 }).lean();
    let all = await hydratePrenatalRecords(rawRecords).catch(() => rawRecords);

    if (status === 'Active') {
      all = all.filter(r => r.status === 'Active' && r.lmp);
    } else if (status === 'Pending' || status === 'pending') {
      all = all.filter(r => r.status !== 'Delivered' && !r.lmp);
    } else if (status === 'High-Risk') {
      all = all.filter(r => r.status === 'High-Risk' || r.highRisk === true);
    } else if (status !== 'all') {
      all = all.filter(r => r.status === status);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      all = all.filter(r =>
        (r.name || '').toLowerCase().includes(q) ||
        (r.firstName || '').toLowerCase().includes(q) ||
        (r.lastName || '').toLowerCase().includes(q) ||
        (r.familySerialNo || '').toLowerCase().includes(q) ||
        (r.address || '').toLowerCase().includes(q) ||
        (r.purok || '').toLowerCase().includes(q)
      );
    }

    const total = all.length;
    const pNum = Math.max(1, Number(page) || 1);
    const lNum = Math.max(1, Number(limit) || 20);
    const records = all.slice((pNum - 1) * lNum, pNum * lNum);

    res.json({ records, total, page: pNum, pages: Math.ceil(total / lNum) });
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
const {
  resolvePurok,
  normalizeAndValidateContact,
  resolveAndValidateClinician,
  computeFimStatusFromImmunizations,
  evaluatePrenatalHighRisk,
  validatePrenatalVisit,
  buildDefaultPostpartumCheckups,
} = require('../utils/normalizer');
const PrenatalVisit = require('../models/PrenatalVisit');
const Child = require('../models/Child');

async function createPrenatalRecord(req, res) {
  try {
    const mi = req.body.middleInitial && req.body.middleInitial !== 'N/A' ? ` ${req.body.middleInitial}.` : '';
    const fullName = `${req.body.firstName || ''}${mi} ${req.body.lastName || ''}`.trim() || req.body.name;
    const data = { ...req.body, createdById: req.user._id };
    data.contact = normalizeAndValidateContact(data.contact, true);

    if (data.purok || data.address || data.purokId) {
      const { purokId } = await resolvePurok(data.purok || data.address, {
        strict: true,
        purokId: data.purokId,
      });
      if (purokId) data.purokId = purokId;
    }

    if (Array.isArray(data.visits)) {
      data.visits = data.visits.map((v) => validatePrenatalVisit({ ...v }, data));
    }

    if (data.nextVisitDate && data.dateOfRegistration) {
      const nDate = String(data.nextVisitDate).split('T')[0].trim();
      const rDate = String(data.dateOfRegistration).split('T')[0].trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(nDate) && /^\d{4}-\d{2}-\d{2}$/.test(rDate) && nDate < rDate) {
        return res.status(400).json({ error: `Chronological Error: nextVisitDate (${nDate}) cannot be earlier than dateOfRegistration (${rDate}).` });
      }
    }

    // Wire maternal immunizations & fimStatus if visits or immunizations present
    const immList = Array.isArray(data.immunizations) ? [...data.immunizations] : [];
    if (Array.isArray(data.visits)) {
      data.visits.forEach((v) => {
        if (v && v.tetanusDose && !immList.some((x) => x.doseLabel === v.tetanusDose)) {
          immList.push({ doseLabel: v.tetanusDose, dateGiven: v.date || '' });
        }
      });
    }
    if (immList.length > 0) {
      data.immunizations = immList;
      data.fimStatus = computeFimStatusFromImmunizations(immList, data.fimStatus);
    }

    // Automatic High-Risk evaluation
    const hrEval = evaluatePrenatalHighRisk(data, data.visits);
    if (hrEval.highRisk) {
      data.highRisk = true;
      data.highRiskNote = hrEval.highRiskNote;
    }

    // Auto-initialize postpartum checkup schedule if status is Delivered
    const hasDelDate = data.delivery && (data.delivery.deliveryDate || data.delivery.dateTerminated || data.delivery.deliveryDateTime);
    if ((data.status === 'Delivered' || hasDelDate) && (!Array.isArray(data.postpartumCheckups) || data.postpartumCheckups.length === 0)) {
      data.postpartumCheckups = buildDefaultPostpartumCheckups(
        data.delivery?.deliveryDate || data.delivery?.dateTerminated || data.delivery?.deliveryDateTime
      );
    }

    const record = await Prenatal.create(data);
    await syncPrenatalCollections(record, data).catch(() => {});
    await commitWriteTimestamp(Prenatal, record._id, req.user);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'create',
      target: `Prenatal: ${record.name || fullName}`,
      details: `Registered prenatal patient (Family Serial No: ${record.familySerialNo || 'N/A'})`,
    });

    const [hydrated] = await hydratePrenatalRecords([record.toObject({ virtuals: true })]).catch(() => [record]);

    let calendarSync = null;
    if (hydrated && hydrated.nextVisitDate) {
      try {
        calendarSync = await syncPrenatalScheduleToGoogle(hydrated);
      } catch (calErr) {
        console.warn('Google Calendar prenatal sync warning:', calErr.message);
      }
    }

    triggerAutoDriveBackup(req.user);
    res.status(201).json({ record: hydrated, calendarSync });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Update prenatal patient details
 * PUT /api/prenatal/:id
 */
async function updatePrenatalRecord(req, res) {
  try {
    const { expectedWriteTS, ...rawBody } = req.body || {};
    await assertTimestampWriteAllowed(Prenatal, req.params.id, req.user, expectedWriteTS);
    const existingDoc = await Prenatal.findById(req.params.id).lean();
    if (!existingDoc) return res.status(404).json({ error: 'Record not found.' });

    const [hydratedExisting] = await hydratePrenatalRecords([existingDoc]).catch(() => [existingDoc]);
    const updateData = { ...rawBody };

    if (updateData.contact !== undefined && String(updateData.contact).trim() !== '') {
      updateData.contact = normalizeAndValidateContact(updateData.contact, false);
    }

    if (updateData.purok || updateData.address || updateData.purokId) {
      const { purokId } = await resolvePurok(updateData.purok || updateData.address, {
        strict: true,
        purokId: updateData.purokId,
      });
      if (purokId) updateData.purokId = purokId;
    }

    const mergedContext = { ...(hydratedExisting || existingDoc), ...updateData };

    if (Array.isArray(updateData.visits)) {
      updateData.visits = updateData.visits.map((v) => validatePrenatalVisit({ ...v }, mergedContext));
    }

    if (updateData.nextVisitDate && String(updateData.nextVisitDate).trim()) {
      const nDate = String(updateData.nextVisitDate).split('T')[0].trim();
      const allVisits = Array.isArray(updateData.visits) ? updateData.visits : (hydratedExisting?.visits || []);
      const latestVisitDate = allVisits.length ? String(allVisits[allVisits.length - 1].date || '').split('T')[0].trim() : '';
      const regDate = String(mergedContext.dateOfRegistration || '').split('T')[0].trim();
      if (latestVisitDate && /^\d{4}-\d{2}-\d{2}$/.test(nDate) && /^\d{4}-\d{2}-\d{2}$/.test(latestVisitDate) && nDate <= latestVisitDate) {
        return res.status(400).json({ error: `Chronological Error: nextVisitDate (${nDate}) must be strictly after the latest visitDate (${latestVisitDate}).` });
      }
      if (regDate && /^\d{4}-\d{2}-\d{2}$/.test(nDate) && /^\d{4}-\d{2}-\d{2}$/.test(regDate) && nDate < regDate) {
        return res.status(400).json({ error: `Chronological Error: nextVisitDate (${nDate}) cannot be earlier than dateOfRegistration (${regDate}).` });
      }
    }

    // Mother–Child delivery sex consistency check
    if (updateData.delivery && (updateData.delivery.sex || updateData.delivery.newbornSex)) {
      const delSex = String(updateData.delivery.newbornSex || updateData.delivery.sex).trim();
      const delDate = String(updateData.delivery.deliveryDate || updateData.delivery.dateTerminated || updateData.delivery.deliveryDateTime || '').split(/[T\s]/)[0].trim();
      const linkedChildren = await Child.find({ motherId: req.params.id }).select('_id firstName lastName sex dob').lean();
      const matchedChild = linkedChildren.find((ch) => !delDate || String(ch.dob).split('T')[0] === delDate) || (linkedChildren.length === 1 ? linkedChildren[0] : null);
      if (matchedChild && delSex && matchedChild.sex && delSex !== matchedChild.sex) {
        if (updateData.syncChildSex === true) {
          await Child.updateOne({ _id: matchedChild._id }, { $set: { sex: delSex } });
        } else {
          return res.status(400).json({
            error: `Mother–Child Sex Mismatch: Delivery newborn sex (${delSex}) conflicts with linked child record "${matchedChild.firstName} ${matchedChild.lastName}" (${matchedChild.sex}).`,
          });
        }
      }
    }

    const immList = Array.isArray(updateData.immunizations)
      ? [...updateData.immunizations]
      : (Array.isArray(hydratedExisting?.immunizations) ? [...hydratedExisting.immunizations] : []);
    if (Array.isArray(updateData.visits)) {
      updateData.visits.forEach((v) => {
        if (v && v.tetanusDose && !immList.some((x) => x.doseLabel === v.tetanusDose)) {
          immList.push({ doseLabel: v.tetanusDose, dateGiven: v.date || '' });
        }
      });
    }
    if (immList.length > 0) {
      updateData.immunizations = immList;
      updateData.fimStatus = computeFimStatusFromImmunizations(immList, updateData.fimStatus || hydratedExisting?.fimStatus);
    }

    // Auto-initialize postpartum checkup schedule when status changes to Delivered
    const effectiveDel = updateData.delivery || hydratedExisting?.delivery;
    const hasDelDate = effectiveDel && (effectiveDel.deliveryDate || effectiveDel.dateTerminated || effectiveDel.deliveryDateTime);
    const effectivePp = updateData.postpartumCheckups || hydratedExisting?.postpartumCheckups;
    if ((updateData.status === 'Delivered' || hasDelDate) && (!Array.isArray(effectivePp) || effectivePp.length === 0)) {
      updateData.postpartumCheckups = buildDefaultPostpartumCheckups(
        effectiveDel?.deliveryDate || effectiveDel?.dateTerminated || effectiveDel?.deliveryDateTime
      );
    }

    // Automatic High-Risk evaluation (preserve explicit manual clear if highRisk: false was intentionally sent with no clinical risk triggers)
    const hrEval = evaluatePrenatalHighRisk(
      { ...mergedContext, highRisk: updateData.highRisk !== undefined ? updateData.highRisk : existingDoc.highRisk },
      updateData.visits || hydratedExisting?.visits || []
    );
    if (hrEval.highRisk) {
      updateData.highRisk = true;
      updateData.highRiskNote = hrEval.highRiskNote;
    }

    const record = await Prenatal.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });
    if (!record) return res.status(404).json({ error: 'Record not found.' });
    await syncPrenatalCollections(record, updateData).catch(() => {});
    await commitWriteTimestamp(Prenatal, record._id, req.user);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: `Prenatal: ${record.name}`,
      details: `Updated prenatal record`,
    });

    const [hydrated] = await hydratePrenatalRecords([record.toObject({ virtuals: true })]).catch(() => [record]);

    // Auto-sync to Google Calendar & Google Tasks when a prenatal schedule (nextVisitDate) is booked
    let calendarSync = null;
    if (updateData.nextVisitDate && String(updateData.nextVisitDate).trim()) {
      try {
        calendarSync = await syncPrenatalScheduleToGoogle(hydrated || record);
      } catch (e) {
        console.warn('[Google Calendar] Prenatal schedule sync warning:', e.message);
      }
    }

    triggerAutoDriveBackup(req.user);
    res.json({ record: hydrated, calendarSync });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Add prenatal visit log
 * POST /api/prenatal/:id/visits
 */
async function addVisit(req, res) {
  try {
    const { expectedWriteTS, ...visitBody } = req.body || {};
    await assertTimestampWriteAllowed(Prenatal, req.params.id, req.user, expectedWriteTS);
    const record = await Prenatal.findById(req.params.id);
    if (!record) return res.status(404).json({ error: 'Patient not found.' });

    const clinician = await resolveAndValidateClinician({
      administeredById: visitBody.recordedById,
      givenBy: visitBody.givenBy,
      authUser: req.user,
    });

    const [hDoc] = await hydratePrenatalRecords([record.toObject({ virtuals: true })]).catch(() => [record.toObject({ virtuals: true })]);
    const payload = { ...(hDoc || record.toObject({ virtuals: true })) };
    payload.visits = Array.isArray(payload.visits) ? [...payload.visits] : [];

    const visit = validatePrenatalVisit(
      {
        ...visitBody,
        recordedById: clinician.administeredById,
        givenBy: visitBody.givenBy || clinician.clinicianName,
      },
      record
    );
    payload.visits.push(visit);

    // Auto-sync schedule if provided
    if (visit.nextVisitDate) {
      payload.nextVisitDate = visit.nextVisitDate;
      if (visit.targetVisitLabel) payload.targetVisitLabel = visit.targetVisitLabel;
      if (visit.scheduledVisitNotes) payload.scheduledVisitNotes = visit.scheduledVisitNotes;
    }

    // Auto-sync IFA supplementation if tablets given in this visit
    if (visit.ironFolicTablets && Number(visit.ironFolicTablets) > 0) {
      const vLabel = (visit.trimester || '1st') + ' Trimester Visit';
      payload.ironFolicAcid = Array.isArray(payload.ironFolicAcid) ? [...payload.ironFolicAcid] : [];
      const existingIFA = payload.ironFolicAcid.find(x => x.visitLabel === vLabel);
      if (existingIFA) {
        existingIFA.tabletsGiven = (existingIFA.tabletsGiven || 0) + Number(visit.ironFolicTablets);
        existingIFA.date = visit.date;
      } else {
        payload.ironFolicAcid.push({ visitLabel: vLabel, date: visit.date, tabletsGiven: Number(visit.ironFolicTablets) });
      }
    }

    // Auto-sync Calcium Carbonate supplementation if tablets given in this visit
    if (visit.calciumTablets && Number(visit.calciumTablets) > 0) {
      const vLabel = (visit.trimester || '2nd') + ' Trimester Visit';
      payload.calciumCarbonate = Array.isArray(payload.calciumCarbonate) ? [...payload.calciumCarbonate] : [];
      const existingCalc = payload.calciumCarbonate.find(x => x.visitLabel === vLabel);
      if (existingCalc) {
        existingCalc.tabletsGiven = (existingCalc.tabletsGiven || 0) + Number(visit.calciumTablets);
        existingCalc.date = visit.date;
      } else {
        payload.calciumCarbonate.push({ visitLabel: vLabel, date: visit.date, tabletsGiven: Number(visit.calciumTablets) });
      }
    }

    // Auto-sync Iodine capsule
    if (visit.iodineGiven && !payload.iodineCapsuleDate) {
      payload.iodineCapsuleDate = visit.date;
    }

    // Auto-sync Deworming tablet
    if (visit.dewormingGiven && !payload.dewormingTabletDate) {
      payload.dewormingTabletDate = visit.date;
    }

    // Auto-sync Tetanus Toxoid / Td immunization and update fimStatus
    let patientNeedsSave = false;
    if (visit.tetanusDose) {
      payload.immunizations = Array.isArray(payload.immunizations) ? [...payload.immunizations] : [];
      const existingTd = payload.immunizations.find(x => x.doseLabel === visit.tetanusDose);
      if (existingTd) {
        existingTd.dateGiven = visit.date;
      } else {
        payload.immunizations.push({ doseLabel: visit.tetanusDose, dateGiven: visit.date });
      }
      const nextFim = computeFimStatusFromImmunizations(payload.immunizations, record.fimStatus);
      if (nextFim && nextFim !== record.fimStatus) {
        record.fimStatus = nextFim;
        payload.fimStatus = nextFim;
        patientNeedsSave = true;
      }
    }

    // Automatic High-Risk Flagging from visit vitals & danger signs
    const hrEval = evaluatePrenatalHighRisk(payload, payload.visits);
    if (hrEval.highRisk && (!record.highRisk || hrEval.highRiskNote !== record.highRiskNote)) {
      record.highRisk = true;
      record.highRiskNote = hrEval.highRiskNote;
      payload.highRisk = true;
      payload.highRiskNote = hrEval.highRiskNote;
      patientNeedsSave = true;
    }

    if (patientNeedsSave) {
      await record.save();
    }

    await syncPrenatalCollections(record, payload).catch(() => {});
    await commitWriteTimestamp(Prenatal, record._id, req.user);

    const [hydrated] = await hydratePrenatalRecords([record.toObject({ virtuals: true })]).catch(() => [payload]);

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
        calendarSync = await syncPrenatalScheduleToGoogle(hydrated || record);
      } catch (e) {
        console.warn('[Google Calendar] Prenatal visit next-schedule sync warning:', e.message);
      }
    }

    triggerAutoDriveBackup(req.user);
    res.status(201).json({ record: hydrated, calendarSync });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Remove a prenatal visit log
 * DELETE /api/prenatal/:id/visits/:visitId
 */
async function deleteVisit(req, res) {
  try {
    await assertTimestampWriteAllowed(Prenatal, req.params.id, req.user);
    const record = await Prenatal.findById(req.params.id);
    if (!record) return res.status(404).json({ error: 'Patient not found.' });

    const mongoose = require('mongoose');
    const visitDeleteOr = [{ legacySubId: req.params.visitId }];
    if (mongoose.Types.ObjectId.isValid(String(req.params.visitId))) {
      visitDeleteOr.unshift({ _id: req.params.visitId });
    }
    await PrenatalVisit.deleteMany({
      patientId: record._id,
      $or: visitDeleteOr,
    }).catch(() => {});

    await commitWriteTimestamp(Prenatal, record._id, req.user);

    triggerAutoDriveBackup(req.user);
    const [hydrated] = await hydratePrenatalRecords([record.toObject({ virtuals: true })]).catch(() => [record]);
    res.json({ record: hydrated });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Archive prenatal record
 * PUT /api/prenatal/:id/archive
 */
async function archivePrenatalRecord(req, res) {
  try {
    await assertTimestampWriteAllowed(Prenatal, req.params.id, req.user, req.body?.expectedWriteTS);
    const record = await Prenatal.findByIdAndUpdate(
      req.params.id,
      { archived: true, status: 'Archived' },
      { new: true }
    );
    if (!record) return res.status(404).json({ error: 'Record not found.' });
    await syncPrenatalCollections(record).catch(() => {});
    await commitWriteTimestamp(Prenatal, record._id, req.user);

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
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Permanently delete prenatal record
 * DELETE /api/prenatal/:id
 */
async function deletePrenatalRecord(req, res) {
  try {
    await assertTimestampWriteAllowed(Prenatal, req.params.id, req.user);
    const record = await Prenatal.findByIdAndDelete(req.params.id);
    if (!record) return res.status(404).json({ error: 'Record not found.' });
    await deletePrenatalCollections(record._id).catch(() => {});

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
    res.status(err.status || 500).json({ error: err.message });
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
