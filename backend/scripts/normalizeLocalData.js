'use strict';
/**
 * Non-destructive data normalization script (local MongoDB by default).
 * Usage:
 *   node backend/scripts/normalizeLocalData.js --dry-run
 *   node backend/scripts/normalizeLocalData.js
 *   node backend/scripts/normalizeLocalData.js --uri="mongodb://127.0.0.1:27017/bhis_db"
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const PrenatalPatient = require('../models/PrenatalPatient');
const Child = require('../models/Child');
const {
  ensureDefaultPuroks,
  resolvePurok,
  resolveMotherId,
  resolveUserId,
  normalizeChildVaccines,
} = require('../utils/normalizer');
const {
  syncPrenatalCollections,
  syncChildImmunizationRecords,
} = require('../utils/normalizedSync');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const useEnv = args.includes('--use-env');
const prune = args.includes('--prune');
const uriArg = args.find((a) => a.startsWith('--uri='));
const targetUri = uriArg
  ? uriArg.slice('--uri='.length)
  : (useEnv ? process.env.MONGO_URI : (process.env.LOCAL_MONGO_URI || 'mongodb://127.0.0.1:27017/bhis_db'));

async function run() {
  console.log(`Connecting to: ${targetUri.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@')}`);
  console.log(`Mode: ${dryRun ? 'DRY RUN (no writes)' : 'LIVE LOCAL NORMALIZATION'}`);

  await mongoose.connect(targetUri, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  });

  if (!dryRun) {
    await ensureDefaultPuroks();
  }

  // 1. Normalize PrenatalPatient purok + purokId
  const prenatalDocs = await PrenatalPatient.find({});
  let prenatalUpdated = 0;
  for (const p of prenatalDocs) {
    const rawPurok = p.purok || p.address || '';
    if (!rawPurok) continue;
    const { purokId, purokName } = await resolvePurok(rawPurok);
    const needsPurok = purokName && p.purok !== purokName;
    const needsRef = purokId && String(p.purokId || '') !== String(purokId);
    let needsCreator = false;
    if (!p.createdById && p.createdBy) {
      const cId = await resolveUserId(p.createdBy).catch(() => null);
      if (cId) {
        p.createdById = cId;
        needsCreator = true;
      }
    }
    if (needsPurok || needsRef || needsCreator) {
      prenatalUpdated++;
      if (!dryRun) {
        if (purokName) p.purok = purokName;
        if (purokId) p.purokId = purokId;
        await p.save();
      }
    }
    if (!dryRun) {
      await syncPrenatalCollections(p);
    }
  }

  // 2. Normalize Child purok + purokId + motherId + vaccines[].vaccineRef/administeredBy
  const childDocs = await Child.find({});
  let childUpdated = 0;
  for (const c of childDocs) {
    let changed = false;

    const rawPurok = c.purok || c.address || '';
    if (rawPurok) {
      const { purokId, purokName } = await resolvePurok(rawPurok);
      if (purokName && c.purok !== purokName) {
        c.purok = purokName;
        changed = true;
      }
      if (purokId && String(c.purokId || '') !== String(purokId)) {
        c.purokId = purokId;
        changed = true;
      }
    }

    if (!c.motherId && c.motherName) {
      const mId = await resolveMotherId(c.motherName);
      if (mId) {
        c.motherId = mId;
        changed = true;
      }
    }

    if (!c.createdById && c.createdBy) {
      const uId = await resolveUserId(c.createdBy).catch(() => null);
      if (uId) {
        c.createdById = uId;
        changed = true;
      }
    }

    if (Array.isArray(c.vaccines) && c.vaccines.length) {
      const enriched = await normalizeChildVaccines(c.vaccines);
      const refChanged = enriched.some((v, idx) => {
        const prev = c.vaccines[idx];
        return (
          String(v.vaccineRef || '') !== String(prev.vaccineRef || '') ||
          String(v.administeredBy || '') !== String(prev.administeredBy || '')
        );
      });
      if (refChanged) {
        c.vaccines = enriched;
        changed = true;
      }
    }

    if (changed) {
      childUpdated++;
      if (!dryRun) {
        await c.save();
      }
    }
    if (!dryRun) {
      await syncChildImmunizationRecords(c);
    }
  }

  if (!dryRun && prune) {
    await PrenatalPatient.updateMany({}, {
      $unset: {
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
        fimStatus: '',
        lmp: '',
        edc: '',
        gravida: '',
        para: '',
        nutritionalAssessmentBMI: '',
        status: '',
        highRisk: '',
        highRiskNote: '',
        remarks: '',
        nextVisitDate: '',
        targetVisitLabel: '',
        scheduledVisitNotes: '',
        purok: '',
        name: '',
        createdBy: '',
      },
    });
    await Child.updateMany({}, { $unset: { vaccines: '', purok: '', name: '', createdBy: '' } });
    console.log('Pruned legacy embedded arrays from prenatalpatients and children.');
  }

  console.log('--- Normalization Summary ---');
  console.log(`Prenatal records scanned: ${prenatalDocs.length}, updated: ${prenatalUpdated}`);
  console.log(`Child records scanned:    ${childDocs.length}, updated: ${childUpdated}`);

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Normalization error:', err.message);
  process.exit(1);
});
