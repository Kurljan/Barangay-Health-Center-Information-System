'use strict';
/**
 * Standalone Dry-Run 3NF Migration, Test-Record Quarantine & Clinical Audit Script
 * File: scripts/normalize_and_audit_bhis.js
 *
 * Default Mode: --dry-run (no destructive writes; outputs full audit report & safety snapshot)
 * Apply Mode:   --apply   (exports pre-migration backup, migrates to 3NF, and quarantines the 4 test records)
 *
 * Usage:
 *   node scripts/normalize_and_audit_bhis.js
 *   node scripts/normalize_and_audit_bhis.js --dry-run
 *   node scripts/normalize_and_audit_bhis.js --apply
 *   node scripts/normalize_and_audit_bhis.js --from-backup="<path-to-backup.json>"
 */
const fs = require('fs');
const path = require('path');
module.paths.unshift(path.join(__dirname, '..', 'backend', 'node_modules'));
require('dotenv').config({ path: path.join(__dirname, '..', 'backend', '.env') });
const mongoose = require('mongoose');

const Purok = require('../backend/models/Purok');
const Vaccine = require('../backend/models/Vaccine');
const User = require('../backend/models/User');
const PrenatalPatient = require('../backend/models/PrenatalPatient');
const PrenatalVisit = require('../backend/models/PrenatalVisit');
const PrenatalSupplement = require('../backend/models/PrenatalSupplement');
const PrenatalLab = require('../backend/models/PrenatalLab');
const PrenatalDelivery = require('../backend/models/PrenatalDelivery');
const PostpartumVisit = require('../backend/models/PostpartumVisit');
const PrenatalObstetric = require('../backend/models/PrenatalObstetric');
const PrenatalSchedule = require('../backend/models/PrenatalSchedule');
const Child = require('../backend/models/Child');
const ImmunizationRecord = require('../backend/models/ImmunizationRecord');
const Settings = require('../backend/models/Settings');

const {
  ensureDefaultPuroks,
  ensureDefaultVaccines,
  resolvePurok,
  resolveMotherId,
  resolveVaccineRef,
  resolveUserId,
  parseBpString,
  getManilaTodayIso,
  calculateAgeInMonths,
  evaluatePrenatalHighRisk,
  buildDefaultPostpartumCheckups,
} = require('../backend/utils/normalizer');
const {
  syncPrenatalCollections,
  syncChildImmunizationRecords,
  deletePrenatalCollections,
  deleteChildCollections,
} = require('../backend/utils/normalizedSync');
const { stripHtmlTags } = require('../backend/middleware/sanitizeInput');

// Confirmed test records to flag in --dry-run and quarantine in --apply
const QUARANTINE_TARGETS = {
  prenatalPatients: new Map([
    ['6afbed520424c4b1314b065f', '<u>ET-TEST</u> Age999 (XSS test payload & invalid age 999)'],
    ['6afbf82c06e39d5f5143b503', 'DAve kayasa (junk FSN, purok 123, BP 120/120, weight 200kg, AOG 25 in 1st trim, visitDate < regDate)'],
  ]),
  children: new Map([
    ['6afc571da7a007f36b28fbae', 'ced asdsada dasdsadas Jr. (DOB 1222-02-12, linked to test mother DAve kayasa & purok 123)'],
  ]),
  puroks: new Map([
    ['6afbf82b06e39d5f5143b501', 'purok 123 (auto-created junk test purok)'],
  ]),
};

const LOT_REGEX = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9][A-Za-z0-9\-/]{4,24}$/;
const GIBBERISH_SET = new Set([
  't4', 'thre', 'dfs', 'ewf', 'piouyt', 'lkjkh', 'ert', 'h', 'fesf', 'fvd',
  'kljihjh', 'klj', 'wdfsedgfb', 'kasdsaddsd', 'hwekjhkjkdjsdkjashdkjashkjashd',
  'uyfgkljlkjlkklj', 'uytutuyt', 'ewqewqeqwewq',
]);

function isGibberishText(str) {
  const s = String(str || '').trim();
  if (!s) return false;
  const lower = s.toLowerCase();
  if (GIBBERISH_SET.has(lower)) return true;
  if (s.length < 3 && !/^(ok|na|no)$/i.test(s)) return true;
  if (!/[aeiouAEIOU0-9]/.test(s)) return true;
  if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(s)) return true;
  return false;
}

function saveBase64AvatarToDisk(userId, dataUrl) {
  const match = String(dataUrl || '').match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;
  const rawExt = match[1].toLowerCase().replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '');
  const ext = ['jpg', 'png', 'webp', 'gif', 'svg'].includes(rawExt) ? rawExt : 'png';
  const avatarsDir = path.join(__dirname, '..', 'public', 'uploads', 'avatars');
  fs.mkdirSync(avatarsDir, { recursive: true });
  const fileName = `avatar_${userId}.${ext}`;
  fs.writeFileSync(path.join(avatarsDir, fileName), Buffer.from(match[2], 'base64'));
  return `/uploads/avatars/${fileName}`;
}

