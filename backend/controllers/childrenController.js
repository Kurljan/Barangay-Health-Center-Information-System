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
const PrenatalPatient = require('../models/PrenatalPatient');
const PrenatalDelivery = require('../models/PrenatalDelivery');
const Vaccine = require('../models/Vaccine');
const {
  resolvePurok,
  resolveMotherId,
  resolveVaccineRef,
  ensureDefaultVaccines,
  normalizeAndValidateContact,
  validateLotNumberAndRemarks,
  validateAndNormalizeInfantSite,
  resolveAndValidateClinician,
  validateChildDob,
  normalizeChildVaccines,
} = require('../utils/normalizer');

async function validateMotherChildConsistency({ motherId, childDob, childSex, reconcileMotherPara = false }) {
  if (!motherId) return null;
  const [motherDoc, deliveryDoc] = await Promise.all([
    PrenatalPatient.findById(motherId).lean().catch(() => null),
    PrenatalDelivery.findOne({ patientId: motherId }).lean().catch(() => null),
  ]);
  if (!motherDoc) return null;

  // 1. Validate newborn sex against mother's delivery record if delivery matches child DOB (or mother has a single delivery)
  const delDate = String(
    deliveryDoc?.deliveryDateTime || deliveryDoc?.deliveryDate || deliveryDoc?.dateTerminated || motherDoc.delivery?.deliveryDate || motherDoc.delivery?.dateTerminated || ''
  ).split(/[T\s]/)[0].trim();
  const delSex = String(deliveryDoc?.newbornSex || deliveryDoc?.sex || motherDoc.delivery?.sex || '').trim();
  const cleanChildDob = String(childDob || '').split('T')[0].trim();

  if (delSex && childSex && (!delDate || !cleanChildDob || delDate === cleanChildDob) && delSex !== childSex) {
    const err = new Error(
      `Mother–Child Sex Mismatch: Child sex (${childSex}) conflicts with mother's recorded delivery newborn sex (${delSex}).`
    );
    err.status = 400;
    throw err;
  }

  // 2. Check Gravida / Para contradictions (e.g. linking a child to a gravida: 1, para: 0 mother)
  const curPara = motherDoc.para != null ? Number(motherDoc.para) : 0;
  const curGravida = motherDoc.gravida != null ? Number(motherDoc.gravida) : 0;
  if (curPara <= 0 || curGravida < curPara) {
    if (reconcileMotherPara) {
      const nextPara = Math.max(1, curPara);
      const nextGravida = Math.max(curGravida, nextPara);
      await PrenatalPatient.updateOne(
        { _id: motherId },
        { $set: { para: nextPara, gravida: nextGravida } }
      ).catch(() => {});
    } else {
      const err = new Error(
        `Mother–Child Obstetric Contradiction: Mother "${motherDoc.firstName || ''} ${motherDoc.lastName || ''}" is recorded as Gravida ${curGravida}, Para ${curPara} (no viable births). Update the mother's Para / Delivery record first or pass reconcileMotherPara: true.`
      );
      err.status = 400;
      throw err;
    }
  }

  return motherDoc;
}

