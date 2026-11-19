'use strict';
const Child = require('../models/Child');
const { createAuditLog } = require('../middleware/audit');
const { escapeRegex } = require('../utils/regexHelper');
const { syncChildVaccineScheduleToGoogle } = require('../utils/googleCalendar');
const { triggerAutoDriveBackup } = require('../utils/googleDrive');
const { hydrateChildRecords, syncChildImmunizationRecords, deleteChildCollections } = require('../utils/normalizedSync');
const { assertTimestampWriteAllowed, commitWriteTimestamp } = require('../utils/timestampConcurrency');

/**
 * Get all child immunization records with filters and pagination
 * GET /api/children
 */
async function getChildren(req, res) {
  try {
    const { search = '', page = 1, limit = 20, archived = 'false' } = req.query;
    const filter = archived === 'true' ? { archived: true } : { archived: { $ne: true } };

    const rawRecords = await Child.find(filter)
      .populate('motherId', 'name firstName lastName middleInitial address purok status delivery')
      .sort({ createdAt: -1 })
      .lean();

    let all = await hydrateChildRecords(rawRecords).catch(() => rawRecords);
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      all = all.filter(r =>
        (r.name || '').toLowerCase().includes(q) ||
        (r.firstName || '').toLowerCase().includes(q) ||
        (r.lastName || '').toLowerCase().includes(q) ||
        (r.middleName || '').toLowerCase().includes(q) ||
        (r.motherName || '').toLowerCase().includes(q) ||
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
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Get single child record by ID
 * GET /api/children/:id
 */
async function getChildById(req, res) {
  try {
    const doc = await Child.findById(req.params.id)
      .populate('motherId', 'name firstName lastName middleInitial address purok status delivery')
      .lean();
    if (!doc) return res.status(404).json({ error: 'Record not found.' });
    const [record] = await hydrateChildRecords([doc]).catch(() => [doc]);
    res.json({ record });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Register child for immunization tracking
 * POST /api/children
 */
const { resolvePurok, resolveMotherId, normalizeChildVaccines } = require('../utils/normalizer');

async function createChild(req, res) {
  try {
    const data = { ...req.body, createdBy: req.user.username, createdById: req.user._id };
    if (!data.motherId || data.motherId === '' || data.motherId === 'null') {
      data.motherId = await resolveMotherId(data.motherName).catch(() => null);
    }
    if (data.purok || data.address) {
      const { purokId, purokName } = await resolvePurok(data.purok || data.address).catch(() => ({}));
      if (purokId) data.purokId = purokId;
      if (purokName) data.purok = purokName;
    }
    if (Array.isArray(data.vaccines) && data.vaccines.length) {
      data.vaccines = await normalizeChildVaccines(data.vaccines).catch(() => data.vaccines);
    }
    if (data.firstName || data.lastName) {
      const parts = [data.firstName, data.middleName, data.lastName, data.suffix].filter(Boolean);
      data.name = parts.join(' ').replace(/\s+/g, ' ').trim() || data.name;
    }
    const record = await Child.create(data);
    await syncChildImmunizationRecords(record).catch(() => {});
    await commitWriteTimestamp(Child, record._id);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'create',
      target: `Child: ${record.name}`,
      details: 'Registered child for immunization tracking',
    });

    triggerAutoDriveBackup(req.user);
    const [hydrated] = await hydrateChildRecords([record.toObject()]).catch(() => [record]);
    res.status(201).json({ record: hydrated });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Update child details
 * PUT /api/children/:id
 */
async function updateChild(req, res) {
  try {
    const { expectedWriteTS, ...rawBody } = req.body || {};
    await assertTimestampWriteAllowed(Child, req.params.id, req.user, expectedWriteTS);
    const updateData = { ...rawBody };
    if (!updateData.motherId || updateData.motherId === '' || updateData.motherId === 'null') {
      updateData.motherId = await resolveMotherId(updateData.motherName).catch(() => null);
    }
    if (updateData.purok || updateData.address) {
      const { purokId, purokName } = await resolvePurok(updateData.purok || updateData.address).catch(() => ({}));
      if (purokId) updateData.purokId = purokId;
      if (purokName) updateData.purok = purokName;
    }
    if (Array.isArray(updateData.vaccines) && updateData.vaccines.length) {
      updateData.vaccines = await normalizeChildVaccines(updateData.vaccines).catch(() => updateData.vaccines);
    }
    if (updateData.firstName || updateData.lastName) {
      const parts = [updateData.firstName, updateData.middleName, updateData.lastName, updateData.suffix].filter(Boolean);
      updateData.name = parts.join(' ').replace(/\s+/g, ' ').trim() || updateData.name;
    }
    const record = await Child.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    }).populate('motherId', 'name firstName lastName middleInitial address purok status delivery');
    if (!record) return res.status(404).json({ error: 'Record not found.' });
    await syncChildImmunizationRecords(record).catch(() => {});
    await commitWriteTimestamp(Child, record._id);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: `Child: ${record.name}`,
      details: 'Updated child details',
    });

    triggerAutoDriveBackup(req.user);
    const [hydrated] = await hydrateChildRecords([record.toObject()]).catch(() => [record]);
    res.json({ record: hydrated });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Delete child immunization record
 * DELETE /api/children/:id
 */
async function deleteChild(req, res) {
  try {
    await assertTimestampWriteAllowed(Child, req.params.id, req.user);
    const record = await Child.findByIdAndDelete(req.params.id);
    if (!record) return res.status(404).json({ error: 'Record not found.' });
    await deleteChildCollections(record._id).catch(() => {});

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'delete',
      target: `Child: ${record.name}`,
      details: 'Deleted child immunization record',
    });

    triggerAutoDriveBackup(req.user);
    res.json({ message: 'Record deleted.' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Sync entire vaccine log array for child
 * PUT /api/children/:id/vaccines
 */
async function syncVaccines(req, res) {
  try {
    await assertTimestampWriteAllowed(Child, req.params.id, req.user, req.body?.expectedWriteTS);
    const record = await Child.findByIdAndUpdate(
      req.params.id,
      { vaccines: req.body.vaccines },
      { new: true }
    ).lean();
    if (!record) return res.status(404).json({ error: 'Child not found.' });
    await syncChildImmunizationRecords(record).catch(() => {});
    await commitWriteTimestamp(Child, record._id);
    const [hydrated] = await hydrateChildRecords([record]).catch(() => [record]);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: `Child Vaccines: ${hydrated.name || record.name || ''}`,
      details: 'Updated immunization record',
    });

    triggerAutoDriveBackup(req.user);
    res.json({ record: hydrated });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Schedule or update vaccine appointment dose
 * POST /api/children/:id/schedule
 */
async function addOrUpdateSchedule(req, res) {
  try {
    const { expectedWriteTS, vaccineId, dose, date, scheduledTime, venue, givenBy, remarks, status = 'Scheduled' } = req.body;
    await assertTimestampWriteAllowed(Child, req.params.id, req.user, expectedWriteTS);
    if (!vaccineId || dose == null || !date) {
      return res.status(400).json({ error: 'Vaccine, dose number, and scheduled appointment date are required.' });
    }

    const child = await Child.findById(req.params.id);
    if (!child) return res.status(404).json({ error: 'Child not found.' });

    // Hydrate existing 3NF immunization records if embedded array was pruned
    if (!child.vaccines || !child.vaccines.length) {
      const [hydratedDoc] = await hydrateChildRecords([child.toObject()]).catch(() => []);
      if (hydratedDoc && Array.isArray(hydratedDoc.vaccines) && hydratedDoc.vaccines.length) {
        child.vaccines = hydratedDoc.vaccines;
      }
    }

    const idx = child.vaccines.findIndex(v =>
      (v.vaccineId === vaccineId || String(v.vaccineId).toLowerCase() === String(vaccineId).toLowerCase()) &&
      Number(v.dose) === Number(dose)
    );

    const scheduleItem = {
      vaccineId: String(vaccineId),
      dose: Number(dose),
      date: String(date),
      status: status || 'Scheduled',
      scheduledTime: scheduledTime || '',
      venue: venue || 'Barangay Health Center',
      givenBy: givenBy || '',
      remarks: remarks || '',
      lotNumber: req.body.lotNumber || '',
      site: req.body.site || ''
    };

    let actionLabel = 'Scheduled';
    if (idx > -1) {
      // Update existing dose
      actionLabel = 'Updated schedule for';
      child.vaccines[idx].date = scheduleItem.date;
      child.vaccines[idx].status = scheduleItem.status;
      child.vaccines[idx].scheduledTime = scheduleItem.scheduledTime;
      child.vaccines[idx].venue = scheduleItem.venue;
      if (givenBy) child.vaccines[idx].givenBy = scheduleItem.givenBy;
      if (remarks !== undefined) child.vaccines[idx].remarks = scheduleItem.remarks;
      if (scheduleItem.lotNumber) child.vaccines[idx].lotNumber = scheduleItem.lotNumber;
      if (scheduleItem.site) child.vaccines[idx].site = scheduleItem.site;
    } else {
      child.vaccines.push(scheduleItem);
    }

    await child.save();

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: idx > -1 ? 'update' : 'create',
      target: `Child Schedule: ${child.name}`,
      details: `${actionLabel} vaccine ${vaccineId} Dose ${dose} on ${date}`,
    });

    // Auto-sync to Google Calendar & Google Tasks when a child vaccine dose is scheduled
    let calendarSync = null;
    if (scheduleItem.status === 'Scheduled' && scheduleItem.date) {
      try {
        calendarSync = await syncChildVaccineScheduleToGoogle(child, scheduleItem);
      } catch (e) {
        console.warn('[Google Calendar] Child vaccine schedule sync warning:', e.message);
      }
    }

    triggerAutoDriveBackup(req.user);
    await syncChildImmunizationRecords(child).catch(() => {});
    await commitWriteTimestamp(Child, child._id);
    const [hydratedChild] = await hydrateChildRecords([child.toObject()]).catch(() => [child]);
    res.json({ record: hydratedChild, calendarSync });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Cancel a vaccine appointment schedule
 * DELETE /api/children/:id/schedule/:vaccineId/:dose
 */
async function cancelSchedule(req, res) {
  try {
    const { id, vaccineId, dose } = req.params;
    await assertTimestampWriteAllowed(Child, id, req.user);
    const child = await Child.findById(id);
    if (!child) return res.status(404).json({ error: 'Child not found.' });

    if (!child.vaccines || !child.vaccines.length) {
      const [hydratedDoc] = await hydrateChildRecords([child.toObject()]).catch(() => []);
      if (hydratedDoc && Array.isArray(hydratedDoc.vaccines) && hydratedDoc.vaccines.length) {
        child.vaccines = hydratedDoc.vaccines;
      }
    }

    const initialLen = child.vaccines.length;
    child.vaccines = child.vaccines.filter(v =>
      !(
        (v.vaccineId === vaccineId || String(v.vaccineId).toLowerCase() === String(vaccineId).toLowerCase()) &&
        Number(v.dose) === Number(dose) &&
        v.status === 'Scheduled'
      )
    );

    if (child.vaccines.length !== initialLen) {
      await child.save();
      await syncChildImmunizationRecords(child).catch(() => {});
      await commitWriteTimestamp(Child, child._id);
      await createAuditLog({
        userId: req.user._id,
        username: req.user.username,
        role: req.user.role,
        action: 'delete',
        target: `Child Schedule: ${child.name}`,
        details: `Cancelled vaccine schedule for ${vaccineId} Dose ${dose}`,
      });
    }

    triggerAutoDriveBackup(req.user);
    res.json({ record: child, message: 'Schedule cancelled successfully.' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Archive child record
 * PUT /api/children/:id/archive
 */
async function archiveChild(req, res) {
  try {
    await assertTimestampWriteAllowed(Child, req.params.id, req.user, req.body?.expectedWriteTS);
    const record = await Child.findByIdAndUpdate(
      req.params.id,
      { archived: true },
      { new: true }
    );
    if (!record) return res.status(404).json({ error: 'Child record not found.' });
    await commitWriteTimestamp(Child, record._id);

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'archive',
      target: `Child: ${record.name}`,
      details: 'Archived child immunization record',
    });

    triggerAutoDriveBackup(req.user);
    res.json({ record, message: 'Child record archived successfully.' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Restore archived child record
 * PUT /api/children/:id/restore
 */
async function restoreChild(req, res) {
  try {
    await assertTimestampWriteAllowed(Child, req.params.id, req.user, req.body?.expectedWriteTS);
    const record = await Child.findByIdAndUpdate(
      req.params.id,
      { archived: false },
      { new: true }
    );
    if (!record) return res.status(404).json({ error: 'Child record not found.' });
    await commitWriteTimestamp(Child, record._id);

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'restore',
      target: `Child: ${record.name}`,
      details: 'Restored child immunization record back to active registry',
    });

    triggerAutoDriveBackup(req.user);
    res.json({ record, message: 'Child record restored successfully.' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

module.exports = {
  getChildren,
  getChildById,
  createChild,
  updateChild,
  deleteChild,
  syncVaccines,
  addOrUpdateSchedule,
  cancelSchedule,
  archiveChild,
  restoreChild,
};