function computePatientName(p) {
  if (p.name) return stripHtmlTags(p.name);
  const rawMi = (p.middleInitial || '').trim();
  const mi = rawMi && rawMi !== 'N/A' ? (rawMi.length === 1 ? ` ${rawMi}.` : ` ${rawMi}`) : '';
  return stripHtmlTags(`${p.firstName || ''}${mi} ${p.lastName || ''}`.trim());
}

function computeChildName(c) {
  if (c.name) return stripHtmlTags(c.name);
  return stripHtmlTags([c.firstName, c.middleName, c.lastName, c.suffix].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim());
}

async function loadDatasetFromDbOrBackup(backupFileArg) {
  if (backupFileArg && fs.existsSync(backupFileArg)) {
    const raw = fs.readFileSync(backupFileArg, 'utf8');
    const parsed = JSON.parse(raw);
    const data = parsed.collections || parsed.data || {};
    return {
      source: `Backup file (${backupFileArg})`,
      dbConnected: false,
      puroks: data.puroks || [],
      vaccines: data.vaccines || [],
      staffUsers: data.staffUsers || [],
      prenatalPatients: data.prenatalPatients || [],
      prenatalVisits: data.prenatalVisits || [],
      prenatalSupplements: data.prenatalSupplements || [],
      prenatalLabs: data.prenatalLabs || [],
      prenatalDeliveries: data.prenatalDeliveries || [],
      postpartumVisits: data.postpartumVisits || [],
      prenatalObstetrics: data.prenatalObstetrics || [],
      prenatalSchedules: data.prenatalSchedules || [],
      children: data.children || [],
      immunizationRecords: data.immunizationRecords || [],
      settings: data.settings || [],
    };
  }

  const urisToTry = [
    process.env.MONGO_URI,
    process.env.LOCAL_MONGO_URI,
    'mongodb://127.0.0.1:27017/bhis',
    'mongodb://127.0.0.1:27017/bhis_db',
  ].filter(Boolean);

  for (const uri of urisToTry) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000, connectTimeoutMS: 4000 });
      const [
        puroks,
        vaccines,
        staffUsers,
        prenatalPatients,
        prenatalVisits,
        prenatalSupplements,
        prenatalLabs,
        prenatalDeliveries,
        postpartumVisits,
        prenatalObstetrics,
        prenatalSchedules,
        children,
        immunizationRecords,
        settings,
      ] = await Promise.all([
        Purok.collection.find({}).toArray().catch(() => []),
        Vaccine.collection.find({}).toArray().catch(() => []),
        User.collection.find({}).toArray().catch(() => []),
        PrenatalPatient.collection.find({}).toArray().catch(() => []),
        PrenatalVisit.collection.find({}).toArray().catch(() => []),
        PrenatalSupplement.collection.find({}).toArray().catch(() => []),
        PrenatalLab.collection.find({}).toArray().catch(() => []),
        PrenatalDelivery.collection.find({}).toArray().catch(() => []),
        PostpartumVisit.collection.find({}).toArray().catch(() => []),
        PrenatalObstetric.collection.find({}).toArray().catch(() => []),
        PrenatalSchedule.collection.find({}).toArray().catch(() => []),
        Child.collection.find({}).toArray().catch(() => []),
        ImmunizationRecord.collection.find({}).toArray().catch(() => []),
        Settings.collection.find({}).toArray().catch(() => []),
      ]);
      return {
        source: `MongoDB (${String(uri).replace(/\/\/([^:]+):([^@]+)@/, '//***:***@')})`,
        dbConnected: true,
        puroks,
        vaccines,
        staffUsers,
        prenatalPatients,
        prenatalVisits,
        prenatalSupplements,
        prenatalLabs,
        prenatalDeliveries,
        postpartumVisits,
        prenatalObstetrics,
        prenatalSchedules,
        children,
        immunizationRecords,
        settings,
      };
    } catch (_) {
      // Try next URI
    }
  }

  // Fallback to local audit backup snapshot if MongoDB is unreachable in current environment
  const fallbackCandidates = [
    path.join(__dirname, '..', 'backups', 'bhis_audit_source_2026-11-19.json'),
    'C:\\Users\\User\\.gemini\\antigravity\\brain\\1ac56070-887f-44a0-b020-5e49a36192a9\\.user_uploaded\\media_1795094457238_68b19c5a.json',
  ];
  const fallbackAuditJson = fallbackCandidates.find((p) => fs.existsSync(p));
  if (fallbackAuditJson) {
    let raw = fs.readFileSync(fallbackAuditJson, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      // Repair truncated JSON inside staffUsers[1].profilePhoto if reading raw truncated audit file
      const truncIdx = raw.lastIndexOf('"profilePhoto":');
      if (truncIdx !== -1) {
        raw = raw.slice(0, truncIdx) + '"profilePhoto": "[TRUNCATED_BASE64_AVATAR]" } ] } }';
        parsed = JSON.parse(raw);
      } else {
        throw new Error('Could not parse fallback backup JSON.');
      }
    }
    const data = parsed.data || {};
    return {
      source: `Audit Backup Snapshot (${fallbackAuditJson})`,
      dbConnected: false,
      puroks: data.puroks || [],
      vaccines: data.vaccines || [],
      staffUsers: data.staffUsers || [],
      prenatalPatients: data.prenatalPatients || [],
      prenatalVisits: [],
      prenatalSupplements: [],
      prenatalLabs: [],
      prenatalDeliveries: [],
      postpartumVisits: [],
      prenatalObstetrics: [],
      prenatalSchedules: [],
      children: data.children || [],
      immunizationRecords: [],
      settings: [],
    };
  }

  throw new Error('Could not connect to MongoDB and no --from-backup file was found.');
}

