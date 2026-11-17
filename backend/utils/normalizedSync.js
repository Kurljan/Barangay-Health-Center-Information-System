'use strict';
const PrenatalVisit = require('../models/PrenatalVisit');
const PrenatalSupplement = require('../models/PrenatalSupplement');
const PrenatalLab = require('../models/PrenatalLab');
const PrenatalDelivery = require('../models/PrenatalDelivery');
const PrenatalObstetric = require('../models/PrenatalObstetric');
const PrenatalSchedule = require('../models/PrenatalSchedule');
const ImmunizationRecord = require('../models/ImmunizationRecord');
const Purok = require('../models/Purok');
const User = require('../models/User');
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

  // 3. Lab Screenings (nested object + flat DOH Form 1 fields)
  const labObj = patient.labScreenings && typeof patient.labScreenings.toObject === 'function'
    ? patient.labScreenings.toObject()
    : (patient.labScreenings || {});
  const flatLabs = {
    syphilis: { testName: 'Syphilis', dateScreened: patient.syphilisScreeningDate || '', result: patient.syphilisResult || '' },
    hepB: { testName: 'Hepatitis B', dateScreened: patient.hepatitisBScreeningDate || '', result: patient.hepatitisBResult || '' },
    hiv: { testName: 'HIV', dateScreened: patient.hivScreeningDate || '', result: patient.hivResult || '' },
    gdm: { testName: 'Gestational Diabetes', dateScreened: patient.gestationalDiabetesDate || '', result: patient.gestationalDiabetesResult || '' },
    cbc: { testName: 'CBC Hgb/Hct', dateScreened: patient.cbcHgbHctDate || '', result: patient.cbcHgbHctResult || '' },
  };
  for (const [testKey, val] of Object.entries({ ...flatLabs, ...labObj })) {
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
  // 5. Obstetric & Risk Profile (only overwrite if present on patient doc)
  if (
    patient.lmp !== undefined ||
    patient.edc !== undefined ||
    patient.gravida !== undefined ||
    patient.para !== undefined ||
    patient.status !== undefined ||
    patient.highRisk !== undefined
  ) {
    await PrenatalObstetric.updateOne(
      { patientId },
      {
        $set: {
          patientId,
          lmp: patient.lmp || '',
          edc: patient.edc || '',
          gravida: patient.gravida != null ? Number(patient.gravida) : 1,
          para: patient.para != null ? Number(patient.para) : 0,
          nutritionalAssessmentBMI: patient.nutritionalAssessmentBMI || '',
          status: patient.status || 'Active',
          highRisk: Boolean(patient.highRisk),
          highRiskNote: patient.highRiskNote || '',
          remarks: patient.remarks || '',
        },
      },
      { upsert: true }
    );
  }

  // 6. Next Visit Schedule
  if (
    patient.nextVisitDate !== undefined ||
    patient.targetVisitLabel !== undefined ||
    patient.scheduledVisitNotes !== undefined
  ) {
    await PrenatalSchedule.updateOne(
      { patientId },
      {
        $set: {
          patientId,
          nextVisitDate: patient.nextVisitDate || '',
          targetVisitLabel: patient.targetVisitLabel || '',
          scheduledVisitNotes: patient.scheduledVisitNotes || '',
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

async function hydratePrenatalRecords(records) {
  if (!Array.isArray(records) || !records.length) return records;
  const ids = records.map((r) => r._id).filter(Boolean);
  const purokIds = records.map((r) => r.purokId).filter(Boolean);
  const userIds = records.map((r) => r.createdById).filter(Boolean);

  const [visits, supps, labs, deliveries, obstetrics, schedules, puroks, users] = await Promise.all([
    PrenatalVisit.find({ patientId: { $in: ids } }).sort({ date: 1, createdAt: 1 }).lean(),
    PrenatalSupplement.find({ patientId: { $in: ids } }).lean(),
    PrenatalLab.find({ patientId: { $in: ids } }).lean(),
    PrenatalDelivery.find({ patientId: { $in: ids } }).lean(),
    PrenatalObstetric.find({ patientId: { $in: ids } }).lean(),
    PrenatalSchedule.find({ patientId: { $in: ids } }).lean(),
    purokIds.length ? Purok.find({ _id: { $in: purokIds } }).select('name').lean() : [],
    userIds.length ? User.find({ _id: { $in: userIds } }).select('username').lean() : [],
  ]);

  const byId = (arr) => {
    const map = new Map();
    arr.forEach((item) => {
      const k = String(item.patientId);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(item);
    });
    return map;
  };
  const vMap = byId(visits);
  const sMap = byId(supps);
  const lMap = byId(labs);
  const dMap = new Map(deliveries.map((d) => [String(d.patientId), d]));
  const oMap = new Map(obstetrics.map((o) => [String(o.patientId), o]));
  const schMap = new Map(schedules.map((s) => [String(s.patientId), s]));
  const purokMap = new Map(puroks.map((p) => [String(p._id), p.name]));
  const userMap = new Map(users.map((u) => [String(u._id), u.username]));

  return records.map((rec) => {
    const k = String(rec._id);
    const out = { ...rec };

    if (!out.name && (out.firstName || out.lastName)) {
      const mi = out.middleInitial && out.middleInitial !== 'N/A' ? ` ${out.middleInitial}.` : '';
      out.name = `${out.firstName || ''}${mi} ${out.lastName || ''}`.trim();
    }
    if (!out.purok && out.purokId && purokMap.has(String(out.purokId))) {
      out.purok = purokMap.get(String(out.purokId));
    }
    if (!out.createdBy && out.createdById && userMap.has(String(out.createdById))) {
      out.createdBy = userMap.get(String(out.createdById));
    }

    const obs = oMap.get(k);
    if (obs) {
      if (out.lmp === undefined) out.lmp = obs.lmp;
      if (out.edc === undefined) out.edc = obs.edc;
      if (out.gravida === undefined) out.gravida = obs.gravida;
      if (out.para === undefined) out.para = obs.para;
      if (out.nutritionalAssessmentBMI === undefined) out.nutritionalAssessmentBMI = obs.nutritionalAssessmentBMI;
      if (out.status === undefined) out.status = obs.status;
      if (out.highRisk === undefined) out.highRisk = obs.highRisk;
      if (out.highRiskNote === undefined) out.highRiskNote = obs.highRiskNote;
      if (out.remarks === undefined) out.remarks = obs.remarks;
    }

    const sch = schMap.get(k);
    if (sch) {
      if (out.nextVisitDate === undefined) out.nextVisitDate = sch.nextVisitDate;
      if (out.targetVisitLabel === undefined) out.targetVisitLabel = sch.targetVisitLabel;
      if (out.scheduledVisitNotes === undefined) out.scheduledVisitNotes = sch.scheduledVisitNotes;
    }
    if ((!out.visits || !out.visits.length) && vMap.has(k)) {
      out.visits = vMap.get(k).map((v) => ({ ...v, _id: v.legacySubId || v._id }));
    }
    const sList = sMap.get(k) || [];
    if ((!out.ironFolic || !out.ironFolic.length) && sList.some((x) => x.category === 'ironFolic')) {
      out.ironFolic = sList.filter((x) => x.category === 'ironFolic').map((x) => ({ visitLabel: x.label, date: x.date, tabletsGiven: x.tabletsGiven }));
    }
    if ((!out.calcium || !out.calcium.length) && sList.some((x) => x.category === 'calcium')) {
      out.calcium = sList.filter((x) => x.category === 'calcium').map((x) => ({ visitLabel: x.label, date: x.date, tabletsGiven: x.tabletsGiven }));
    }
    if ((!out.postpartumIron || !out.postpartumIron.length) && sList.some((x) => x.category === 'postpartumIron')) {
      out.postpartumIron = sList.filter((x) => x.category === 'postpartumIron').map((x) => ({ monthLabel: x.label, date: x.date, tabletsGiven: x.tabletsGiven }));
    }
    if (!out.tetanusDoses && sList.some((x) => x.category === 'tetanus')) {
      out.tetanusDoses = {};
      sList.filter((x) => x.category === 'tetanus').forEach((x) => { out.tetanusDoses[x.label] = x.date; });
    }
    const lList = lMap.get(k) || [];
    if (lList.length && !out.labScreenings) {
      out.labScreenings = {};
      lList.forEach((x) => { out.labScreenings[x.testKey] = { testName: x.testName, dateScreened: x.dateScreened, result: x.result }; });
    }
    const del = dMap.get(k);
    if (del && !out.delivery) {
      out.delivery = {
        dateTerminated: del.dateTerminated,
        outcome: del.outcome,
        sex: del.sex,
        deliveryType: del.deliveryType,
        birthWeight: del.birthWeight,
        deliveryDate: del.deliveryDate,
        deliveryTime: del.deliveryTime,
      };
      if ((!out.postpartumCheckups || !out.postpartumCheckups.length) && Array.isArray(del.postpartumCheckups)) {
        out.postpartumCheckups = del.postpartumCheckups;
      }
    }
    return out;
  });
}

async function hydrateChildRecords(records) {
  if (!Array.isArray(records) || !records.length) return records;
  const ids = records.map((r) => r._id).filter(Boolean);
  const purokIds = records.map((r) => r.purokId).filter(Boolean);
  const userIds = records.map((r) => r.createdById).filter(Boolean);

  const [imms, puroks, users] = await Promise.all([
    ImmunizationRecord.find({ childId: { $in: ids } }).lean(),
    purokIds.length ? Purok.find({ _id: { $in: purokIds } }).select('name').lean() : [],
    userIds.length ? User.find({ _id: { $in: userIds } }).select('username').lean() : [],
  ]);

  const iMap = new Map();
  imms.forEach((item) => {
    const k = String(item.childId);
    if (!iMap.has(k)) iMap.set(k, []);
    iMap.get(k).push(item);
  });
  const purokMap = new Map(puroks.map((p) => [String(p._id), p.name]));
  const userMap = new Map(users.map((u) => [String(u._id), u.username]));

  return records.map((rec) => {
    const k = String(rec._id);
    const out = { ...rec };
    if (!out.name && (out.firstName || out.lastName)) {
      out.name = [out.firstName, out.middleName, out.lastName, out.suffix].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    }
    if (!out.purok && out.purokId && purokMap.has(String(out.purokId))) {
      out.purok = purokMap.get(String(out.purokId));
    }
    if (!out.createdBy && out.createdById && userMap.has(String(out.createdById))) {
      out.createdBy = userMap.get(String(out.createdById));
    }
    if (!out.motherName && out.motherId && typeof out.motherId === 'object' && out.motherId.name) {
      out.motherName = out.motherId.name;
    }
    if ((!out.vaccines || !out.vaccines.length) && iMap.has(k)) {
      out.vaccines = iMap.get(k).map((v) => ({ ...v, _id: v.legacySubId || v._id }));
    }
    return out;
  });
}

async function deletePrenatalCollections(patientId) {
  if (!patientId) return;
  await Promise.all([
    PrenatalVisit.deleteMany({ patientId }),
    PrenatalSupplement.deleteMany({ patientId }),
    PrenatalLab.deleteMany({ patientId }),
    PrenatalDelivery.deleteMany({ patientId }),
    PrenatalObstetric.deleteMany({ patientId }),
    PrenatalSchedule.deleteMany({ patientId }),
  ]);
}

async function deleteChildCollections(childId) {
  if (!childId) return;
  await ImmunizationRecord.deleteMany({ childId });
}

module.exports = {
  syncPrenatalCollections,
  syncChildImmunizationRecords,
  hydratePrenatalRecords,
  hydrateChildRecords,
  deletePrenatalCollections,
  deleteChildCollections,
};
