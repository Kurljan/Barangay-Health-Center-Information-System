'use strict';
const mongoose = require('mongoose');
const PrenatalVisit = require('../models/PrenatalVisit');
const PrenatalSupplement = require('../models/PrenatalSupplement');
const PrenatalLab = require('../models/PrenatalLab');
const PrenatalDelivery = require('../models/PrenatalDelivery');
const PostpartumVisit = require('../models/PostpartumVisit');
const PrenatalObstetric = require('../models/PrenatalObstetric');
const PrenatalSchedule = require('../models/PrenatalSchedule');
const ImmunizationRecord = require('../models/ImmunizationRecord');
const Child = require('../models/Child');
const Vaccine = require('../models/Vaccine');
const Purok = require('../models/Purok');
const User = require('../models/User');
const PrenatalPatient = require('../models/PrenatalPatient');
const {
  resolveUserId,
  resolveVaccineRef,
  parseBpString,
  computeEffectiveImmStatus,
  computeFimStatusFromImmunizations,
  evaluatePrenatalHighRisk,
  buildDefaultPostpartumCheckups,
} = require('./normalizer');

function parseTdDoseNumber(label) {
  const m = String(label || '').match(/(\d)/);
  return m ? Number(m[1]) : 1;
}

async function syncPrenatalCollections(patientDoc, rawPayload = null) {
  if (!patientDoc || !patientDoc._id) return;
  const patientId = patientDoc._id;
  const baseObj = typeof patientDoc.toObject === 'function' ? patientDoc.toObject({ virtuals: true }) : { ...patientDoc };
  const patient = rawPayload ? { ...baseObj, ...rawPayload, _id: patientId } : baseObj;
  const defaultUserId = patient.createdById || null;

  // 1. Visits -> prenatal_visits (canonical 3NF fields only)
  const visitIdByLabel = new Map();
  if (Array.isArray(patient.visits)) {
    const keepVisitIds = [];
    for (const v of patient.visits) {
      if (!v || !v.date) continue;
      const obj = typeof v.toObject === 'function' ? v.toObject() : { ...v };
      const subId = obj._id && mongoose.Types.ObjectId.isValid(String(obj._id)) ? obj._id : null;
      const recordedById = obj.recordedById || obj.attendedBy || (obj.givenBy ? await resolveUserId(obj.givenBy).catch(() => null) : null) || defaultUserId;
      const { bpSystolic, bpDiastolic } = parseBpString(obj.bp, obj.bpSystolic, obj.bpDiastolic);
      const aogWeeks = obj.aogWeeks != null && obj.aogWeeks !== '' ? Number(obj.aogWeeks) : (obj.aog != null && obj.aog !== '' ? Number(obj.aog) : null);
      const weightKg = obj.weightKg != null && obj.weightKg !== '' ? Number(obj.weightKg) : (obj.weight != null && obj.weight !== '' ? Number(obj.weight) : null);
      const fundicHeightCm = obj.fundicHeightCm != null && obj.fundicHeightCm !== '' ? Number(obj.fundicHeightCm) : (obj.fundalHeight != null && obj.fundalHeight !== '' ? Number(obj.fundalHeight) : null);
      const fetalHeartTone = obj.fetalHeartTone != null && obj.fetalHeartTone !== '' ? Number(obj.fetalHeartTone) : (obj.fhr != null && obj.fhr !== '' ? Number(obj.fhr) : null);
      const findings = obj.findings || obj.remarks || '';
      const trimester = obj.trimester || '1st';

      const canonicalVisit = {
        patientId,
        recordedById: recordedById || null,
        legacySubId: subId,
        date: String(obj.date),
        trimester,
        aogWeeks,
        bpSystolic,
        bpDiastolic,
        weightKg,
        fundicHeightCm,
        fetalHeartTone,
        presentation: obj.presentation || 'Cephalic',
        dangerSigns: obj.dangerSigns || 'None',
        findings,
        nextVisitDate: obj.nextVisitDate || '',
        targetVisitLabel: obj.targetVisitLabel || '',
        scheduledVisitNotes: obj.scheduledVisitNotes || '',
      };

      const filter = subId
        ? { patientId, $or: [{ _id: subId }, { legacySubId: subId }] }
        : { patientId, date: canonicalVisit.date, trimester };

      const upserted = await PrenatalVisit.findOneAndUpdate(
        filter,
        {
          $set: canonicalVisit,
          $unset: {
            aog: '',
            bp: '',
            weight: '',
            fundalHeight: '',
            fhr: '',
            remarks: '',
            givenBy: '',
            attendedBy: '',
            ironFolicTablets: '',
            calciumTablets: '',
            iodineGiven: '',
            dewormingGiven: '',
            tetanusDose: '',
          },
        },
        { upsert: true, new: true }
      ).lean();

      if (upserted && upserted._id) {
        keepVisitIds.push(upserted._id);
        visitIdByLabel.set(`${trimester} Trimester Visit`, upserted._id);
        visitIdByLabel.set(trimester, upserted._id);
      }
    }
    if (rawPayload && Array.isArray(rawPayload.visits)) {
      await PrenatalVisit.deleteMany({ patientId, _id: { $nin: keepVisitIds } });
    }
  }

  // 2. Supplements -> prenatal_supplements
  const suppRows = [];
  const ifaList = Array.isArray(patient.ironFolicAcid) ? patient.ironFolicAcid : (Array.isArray(patient.ironFolic) ? patient.ironFolic : null);
  if (ifaList) {
    ifaList.forEach((r) => {
      if (r && (r.date || r.dateGiven || r.tabletsGiven || r.quantity)) {
        const vLabel = r.visitLabel || r.label || '';
        suppRows.push({
          supplementType: 'ironFolicAcid',
          visitLabel: vLabel,
          dateGiven: r.dateGiven || r.date || '',
          quantity: Number(r.quantity ?? r.tabletsGiven ?? 0),
          visitId: r.visitId || visitIdByLabel.get(vLabel) || null,
          givenById: r.givenById || defaultUserId,
        });
      }
    });
  }

  const calcList = Array.isArray(patient.calciumCarbonate) ? patient.calciumCarbonate : (Array.isArray(patient.calcium) ? patient.calcium : null);
  if (calcList) {
    calcList.forEach((r) => {
      if (r && (r.date || r.dateGiven || r.tabletsGiven || r.quantity)) {
        const vLabel = r.visitLabel || r.label || '';
        suppRows.push({
          supplementType: 'calciumCarbonate',
          visitLabel: vLabel,
          dateGiven: r.dateGiven || r.date || '',
          quantity: Number(r.quantity ?? r.tabletsGiven ?? 0),
          visitId: r.visitId || visitIdByLabel.get(vLabel) || null,
          givenById: r.givenById || defaultUserId,
        });
      }
    });
  }

  const ppIronList = Array.isArray(patient.postpartumIronFolicAcid) ? patient.postpartumIronFolicAcid : (Array.isArray(patient.postpartumIron) ? patient.postpartumIron : null);
  if (ppIronList) {
    ppIronList.forEach((r) => {
      if (r && (r.date || r.dateGiven || r.tabletsGiven || r.quantity)) {
        const vLabel = r.monthLabel || r.visitLabel || r.label || '';
        suppRows.push({
          supplementType: 'postpartumIronFolicAcid',
          visitLabel: vLabel,
          dateGiven: r.dateGiven || r.date || '',
          quantity: Number(r.quantity ?? r.tabletsGiven ?? 0),
          visitId: null,
          givenById: r.givenById || defaultUserId,
        });
      }
    });
  }

  if (patient.iodineCapsuleDate) {
    suppRows.push({
      supplementType: 'iodineCapsule',
      visitLabel: '1st Visit',
      dateGiven: String(patient.iodineCapsuleDate),
      quantity: 2,
      visitId: visitIdByLabel.get('1st Trimester Visit') || visitIdByLabel.get('1st') || null,
      givenById: defaultUserId,
    });
  }

  if (patient.dewormingTabletDate) {
    suppRows.push({
      supplementType: 'dewormingTablet',
      visitLabel: '2nd/3rd Trimester',
      dateGiven: String(patient.dewormingTabletDate),
      quantity: 1,
      visitId: visitIdByLabel.get('2nd Trimester Visit') || visitIdByLabel.get('3rd Trimester Visit') || null,
      givenById: defaultUserId,
    });
  }

  if (patient.vitaminADate) {
    suppRows.push({
      supplementType: 'vitaminA',
      visitLabel: 'Postpartum',
      dateGiven: String(patient.vitaminADate),
      quantity: 1,
      visitId: null,
      givenById: defaultUserId,
    });
  }

  if (patient.givenIron && String(patient.givenIron).trim() !== '' && String(patient.givenIron).toLowerCase() !== 'no') {
    const parsedQty = Number(patient.givenIron);
    suppRows.push({
      supplementType: 'givenIron',
      visitLabel: String(patient.givenIron),
      dateGiven: patient.cbcHgbHctDate || patient.dateOfRegistration || '',
      quantity: !isNaN(parsedQty) && parsedQty > 0 ? parsedQty : 1,
      visitId: null,
      givenById: defaultUserId,
    });
  }

  if (suppRows.length) {
    await PrenatalSupplement.bulkWrite(
      suppRows.map((row) => ({
        updateOne: {
          filter: { patientId, supplementType: row.supplementType, visitLabel: row.visitLabel },
          update: {
            $set: { ...row, patientId },
            $unset: { category: '', label: '', date: '', tabletsGiven: '' },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }

  // 2b. Maternal Immunizations (Td1/TT1..Td5/TT5) -> immunization_records
  const maternalImmRows = [];
  if (Array.isArray(patient.immunizations)) {
    patient.immunizations.forEach((im) => {
      if (im && (im.dateGiven || im.doseLabel)) {
        maternalImmRows.push({
          doseLabel: im.doseLabel || `Td${im.doseNumber || 1}/TT${im.doseNumber || 1}`,
          doseNumber: im.doseNumber || parseTdDoseNumber(im.doseLabel),
          dateGiven: im.dateGiven || '',
        });
      }
    });
  }
  if (Array.isArray(patient.visits)) {
    patient.visits.forEach((v) => {
      if (v && v.tetanusDose) {
        const dNum = parseTdDoseNumber(v.tetanusDose);
        if (!maternalImmRows.some((m) => m.doseNumber === dNum)) {
          maternalImmRows.push({
            doseLabel: v.tetanusDose,
            doseNumber: dNum,
            dateGiven: v.date || '',
          });
        }
      }
    });
  }
  if (patient.tetanusDoses && typeof patient.tetanusDoses === 'object') {
    const td = typeof patient.tetanusDoses.toObject === 'function' ? patient.tetanusDoses.toObject() : patient.tetanusDoses;
    Object.entries(td).forEach(([doseKey, val]) => {
      if (doseKey.startsWith('_')) return;
      const dateStr = typeof val === 'string' ? val : (val && val.dateGiven) || '';
      if (dateStr) {
        const dNum = parseTdDoseNumber(doseKey);
        if (!maternalImmRows.some((m) => m.doseNumber === dNum)) {
          maternalImmRows.push({
            doseLabel: doseKey,
            doseNumber: dNum,
            dateGiven: dateStr,
          });
        }
      }
    });
  }
  if (maternalImmRows.length > 0) {
    const tdVaccineId = await resolveVaccineRef('td').catch(() => null);
    if (tdVaccineId) {
      for (const mRow of maternalImmRows) {
        await ImmunizationRecord.updateOne(
          { patientId, vaccineId: tdVaccineId, doseNumber: mRow.doseNumber },
          {
            $set: {
              patientId,
              childId: null,
              vaccineId: tdVaccineId,
              doseNumber: mRow.doseNumber,
              status: mRow.dateGiven ? 'Given' : 'Scheduled',
              dateGiven: mRow.dateGiven || '',
              scheduledDate: '',
              administeredById: defaultUserId,
              remarks: mRow.doseLabel,
            },
          },
          { upsert: true }
        );
      }
    }
    const derivedFim = computeFimStatusFromImmunizations(maternalImmRows, patient.fimStatus);
    if (derivedFim && derivedFim !== patient.fimStatus) {
      patient.fimStatus = derivedFim;
      await PrenatalPatient.updateOne({ _id: patientId }, { $set: { fimStatus: derivedFim } }).catch(() => {});
    }
  }

  // 3. Lab Screenings (11 flat columns + labScreenings object) -> prenatal_labs
  const labObj = patient.labScreenings && typeof patient.labScreenings.toObject === 'function'
    ? patient.labScreenings.toObject()
    : (patient.labScreenings || {});

  const canonicalLabMap = {
    syphilis: {
      screeningDate: patient.syphilisScreeningDate || labObj.syphilis?.dateScreened || labObj.syphilis?.screeningDate || '',
      result: patient.syphilisResult || labObj.syphilis?.result || '',
    },
    hepatitisB: {
      screeningDate: patient.hepatitisBScreeningDate || labObj.hepatitisB?.dateScreened || labObj.hepB?.dateScreened || '',
      result: patient.hepatitisBResult || labObj.hepatitisB?.result || labObj.hepB?.result || '',
    },
    hiv: {
      screeningDate: patient.hivScreeningDate || labObj.hiv?.dateScreened || labObj.hiv?.screeningDate || '',
      result: patient.hivResult || labObj.hiv?.result || '',
    },
    gestationalDiabetes: {
      screeningDate: patient.gestationalDiabetesDate || labObj.gestationalDiabetes?.dateScreened || labObj.gdm?.dateScreened || '',
      result: patient.gestationalDiabetesResult || labObj.gestationalDiabetes?.result || labObj.gdm?.result || '',
    },
    cbcHgbHct: {
      screeningDate: patient.cbcHgbHctDate || labObj.cbcHgbHct?.dateScreened || labObj.cbc?.dateScreened || '',
      result: patient.cbcHgbHctResult || labObj.cbcHgbHct?.result || labObj.cbc?.result || '',
    },
  };

  const labOps = Object.entries(canonicalLabMap)
    .filter(([, val]) => val.screeningDate || val.result)
    .map(([testType, val]) => ({
      updateOne: {
        filter: { patientId, testType },
        update: {
          $set: {
            patientId,
            testType,
            screeningDate: val.screeningDate || '',
            result: val.result || '',
            recordedById: defaultUserId,
          },
          $unset: { testKey: '', testName: '', dateScreened: '' },
        },
        upsert: true,
      },
    }));
  if (labOps.length) {
    await PrenatalLab.bulkWrite(labOps, { ordered: false });
  }

  // 4. Delivery & Postpartum -> deliveries & postpartum_visits
  const del = patient.delivery && typeof patient.delivery.toObject === 'function' ? patient.delivery.toObject() : patient.delivery;
  let ppCheckups = Array.isArray(patient.postpartumCheckups) ? [...patient.postpartumCheckups] : [];
  const hasDelData = del && Object.values(del).some((v) => typeof v === 'string' && v.trim() !== '');
  let deliveryDoc = null;

  if ((patient.status === 'Delivered' || hasDelData) && ppCheckups.length === 0) {
    const existingPpCount = await PostpartumVisit.countDocuments({ patientId }).catch(() => 0);
    if (existingPpCount === 0) {
      const delDateStr = del?.deliveryDateTime || del?.deliveryDate || del?.dateTerminated || '';
      ppCheckups = buildDefaultPostpartumCheckups(delDateStr);
    }
  }

  if (hasDelData) {
    const datePart = (del.deliveryDate || del.dateTerminated || '').trim();
    const timePart = (del.deliveryTime || '').trim();
    const deliveryDateTime = del.deliveryDateTime || (datePart && timePart ? `${datePart}T${timePart}` : datePart);
    let childId = del.childId || null;
    if (!childId) {
      const linkedChild = await Child.findOne({ motherId: patientId }).select('_id').lean().catch(() => null);
      if (linkedChild) childId = linkedChild._id;
    }

    deliveryDoc = await PrenatalDelivery.findOneAndUpdate(
      { patientId },
      {
        $set: {
          patientId,
          childId,
          deliveryDateTime,
          outcome: del.outcome || '',
          deliveryType: del.deliveryType || '',
          birthWeightCategory: del.birthWeightCategory || del.birthWeight || '',
          newbornSex: del.newbornSex || del.sex || '',
        },
        $unset: {
          dateTerminated: '',
          deliveryDate: '',
          deliveryTime: '',
          birthWeight: '',
          sex: '',
          postpartumCheckups: '',
        },
      },
      { upsert: true, new: true }
    ).lean();
  }

  if (ppCheckups.length) {
    for (const chk of ppCheckups) {
      const vLabel = chk.visitLabel || chk.label || '';
      const vDate = chk.visitDate || chk.date || '';
      if (!vLabel && !vDate) continue;
      await PostpartumVisit.updateOne(
        { patientId, visitLabel: vLabel || 'Postpartum Check-up' },
        {
          $set: {
            patientId,
            deliveryId: deliveryDoc ? deliveryDoc._id : null,
            visitLabel: vLabel || 'Postpartum Check-up',
            visitDate: vDate,
            recordedById: chk.recordedById || defaultUserId,
            remarks: chk.remarks || '',
          },
        },
        { upsert: true }
      );
    }
  }

  // 5. Obstetric & Risk Profile (with automatic High-Risk evaluation)
  const hrEval = evaluatePrenatalHighRisk(patient, patient.visits);
  if (hrEval.highRisk && (!patient.highRisk || hrEval.highRiskNote !== patient.highRiskNote)) {
    patient.highRisk = true;
    patient.highRiskNote = hrEval.highRiskNote;
    await PrenatalPatient.updateOne(
      { _id: patientId },
      { $set: { highRisk: true, highRiskNote: hrEval.highRiskNote } }
    ).catch(() => {});
  }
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
          gravida: patient.gravida != null ? Number(patient.gravida) : 0,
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

async function syncChildImmunizationRecords(childDoc, rawVaccines = null) {
  if (!childDoc || !childDoc._id) return;
  const childId = childDoc._id;
  const vaccinesList = Array.isArray(rawVaccines)
    ? rawVaccines
    : (Array.isArray(childDoc.vaccines) ? childDoc.vaccines : null);
  if (!Array.isArray(vaccinesList)) return;

  // Pre-load vaccines, users, and existing records ONCE in parallel (1 round-trip instead of 50+)
  const [allVaccines, allUsers, existing] = await Promise.all([
    Vaccine.find({}).select('_id code name aliases site allowedSites').lean(),
    User.find({}).select('_id name username role profession').lean(),
    ImmunizationRecord.find({ childId }).select('_id vaccineId doseNumber').lean(),
  ]);

  const vacById = new Map();
  const vacByKey = new Map();
  for (const v of allVaccines) {
    vacById.set(String(v._id), v._id);
    if (v.code) vacByKey.set(String(v.code).toLowerCase(), v._id);
    if (v.name) vacByKey.set(String(v.name).toLowerCase(), v._id);
    if (Array.isArray(v.aliases)) {
      for (const a of v.aliases) if (a) vacByKey.set(String(a).toLowerCase(), v._id);
    }
  }
  const userById = new Map(allUsers.map((u) => [String(u._id), u._id]));
  const findVacId = (raw, site) => {
    const clean = String(raw || '').trim();
    if (clean) {
      if (vacById.has(clean)) return vacById.get(clean);
      const low = clean.toLowerCase();
      if (vacByKey.has(low)) return vacByKey.get(low);
    }
    if (site) {
      const sLow = String(site).trim().toLowerCase();
      const found = allVaccines.find((v) =>
        (v.site && v.site.toLowerCase() === sLow) ||
        (Array.isArray(v.allowedSites) && v.allowedSites.some((s) => String(s).toLowerCase() === sLow))
      );
      if (found) return found._id;
    }
    return null;
  };
  const findUserId = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean) return null;
    if (userById.has(clean)) return userById.get(clean);
    const base = clean.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
    const u = allUsers.find((x) => (x.name && x.name.toLowerCase() === base) || (x.username && x.username.toLowerCase() === base));
    return u ? u._id : null;
  };

  const keepKeys = [];
  const bulkOps = [];

  for (const v of vaccinesList) {
    if (!v || (!v.vaccineId && !v.vaccineRef)) continue;
    const obj = typeof v.toObject === 'function' ? v.toObject() : { ...v };
    const subId = obj._id && mongoose.Types.ObjectId.isValid(String(obj._id)) ? obj._id : null;
    const resolvedVaccineId = findVacId(obj.vaccineRef || obj.vaccineId, obj.site)
      || await resolveVaccineRef(obj.vaccineRef || obj.vaccineId, obj.site).catch(() => null);
    if (!resolvedVaccineId) continue;

    const administeredById = obj.administeredById || obj.administeredBy || (obj.givenBy ? findUserId(obj.givenBy) : null);
    const doseNumber = Number(obj.doseNumber ?? obj.dose ?? 1);
    const status = obj.status || 'Given';
    const rawDate = obj.date || '';
    const scheduledDate = obj.scheduledDate || (status === 'Scheduled' ? rawDate : '');
    const dateGiven = obj.dateGiven || (status === 'Given' ? rawDate : '');

    keepKeys.push(`${String(resolvedVaccineId)}::${doseNumber}`);
    bulkOps.push({
      updateOne: {
        filter: { childId, vaccineId: resolvedVaccineId, doseNumber },
        update: {
          $set: {
            childId,
            patientId: null,
            vaccineId: resolvedVaccineId,
            doseNumber,
            status,
            scheduledDate,
            scheduledTime: obj.scheduledTime || '',
            venue: obj.venue || '',
            dateGiven,
            lotNumber: obj.lotNumber || '',
            site: obj.site || '',
            administeredById: administeredById || null,
            remarks: obj.remarks || '',
            legacySubId: subId,
          },
          $unset: {
            vaccineRef: '',
            administeredBy: '',
            dose: '',
            date: '',
            givenBy: '',
          },
        },
        upsert: true,
      },
    });
  }

  const toDelete = existing
    .filter((e) => !keepKeys.includes(`${String(e.vaccineId)}::${Number(e.doseNumber)}`))
    .map((e) => e._id);

  await Promise.all([
    bulkOps.length ? ImmunizationRecord.bulkWrite(bulkOps, { ordered: false }) : Promise.resolve(),
    toDelete.length ? ImmunizationRecord.deleteMany({ _id: { $in: toDelete } }) : Promise.resolve(),
  ]);
}

async function hydratePrenatalRecords(records) {
  if (!Array.isArray(records) || !records.length) return records;
  const ids = records.map((r) => r._id).filter(Boolean);
  const purokIds = records.map((r) => r.purokId).filter(Boolean);

  const [visits, supps, labs, deliveries, ppVisits, obstetrics, schedules, maternalImms, puroks, users] = await Promise.all([
    PrenatalVisit.find({ patientId: { $in: ids } }).sort({ date: 1, createdAt: 1 }).lean(),
    PrenatalSupplement.find({ patientId: { $in: ids } }).lean(),
    PrenatalLab.find({ patientId: { $in: ids } }).lean(),
    PrenatalDelivery.find({ patientId: { $in: ids } }).lean(),
    PostpartumVisit.find({ patientId: { $in: ids } }).lean(),
    PrenatalObstetric.find({ patientId: { $in: ids } }).lean(),
    PrenatalSchedule.find({ patientId: { $in: ids } }).lean(),
    ImmunizationRecord.find({ patientId: { $in: ids } }).lean(),
    purokIds.length ? Purok.find({ _id: { $in: purokIds } }).select('name barangay').lean() : [],
    User.find({}).select('username name role').lean(),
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
  const ppMap = byId(ppVisits);
  const mImmMap = byId(maternalImms);
  const dMap = new Map(deliveries.map((d) => [String(d.patientId), d]));
  const oMap = new Map(obstetrics.map((o) => [String(o.patientId), o]));
  const schMap = new Map(schedules.map((s) => [String(s.patientId), s]));
  const purokMap = new Map(puroks.map((p) => [String(p._id), p]));
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return records.map((rec) => {
    const k = String(rec._id);
    const out = { ...rec };

    // Derived virtual name
    if (!out.name && (out.firstName || out.lastName)) {
      const rawMi = (out.middleInitial || '').trim();
      const mi = rawMi && rawMi !== 'N/A' ? (rawMi.length === 1 ? ` ${rawMi}.` : ` ${rawMi}`) : '';
      out.name = `${out.firstName || ''}${mi} ${out.lastName || ''}`.trim();
    }
    out.fullName = out.name || '';

    // Derived purok & address from purokId lookup
    if (out.purokId && purokMap.has(String(out.purokId))) {
      const pObj = purokMap.get(String(out.purokId));
      if (!out.purok) out.purok = pObj.name;
      if (!out.address) out.address = `${pObj.name}, Brgy. ${pObj.barangay || 'Kibalabag'}`;
    }
    if (!out.createdBy && out.createdById && userMap.has(String(out.createdById))) {
      out.createdBy = userMap.get(String(out.createdById)).username;
    }

    const obs = oMap.get(k);
    if (obs) {
      if (!out.lmp) out.lmp = obs.lmp || '';
      if (!out.edc) out.edc = obs.edc || '';
      if (out.gravida == null) out.gravida = obs.gravida ?? 0;
      if (out.para == null) out.para = obs.para ?? 0;
      if (!out.nutritionalAssessmentBMI) out.nutritionalAssessmentBMI = obs.nutritionalAssessmentBMI || '';
      if (!out.status) out.status = obs.status || 'Active';
      if (out.highRisk === undefined) out.highRisk = Boolean(obs.highRisk);
      if (!out.highRiskNote) out.highRiskNote = obs.highRiskNote || '';
      if (!out.remarks) out.remarks = obs.remarks || '';
    }

    // Explicit defaults
    if (!out.status) out.status = 'Active';
    if (out.highRisk === undefined || out.highRisk === null) out.highRisk = false;
    if (out.archived === undefined || out.archived === null) out.archived = false;
    if (out.gravida === undefined || out.gravida === null) out.gravida = 0;
    if (out.para === undefined || out.para === null) out.para = 0;

    const sch = schMap.get(k);
    if (sch) {
      if (!out.nextVisitDate) out.nextVisitDate = sch.nextVisitDate || '';
      if (!out.targetVisitLabel) out.targetVisitLabel = sch.targetVisitLabel || '';
      if (!out.scheduledVisitNotes) out.scheduledVisitNotes = sch.scheduledVisitNotes || '';
    } else {
      if (out.nextVisitDate === undefined) out.nextVisitDate = '';
      if (out.targetVisitLabel === undefined) out.targetVisitLabel = '';
      if (out.scheduledVisitNotes === undefined) out.scheduledVisitNotes = '';
    }

    // Pre-fetch supplements & maternal immunizations for both visit-level badges and summary fields
    const sList = sMap.get(k) || [];
    const mImms = mImmMap.get(k) || [];
    const getSuppType = (x) => x.supplementType || x.category || '';
    const getSuppLabel = (x) => x.visitLabel || x.label || '';
    const getSuppDate = (x) => x.dateGiven || x.date || '';
    const getSuppQty = (x) => Number(x.quantity ?? x.tabletsGiven ?? 0);

    // Hydrate Visits with backward-compatible virtual aliases (bp, aog, weight, fundalHeight, fhr, remarks, givenBy, supplements/TT)
    if ((!out.visits || !out.visits.length) && vMap.has(k)) {
      out.visits = vMap.get(k).map((v) => {
        const aogVal = v.aogWeeks ?? v.aog ?? null;
        const weightVal = v.weightKg ?? v.weight ?? null;
        const fhVal = v.fundicHeightCm ?? v.fundalHeight ?? null;
        const fhrVal = v.fetalHeartTone ?? v.fhr ?? null;
        const findingsVal = v.findings || v.remarks || '';
        const bpStr = (v.bpSystolic != null && v.bpDiastolic != null)
          ? `${v.bpSystolic}/${v.bpDiastolic}`
          : (v.bp || '');
        const recUser = (v.recordedById || v.attendedBy) ? userMap.get(String(v.recordedById || v.attendedBy)) : null;
        const givenByStr = v.givenBy || (recUser ? recUser.name : '');

        // Match 3NF supplements & Td immunizations given on this visit (by visitId or exact date)
        const vIdStr = String(v._id);
        const matchSupp = (types) => sList.find((x) => {
          if (!types.includes(getSuppType(x))) return false;
          if (x.visitId && String(x.visitId) === vIdStr) return true;
          return v.date && getSuppDate(x) === v.date;
        });
        const vIfa = matchSupp(['ironFolicAcid', 'ironFolic']);
        const vCalc = matchSupp(['calciumCarbonate', 'calcium']);
        const vIodine = matchSupp(['iodineCapsule']);
        const vDeworm = matchSupp(['dewormingTablet']);
        const vTd = mImms.find((m) => v.date && (m.dateGiven === v.date));

        return {
          ...v,
          _id: v.legacySubId || v._id,
          aogWeeks: aogVal,
          aog: aogVal,
          bpSystolic: v.bpSystolic ?? null,
          bpDiastolic: v.bpDiastolic ?? null,
          bp: bpStr,
          weightKg: weightVal,
          weight: weightVal,
          fundicHeightCm: fhVal,
          fundalHeight: fhVal,
          fetalHeartTone: fhrVal,
          fhr: fhrVal,
          findings: findingsVal,
          remarks: findingsVal,
          recordedById: v.recordedById || v.attendedBy || null,
          givenBy: givenByStr,
          ironFolicTablets: v.ironFolicTablets || (vIfa ? getSuppQty(vIfa) : 0),
          calciumTablets: v.calciumTablets || (vCalc ? getSuppQty(vCalc) : 0),
          iodineGiven: Boolean(v.iodineGiven || vIodine),
          dewormingGiven: Boolean(v.dewormingGiven || vDeworm),
          tetanusDose: v.tetanusDose || (vTd ? (vTd.remarks || `Td${vTd.doseNumber}/TT${vTd.doseNumber}`) : ''),
        };
      });
    } else if (!out.visits) {
      out.visits = [];
    }

    // Hydrate Supplements
    if (!out.ironFolicAcid || !out.ironFolicAcid.length) {
      out.ironFolicAcid = sList
        .filter((x) => ['ironFolicAcid', 'ironFolic'].includes(getSuppType(x)))
        .map((x) => ({ visitLabel: getSuppLabel(x), date: getSuppDate(x), tabletsGiven: getSuppQty(x) }));
    }
    if (!out.calciumCarbonate || !out.calciumCarbonate.length) {
      out.calciumCarbonate = sList
        .filter((x) => ['calciumCarbonate', 'calcium'].includes(getSuppType(x)))
        .map((x) => ({ visitLabel: getSuppLabel(x), date: getSuppDate(x), tabletsGiven: getSuppQty(x) }));
    }
    if (!out.postpartumIronFolicAcid || !out.postpartumIronFolicAcid.length) {
      out.postpartumIronFolicAcid = sList
        .filter((x) => ['postpartumIronFolicAcid', 'postpartumIron'].includes(getSuppType(x)))
        .map((x) => ({ monthLabel: getSuppLabel(x), date: getSuppDate(x), tabletsGiven: getSuppQty(x) }));
    }
    const iodineRow = sList.find((x) => getSuppType(x) === 'iodineCapsule');
    if (!out.iodineCapsuleDate) out.iodineCapsuleDate = iodineRow ? getSuppDate(iodineRow) : '';
    const dewormRow = sList.find((x) => getSuppType(x) === 'dewormingTablet');
    if (!out.dewormingTabletDate) out.dewormingTabletDate = dewormRow ? getSuppDate(dewormRow) : '';
    const vitARow = sList.find((x) => getSuppType(x) === 'vitaminA');
    if (!out.vitaminADate) out.vitaminADate = vitARow ? getSuppDate(vitARow) : '';
    const givenIronRow = sList.find((x) => getSuppType(x) === 'givenIron');
    if (!out.givenIron) out.givenIron = givenIronRow ? (getSuppLabel(givenIronRow) || String(getSuppQty(givenIronRow))) : '';

    // Hydrate Maternal Immunizations (Td/TT) and auto-derive fimStatus
    if ((!out.immunizations || !out.immunizations.length) && mImms.length) {
      out.immunizations = mImms.map((m) => ({
        doseLabel: m.remarks || `Td${m.doseNumber}/TT${m.doseNumber}`,
        dateGiven: m.dateGiven || m.scheduledDate || '',
      }));
    } else if (!out.immunizations) {
      out.immunizations = [];
    }
    if (out.immunizations.length > 0) {
      out.fimStatus = computeFimStatusFromImmunizations(out.immunizations, out.fimStatus);
    }

    // Hydrate Labs (both flat fields and labScreenings object)
    const lList = lMap.get(k) || [];
    const findLab = (keys) => lList.find((x) => keys.includes(x.testType || x.testKey));
    const syp = findLab(['syphilis']);
    const hepB = findLab(['hepatitisB', 'hepB']);
    const hiv = findLab(['hiv']);
    const gdm = findLab(['gestationalDiabetes', 'gdm']);
    const cbc = findLab(['cbcHgbHct', 'cbc']);

    if (!out.syphilisScreeningDate) out.syphilisScreeningDate = syp ? (syp.screeningDate || syp.dateScreened || '') : '';
    if (!out.syphilisResult) out.syphilisResult = syp ? (syp.result || '') : '';
    if (!out.hepatitisBScreeningDate) out.hepatitisBScreeningDate = hepB ? (hepB.screeningDate || hepB.dateScreened || '') : '';
    if (!out.hepatitisBResult) out.hepatitisBResult = hepB ? (hepB.result || '') : '';
    if (!out.hivScreeningDate) out.hivScreeningDate = hiv ? (hiv.screeningDate || hiv.dateScreened || '') : '';
    if (!out.hivResult) out.hivResult = hiv ? (hiv.result || '') : '';
    if (!out.gestationalDiabetesDate) out.gestationalDiabetesDate = gdm ? (gdm.screeningDate || gdm.dateScreened || '') : '';
    if (!out.gestationalDiabetesResult) out.gestationalDiabetesResult = gdm ? (gdm.result || '') : '';
    if (!out.cbcHgbHctDate) out.cbcHgbHctDate = cbc ? (cbc.screeningDate || cbc.dateScreened || '') : '';
    if (!out.cbcHgbHctResult) out.cbcHgbHctResult = cbc ? (cbc.result || '') : '';

    // Hydrate Delivery & Postpartum Visits
    const del = dMap.get(k);
    if (del && !out.delivery) {
      const dtStr = del.deliveryDateTime || del.deliveryDate || del.dateTerminated || '';
      const dtParts = String(dtStr).split(/[T\s]/);
      const dDate = dtParts[0] || del.deliveryDate || del.dateTerminated || '';
      const dTime = (dtParts[1] ? dtParts[1].slice(0, 5) : '') || del.deliveryTime || '';
      out.delivery = {
        deliveryDateTime: dtStr,
        dateTerminated: dDate,
        deliveryDate: dDate,
        deliveryTime: dTime,
        outcome: del.outcome || '',
        deliveryType: del.deliveryType || '',
        birthWeightCategory: del.birthWeightCategory || del.birthWeight || '',
        birthWeight: del.birthWeightCategory || del.birthWeight || '',
        newbornSex: del.newbornSex || del.sex || '',
        sex: del.newbornSex || del.sex || '',
        childId: del.childId || null,
      };
    } else if (out.delivery === undefined) {
      out.delivery = null;
    }

    const ppList = ppMap.get(k) || [];
    if ((!out.postpartumCheckups || !out.postpartumCheckups.length) && ppList.length) {
      out.postpartumCheckups = ppList.map((p) => ({
        label: p.visitLabel || p.label || '',
        date: p.visitDate || p.date || '',
      }));
    } else if ((!out.postpartumCheckups || !out.postpartumCheckups.length) && del && Array.isArray(del.postpartumCheckups)) {
      out.postpartumCheckups = del.postpartumCheckups;
    } else if ((!out.postpartumCheckups || !out.postpartumCheckups.length) && out.status === 'Delivered') {
      out.postpartumCheckups = buildDefaultPostpartumCheckups(out.delivery?.deliveryDate || out.delivery?.dateTerminated);
    } else if (!out.postpartumCheckups) {
      out.postpartumCheckups = [];
    }

    // Automatic high-risk evaluation across patient attributes & visits
    const hrEval = evaluatePrenatalHighRisk(out, out.visits);
    if (hrEval.highRisk) {
      out.highRisk = true;
      out.highRiskNote = hrEval.highRiskNote;
    }

    return out;
  });
}

async function hydrateChildRecords(records) {
  if (!Array.isArray(records) || !records.length) return records;
  const ids = records.map((r) => r._id).filter(Boolean);
  const purokIds = records.map((r) => r.purokId).filter(Boolean);

  const [imms, vaccinesMaster, puroks, users] = await Promise.all([
    ImmunizationRecord.find({ childId: { $in: ids } }).lean(),
    Vaccine.find({}).select('_id code name site allowedSites').lean(),
    purokIds.length ? Purok.find({ _id: { $in: purokIds } }).select('name barangay').lean() : [],
    User.find({}).select('username name role').lean(),
  ]);

  const vacById = new Map(vaccinesMaster.map((v) => [String(v._id), v]));
  const iMap = new Map();
  imms.forEach((item) => {
    const k = String(item.childId);
    if (!iMap.has(k)) iMap.set(k, []);
    iMap.get(k).push(item);
  });
  const purokMap = new Map(puroks.map((p) => [String(p._id), p]));
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return records.map((rec) => {
    const k = String(rec._id);
    const out = { ...rec };

    // Derived virtual name
    if (!out.name && (out.firstName || out.lastName)) {
      out.name = [out.firstName, out.middleName, out.lastName, out.suffix].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    }
    out.fullName = out.name || '';

    // Derived purok & address from purokId lookup
    if (out.purokId && purokMap.has(String(out.purokId))) {
      const pObj = purokMap.get(String(out.purokId));
      if (!out.purok) out.purok = pObj.name;
      if (!out.address) out.address = `${pObj.name}, Brgy. ${pObj.barangay || 'Kibalabag'}`;
    }
    if (!out.createdBy && out.createdById && userMap.has(String(out.createdById))) {
      out.createdBy = userMap.get(String(out.createdById)).username;
    }

    // Derived motherName from populated motherId
    if (!out.motherName && out.motherId && typeof out.motherId === 'object') {
      if (out.motherId.name) {
        out.motherName = out.motherId.name;
      } else if (out.motherId.firstName || out.motherId.lastName) {
        const rawMi = (out.motherId.middleInitial || '').trim();
        const mi = rawMi && rawMi !== 'N/A' ? (rawMi.length === 1 ? ` ${rawMi}.` : ` ${rawMi}`) : '';
        out.motherName = `${out.motherId.firstName || ''}${mi} ${out.motherId.lastName || ''}`.trim();
      }
    }

    // Hydrate vaccines[] from 3NF immunization_records
    if ((!out.vaccines || !out.vaccines.length) && iMap.has(k)) {
      out.vaccines = iMap.get(k).map((v) => {
        const masterVac = vacById.get(String(v.vaccineId)) || (v.vaccineRef ? vacById.get(String(v.vaccineRef)) : null);
        const adminId = v.administeredById || v.administeredBy || out.createdById || null;
        const adminUser = adminId ? userMap.get(String(adminId)) : null;
        const givenByStr = v.givenBy || (adminUser ? `${adminUser.name} (${adminUser.role})` : '');
        const doseNum = v.doseNumber ?? v.dose ?? 1;
        const rawStatus = v.status || 'Given';
        const effectiveDate = rawStatus === 'Scheduled'
          ? (v.scheduledDate || v.dateGiven || v.date || '')
          : (v.dateGiven || v.scheduledDate || v.date || '');
        const statusStr = computeEffectiveImmStatus(rawStatus, v.scheduledDate || effectiveDate, v.dateGiven || effectiveDate);
        const canonicalVacId = masterVac ? masterVac._id : v.vaccineId;

        return {
          _id: v.legacySubId || v._id,
          vaccineId: masterVac ? masterVac.code : String(canonicalVacId),
          vaccineObjectId: canonicalVacId,
          doseNumber: doseNum,
          dose: doseNum,
          status: statusStr,
          scheduledDate: v.scheduledDate || (rawStatus === 'Scheduled' ? effectiveDate : ''),
          dateGiven: v.dateGiven || (rawStatus === 'Given' ? effectiveDate : ''),
          date: effectiveDate,
          scheduledTime: v.scheduledTime || '',
          venue: v.venue || '',
          lotNumber: v.lotNumber || '',
          site: v.site || (masterVac ? masterVac.site : ''),
          administeredById: adminId,
          givenBy: givenByStr,
          remarks: v.remarks || '',
        };
      });
    } else if (!out.vaccines) {
      out.vaccines = [];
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
    PostpartumVisit.deleteMany({ patientId }),
    PrenatalObstetric.deleteMany({ patientId }),
    PrenatalSchedule.deleteMany({ patientId }),
    ImmunizationRecord.deleteMany({ patientId }),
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
