'use strict';
/**
 * Standalone, Idempotent Mongoose Seeder Script (scripts/seedDatabase.js).
 * Routes all seed insertions strictly through Mongoose models so schema defaults,
 * virtuals, high-risk evaluation, and timestampConcurrencyPlugin (readTS/writeTS)
 * execute properly, and ensures createdById always references a valid existing staff user.
 *
 * --dry-run is ENABLED BY DEFAULT. Pass --apply (or --execute) to write to the database.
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
const Child = require('../backend/models/Child');
const {
  ensureDefaultPuroks,
  ensureDefaultVaccines,
  resolvePurok,
  evaluatePrenatalHighRisk,
} = require('../backend/utils/normalizer');
const {
  syncPrenatalCollections,
  syncChildImmunizationRecords,
} = require('../backend/utils/normalizedSync');

const args = process.argv.slice(2);
const isApply = args.includes('--apply') || args.includes('--execute') || args.includes('--live');
const dryRun = !isApply || args.includes('--dry-run');
const uriArg = args.find((a) => a.startsWith('--uri='));
const targetUri = uriArg
  ? uriArg.slice('--uri='.length)
  : (process.env.MONGO_URI || process.env.LOCAL_MONGO_URI || 'mongodb://127.0.0.1:27017/bhis');

const SEED_PRENATAL_PATIENTS = [
  {
    familySerialNo: 'FSN-2026-101',
    dateOfRegistration: '2026-06-25',
    firstName: 'Clarissa',
    middleInitial: 'M',
    lastName: 'Villanueva',
    contact: '09171234101',
    purok: 'Purok 1',
    socioEconomicStatus: 'NHTS',
    ageCategory: '20-49 y/o',
    lmp: '2026-04-10',
    edc: '2027-01-15',
    gravida: 2,
    para: 1,
    status: 'Active',
  },
  {
    familySerialNo: 'FSN-2026-102',
    dateOfRegistration: '2026-05-26',
    firstName: 'Marisol',
    middleInitial: 'D',
    lastName: 'Caballero',
    contact: '09171234102',
    purok: 'Purok 2',
    socioEconomicStatus: 'NHTS',
    ageCategory: '15-19 y/o',
    lmp: '2026-03-15',
    edc: '2026-12-20',
    gravida: 2,
    para: 1,
    status: 'Active',
  },
];

async function createPreSeedBackup() {
  const backupsDir = path.join(__dirname, '..', 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupsDir, `pre_seed_backup_${ts}.json`);

  const [puroks, vaccines, users, prenatals, children] = await Promise.all([
    Purok.find({}).lean().catch(() => []),
    Vaccine.find({}).lean().catch(() => []),
    User.find({}).select('-passwordHash -pendingProfession.codeHash').lean().catch(() => []),
    PrenatalPatient.find({}).lean().catch(() => []),
    Child.find({}).lean().catch(() => []),
  ]);

  fs.writeFileSync(
    backupPath,
    JSON.stringify({ timestamp: new Date().toISOString(), puroks, vaccines, users, prenatals, children }, null, 2),
    'utf8'
  );
  console.log(`✅ Pre-seed backup written to: ${backupPath}`);
}

async function resolveDefaultClinicalCreator() {
  let creator = await User.findOne({
    status: 'Active',
    $or: [
      { role: 'Midwife' },
      { role: 'Admin', profession: 'Midwife' },
      { role: 'BHW' },
    ],
  }).select('_id username name role profession').lean();

  if (!creator) {
    creator = await User.findOne({ status: 'Active' }).select('_id username name role profession').lean();
  }
  return creator;
}

async function runSeed() {
  console.log(`Connecting to: ${String(targetUri).replace(/\/\/([^:]+):([^@]+)@/, '//***:***@')}`);
  console.log(`Mode: ${dryRun ? 'DRY RUN (default — pass --apply to execute)' : 'LIVE MONGOOSE SEED (--apply)'}`);

  await mongoose.connect(targetUri, {
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
  });

  if (!dryRun) {
    await createPreSeedBackup();
    await ensureDefaultPuroks();
    await ensureDefaultVaccines();
    // Ensure main admin account (username: 'admin') is assigned Admin + Midwife profession if unset
    await User.findOneAndUpdate(
      { username: 'admin', role: 'Admin' },
      { $set: { profession: 'Midwife' } },
      { new: true }
    );
  }

  const creator = await resolveDefaultClinicalCreator();
  if (!creator && !dryRun) {
    throw new Error('No active staff user found to assign as createdById. Create a clinical staff user first.');
  }

  let seededCount = 0;
  for (const item of SEED_PRENATAL_PATIENTS) {
    const existing = await PrenatalPatient.findOne({
      firstName: item.firstName,
      lastName: item.lastName,
    });

    const hr = evaluatePrenatalHighRisk(item, []);
    if (!dryRun) {
      const { purokId } = await resolvePurok(item.purok, { strict: true });
      if (existing) {
        existing.purokId = existing.purokId || purokId;
        existing.createdById = existing.createdById || creator._id;
        existing.contact = existing.contact || item.contact;
        if (!existing.lmp) existing.lmp = item.lmp;
        if (!existing.edc) existing.edc = item.edc;
        if (!existing.gravida) existing.gravida = item.gravida;
        if (existing.para == null) existing.para = item.para;
        if (hr.highRisk) {
          existing.highRisk = true;
          existing.highRiskNote = hr.highRiskNote;
        }
        await existing.save(); // Routes through Mongoose model hooks & defaults
        await syncPrenatalCollections(existing);
      } else {
        const doc = new PrenatalPatient({
          ...item,
          purokId,
          createdById: creator._id,
          highRisk: hr.highRisk,
          highRiskNote: hr.highRiskNote,
        });
        await doc.save(); // Routes through Mongoose model hooks & defaults
        await syncPrenatalCollections(doc);
      }
    }
    seededCount++;
  }

  console.log(`Seed records processed through Mongoose models: ${seededCount}`);
  await mongoose.disconnect();
}

if (require.main === module) {
  runSeed().catch((err) => {
    console.error('Seeder error:', err.message);
    process.exit(1);
  });
}

module.exports = { runSeed };