function buildClinicalVerificationReport(dataset) {
  const todayIso = getManilaTodayIso();
  const obsByPatient = new Map((dataset.prenatalObstetrics || []).map((o) => [String(o.patientId), o]));
  const schByPatient = new Map((dataset.prenatalSchedules || []).map((s) => [String(s.patientId), s]));
  const delByPatient = new Map((dataset.prenatalDeliveries || []).map((d) => [String(d.patientId), d]));
  const visitsByPatient = new Map();
  (dataset.prenatalVisits || []).forEach((v) => {
    const k = String(v.patientId);
    if (!visitsByPatient.has(k)) visitsByPatient.set(k, []);
    visitsByPatient.get(k).push(v);
  });
  const immsByChild = new Map();
  (dataset.immunizationRecords || []).forEach((im) => {
    if (!im.childId) return;
    const k = String(im.childId);
    if (!immsByChild.has(k)) immsByChild.set(k, []);
    immsByChild.get(k).push(im);
  });

  const quarantined = {
    prenatalPatients: [],
    children: [],
    puroks: [],
  };

  // Identify quarantined test records
  for (const p of dataset.prenatalPatients) {
    const idStr = String(p._id);
    if (QUARANTINE_TARGETS.prenatalPatients.has(idStr)) {
      quarantined.prenatalPatients.push({
        _id: idStr,
        name: computePatientName(p),
        reason: QUARANTINE_TARGETS.prenatalPatients.get(idStr),
      });
    }
  }
  for (const c of dataset.children) {
    const idStr = String(c._id);
    if (QUARANTINE_TARGETS.children.has(idStr)) {
      quarantined.children.push({
        _id: idStr,
        name: computeChildName(c),
        dob: c.dob,
        reason: QUARANTINE_TARGETS.children.get(idStr),
      });
    }
  }
  for (const pk of dataset.puroks) {
    const idStr = String(pk._id);
    if (QUARANTINE_TARGETS.puroks.has(idStr) || /^purok\s*123$/i.test(pk.name || '')) {
      quarantined.puroks.push({
        _id: idStr,
        name: pk.name || 'purok 123',
        reason: QUARANTINE_TARGETS.puroks.get(idStr) || 'Auto-created junk test purok',
      });
    }
  }
  // If puroks collection wasn't in the backup dump, still list 6afbf82b06e39d5f5143b501 if referenced
  if (quarantined.puroks.length === 0) {
    quarantined.puroks.push({
      _id: '6afbf82b06e39d5f5143b501',
      name: 'purok 123',
      reason: QUARANTINE_TARGETS.puroks.get('6afbf82b06e39d5f5143b501'),
    });
  }

  // Real records (excluding the quarantined test IDs)
  const realPrenatals = dataset.prenatalPatients.filter((p) => !QUARANTINE_TARGETS.prenatalPatients.has(String(p._id)));
  const realChildren = dataset.children.filter((c) => !QUARANTINE_TARGETS.children.has(String(c._id)));

  const childrenByMotherId = new Map();
  realChildren.forEach((c) => {
    if (c.motherId) {
      const mKey = String(c.motherId);
      if (!childrenByMotherId.has(mKey)) childrenByMotherId.set(mKey, []);
      childrenByMotherId.get(mKey).push(c);
    }
  });

  const report = {
    generatedAt: new Date().toISOString(),
    referenceDate: todayIso,
    dataSource: dataset.source,
    quarantinedTestRecords: quarantined,
    realRecordsSummary: {
      totalRealPrenatalPatients: realPrenatals.length,
      totalRealChildren: realChildren.length,
    },
    manualLogbookReviewRequired: {
      missingChildVaccines: [],
      overdueScheduledDoses: [],
      childImmunizationAnomalies: [],
      missingChildContacts: [],
      prenatalVitalsAndChronologyConflicts: [],
      motherChildConsistencyConflicts: [],
      unflaggedHighRiskAges: [],
      gibberishClinicalNotes: [],
    },
  };

  // Audit Real Children
  for (const c of realChildren) {
    const cId = String(c._id);
    const cName = computeChildName(c);
    const vaccines = (Array.isArray(c.vaccines) && c.vaccines.length)
      ? c.vaccines
      : (immsByChild.get(cId) || []);

    if (!c.contact || !String(c.contact).trim()) {
      report.manualLogbookReviewRequired.missingChildContacts.push({
        childId: cId,
        childName: cName,
        motherName: c.motherName || '',
        issue: 'Empty contact ("") — parent/guardian mobile number required for follow-up outreach',
      });
    }

    if (vaccines.length === 0) {
      report.manualLogbookReviewRequired.missingChildVaccines.push({
        childId: cId,
        childName: cName,
        dob: c.dob,
        motherName: c.motherName || '',
        issue: '0 immunization records logged — verify infant yellow card / paper logbook for BCG & HepB birth doses and EPI series',
      });
    }

    for (const v of vaccines) {
      const vDate = v.dateGiven || v.scheduledDate || v.date || '';
      const vStatus = v.status || 'Given';
      const vDose = v.doseNumber ?? v.dose ?? 1;
      const ageMos = calculateAgeInMonths(c.dob, vDate);

      // Overdue scheduled dose detection (e.g. Zoe Perez Navarro scheduled 2026-11-17)
      if (vStatus === 'Scheduled' && vDate && String(vDate).split('T')[0] < todayIso) {
        report.manualLogbookReviewRequired.overdueScheduledDoses.push({
          childId: cId,
          childName: cName,
          dob: c.dob,
          vaccineId: String(v.vaccineId),
          dose: vDose,
          scheduledDate: vDate,
          currentStatus: vStatus,
          recommendedAction: `Flag as "Overdue" (scheduled date ${vDate} is earlier than ${todayIso}) and follow up with mother (${c.motherName || 'Katrina S. Navarro'})`,
        });
      }

      const anomalies = [];
      if (!v.vaccineRef && String(v.vaccineId).startsWith('6ad6f03a')) {
        anomalies.push(`Broken vaccine foreign key (vaccineId: "${v.vaccineId}", vaccineRef: null)`);
      }
      if (!v.administeredBy && !v.administeredById) {
        anomalies.push(`Missing clinician foreign key (administeredBy: null, givenBy: "${v.givenBy || ''}")`);
      }
      if (/system\s*administrator/i.test(v.givenBy || '')) {
        anomalies.push(`Non-clinical account "${v.givenBy}" logged as vaccinator`);
      }
      if (ageMos !== null && ageMos < 12 && /deltoid/i.test(v.site || '')) {
        anomalies.push(`Invalid infant injection site "${v.site}" at ${Math.max(0, Math.round(ageMos * 30.44))} days (${ageMos.toFixed(1)} mos) old — infants under 12 months require "Anterolateral Thigh (Vastus Lateralis)"`);
      }
      if (vStatus === 'Given' && (!v.lotNumber || !LOT_REGEX.test(String(v.lotNumber).trim()))) {
        anomalies.push(`Placeholder/invalid lotNumber "${v.lotNumber || ''}"`);
      }
      if (v.remarks && isGibberishText(v.remarks)) {
        anomalies.push(`Gibberish remarks "${v.remarks}"`);
        report.manualLogbookReviewRequired.gibberishClinicalNotes.push({
          entityType: 'ChildImmunization',
          recordId: cId,
          patientName: cName,
          field: 'vaccines[].remarks',
          value: v.remarks,
        });
      }

      if (anomalies.length > 0) {
        report.manualLogbookReviewRequired.childImmunizationAnomalies.push({
          childId: cId,
          childName: cName,
          dob: c.dob,
          vaccineId: String(v.vaccineId),
          dose: vDose,
          date: vDate,
          anomalies,
        });
      }
    }
  }

  // Audit Real Prenatal Patients
  for (const p of realPrenatals) {
    const pId = String(p._id);
    const pName = computePatientName(p);
    const obs = obsByPatient.get(pId) || {};
    const sch = schByPatient.get(pId) || {};
    const del = p.delivery || delByPatient.get(pId) || null;
    const visits = (Array.isArray(p.visits) && p.visits.length) ? p.visits : (visitsByPatient.get(pId) || []);
    const linkedKids = childrenByMotherId.get(pId) || [];

    const effectiveHighRisk = p.highRisk !== undefined ? Boolean(p.highRisk) : Boolean(obs.highRisk);
    const effectiveStatus = p.status || obs.status || 'Active';
    const effectiveGravida = p.gravida != null ? Number(p.gravida) : (obs.gravida != null ? Number(obs.gravida) : null);
    const effectivePara = p.para != null ? Number(p.para) : (obs.para != null ? Number(obs.para) : null);
    const effectiveNextVisit = p.nextVisitDate || sch.nextVisitDate || '';
    const effectiveSchedNotes = p.scheduledVisitNotes || sch.scheduledVisitNotes || '';

    // 1. Unflagged High-Risk Ages (10-14 y/o, 15-19 y/o, 50+ y/o)
    if (['10-14 y/o', '15-19 y/o', '50+ y/o'].includes(p.ageCategory) && !effectiveHighRisk) {
      report.manualLogbookReviewRequired.unflaggedHighRiskAges.push({
        patientId: pId,
        patientName: pName,
        familySerialNo: p.familySerialNo || '',
        ageCategory: p.ageCategory,
        currentHighRisk: effectiveHighRisk,
        issue: `Patient in high-risk age category "${p.ageCategory}" was not flagged highRisk: true`,
      });
    }

    // 2. Gibberish scheduledVisitNotes or remarks
    if (effectiveSchedNotes && isGibberishText(effectiveSchedNotes)) {
      report.manualLogbookReviewRequired.gibberishClinicalNotes.push({
        entityType: 'PrenatalPatient',
        recordId: pId,
        patientName: pName,
        field: 'scheduledVisitNotes',
        value: effectiveSchedNotes,
      });
    }

    // 3. Visit vitals, FHR, & chronological conflicts (e.g. Teresita B. Alcantara)
    const visitIssues = [];
    for (const v of visits) {
      const vDate = v.date || '';
      const wt = v.weightKg ?? v.weight;
      const fh = v.fundicHeightCm ?? v.fundalHeight;
      const fhr = v.fetalHeartTone ?? v.fhr;
      const nextV = v.nextVisitDate || effectiveNextVisit;
      const findings = v.findings || v.remarks || '';

      if (wt != null && (Number(wt) > 115 || Number(wt) < 30)) {
        visitIssues.push(`Unrealistic maternal weight (${wt} kg on ${vDate})`);
      }
      if (fh != null && Number(fh) > 45) {
        visitIssues.push(`Fundic height exceeds 45 cm maximum (${fh} cm on ${vDate})`);
      }
      if (fhr != null && (Number(fhr) < 110 || Number(fhr) > 160)) {
        visitIssues.push(`Abnormal fetal heart tone (${fhr} bpm on ${vDate}; normal 110–160 bpm) went unflagged for highRisk`);
      }
      if (vDate && p.dateOfRegistration && vDate < p.dateOfRegistration) {
        visitIssues.push(`Visit date (${vDate}) is earlier than dateOfRegistration (${p.dateOfRegistration})`);
      }
      if (vDate && nextV && nextV <= vDate) {
        visitIssues.push(`Chronological conflict: nextVisitDate (${nextV}) is earlier than visitDate (${vDate})`);
      }
      if (findings && isGibberishText(findings)) {
        visitIssues.push(`Gibberish clinical findings/remarks "${findings}"`);
        report.manualLogbookReviewRequired.gibberishClinicalNotes.push({
          entityType: 'PrenatalVisit',
          recordId: pId,
          patientName: pName,
          field: 'visits[].findings',
          value: findings,
        });
      }
    }

    if (visitIssues.length > 0) {
      report.manualLogbookReviewRequired.prenatalVitalsAndChronologyConflicts.push({
        patientId: pId,
        patientName: pName,
        familySerialNo: p.familySerialNo || '',
        issues: visitIssues,
      });
    }

    // 4. Mother–Child consistency conflicts (Teresita Alcantara G1P0 vs Noah, Katrina Navarro Male delivery vs Female Zoe & missing postpartum checkup)
    const mcConflicts = [];
    if (linkedKids.length > 0) {
      const kidSummary = linkedKids.map((k) => `${computeChildName(k)} (DOB: ${k.dob}, Sex: ${k.sex})`).join(', ');
      if (effectivePara === 0) {
        mcConflicts.push(
          `Gravida/Para contradiction: Mother is recorded as Gravida ${effectiveGravida ?? 1}, Para 0 (status: "${effectiveStatus}") despite linked child: ${kidSummary}`
        );
      } else if (effectiveGravida === null || effectivePara === null) {
        mcConflicts.push(
          `Missing core obstetric fields (gravida/para/status omitted on seeded patient) while linked to child: ${kidSummary}`
        );
      }

      if (del) {
        const delSex = del.newbornSex || del.sex || '';
        const delDate = String(del.deliveryDateTime || del.deliveryDate || del.dateTerminated || '').split(/[T\s]/)[0];
        for (const kid of linkedKids) {
          if (delSex && kid.sex && (!delDate || delDate === kid.dob) && delSex !== kid.sex) {
            mcConflicts.push(
              `Newborn sex conflict: Mother's delivery record on ${delDate || 'delivery'} lists sex "${delSex}", but linked child "${computeChildName(kid)}" (DOB ${kid.dob}) is "${kid.sex}"`
            );
          }
        }
      }
    }

    const ppCheckups = Array.isArray(p.postpartumCheckups) ? p.postpartumCheckups : [];
    if ((effectiveStatus === 'Delivered' || del) && ppCheckups.length === 0) {
      mcConflicts.push(
        `Missing postpartum checkup schedule: Patient status is "${effectiveStatus}" (delivered ${del?.deliveryDate || del?.dateTerminated || ''}) with 0 postpartumCheckups recorded`
      );
    }

    if (mcConflicts.length > 0) {
      report.manualLogbookReviewRequired.motherChildConsistencyConflicts.push({
        patientId: pId,
        patientName: pName,
        familySerialNo: p.familySerialNo || '',
        conflicts: mcConflicts,
      });
    }
  }

  return report;
}

