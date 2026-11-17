'use strict';
const mongoose = require('mongoose');
const Purok = require('../models/Purok');
const PrenatalPatient = require('../models/PrenatalPatient');
const Vaccine = require('../models/Vaccine');
const User = require('../models/User');
const { escapeRegex } = require('./regexHelper');

const DEFAULT_PUROKS = [
  { code: 'PUROK-1', name: 'Purok 1', aliases: ['p1', 'purok1', 'purok 1'] },
  { code: 'PUROK-2', name: 'Purok 2', aliases: ['p2', 'purok2', 'purok 2'] },
  { code: 'PUROK-3', name: 'Purok 3', aliases: ['p3', 'purok3', 'purok 3'] },
  { code: 'PUROK-4', name: 'Purok 4', aliases: ['p4', 'purok4', 'purok 4'] },
  { code: 'PUROK-5', name: 'Purok 5', aliases: ['p5', 'purok5', 'purok 5'] },
  { code: 'PUROK-6', name: 'Purok 6', aliases: ['p6', 'purok6', 'purok 6'] },
  { code: 'PUROK-7', name: 'Purok 7', aliases: ['p7', 'purok7', 'purok 7'] },
  { code: 'SITIO-PROPER', name: 'Sitio Proper', aliases: ['sitio proper', 'proper'] },
];

function normalizePurokName(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const purokMatch = s.match(/\bp(?:urok)?\s*[-#.]?\s*(\d{1,2})\b/i);
  if (purokMatch) return `Purok ${parseInt(purokMatch[1], 10)}`;
  if (/\bsitio\s+proper\b/i.test(s) || /^proper$/i.test(s)) return 'Sitio Proper';
  return s.replace(/\s+/g, ' ').trim();
}

async function ensureDefaultPuroks() {
  for (const p of DEFAULT_PUROKS) {
    await Purok.updateOne(
      { code: p.code },
      { $setOnInsert: { code: p.code, name: p.name, barangay: 'Kibalabag', aliases: p.aliases } },
      { upsert: true }
    );
  }
}

async function resolvePurok(rawAddressOrPurok) {
  const normalizedName = normalizePurokName(rawAddressOrPurok);
  if (!normalizedName) return { purokId: null, purokName: '' };

  const code = normalizedName.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  let doc = await Purok.findOne({
    $or: [
      { code },
      { name: new RegExp(`^${escapeRegex(normalizedName)}$`, 'i') },
    ],
  }).select('_id name').lean();

  if (!doc) {
    doc = await Purok.create({
      code: code || `PUROK-${Date.now()}`,
      name: normalizedName,
      barangay: 'Kibalabag',
      aliases: [normalizedName.toLowerCase()],
    });
  }
  return { purokId: doc._id, purokName: doc.name };
}

async function resolveMotherId(motherName) {
  const clean = String(motherName || '').trim();
  if (!clean) return null;
  const doc = await PrenatalPatient.findOne({
    name: new RegExp(`^${escapeRegex(clean)}$`, 'i'),
  }).select('_id').lean();
  return doc ? doc._id : null;
}

async function resolveVaccineRef(vaccineIdOrName) {
  const clean = String(vaccineIdOrName || '').trim();
  if (!clean) return null;
  if (mongoose.Types.ObjectId.isValid(clean)) {
    const byId = await Vaccine.findById(clean).select('_id').lean();
    if (byId) return byId._id;
  }
  const re = new RegExp(`^${escapeRegex(clean)}$`, 'i');
  const doc = await Vaccine.findOne({ $or: [{ code: re }, { name: re }] }).select('_id').lean();
  return doc ? doc._id : null;
}

async function resolveUserId(givenBy) {
  const clean = String(givenBy || '').trim();
  if (!clean) return null;
  // Strip trailing role label like "Maria Santos (Midwife)"
  const baseName = clean.replace(/\s*\([^)]*\)\s*$/, '').trim();
  const re = new RegExp(`^${escapeRegex(baseName)}$`, 'i');
  const doc = await User.findOne({ $or: [{ name: re }, { username: re }] }).select('_id').lean();
  return doc ? doc._id : null;
}

async function normalizeChildVaccines(vaccines) {
  if (!Array.isArray(vaccines)) return vaccines;
  return Promise.all(
    vaccines.map(async (v) => {
      const entry = v && typeof v.toObject === 'function' ? v.toObject() : { ...v };
      if (!entry.vaccineRef && entry.vaccineId) {
        entry.vaccineRef = await resolveVaccineRef(entry.vaccineId).catch(() => null);
      }
      if (!entry.administeredBy && entry.givenBy) {
        entry.administeredBy = await resolveUserId(entry.givenBy).catch(() => null);
      }
      return entry;
    })
  );
}

module.exports = {
  normalizePurokName,
  ensureDefaultPuroks,
  resolvePurok,
  resolveMotherId,
  resolveVaccineRef,
  resolveUserId,
  normalizeChildVaccines,
};
