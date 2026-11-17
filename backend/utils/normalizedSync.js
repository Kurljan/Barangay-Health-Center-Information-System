'use strict';
const PrenatalVisit = require('../models/PrenatalVisit');
const PrenatalSupplement = require('../models/PrenatalSupplement');
const PrenatalLab = require('../models/PrenatalLab');
const PrenatalDelivery = require('../models/PrenatalDelivery');
const ImmunizationRecord = require('../models/ImmunizationRecord');
const { resolveUserId, resolveVaccineRef } = require('./normalizer');

async function syncPrenatalCollections(patient) {
  if (!patient || !patient._id) return;
  const patientId = patient._id;

  // 1. Visits
  if (Array.isArray(patient.visits)) {
    const legacyIds = [];
    for (const v of patient.visits) {
      if (!v || !v.date) continue;
      const attendedBy = v.givenBy ? await resolveUserId(v.givenBy).catch(() => null) : null;
      const obj = typeof v.toObject === 'function' ? v.toObject() : { ...v };
      const subId = obj._id || null;
      delete obj._id;
      if (subId) legacyIds.push(subId);

      await PrenatalVisit.updateOne(
        subId ? { patientId, legacySubId: subId } : { patientId, date: obj.date, trimester: obj.trimester || '1st' },
        { $set: { ...obj, patientId, attendedBy, legacySubId: subId } },
        { upsert: true }
      );
    }
    if (legacyIds.length) {
      await PrenatalVisit.deleteMany({ patientId, legacySubId: { $ne: null, $nin: legacyIds } });
    }
  }

  // 2. Supplements (ironFolic, calcium, tetanusDoses, postpartumIron)
  const suppRows = [];
  if (Array.isArray(patient.ironFolic)) {
    patient.ironFolic.forEach((r) => {
      if (r && (r.date || r.tabletsGiven)) {
        suppRows.push({ category: 'ironFolic', label: r.visitLabel || '', date: r.date || '', tabletsGiven: Number(r.tabletsGiven || 0) });
      }
    });
  }
  if (Array.isArray(patient.calcium)) {
    patient.calcium.forEach((r) => {
      if (r && (r.date || r.tabletsGiven)) {
        suppRows.push({ category: 'calcium', label: r.visitLabel || '', date: r.date || '', tabletsGiven: Number(r.tabletsGiven || 0) });
      }
    });
  }
  if (Array.isArray(patient.postpartumIron)) {
    patient.postpartumIron.forEach((r) => {
      if (r && (r.date || r.tabletsGiven)) {
        suppRows.push({ category: 'postpartumIron', label: r.monthLabel || '', date: r.date || '', tabletsGiven: Number(r.tabletsGiven || 0) });
      }
    });
  }
  if (patient.tetanusDoses && typeof patient.tetanusDoses === 'object') {
    const td = typeof patient.tetanusDoses.toObject === 'function' ? patient.tetanusDoses.toObject() : patient.tetanusDoses;
    Object.entries(td).forEach(([doseKey, val]) => {
      if (doseKey.startsWith('_')) return;
      const dateStr = typeof val === 'string' ? val : (val && val.dateGiven) || '';
      if (dateStr) {
        suppRows.push({ category: 'tetanus', label: doseKey, date: dateStr, tabletsGiven: 0 });
      }
    });
  }
  for (const row of suppRows) {
    await PrenatalSupplement.updateOne(
      { patientId, category: row.category, label: row.label },
      { $set: { ...row, patientId } },
      { upsert: true }
    );
  }

  // 3. Lab Screenings
  if (patient.labScreenings && typeof patient.labScreenings === 'object') {
    const labs = typeof patient.labScreenings.toObject === 'function' ? patient.labScreenings.toObject() : patient.labScreenings;
    for (const [testKey, val] of Object.entries(labs)) {
      if (testKey.startsWith('_') || !val || typeof val !== 'object') continue;
      if (val.dateScreened || val.result) {
        await PrenatalLab.updateOne(
          { patientId, testKey },
          {
            $set: {
              patientId,
              testKey,
              testName: val.testName || testKey,
              dateScreened: val.dateScreened || '',
              result: val.result || '',
            },
          },
          { upsert: true }
        );
      }
    }
  }

  // 4. Delivery & Postpartum
  const del = patient.delivery && typeof patient.delivery.toObject === 'function' ? patient.delivery.toObject() : patient.delivery;
  const ppCheckups = Array.isArray(patient.postpartumCheckups) ? patient.postpartumCheckups : [];
  const hasDelData = del && Object.values(del).some((v) => typeof v === 'string' && v.trim() !== '');
  if (hasDelData || ppCheckups.length) {
    await PrenatalDelivery.updateOne(
      { patientId },
      {
        $set: {
          patientId,
          dateTerminated: del?.dateTerminated || '',
          outcome: del?.outcome || '',
          sex: del?.sex || '',
          deliveryType: del?.deliveryType || '',
          birthWeight: del?.birthWeight || '',
          deliveryDate: del?.deliveryDate || '',
          deliveryTime: del?.deliveryTime || '',
          postpartumCheckups: ppCheckups,
        },
      },
      { upsert: true }
    );
  }
}

async function syncChildImmunizationRecords(child) {
  if (!child || !child._id || !Array.isArray(child.vaccines)) return;
  const childId = child._id;
  const keepKeys = [];

  for (const v of child.vaccines) {
    if (!v || !v.vaccineId) continue;
    const obj = typeof v.toObject === 'function' ? v.toObject() : { ...v };
    const subId = obj._id || null;
    const vaccineRef = obj.vaccineRef || (await resolveVaccineRef(obj.vaccineId).catch(() => null));
    const administeredBy = obj.administeredBy || (obj.givenBy ? await resolveUserId(obj.givenBy).catch(() => null) : null);

    keepKeys.push(`${obj.vaccineId}::${obj.dose}`);
    await ImmunizationRecord.updateOne(
      { childId, vaccineId: obj.vaccineId, dose: obj.dose },
      {
        $set: {
          childId,
          vaccineId: obj.vaccineId,
          vaccineRef,
          administeredBy,
          legacySubId: subId,
          dose: obj.dose,
          date: obj.date || '',
          status: obj.status || 'Given',
          givenBy: obj.givenBy || '',
          lotNumber: obj.lotNumber || '',
          site: obj.site || '',
          remarks: obj.remarks || '',
          scheduledTime: obj.scheduledTime || '',
          venue: obj.venue || '',
        },
      },
      { upsert: true }
    );
  }

  // Remove records no longer present in child.vaccines
  const existing = await ImmunizationRecord.find({ childId }).select('_id vaccineId dose').lean();
  const toDelete = existing.filter((e) => !keepKeys.includes(`${e.vaccineId}::${e.dose}`)).map((e) => e._id);
  if (toDelete.length) {
    await ImmunizationRecord.deleteMany({ _id: { $in: toDelete } });
  }
}

module.exports = {
  syncPrenatalCollections,
  syncChildImmunizationRecords,
};