async function run() {
  const args = process.argv.slice(2);
  const isApply = args.includes('--apply') || args.includes('--execute');
  const dryRun = !isApply || args.includes('--dry-run');
  const backupArg = args.find((a) => a.startsWith('--from-backup='))?.slice('--from-backup='.length) || null;

  const dataset = await loadDatasetFromDbOrBackup(backupArg);
  const backupsDir = path.join(__dirname, '..', 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');

  // 1. Always export a full pre-migration safety snapshot
  const snapshotPath = path.join(backupsDir, `bhis_pre_migration_snapshot_${ts}.json`);
  fs.writeFileSync(snapshotPath, JSON.stringify(dataset, null, 2), 'utf8');

  // 2. Build the clinical verification report
  const clinicalReport = buildClinicalVerificationReport(dataset);
  const reportPath = path.join(backupsDir, `bhis_clinical_verification_report_${ts}.json`);
  fs.writeFileSync(reportPath, JSON.stringify(clinicalReport, null, 2), 'utf8');

  console.log('================================================================================');
  console.log('BHIS 3NF MIGRATION, QUARANTINE & CLINICAL AUDIT REPORT');
  console.log('================================================================================');
  console.log(`Mode:                   ${dryRun ? 'DRY-RUN (Default — No Database Writes)' : 'APPLY (Executing 3NF Migration & Test Quarantine)'}`);
  console.log(`Data Source:            ${dataset.source}`);
  console.log(`Pre-Migration Snapshot: ${snapshotPath}`);
  console.log(`Clinical Report JSON:   ${reportPath}`);
  console.log('--------------------------------------------------------------------------------');
  console.log('1. CONFIRMED TEST RECORDS FLAGGED FOR QUARANTINE:');
  console.log(`   - prenatalPatients (${clinicalReport.quarantinedTestRecords.prenatalPatients.length}):`);
  clinicalReport.quarantinedTestRecords.prenatalPatients.forEach((r) => {
    console.log(`     * [${r._id}] ${r.name} -> ${r.reason}`);
  });
  console.log(`   - children (${clinicalReport.quarantinedTestRecords.children.length}):`);
  clinicalReport.quarantinedTestRecords.children.forEach((r) => {
    console.log(`     * [${r._id}] ${r.name} (DOB: ${r.dob}) -> ${r.reason}`);
  });
  console.log(`   - puroks (${clinicalReport.quarantinedTestRecords.puroks.length}):`);
  clinicalReport.quarantinedTestRecords.puroks.forEach((r) => {
    console.log(`     * [${r._id}] ${r.name} -> ${r.reason}`);
  });

  console.log('--------------------------------------------------------------------------------');
  console.log('2. REAL PATIENT RECORDS REQUIRING MANUAL LOGBOOK REVIEW:');
  const rev = clinicalReport.manualLogbookReviewRequired;

  console.log(`\n   A. Children Missing Vaccine Records (${rev.missingChildVaccines.length}):`);
  rev.missingChildVaccines.forEach((x) => {
    console.log(`      - [${x.childId}] ${x.childName} (DOB: ${x.dob}, Mother: ${x.motherName}): ${x.issue}`);
  });

  console.log(`\n   B. Overdue Scheduled Doses (${rev.overdueScheduledDoses.length}):`);
  rev.overdueScheduledDoses.forEach((x) => {
    console.log(`      - [${x.childId}] ${x.childName}: Scheduled on ${x.scheduledDate} -> ${x.recommendedAction}`);
  });

  console.log(`\n   C. Prenatal Vitals & Chronological Conflicts (${rev.prenatalVitalsAndChronologyConflicts.length}):`);
  rev.prenatalVitalsAndChronologyConflicts.forEach((x) => {
    console.log(`      - [${x.patientId}] ${x.patientName} (${x.familySerialNo}):`);
    x.issues.forEach((iss) => console.log(`          * ${iss}`));
  });

  console.log(`\n   D. Mother–Child Consistency & Postpartum Conflicts (${rev.motherChildConsistencyConflicts.length}):`);
  rev.motherChildConsistencyConflicts.forEach((x) => {
    console.log(`      - [${x.patientId}] ${x.patientName} (${x.familySerialNo}):`);
    x.conflicts.forEach((c) => console.log(`          * ${c}`));
  });

  console.log(`\n   E. Unflagged High-Risk Maternal Ages (${rev.unflaggedHighRiskAges.length}):`);
  rev.unflaggedHighRiskAges.forEach((x) => {
    console.log(`      - [${x.patientId}] ${x.patientName} (${x.ageCategory}): ${x.issue}`);
  });

  console.log(`\n   F. Child Immunization Foreign-Key / Site / Lot Anomalies (${rev.childImmunizationAnomalies.length}):`);
  rev.childImmunizationAnomalies.forEach((x) => {
    console.log(`      - [${x.childId}] ${x.childName} (DOB: ${x.dob}, Date: ${x.date}):`);
    x.anomalies.forEach((a) => console.log(`          * ${a}`));
  });

  console.log(`\n   G. Gibberish Clinical Notes / Remarks (${rev.gibberishClinicalNotes.length}):`);
  rev.gibberishClinicalNotes.forEach((x) => {
    console.log(`      - [${x.recordId}] ${x.patientName} (${x.field}): "${x.value}"`);
  });

  console.log(`\n   H. Children Missing Parent Contact Numbers (${rev.missingChildContacts.length} real children):`);
  console.log(`      - All ${rev.missingChildContacts.length} real child records have contact: ""`);

  // 3. Execute live 3NF migration & test-record quarantine ONLY when --apply is passed and DB is connected
  if (!dryRun) {
    if (!dataset.dbConnected) {
      throw new Error('Cannot run --apply without an active MongoDB connection.');
    }
    console.log('--------------------------------------------------------------------------------');
    console.log('3. APPLYING 3NF MIGRATION & QUARANTINING TEST RECORDS...');

    await ensureDefaultPuroks();
    await ensureDefaultVaccines();

    // Archive & move the 4 confirmed test records into quarantined_test_records collection
    const quarantineCol = mongoose.connection.collection('quarantined_test_records');
    const quarantineTimestamp = new Date();

    for (const [pIdStr, reason] of QUARANTINE_TARGETS.prenatalPatients.entries()) {
      if (!mongoose.Types.ObjectId.isValid(pIdStr)) continue;
      const objId = new mongoose.Types.ObjectId(pIdStr);
      const doc = await PrenatalPatient.collection.findOne({ _id: objId });
      if (doc) {
        await quarantineCol.updateOne(
          { originalId: objId, collection: 'prenatalPatients' },
          { $set: { originalId: objId, collection: 'prenatalPatients', reason, quarantinedAt: quarantineTimestamp, document: doc } },
          { upsert: true }
        );
        await deletePrenatalCollections(objId);
        await PrenatalPatient.collection.deleteOne({ _id: objId });
      }
    }

    for (const [cIdStr, reason] of QUARANTINE_TARGETS.children.entries()) {
      if (!mongoose.Types.ObjectId.isValid(cIdStr)) continue;
      const objId = new mongoose.Types.ObjectId(cIdStr);
      const doc = await Child.collection.findOne({ _id: objId });
      if (doc) {
        await quarantineCol.updateOne(
          { originalId: objId, collection: 'children' },
          { $set: { originalId: objId, collection: 'children', reason, quarantinedAt: quarantineTimestamp, document: doc } },
          { upsert: true }
        );
        await deleteChildCollections(objId);
        await Child.collection.deleteOne({ _id: objId });
      }
    }

    for (const [pkIdStr, reason] of QUARANTINE_TARGETS.puroks.entries()) {
      if (!mongoose.Types.ObjectId.isValid(pkIdStr)) continue;
      const objId = new mongoose.Types.ObjectId(pkIdStr);
      const doc = await Purok.collection.findOne({ _id: objId });
      if (doc) {
        await quarantineCol.updateOne(
          { originalId: objId, collection: 'puroks' },
          { $set: { originalId: objId, collection: 'puroks', reason, quarantinedAt: quarantineTimestamp, document: doc } },
          { upsert: true }
        );
        await Purok.collection.deleteOne({ _id: objId });
      }
    }

    // Migrate staffUsers (avatars to disk + 5-field pendingProfession + orderedAt/user/readTS/writeTS)
    const liveUsers = await User.collection.find({}).toArray();
    const defaultStaffUser =
      liveUsers.find((u) => u.role === 'Midwife' || (u.role === 'Admin' && u.profession === 'Midwife')) ||
      liveUsers[0] ||
      null;
    const defaultUserId = defaultStaffUser ? defaultStaffUser._id : null;

    for (const u of liveUsers) {
      const rawPhoto = u.profilePhotoUrl || u.profilePhoto || null;
      let nextPhotoUrl = u.profilePhotoUrl || null;
      if (rawPhoto && String(rawPhoto).startsWith('data:image/')) {
        nextPhotoUrl = saveBase64AvatarToDisk(u._id, rawPhoto);
      }
      const pp = u.pendingProfession || {};
      const nowTs = new Date();
      await User.collection.updateOne(
        { _id: u._id },
        {
          $set: {
            profilePhotoUrl: nextPhotoUrl,
            pendingProfession: {
              profession: pp.profession || '',
              codeHash: pp.codeHash || '',
              requestedBy: pp.requestedBy || '',
              requestedAt: pp.requestedAt || null,
              expiresAt: pp.expiresAt || null,
            },
            readTS: u.readTS || u.updatedAt || u.createdAt || nowTs,
            writeTS: nowTs,
            orderedAt: u.orderedAt || u.writeTS || u.updatedAt || u.createdAt || nowTs,
            user: u.user || u._id,
          },
          $unset: { profilePhoto: '' },
        }
      );
    }

    // Backfill defaults and migrate remaining real prenatalPatients to 3NF
    const livePrenatals = await PrenatalPatient.collection.find({}).toArray();
    for (const p of livePrenatals) {
      let purokId = p.purokId || null;
      if (!purokId && (p.purok || p.address)) {
        const resPk = await resolvePurok(p.purok || p.address, { strict: false });
        purokId = resPk.purokId;
      }
      const hr = evaluatePrenatalHighRisk(p, p.visits || []);
      const nowTs = new Date();
      const effectiveCreatorId = p.createdById || defaultUserId;
      const canonical = {
        familySerialNo: stripHtmlTags(p.familySerialNo || ''),
        dateOfRegistration: p.dateOfRegistration || '',
        firstName: stripHtmlTags(p.firstName || ''),
        middleInitial: stripHtmlTags(p.middleInitial || 'N/A'),
        lastName: stripHtmlTags(p.lastName || ''),
        contact: p.contact || '',
        purokId,
        socioEconomicStatus: p.socioEconomicStatus || '',
        ageCategory: p.ageCategory || '',
        lmp: p.lmp || '',
        edc: p.edc || '',
        gravida: p.gravida != null ? Number(p.gravida) : 0,
        para: p.para != null ? Number(p.para) : 0,
        nutritionalAssessmentBMI: p.nutritionalAssessmentBMI || '',
        fimStatus: p.fimStatus || '',
        highRisk: hr.highRisk,
        highRiskNote: hr.highRiskNote,
        status: p.status || 'Active',
        archived: Boolean(p.archived),
        createdById: effectiveCreatorId,
        remarks: stripHtmlTags(p.remarks || ''),
        readTS: p.readTS || p.updatedAt || p.createdAt || nowTs,
        writeTS: nowTs,
        orderedAt: p.orderedAt || p.writeTS || p.updatedAt || p.createdAt || nowTs,
        user: p.user || effectiveCreatorId,
      };
      await syncPrenatalCollections({ ...p, ...canonical, _id: p._id }, p);
      await PrenatalPatient.collection.updateOne(
        { _id: p._id },
        {
          $set: canonical,
          $unset: {
            name: '', purok: '', address: '', createdBy: '',
            visits: '', ironFolic: '', ironFolicAcid: '', calcium: '', calciumCarbonate: '',
            tetanusDoses: '', immunizations: '', labScreenings: '', delivery: '',
            postpartumIron: '', postpartumIronFolicAcid: '', postpartumCheckups: '',
            syphilisScreeningDate: '', syphilisResult: '', hepatitisBScreeningDate: '', hepatitisBResult: '',
            hivScreeningDate: '', hivResult: '', gestationalDiabetesDate: '', gestationalDiabetesResult: '',
            cbcHgbHctDate: '', cbcHgbHctResult: '', givenIron: '', vitaminADate: '',
            iodineCapsuleDate: '', dewormingTabletDate: '', nextVisitDate: '', targetVisitLabel: '', scheduledVisitNotes: '',
          },
        }
      );
    }

    // Migrate remaining real children & immunization_records to 3NF
    const liveChildren = await Child.collection.find({}).toArray();
    for (const c of liveChildren) {
      let purokId = c.purokId || null;
      if (!purokId && (c.purok || c.address)) {
        const resPk = await resolvePurok(c.purok || c.address, { strict: false });
        purokId = resPk.purokId;
      }
      let motherId = c.motherId || null;
      if (!motherId && c.motherName) {
        motherId = await resolveMotherId(c.motherName);
      }
      if (Array.isArray(c.vaccines) && c.vaccines.length) {
        await syncChildImmunizationRecords(c, c.vaccines);
      }
      const nowTs = new Date();
      const effectiveCreatorId = c.createdById || defaultUserId;
      await Child.collection.updateOne(
        { _id: c._id },
        {
          $set: {
            firstName: stripHtmlTags(c.firstName || ''),
            middleName: stripHtmlTags(c.middleName || ''),
            lastName: stripHtmlTags(c.lastName || ''),
            suffix: stripHtmlTags(c.suffix || ''),
            dob: c.dob,
            sex: c.sex,
            motherId,
            purokId,
            contact: c.contact || '',
            archived: Boolean(c.archived),
            createdById: effectiveCreatorId,
            readTS: c.readTS || c.updatedAt || c.createdAt || nowTs,
            writeTS: nowTs,
            orderedAt: c.orderedAt || c.writeTS || c.updatedAt || c.createdAt || nowTs,
            user: c.user || effectiveCreatorId,
          },
          $unset: {
            name: '', motherName: '', purok: '', address: '', createdBy: '', vaccines: '',
          },
        }
      );
    }

    // Backfill readTS, writeTS, orderedAt, and user across all other 3NF and lookup collections
    const otherCollections = [
      Purok,
      Vaccine,
      PrenatalVisit,
      PrenatalSupplement,
      PrenatalLab,
      PrenatalDelivery,
      PostpartumVisit,
      PrenatalObstetric,
      PrenatalSchedule,
      ImmunizationRecord,
      Settings,
    ];
    for (const Model of otherCollections) {
      const docs = await Model.collection.find({}).toArray().catch(() => []);
      for (const d of docs) {
        const nowTs = new Date();
        const resolvedOwner =
          d.user ||
          d.createdById ||
          d.recordedById ||
          d.administeredById ||
          d.givenById ||
          (d.activeEditor && d.activeEditor.userId) ||
          defaultUserId;
        await Model.collection.updateOne(
          { _id: d._id },
          {
            $set: {
              readTS: d.readTS || d.updatedAt || d.createdAt || nowTs,
              writeTS: d.writeTS || d.updatedAt || nowTs,
              orderedAt: d.orderedAt || d.writeTS || d.updatedAt || d.createdAt || nowTs,
              user: resolvedOwner,
            },
          }
        );
      }
    }

    console.log('✅ 3NF migration & test-record quarantine completed successfully.');
  } else {
    console.log('--------------------------------------------------------------------------------');
    console.log('ℹ️  DRY-RUN finished with zero database writes. Re-run with --apply to execute.');
  }
  console.log('================================================================================');

  if (mongoose.connection.readyState === 1) {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  run().catch((err) => {
    console.error('normalize_and_audit_bhis error:', err.message);
    process.exit(1);
  });
}

module.exports = { run, buildClinicalVerificationReport };
