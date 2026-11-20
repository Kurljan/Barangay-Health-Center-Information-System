'use strict';
/**
 * Standalone, Idempotent 3NF Schema Migration Script with Automatic Pre-Migration Backup.
 * --dry-run is ENABLED BY DEFAULT for safety. Pass --apply (or --execute) to write changes.
 *
 * Usage:
 *   node scripts/migrate3NF.js                  # Dry-run mode (default, zero writes)
 *   node scripts/migrate3NF.js --dry-run        # Dry-run mode
 *   node scripts/migrate3NF.js --apply          # Creates backup in backups/ and executes 3NF migration
 *   node backend/scripts/normalizeLocalData.js --apply
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const Purok = require('../models/Purok');
const Vaccine = require('../models/Vaccine');
const User = require('../models/User');
const PrenatalPatient = require('../models/PrenatalPatient');
const PrenatalVisit = require('../models/PrenatalVisit');
const PrenatalSupplement = require('../models/PrenatalSupplement');
const PrenatalLab = require('../models/PrenatalLab');
const PrenatalDelivery = require('../models/PrenatalDelivery');
const PostpartumVisit = require('../models/PostpartumVisit');
const PrenatalObstetric = require('../models/PrenatalObstetric');
const PrenatalSchedule = require('../models/PrenatalSchedule');
const Child = require('../models/Child');
const ImmunizationRecord = require('../models/ImmunizationRecord');
const Settings = require('../models/Settings');

const {
  ensureDefaultPuroks,
  ensureDefaultVaccines,
  resolvePurok,
  resolveMotherId,
  resolveVaccineRef,
  resolveUserId,
  parseBpString,
  evaluatePrenatalHighRisk,
} = require('../utils/normalizer');
const { stripHtmlTags } = require('../middleware/sanitizeInput');
const {
  syncPrenatalCollections,
  syncChildImmunizationRecords,
} = require('../utils/normalizedSync');

const args = process.argv.slice(2);
const isApply = args.includes('--apply') || args.includes('--execute') || args.includes('--live');
const dryRun = !isApply || args.includes('--dry-run');
const uriArg = args.find((a) => a.startsWith('--uri='));
const targetUri = uriArg
  ? uriArg.slice('--uri='.length)
  : (process.env.MONGO_URI || process.env.LOCAL_MONGO_URI || 'mongodb://127.0.0.1:27017/bhis');

async function createPreMigrationBackup() {
  const backupsDir = path.join(__dirname, '..', '..', 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupsDir, `pre_migration_3nf_${ts}.json`);

  const [
    puroks,
    vaccines,
    users,
    prenatals,
    visits,
    supplements,
    labs,
    deliveries,
    ppVisits,
    obstetrics,
    schedules,
    children,
    immunizations,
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

  const snapshot = {
    backupType: 'PRE_MIGRATION_3NF_SNAPSHOT',
    timestamp: new Date().toISOString(),
    counts: {
      puroks: puroks.length,
      vaccines: vaccines.length,
      staffUsers: users.length,
      prenatalPatients: prenatals.length,
      prenatalVisits: visits.length,
      prenatalSupplements: supplements.length,
      prenatalLabs: labs.length,
      prenatalDeliveries: deliveries.length,
      postpartumVisits: ppVisits.length,
      children: children.length,
      immunizationRecords: immunizations.length,
    },
    collections: {
      puroks,
      vaccines,
      staffUsers: users,
      prenatalPatients: prenatals,
      prenatalVisits: visits,
      prenatalSupplements: supplements,
      prenatalLabs: labs,
      prenatalDeliveries: deliveries,
      postpartumVisits: ppVisits,
      prenatalObstetrics: obstetrics,
      prenatalSchedules: schedules,
      children,
      immunizationRecords: immunizations,
      settings,
    },
  };

  fs.writeFileSync(backupPath, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(`✅ Automatic pre-migration backup saved to: ${backupPath}`);
  return backupPath;
}

function saveBase64AvatarFile(userId, dataUrl) {
  const match = String(dataUrl || '').match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;
  const rawExt = match[1].toLowerCase().replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '');
  const ext = ['jpg', 'png', 'webp', 'gif', 'svg'].includes(rawExt) ? rawExt : 'png';
  const buf = Buffer.from(match[2], 'base64');
  const avatarsDir = path.join(__dirname, '..', '..', 'public', 'uploads', 'avatars');
  fs.mkdirSync(avatarsDir, { recursive: true });
  const fileName = `avatar_${userId}.${ext}`;
  fs.writeFileSync(path.join(avatarsDir, fileName), buf);
  return `/uploads/avatars/${fileName}`;
}

async function run() {
  console.log(`Connecting to: ${String(targetUri).replace(/\/\/([^:]+):([^@]+)@/, '//***:***@')}`);
  console.log(`Mode: ${dryRun ? 'DRY RUN (default — no database writes; pass --apply to execute)' : 'LIVE 3NF MIGRATION (--apply)'}`);

  await mongoose.connect(targetUri, {
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
  });

  if (!dryRun) {
    await createPreMigrationBackup();
    await ensureDefaultPuroks();
    await ensureDefaultVaccines();
  }

  // 1. Migrate staff_users (profilePhoto Base64 -> profilePhotoUrl file path, 5-field pendingProfession)
  const rawUsers = await User.collection.find({}).toArray();
  let usersMigrated = 0;
  const defaultStaffUser =
    rawUsers.find((u) => u.role === 'Midwife' || (u.role === 'Admin' && u.profession === 'Midwife')) ||
    rawUsers[0] ||
    null;
  const defaultUserId = defaultStaffUser ? defaultStaffUser._id : null;

  for (const u of rawUsers) {
    const rawPhoto = u.profilePhotoUrl || u.profilePhoto || null;
    let nextPhotoUrl = u.profilePhotoUrl || null;
    let photoConverted = false;

    if (rawPhoto && String(rawPhoto).startsWith('data:image/')) {
      photoConverted = true;
      if (!dryRun) {
        nextPhotoUrl = saveBase64AvatarFile(u._id, rawPhoto);
      } else {
        nextPhotoUrl = `/uploads/avatars/avatar_${u._id}.png`;
      }
    } else if (rawPhoto && !u.profilePhotoUrl) {
      nextPhotoUrl = rawPhoto;
      photoConverted = true;
    }

    const pp = u.pendingProfession || {};
    const hasAll5 =
      Object.prototype.hasOwnProperty.call(pp, 'profession') &&
      Object.prototype.hasOwnProperty.call(pp, 'codeHash') &&
      Object.prototype.hasOwnProperty.call(pp, 'requestedBy') &&
      Object.prototype.hasOwnProperty.call(pp, 'requestedAt') &&
      Object.prototype.hasOwnProperty.call(pp, 'expiresAt');

    const normalizedPP = {
      profession: pp.profession || '',
      codeHash: pp.codeHash || '',
      requestedBy: pp.requestedBy || '',
      requestedAt: pp.requestedAt || null,
      expiresAt: pp.expiresAt || null,
    };

    if (photoConverted || u.profilePhoto !== undefined || !hasAll5 || !u.orderedAt || !u.user) {
      usersMigrated++;
      if (!dryRun) {
        const nowTs = new Date();
        await User.collection.updateOne(
          { _id: u._id },
          {
            $set: {
              profilePhotoUrl: nextPhotoUrl,
              pendingProfession: normalizedPP,
              readTS: u.readTS || u.updatedAt || u.createdAt || nowTs,
              writeTS: nowTs,
              orderedAt: u.orderedAt || u.writeTS || u.updatedAt || u.createdAt || nowTs,
              user: u.user || u._id,
            },
            $unset: { profilePhoto: '' },
          }
        );
      }
    }
  }

  // 2. Migrate prenatal_patients & child 3NF tables
  const rawPrenatals = await PrenatalPatient.collection.find({}).toArray();
  const rawObsList = await PrenatalObstetric.collection.find({}).toArray().catch(() => []);
  const obsByPatient = new Map(rawObsList.map((o) => [String(o.patientId), o]));
  let prenatalMigrated = 0;

  for (const p of rawPrenatals) {
    const obs = obsByPatient.get(String(p._id)) || {};
    let purokId = p.purokId || null;
    if (!purokId && (p.purok || p.address)) {
      if (!dryRun) {
        const resolved = await resolvePurok(p.purok || p.address);
        purokId = resolved.purokId;
      }
    }

    let createdById = p.createdById || null;
    if (!createdById && p.createdBy && !dryRun) {
      createdById = await resolveUserId(p.createdBy).catch(() => null);
    }

    const cleanFirstName = stripHtmlTags(p.firstName || '');
    const cleanMiddleInitial = stripHtmlTags(p.middleInitial || 'N/A');
    const cleanLastName = stripHtmlTags(p.lastName || '');
    const basePatient = {
      familySerialNo: stripHtmlTags(p.familySerialNo || ''),
      dateOfRegistration: p.dateOfRegistration || '',
      firstName: cleanFirstName,
      middleInitial: cleanMiddleInitial,
      lastName: cleanLastName,
      contact: p.contact || '',
      purokId: purokId || null,
      socioEconomicStatus: p.socioEconomicStatus || '',
      ageCategory: p.ageCategory || '',
      lmp: p.lmp !== undefined ? p.lmp : (obs.lmp || ''),
      edc: p.edc !== undefined ? p.edc : (obs.edc || ''),
      gravida: p.gravida != null ? Number(p.gravida) : (obs.gravida != null ? Number(obs.gravida) : 0),
      para: p.para != null ? Number(p.para) : (obs.para != null ? Number(obs.para) : 0),
      nutritionalAssessmentBMI: p.nutritionalAssessmentBMI !== undefined ? p.nutritionalAssessmentBMI : (obs.nutritionalAssessmentBMI || ''),
      fimStatus: p.fimStatus || '',
      highRisk: p.highRisk !== undefined ? Boolean(p.highRisk) : Boolean(obs.highRisk),
      highRiskNote: stripHtmlTags(p.highRiskNote !== undefined ? p.highRiskNote : (obs.highRiskNote || '')),
      status: p.status || obs.status || 'Active',
      archived: Boolean(p.archived),
      createdById: createdById || null,
      remarks: stripHtmlTags(p.remarks !== undefined ? p.remarks : (obs.remarks || '')),
    };
    const hrEval = evaluatePrenatalHighRisk(basePatient, p.visits || []);
    const nowTs = new Date();
    const effectiveCreatorId = createdById || defaultUserId;
    const canonicalPatientFields = {
      ...basePatient,
      createdById: effectiveCreatorId,
      highRisk: hrEval.highRisk,
      highRiskNote: hrEval.highRiskNote,
      readTS: p.readTS || p.updatedAt || p.createdAt || nowTs,
      writeTS: p.updatedAt || p.writeTS || nowTs,
      orderedAt: p.orderedAt || p.writeTS || p.updatedAt || p.createdAt || nowTs,
      user: p.user || effectiveCreatorId,
    };

    prenatalMigrated++;
    if (!dryRun) {
      await syncPrenatalCollections({ ...p, ...canonicalPatientFields, _id: p._id }, p);
      await PrenatalPatient.collection.updateOne(
        { _id: p._id },
        {
          $set: canonicalPatientFields,
          $unset: {
            name: '',
            purok: '',
            address: '',
            createdBy: '',
            visits: '',
            ironFolic: '',
            ironFolicAcid: '',
            calcium: '',
            calciumCarbonate: '',
            tetanusDoses: '',
            immunizations: '',
            labScreenings: '',
            delivery: '',
            postpartumIron: '',
            postpartumIronFolicAcid: '',
            postpartumCheckups: '',
            syphilisScreeningDate: '',
            syphilisResult: '',
            hepatitisBScreeningDate: '',
            hepatitisBResult: '',
            hivScreeningDate: '',
            hivResult: '',
            gestationalDiabetesDate: '',
            gestationalDiabetesResult: '',
            cbcHgbHctDate: '',
            cbcHgbHctResult: '',
            givenIron: '',
            vitaminADate: '',
            iodineCapsuleDate: '',
            dewormingTabletDate: '',
            nextVisitDate: '',
            targetVisitLabel: '',
            scheduledVisitNotes: '',
          },
        }
      );
    }
  }

  // 2b. Normalize any existing standalone PrenatalVisit documents
  const rawVisits = await PrenatalVisit.collection.find({}).toArray().catch(() => []);
  let visitsNormalized = 0;
  for (const v of rawVisits) {
    const { bpSystolic, bpDiastolic } = parseBpString(v.bp, v.bpSystolic, v.bpDiastolic);
    const recordedById = v.recordedById || v.attendedBy || (!dryRun && v.givenBy ? await resolveUserId(v.givenBy).catch(() => null) : null);
    visitsNormalized++;
    if (!dryRun) {
      await PrenatalVisit.collection.updateOne(
        { _id: v._id },
        {
          $set: {
            aogWeeks: v.aogWeeks ?? v.aog ?? null,
            bpSystolic,
            bpDiastolic,
            weightKg: v.weightKg ?? v.weight ?? null,
            fundicHeightCm: v.fundicHeightCm ?? v.fundalHeight ?? null,
            fetalHeartTone: v.fetalHeartTone ?? v.fhr ?? null,
            findings: v.findings || v.remarks || '',
            recordedById: recordedById || null,
          },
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
        }
      );
    }
  }

  // 3. Migrate children & immunization_records
  const rawChildren = await Child.collection.find({}).toArray();
  let childrenMigrated = 0;
  for (const c of rawChildren) {
    let purokId = c.purokId || null;
    if (!purokId && (c.purok || c.address) && !dryRun) {
      const resolved = await resolvePurok(c.purok || c.address);
      purokId = resolved.purokId;
    }
    let motherId = c.motherId || null;
    if (!motherId && c.motherName && !dryRun) {
      motherId = await resolveMotherId(c.motherName);
    }
    let createdById = c.createdById || null;
    if (!createdById && c.createdBy && !dryRun) {
      createdById = await resolveUserId(c.createdBy).catch(() => null);
    }

    childrenMigrated++;
    if (!dryRun) {
      if (Array.isArray(c.vaccines) && c.vaccines.length) {
        await syncChildImmunizationRecords(c, c.vaccines);
      }
      const nowTs = new Date();
      const effectiveCreatorId = createdById || defaultUserId;
      await Child.collection.updateOne(
        { _id: c._id },
        {
          $set: {
            firstName: c.firstName || '',
            middleName: c.middleName || '',
            lastName: c.lastName || '',
            suffix: c.suffix || '',
            dob: c.dob,
            sex: c.sex,
            motherId: motherId || null,
            purokId: purokId || null,
            contact: c.contact || '',
            archived: Boolean(c.archived),
            createdById: effectiveCreatorId,
            readTS: c.readTS || c.updatedAt || c.createdAt || nowTs,
            writeTS: c.writeTS || c.updatedAt || nowTs,
            orderedAt: c.orderedAt || c.writeTS || c.updatedAt || c.createdAt || nowTs,
            user: c.user || effectiveCreatorId,
          },
          $unset: {
            name: '',
            motherName: '',
            purok: '',
            address: '',
            createdBy: '',
            vaccines: '',
          },
        }
      );
    }
  }

  // 3b. Normalize any existing standalone ImmunizationRecord documents
  const rawImms = await ImmunizationRecord.collection.find({}).toArray().catch(() => []);
  let immsNormalized = 0;
  for (const im of rawImms) {
    immsNormalized++;
    if (!dryRun) {
      const resolvedVacId = await resolveVaccineRef(im.vaccineRef || im.vaccineId, im.site).catch(() => null);
      const adminId = im.administeredById || im.administeredBy || (im.givenBy ? await resolveUserId(im.givenBy).catch(() => null) : null);
      const doseNumber = Number(im.doseNumber ?? im.dose ?? 1);
      const status = im.status || 'Given';
      const rawDate = im.date || '';
      const scheduledDate = im.scheduledDate || (status === 'Scheduled' ? rawDate : '');
      const dateGiven = im.dateGiven || (status === 'Given' ? rawDate : '');

      await ImmunizationRecord.collection.updateOne(
        { _id: im._id },
        {
          $set: {
            childId: im.childId || null,
            patientId: im.patientId || null,
            vaccineId: resolvedVacId || im.vaccineId,
            doseNumber,
            status,
            scheduledDate,
            scheduledTime: im.scheduledTime || '',
            venue: im.venue || '',
            dateGiven,
            lotNumber: im.lotNumber || '',
            site: im.site || '',
            administeredById: adminId || null,
            remarks: im.remarks || '',
          },
          $unset: {
            vaccineRef: '',
            administeredBy: '',
            dose: '',
            date: '',
            givenBy: '',
          },
        }
      );
    }
  }

  console.log('--- 3NF Normalization Summary ---');
  console.log(`Staff users scanned:         ${rawUsers.length}, needing normalization: ${usersMigrated}`);
  console.log(`Prenatal patients scanned:   ${rawPrenatals.length}, normalized: ${prenatalMigrated}`);
  console.log(`Prenatal visits scanned:     ${rawVisits.length}, normalized: ${visitsNormalized}`);
  console.log(`Children scanned:            ${rawChildren.length}, normalized: ${childrenMigrated}`);
  console.log(`Immunization rows scanned:   ${rawImms.length}, normalized: ${immsNormalized}`);
  if (dryRun) {
    console.log('ℹ️  Dry-run complete (no changes written). Re-run with --apply to backup and migrate.');
  } else {
    console.log('✅ 3NF migration applied successfully.');
  }

  await mongoose.disconnect();
}

if (require.main === module) {
  run().catch((err) => {
    console.error('Migration error:', err.message);
    process.exit(1);
  });
}

module.exports = { run };