async function createChild(req, res) {
  try {
    const data = { ...req.body, createdById: req.user._id };
    data.dob = validateChildDob(data.dob);

    if (!data.motherId || data.motherId === '' || data.motherId === 'null') {
      data.motherId = await resolveMotherId(data.motherName).catch(() => null);
    }

    const motherDoc = await validateMotherChildConsistency({
      motherId: data.motherId,
      childDob: data.dob,
      childSex: data.sex,
      reconcileMotherPara: Boolean(req.body.reconcileMotherPara),
    });

    if ((!data.contact || !String(data.contact).trim()) && (motherDoc || data.motherId)) {
      if (motherDoc && motherDoc.contact) {
        data.contact = motherDoc.contact;
      }
    }
    data.contact = normalizeAndValidateContact(data.contact, true);

    if (data.purok || data.address || data.purokId) {
      const { purokId } = await resolvePurok(data.purok || data.address, {
        strict: true,
        purokId: data.purokId,
      });
      if (purokId) data.purokId = purokId;
    }
    let normalizedVaccines = Array.isArray(data.vaccines) ? data.vaccines : [];
    if (normalizedVaccines.length) {
      normalizedVaccines = await normalizeChildVaccines(normalizedVaccines, {
        childDob: data.dob,
        authUser: req.user,
        enforceStrict: true,
      });
    }
    const record = await Child.create(data);
    await syncChildImmunizationRecords(record, normalizedVaccines).catch(() => {});
    await commitWriteTimestamp(Child, record._id, req.user);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'create',
      target: `Child: ${record.name}`,
      details: 'Registered child for immunization tracking',
    });

    triggerAutoDriveBackup(req.user);
    const populated = await Child.findById(record._id)
      .populate('motherId', 'firstName lastName middleInitial status contact')
      .lean();
    const [hydrated] = await hydrateChildRecords([populated || record.toObject({ virtuals: true })]).catch(() => [record]);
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
    const existingChild = await Child.findById(req.params.id).lean();
    if (!existingChild) return res.status(404).json({ error: 'Record not found.' });

    const updateData = { ...rawBody };
    if (updateData.dob !== undefined) {
      updateData.dob = validateChildDob(updateData.dob);
    }
    if (!updateData.motherId || updateData.motherId === '' || updateData.motherId === 'null') {
      if (updateData.motherName) {
        updateData.motherId = await resolveMotherId(updateData.motherName).catch(() => null);
      } else {
        updateData.motherId = existingChild.motherId || null;
      }
    }
    await validateMotherChildConsistency({
      motherId: updateData.motherId,
      childDob: updateData.dob || existingChild.dob,
      childSex: updateData.sex || existingChild.sex,
      reconcileMotherPara: Boolean(req.body.reconcileMotherPara),
    });
    if ((!updateData.contact || !String(updateData.contact).trim()) && (updateData.motherId || existingChild.contact)) {
      if (existingChild.contact) {
        updateData.contact = existingChild.contact;
      } else if (updateData.motherId) {
        const motherDoc = await PrenatalPatient.findById(updateData.motherId).select('contact').lean().catch(() => null);
        if (motherDoc && motherDoc.contact) updateData.contact = motherDoc.contact;
      }
    }
    if (updateData.contact !== undefined) {
      updateData.contact = normalizeAndValidateContact(updateData.contact, true);
    }
    if (updateData.purok || updateData.address || updateData.purokId) {
      const { purokId } = await resolvePurok(updateData.purok || updateData.address, {
        strict: true,
        purokId: updateData.purokId,
      });
      if (purokId) updateData.purokId = purokId;
    }
    let normalizedVaccines = null;
    if (Array.isArray(updateData.vaccines)) {
      normalizedVaccines = await normalizeChildVaccines(updateData.vaccines, {
        childDob: updateData.dob || existingChild.dob,
        authUser: req.user,
        enforceStrict: true,
      });
    }
    const record = await Child.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    }).populate('motherId', 'firstName lastName middleInitial status contact');
    if (!record) return res.status(404).json({ error: 'Record not found.' });
    if (normalizedVaccines !== null) {
      await syncChildImmunizationRecords(record, normalizedVaccines).catch(() => {});
    }
    await commitWriteTimestamp(Child, record._id, req.user);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: `Child: ${record.name}`,
      details: 'Updated child details',
    });

    triggerAutoDriveBackup(req.user);
    const [hydrated] = await hydrateChildRecords([record.toObject({ virtuals: true })]).catch(() => [record]);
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
    const record = await Child.findById(req.params.id)
      .populate('motherId', 'firstName lastName middleInitial status contact')
      .lean();
    if (!record) return res.status(404).json({ error: 'Child not found.' });
    const incomingVaccines = Array.isArray(req.body.vaccines) ? req.body.vaccines : [];
    const normalized = await normalizeChildVaccines(incomingVaccines, {
      childDob: record.dob,
      authUser: req.user,
      enforceStrict: true,
    });
    await syncChildImmunizationRecords(record, normalized).catch(() => {});
    await commitWriteTimestamp(Child, record._id, req.user);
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
    const { expectedWriteTS, vaccineId, dose, doseNumber, date, scheduledDate, dateGiven, scheduledTime, venue, givenBy, remarks, status = 'Scheduled' } = req.body;
    const effectiveDose = dose != null ? dose : doseNumber;
    const effectiveDate = date || scheduledDate || dateGiven;
    await assertTimestampWriteAllowed(Child, req.params.id, req.user, expectedWriteTS);
    if (!vaccineId || effectiveDose == null || !effectiveDate) {
      return res.status(400).json({ error: 'Vaccine, dose number, and scheduled appointment date are required.' });
    }

    const child = await Child.findById(req.params.id).populate('motherId', 'firstName lastName middleInitial status contact');
    if (!child) return res.status(404).json({ error: 'Child not found.' });

    await ensureDefaultVaccines().catch(() => {});
    const resolvedVacId = await resolveVaccineRef(vaccineId, req.body.site);
    if (!resolvedVacId) {
      return res.status(400).json({ error: `Invalid vaccineId "${vaccineId}": vaccine does not exist in master vaccines collection.` });
    }
    const vaccineDoc = await Vaccine.findById(resolvedVacId).lean();
    if (!vaccineDoc) {
      return res.status(400).json({ error: `Vaccine "${vaccineId}" not found in master vaccines collection.` });
    }

    validateLotNumberAndRemarks(req.body.lotNumber, remarks, status);
    const validatedSite = validateAndNormalizeInfantSite({
      site: req.body.site,
      childDob: child.dob,
      adminDate: effectiveDate,
      vaccineDoc,
      status,
    });
    const clinician = await resolveAndValidateClinician({
      administeredById: req.body.administeredById,
      givenBy,
      authUser: req.user,
    });

    const [hydratedDoc] = await hydrateChildRecords([child.toObject({ virtuals: true })]).catch(() => [child.toObject({ virtuals: true })]);
    const vaccinesList = Array.isArray(hydratedDoc?.vaccines) ? [...hydratedDoc.vaccines] : [];

    const idx = vaccinesList.findIndex(v =>
      (
        String(v.vaccineId).toLowerCase() === String(vaccineId).toLowerCase() ||
        String(v.vaccineId).toLowerCase() === String(vaccineDoc.code).toLowerCase() ||
        String(v.vaccineObjectId || v.vaccineRef || '').toLowerCase() === String(resolvedVacId).toLowerCase()
      ) &&
      Number(v.dose ?? v.doseNumber) === Number(effectiveDose)
    );

    const scheduleItem = {
      vaccineId: resolvedVacId,
      vaccineRef: resolvedVacId,
      dose: Number(effectiveDose),
      doseNumber: Number(effectiveDose),
      date: String(effectiveDate),
      scheduledDate: status === 'Scheduled' ? String(effectiveDate) : '',
      dateGiven: status === 'Given' ? String(effectiveDate) : '',
      status: status || 'Scheduled',
      scheduledTime: scheduledTime || '',
      venue: venue || 'Barangay Health Center',
      givenBy: givenBy || clinician.clinicianName,
      administeredById: clinician.administeredById,
      remarks: remarks || '',
      lotNumber: req.body.lotNumber || '',
      site: validatedSite,
    };

    let actionLabel = 'Scheduled';
    if (idx > -1) {
      actionLabel = 'Updated schedule for';
      vaccinesList[idx] = {
        ...vaccinesList[idx],
        ...scheduleItem,
        givenBy: scheduleItem.givenBy || vaccinesList[idx].givenBy || '',
        remarks: remarks !== undefined ? scheduleItem.remarks : (vaccinesList[idx].remarks || ''),
        lotNumber: scheduleItem.lotNumber || vaccinesList[idx].lotNumber || '',
        site: scheduleItem.site || vaccinesList[idx].site || '',
      };
    } else {
      vaccinesList.push(scheduleItem);
    }

    await syncChildImmunizationRecords(child, vaccinesList).catch(() => {});
    await commitWriteTimestamp(Child, child._id, req.user);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: idx > -1 ? 'update' : 'create',
      target: `Child Schedule: ${child.name}`,
      details: `${actionLabel} vaccine ${vaccineDoc.code || vaccineId} Dose ${effectiveDose} on ${effectiveDate}`,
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
    const [hydratedChild] = await hydrateChildRecords([child.toObject({ virtuals: true })]).catch(() => [child]);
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
    const child = await Child.findById(id).populate('motherId', 'firstName lastName middleInitial status');
    if (!child) return res.status(404).json({ error: 'Child not found.' });

    const [hydratedDoc] = await hydrateChildRecords([child.toObject({ virtuals: true })]).catch(() => [child.toObject({ virtuals: true })]);
    const currentVaccines = Array.isArray(hydratedDoc?.vaccines) ? hydratedDoc.vaccines : [];

    const initialLen = currentVaccines.length;
    const targetVacKey = String(vaccineId).toLowerCase();
    const filteredVaccines = currentVaccines.filter(v =>
      !(
        (
          String(v.vaccineId || '').toLowerCase() === targetVacKey ||
          String(v.vaccineObjectId || '').toLowerCase() === targetVacKey ||
          String(v.vaccineRef || '').toLowerCase() === targetVacKey
        ) &&
        Number(v.dose ?? v.doseNumber) === Number(dose) &&
        (v.status === 'Scheduled' || v.status === 'Overdue')
      )
    );

    if (filteredVaccines.length !== initialLen) {
      await syncChildImmunizationRecords(child, filteredVaccines).catch(() => {});
      await commitWriteTimestamp(Child, child._id, req.user);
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
    const [hydratedChild] = await hydrateChildRecords([child.toObject({ virtuals: true })]).catch(() => [child]);
    res.json({ record: hydratedChild, message: 'Schedule cancelled successfully.' });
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
    await commitWriteTimestamp(Child, record._id, req.user);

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
    await commitWriteTimestamp(Child, record._id, req.user);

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
