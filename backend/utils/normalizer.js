'use strict';
const mongoose = require('mongoose');
const Purok = require('../models/Purok');
const PrenatalPatient = require('../models/PrenatalPatient');
const Vaccine = require('../models/Vaccine');
const User = require('../models/User');
const { escapeRegex } = require('./regexHelper');
const { DOH_VACCINES, MATERNAL_VACCINES } = require('../controllers/vaccinesController');
const { isClinicalStaff } = require('./permissions');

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
  const purokMatch = s.match(/\bp(?:urok)?\s*[-#.]?\s*(\d{1,3})\b/i);
  if (purokMatch) {
    const num = parseInt(purokMatch[1], 10);
    if (num >= 1 && num <= 7) return `Purok ${num}`;
    return `Purok ${num}`;
  }
  if (/\bsitio\s+proper\b/i.test(s) || /^proper$/i.test(s)) return 'Sitio Proper';
  return s.replace(/\s+/g, ' ').trim();
}

async function ensureDefaultPuroks() {
  for (const p of DEFAULT_PUROKS) {
    await Purok.updateOne(
      { $or: [{ code: p.code }, { name: p.name }] },
      {
        $set: { isActive: true, barangay: 'Kibalabag' },
        $setOnInsert: { code: p.code, name: p.name, aliases: p.aliases },
      },
      { upsert: true }
    );
  }
}

async function ensureDefaultVaccines() {
  const allDefaults = [...(DOH_VACCINES || []), ...(MATERNAL_VACCINES || [])];
  for (const vData of allDefaults) {
    const existing = await Vaccine.findOne({
      $or: [
        { code: vData.code },
        { name: new RegExp(`^${escapeRegex(vData.name)}$`, 'i') },
      ],
    });
    if (existing) {
      const mergedAliases = Array.from(new Set([...(existing.aliases || []), ...(vData.aliases || [])]));
      await Vaccine.updateOne(
        { _id: existing._id },
        {
          $set: {
            code: vData.code,
            totalDoses: vData.totalDoses,
            recommendedAgeWeeks: vData.recommendedAgeWeeks,
            allowedSites: vData.allowedSites,
            isMaternal: Boolean(vData.isMaternal),
            isActive: existing.isActive !== false,
            aliases: mergedAliases,
          },
        }
      );
    } else {
      await Vaccine.create(vData);
    }
  }
}

const OFFICIAL_PUROK_CODES = new Set([
  'PUROK-1', 'PUROK-2', 'PUROK-3', 'PUROK-4', 'PUROK-5', 'PUROK-6', 'PUROK-7', 'SITIO-PROPER',
]);

async function resolvePurok(rawAddressOrPurok, options = {}) {
  const { strict = false, purokId: explicitPurokId = null } = options;

  await ensureDefaultPuroks().catch(() => {});

  if (explicitPurokId && mongoose.Types.ObjectId.isValid(String(explicitPurokId))) {
    const byId = await Purok.findOne({ _id: explicitPurokId, isActive: { $ne: false } }).select('_id name code').lean();
    if (byId && (OFFICIAL_PUROK_CODES.has(byId.code) || !/^purok\s*(?:[89]|\d{2,})$/i.test(byId.name))) {
      return { purokId: byId._id, purokName: byId.name };
    }
    if (strict) {
      const err = new Error('Invalid purokId: Please select a valid official Barangay Kibalabag Purok (Purok 1–7 or Sitio Proper).');
      err.status = 400;
      throw err;
    }
  }

  const normalizedName = normalizePurokName(rawAddressOrPurok);
  if (!normalizedName) {
    if (strict && !explicitPurokId) {
      const err = new Error('Purok is required. Please select an official Barangay Kibalabag Purok (Purok 1–7 or Sitio Proper).');
      err.status = 400;
      throw err;
    }
    return { purokId: null, purokName: '' };
  }

  // Block out-of-range numeric puroks like "Purok 123"
  const numMatch = normalizedName.match(/^Purok\s+(\d+)$/i);
  if (numMatch) {
    const pNum = parseInt(numMatch[1], 10);
    if (pNum < 1 || pNum > 7) {
      if (strict) {
        const err = new Error(`Invalid Purok "${rawAddressOrPurok}". Official Barangay Kibalabag Puroks are Purok 1 through Purok 7 and Sitio Proper.`);
        err.status = 400;
        throw err;
      }
      return { purokId: null, purokName: '' };
    }
  }

  const code = normalizedName.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  const doc = await Purok.findOne({
    isActive: { $ne: false },
    $or: [
      { code },
      { name: new RegExp(`^${escapeRegex(normalizedName)}$`, 'i') },
      { aliases: new RegExp(`^${escapeRegex(normalizedName)}$`, 'i') },
    ],
  }).select('_id name code').lean();

  if (!doc) {
    if (strict) {
      const err = new Error(`Invalid Purok "${rawAddressOrPurok}". Please select strictly from the official Barangay Kibalabag Puroks collection (Purok 1–7 or Sitio Proper).`);
      err.status = 400;
      throw err;
    }
    return { purokId: null, purokName: '' };
  }
  return { purokId: doc._id, purokName: doc.name };
}

async function resolveMotherId(motherName) {
  const clean = String(motherName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return null;

  // Match against virtual / computed full name across all prenatal patients
  const parts = clean.split(' ');
  const firstToken = parts[0] || '';
  const lastToken = parts.length > 1 ? parts[parts.length - 1] : '';

  const candidates = await PrenatalPatient.find({
    $or: [
      { firstName: new RegExp(`^${escapeRegex(firstToken)}`, 'i') },
      ...(lastToken ? [{ lastName: new RegExp(`${escapeRegex(lastToken)}$`, 'i') }] : []),
    ],
  }).select('_id firstName middleInitial lastName').lean();

  const targetLower = clean.toLowerCase().replace(/\./g, '');
  for (const c of candidates) {
    const rawMi = (c.middleInitial || '').trim();
    const miWithDot = rawMi && rawMi !== 'N/A' ? ` ${rawMi}.` : '';
    const miNoDot = rawMi && rawMi !== 'N/A' ? ` ${rawMi}` : '';
    const full1 = `${c.firstName || ''}${miWithDot} ${c.lastName || ''}`.trim().toLowerCase().replace(/\./g, '');
    const full2 = `${c.firstName || ''}${miNoDot} ${c.lastName || ''}`.trim().toLowerCase().replace(/\./g, '');
    const full3 = `${c.firstName || ''} ${c.lastName || ''}`.trim().toLowerCase();
    if (targetLower === full1 || targetLower === full2 || targetLower === full3) {
      return c._id;
    }
  }
  return candidates.length === 1 ? candidates[0]._id : null;
}

async function resolveVaccineRef(vaccineIdOrName, fallbackSite = '') {
  const clean = String(vaccineIdOrName || '').trim();
  if (!clean && !fallbackSite) return null;

  if (clean && mongoose.Types.ObjectId.isValid(clean)) {
    const byId = await Vaccine.findById(clean).select('_id').lean();
    if (byId) return byId._id;
  }

  if (clean) {
    const re = new RegExp(`^${escapeRegex(clean)}$`, 'i');
    let doc = await Vaccine.findOne({
      $or: [{ code: re }, { name: re }, { aliases: re }],
    }).select('_id').lean();
    if (doc) return doc._id;

    // Prefix / dose label match e.g. "Td1/TT1" -> "td"
    if (/^td\d|^tt\d|tetanus/i.test(clean)) {
      doc = await Vaccine.findOne({ code: 'td' }).select('_id').lean();
      if (doc) return doc._id;
    }
  }

  if (fallbackSite) {
    const siteRe = new RegExp(escapeRegex(String(fallbackSite).trim()), 'i');
    const bySite = await Vaccine.findOne({
      $or: [{ site: siteRe }, { allowedSites: siteRe }],
    }).select('_id').lean();
    if (bySite) return bySite._id;
  }

  return null;
}

async function resolveUserId(givenBy) {
  const clean = String(givenBy || '').trim();
  if (!clean) return null;
  if (mongoose.Types.ObjectId.isValid(clean)) {
    const byId = await User.findById(clean).select('_id').lean();
    if (byId) return byId._id;
  }
  // Strip trailing role label like "Maria Santos (Midwife)"
  const baseName = clean.replace(/\s*\([^)]*\)\s*$/, '').trim();
  const re = new RegExp(`^${escapeRegex(baseName)}$`, 'i');
  let doc = await User.findOne({ $or: [{ name: re }, { username: re }] }).select('_id').lean();
  if (doc) return doc._id;

  // Fallback by role/title keywords e.g. "Rural Health Midwife" -> Midwife
  if (/midwife/i.test(baseName)) {
    doc = await User.findOne({ $or: [{ role: 'Midwife' }, { profession: 'Midwife' }] }).select('_id').lean();
    if (doc) return doc._id;
  }
  if (/bhw|health\s*worker/i.test(baseName)) {
    doc = await User.findOne({ $or: [{ role: 'BHW' }, { profession: 'BHW' }] }).select('_id').lean();
    if (doc) return doc._id;
  }
  if (/admin/i.test(baseName)) {
    doc = await User.findOne({ role: 'Admin', profession: { $in: ['Midwife', 'BHW'] } }).select('_id').lean();
    if (doc) return doc._id;
  }
  return null;
}

function parseBpString(bpStr, bpSystolic, bpDiastolic) {
  let sys = bpSystolic != null && bpSystolic !== '' ? Number(bpSystolic) : null;
  let dia = bpDiastolic != null && bpDiastolic !== '' ? Number(bpDiastolic) : null;
  if ((sys == null || isNaN(sys) || dia == null || isNaN(dia)) && bpStr) {
    const m = String(bpStr).trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (m) {
      sys = Number(m[1]);
      dia = Number(m[2]);
    }
  }
  return {
    bpSystolic: sys != null && !isNaN(sys) ? sys : null,
    bpDiastolic: dia != null && !isNaN(dia) ? dia : null,
  };
}

function getManilaTodayIso() {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  } catch (_) {
    return new Date().toISOString().split('T')[0];
  }
}

function computeEffectiveImmStatus(status, scheduledDate, dateGiven) {
  const s = status || 'Given';
  if (s === 'Scheduled') {
    const targetDate = String(scheduledDate || dateGiven || '').split('T')[0].trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(targetDate) && targetDate < getManilaTodayIso()) {
      return 'Overdue';
    }
  }
  return s;
}

function normalizeAndValidateContact(rawContact, required = true) {
  const raw = String(rawContact || '').trim();
  if (!raw) {
    if (required) {
      const err = new Error('Contact number is required for patient follow-up outreach (11-digit PH mobile number, e.g. 09171234567).');
      err.status = 400;
      throw err;
    }
    return '';
  }
  let digits = raw.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+639') && digits.length === 13) {
    digits = '0' + digits.slice(3);
  } else if (digits.startsWith('639') && digits.length === 12) {
    digits = '0' + digits.slice(2);
  }
  if (!/^09\d{9}$/.test(digits)) {
    const err = new Error('Contact number must be a valid 11-digit Philippine mobile number starting with 09 (e.g. 09171234567).');
    err.status = 400;
    throw err;
  }
  return digits;
}

const LOT_NUMBER_REGEX = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9][A-Za-z0-9\-/]{4,24}$/;
const GIBBERISH_REMARKS_SET = new Set([
  't4', 'thre', 'dfs', 'ewf', 'piouyt', 'lkjkh', 'ert', 'h', 'fesf', 'fvd', 'kljihjh', 'klj', 'wdfsedgfb', 'asdf', 'qwer', 'zxcv',
]);

function validateLotNumberAndRemarks(lotNumber, remarks, status = 'Given') {
  const cleanLot = String(lotNumber || '').trim();
  if (status === 'Given') {
    if (!cleanLot || !LOT_NUMBER_REGEX.test(cleanLot)) {
      const err = new Error(
        `Invalid vaccine lotNumber "${cleanLot || ''}". When status is "Given", lotNumber must be 5–25 alphanumeric characters containing both letters and digits (e.g. BCG-2408-A).`
      );
      err.status = 400;
      throw err;
    }
  } else if (cleanLot && !LOT_NUMBER_REGEX.test(cleanLot)) {
    const err = new Error(
      `Invalid vaccine lotNumber "${cleanLot}". Lot number must be 5–25 alphanumeric characters containing both letters and digits.`
    );
    err.status = 400;
    throw err;
  }

  const cleanRemarks = String(remarks || '').trim();
  if (cleanRemarks) {
    const lower = cleanRemarks.toLowerCase();
    if (
      cleanRemarks.length < 3 ||
      GIBBERISH_REMARKS_SET.has(lower) ||
      !/[aeiouAEIOU0-9]/.test(cleanRemarks) ||
      /[bcdfghjklmnpqrstvwxz]{5,}/i.test(cleanRemarks)
    ) {
      const err = new Error(
        `Invalid clinical remarks "${cleanRemarks}". Please enter meaningful clinical observations or leave remarks blank.`
      );
      err.status = 400;
      throw err;
    }
  }
}

function calculateAgeInMonths(dobStr, refDateStr) {
  if (!dobStr) return null;
  const dob = new Date(dobStr);
  if (isNaN(dob.getTime())) return null;
  const ref = refDateStr ? new Date(refDateStr) : new Date();
  const validRef = isNaN(ref.getTime()) ? new Date() : ref;
  const diffDays = (validRef.getTime() - dob.getTime()) / 86400000;
  return diffDays / 30.4375;
}

function validateAndNormalizeInfantSite({ site, childDob, adminDate, vaccineDoc, status }) {
  const rawSite = String(site || '').trim();
  const vCode = String(vaccineDoc?.code || '').toLowerCase();
  const vRoute = String(vaccineDoc?.route || '').toLowerCase();
  const isOral = vCode === 'opv' || vCode === 'rotavirus' || vRoute.includes('oral') || /mouth|oral/i.test( vaccineDoc?.site || '');

  if (isOral) {
    if (rawSite && /deltoid|thigh|arm|vastus/i.test(rawSite)) {
      const err = new Error(`Invalid administration site "${rawSite}" for oral vaccine ${vaccineDoc?.name || vCode}. Use "Mouth (Oral Drops)".`);
      err.status = 400;
      throw err;
    }
    return rawSite || 'Mouth (Oral Drops)';
  }

  // DOH EPI standard exceptions for <12 months:
  // - BCG is Intradermal (ID) in the Right Deltoid at birth (0 mos)
  // - MMR is Subcutaneous (SC) in the Left/Right Upper Arm (Deltoid) starting at 9 mos
  const isBcgOrId = vCode === 'bcg' || vRoute.includes('intradermal');
  const isMmrOrSc = vCode === 'mmr' || vRoute.includes('subcutaneous');
  if (isBcgOrId) {
    return rawSite || (status === 'Given' ? (vaccineDoc?.site || 'Right Deltoid') : '');
  }
  if (isMmrOrSc) {
    return rawSite || (status === 'Given' ? (vaccineDoc?.site || 'Left Upper Arm (Deltoid)') : '');
  }

  const ageMonths = calculateAgeInMonths(childDob, adminDate);
  if (ageMonths !== null && ageMonths < 12) {
    if (/deltoid|upper\s*arm|triceps/i.test(rawSite)) {
      const err = new Error(
        `Age-Based Injection Site Error: "${rawSite}" is blocked for infants under 12 months (${Math.max(0, Math.floor(ageMonths))} mos old). Enforce "Anterolateral Thigh (Vastus Lateralis)".`
      );
      err.status = 400;
      throw err;
    }
    if (!rawSite) {
      return status === 'Scheduled' ? '' : 'Anterolateral Thigh (Vastus Lateralis)';
    }
    if (!/anterolateral\s*thigh|vastus\s*lateralis/i.test(rawSite)) {
      const err = new Error(
        `Invalid injection site "${rawSite}" for infant under 12 months. Injectable infant vaccines must use "Anterolateral Thigh (Vastus Lateralis)".`
      );
      err.status = 400;
      throw err;
    }
    return rawSite;
  }

  return rawSite || (status === 'Given' ? (vaccineDoc?.site || 'Anterolateral Thigh (Vastus Lateralis)') : '');
}

async function resolveAndValidateClinician({ administeredById, givenBy, authUser }) {
  // Check explicit givenBy string for non-clinical System Administrator
  const cleanGivenBy = String(givenBy || '').trim();
  if (/system\s*administrator/i.test(cleanGivenBy)) {
    const err = new Error('Vaccinator Permission Error: Non-clinical account "System Administrator" cannot be logged as the administering clinician.');
    err.status = 403;
    throw err;
  }

  let candidateId = administeredById || null;
  if (!candidateId && cleanGivenBy) {
    const baseName = cleanGivenBy.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const re = new RegExp(`^${escapeRegex(baseName)}$`, 'i');
    const matchedUser = await User.findOne({ $or: [{ name: re }, { username: re }] })
      .select('_id name username role profession')
      .lean();
    if (matchedUser) {
      if (!isClinicalStaff(matchedUser)) {
        const err = new Error(
          `Vaccinator Permission Error: Non-clinical account "${matchedUser.name}" (${matchedUser.role}${matchedUser.profession ? ' - ' + matchedUser.profession : ', blank profession'}) cannot be logged as the administering clinician.`
        );
        err.status = 403;
        throw err;
      }
      candidateId = matchedUser._id;
    }
  }

  if (candidateId && mongoose.Types.ObjectId.isValid(String(candidateId))) {
    const userDoc = await User.findById(candidateId).select('_id name username role profession').lean();
    if (!userDoc) {
      const err = new Error('Administering clinician user account does not exist.');
      err.status = 400;
      throw err;
    }
    if (!isClinicalStaff(userDoc)) {
      const err = new Error(
        `Vaccinator Permission Error: Non-clinical account "${userDoc.name}" (${userDoc.role}${userDoc.profession ? ' - ' + userDoc.profession : ', blank profession'}) cannot be logged as the administering clinician.`
      );
      err.status = 403;
      throw err;
    }
    return { administeredById: userDoc._id, clinicianName: `${userDoc.name} (${userDoc.role})` };
  }

  // Fallback to authenticated user's _id
  if (authUser && authUser._id) {
    const authUserDoc = await User.findById(authUser._id).select('_id name username role profession').lean() || authUser;
    if (!isClinicalStaff(authUserDoc)) {
      const err = new Error(
        `Vaccinator Permission Error: Authenticated account "${authUserDoc.name || authUserDoc.username}" is non-clinical and cannot be logged as the administering clinician.`
      );
      err.status = 403;
      throw err;
    }
    return {
      administeredById: authUserDoc._id,
      clinicianName: cleanGivenBy || `${authUserDoc.name} (${authUserDoc.role})`,
    };
  }

  const err = new Error('A valid clinical staff account (Midwife or BHW) is required as administeredById.');
  err.status = 400;
  throw err;
}

function computeFimStatusFromImmunizations(immunizations, currentFimStatus = '') {
  if (!Array.isArray(immunizations) || immunizations.length === 0) {
    return currentFimStatus || '';
  }
  const givenDoses = immunizations.filter((im) => im && Boolean((im.dateGiven && String(im.dateGiven).trim()) || im.status === 'Given'));
  const hasTd2OrHigher = givenDoses.some((im) => {
    const num = im.doseNumber || (String(im.doseLabel || '').match(/([2-5])/) ? Number(RegExp.$1) : 1);
    return num >= 2;
  });
  if (hasTd2OrHigher || givenDoses.length >= 2) {
    return 'Check';
  }
  if (givenDoses.length === 1 && currentFimStatus !== 'Check') {
    return 'Cross';
  }
  return currentFimStatus || '';
}

const HIGH_RISK_AGE_CATEGORIES = new Set(['10-14 y/o', '15-19 y/o', '50+ y/o']);

function evaluatePrenatalHighRisk(patient = {}, visits = []) {
  const reasons = [];

  if (patient.ageCategory && HIGH_RISK_AGE_CATEGORIES.has(String(patient.ageCategory).trim())) {
    reasons.push(`High-risk maternal age category (${patient.ageCategory})`);
  }

  const visitList = Array.isArray(visits) ? visits : (Array.isArray(patient.visits) ? patient.visits : []);
  for (const v of visitList) {
    if (!v) continue;
    const ds = String(v.dangerSigns || '').trim();
    if (ds && ds.toLowerCase() !== 'none') {
      reasons.push(`Danger sign: ${ds}`);
    }

    const fhrRaw = v.fetalHeartTone ?? v.fhr;
    if (fhrRaw != null && fhrRaw !== '') {
      const fhrNum = Number(fhrRaw);
      if (!isNaN(fhrNum) && fhrNum > 0 && (fhrNum < 110 || fhrNum > 160)) {
        reasons.push(`Abnormal fetal heart tone (${fhrNum} bpm; normal 110–160 bpm)`);
      }
    }

    const { bpSystolic, bpDiastolic } = parseBpString(v.bp, v.bpSystolic, v.bpDiastolic);
    if (bpSystolic != null && bpDiastolic != null) {
      if (bpSystolic <= bpDiastolic || bpSystolic < 70 || bpSystolic > 250 || bpDiastolic < 40 || bpDiastolic > 150) {
        reasons.push(`Invalid/critical blood pressure reading (${bpSystolic}/${bpDiastolic} mmHg)`);
      } else if (bpSystolic >= 140 || bpDiastolic >= 90) {
        reasons.push(`Hypertensive blood pressure (${bpSystolic}/${bpDiastolic} mmHg)`);
      } else if (bpSystolic < 90 || bpDiastolic < 60) {
        reasons.push(`Hypotensive blood pressure (${bpSystolic}/${bpDiastolic} mmHg)`);
      }
    }
  }

  const existingNote = String(patient.highRiskNote || '').trim();
  const allParts = existingNote
    ? [existingNote, ...reasons.filter((r) => !existingNote.toLowerCase().includes(r.toLowerCase()))]
    : reasons;
  const uniqueNotes = Array.from(new Set(allParts.filter(Boolean)));
  const isHighRisk = Boolean(patient.highRisk) || reasons.length > 0;

  return {
    highRisk: isHighRisk,
    highRiskNote: uniqueNotes.join('; '),
  };
}

function validatePrenatalVisit(visit = {}, patient = {}) {
  const vDate = String(visit.date || '').split('T')[0].trim();
  const regDate = String(patient.dateOfRegistration || '').split('T')[0].trim();
  const nextDate = String(visit.nextVisitDate || '').split('T')[0].trim();

  if (vDate && /^\d{4}-\d{2}-\d{2}$/.test(vDate)) {
    if (regDate && /^\d{4}-\d{2}-\d{2}$/.test(regDate) && vDate < regDate) {
      const err = new Error(`Chronological Error: Visit date (${vDate}) cannot be earlier than patient registration date (${regDate}).`);
      err.status = 400;
      throw err;
    }
    if (nextDate && /^\d{4}-\d{2}-\d{2}$/.test(nextDate) && nextDate <= vDate) {
      const err = new Error(`Chronological Error: Next scheduled visit date (${nextDate}) must be strictly after visit date (${vDate}).`);
      err.status = 400;
      throw err;
    }
  }

  // Blood pressure validation: require bpSystolic > bpDiastolic within physiological bounds
  if (visit.bp || visit.bpSystolic != null || visit.bpDiastolic != null) {
    const { bpSystolic, bpDiastolic } = parseBpString(visit.bp, visit.bpSystolic, visit.bpDiastolic);
    if (
      bpSystolic == null ||
      bpDiastolic == null ||
      bpSystolic < 70 ||
      bpSystolic > 250 ||
      bpDiastolic < 40 ||
      bpDiastolic > 150 ||
      bpSystolic <= bpDiastolic
    ) {
      const err = new Error(
        `Invalid blood pressure reading "${visit.bp || `${bpSystolic || ''}/${bpDiastolic || ''}`}". Systolic pressure (70–250 mmHg) must be strictly greater than diastolic pressure (40–150 mmHg).`
      );
      err.status = 400;
      throw err;
    }
    visit.bpSystolic = bpSystolic;
    visit.bpDiastolic = bpDiastolic;
  }

  // Weight validation: realistic maternal range 30–115 kg
  const rawWeight = visit.weightKg ?? visit.weight;
  if (rawWeight != null && rawWeight !== '') {
    const wt = Number(rawWeight);
    if (isNaN(wt) || wt < 30 || (wt > 115 && !visit.confirmWeightOutlier)) {
      const err = new Error(
        `Invalid maternal weight (${rawWeight} kg). Realistic maternal weight must be between 30 kg and 115 kg.`
      );
      err.status = 400;
      throw err;
    }
    visit.weightKg = wt;
  }

  // Fundic height validation: 0–45 cm
  const rawFh = visit.fundicHeightCm ?? visit.fundalHeight;
  if (rawFh != null && rawFh !== '') {
    const fh = Number(rawFh);
    if (isNaN(fh) || fh < 0 || fh > 45) {
      const err = new Error(
        `Invalid fundic height (${rawFh} cm). Fundic height must not exceed 45 cm (0–45 cm).`
      );
      err.status = 400;
      throw err;
    }
    visit.fundicHeightCm = fh;
  }

  // Fetal heart tone physiological bounds check (60–220 bpm allowed to record, outside 110–160 flagged as high-risk)
  const rawFhr = visit.fetalHeartTone ?? visit.fhr;
  if (rawFhr != null && rawFhr !== '') {
    const fhr = Number(rawFhr);
    if (isNaN(fhr) || fhr < 50 || fhr > 240) {
      const err = new Error(`Invalid fetal heart tone (${rawFhr} bpm). Enter a valid heart rate between 50 and 240 bpm.`);
      err.status = 400;
      throw err;
    }
    visit.fetalHeartTone = fhr;
  }

  // AOG vs Trimester consistency
  const rawAog = visit.aogWeeks ?? visit.aog;
  if (rawAog != null && rawAog !== '') {
    const aog = Number(rawAog);
    if (isNaN(aog) || aog < 1 || aog > 45) {
      const err = new Error(`Invalid Age of Gestation (${rawAog} weeks). AOG must be between 1 and 45 weeks.`);
      err.status = 400;
      throw err;
    }
    const expectedTrimester = aog <= 13 ? '1st' : (aog <= 27 ? '2nd' : '3rd');
    const providedTrim = String(visit.trimester || '').trim();
    if (providedTrim && providedTrim !== expectedTrimester) {
      const err = new Error(
        `Trimester / AOG Mismatch: AOG of ${aog} weeks corresponds to the "${expectedTrimester}" trimester (1st: 1–13 wks, 2nd: 14–27 wks, 3rd: 28–45 wks), not "${providedTrim}".`
      );
      err.status = 400;
      throw err;
    }
    visit.trimester = expectedTrimester;
    visit.aogWeeks = aog;
  }

  return visit;
}

function validateChildDob(dobStr) {
  const clean = String(dobStr || '').split('T')[0].trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const err = new Error(`Invalid Date of Birth "${dobStr || ''}". Expected YYYY-MM-DD format.`);
    err.status = 400;
    throw err;
  }
  const dt = new Date(clean + 'T00:00:00Z');
  const todayIso = getManilaTodayIso();
  const year = Number(clean.slice(0, 4));
  const currentYear = Number(todayIso.slice(0, 4));
  const minYear = currentYear - 18;
  const isValidCalendarDate = !isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === clean;

  if (!isValidCalendarDate || year < minYear || clean > todayIso) {
    const err = new Error(
      `Unrealistic Date of Birth "${clean}". Child DOB must be between ${minYear}-01-01 and ${todayIso}.`
    );
    err.status = 400;
    throw err;
  }
  return clean;
}

function addIsoDays(baseIsoDate, daysToAdd) {
  const base = String(baseIsoDate || '').split('T')[0].trim();
  const dt = /^\d{4}-\d{2}-\d{2}$/.test(base) ? new Date(base + 'T00:00:00Z') : new Date();
  const next = new Date(dt.getTime() + daysToAdd * 86400000);
  return next.toISOString().split('T')[0];
}

function buildDefaultPostpartumCheckups(deliveryDateStr) {
  const baseDate = String(deliveryDateStr || '').split(/[T\s]/)[0].trim() || getManilaTodayIso();
  const d24h = addIsoDays(baseDate, 1);
  const d7d = addIsoDays(baseDate, 7);
  return [
    { label: 'Within 24 hours', visitLabel: 'Within 24 hours', date: d24h, visitDate: d24h },
    { label: 'Within 7 days', visitLabel: 'Within 7 days', date: d7d, visitDate: d7d },
  ];
}

async function normalizeChildVaccines(vaccines, options = {}) {
  if (!Array.isArray(vaccines)) return vaccines;
  const { childDob = null, authUser = null, enforceStrict = false } = options;
  await ensureDefaultVaccines().catch(() => {});

  // Pre-load master vaccines & users ONCE in parallel (prevents 60+ sequential DB round-trips & Vercel timeouts)
  const [allVaccines, allUsers] = await Promise.all([
    Vaccine.find({}).lean(),
    User.find({}).select('_id name username role profession status').lean(),
  ]);

  const vacById = new Map();
  const vacByKey = new Map();
  for (const v of allVaccines) {
    vacById.set(String(v._id), v);
    if (v.code) vacByKey.set(String(v.code).toLowerCase(), v);
    if (v.name) vacByKey.set(String(v.name).toLowerCase(), v);
    if (Array.isArray(v.aliases)) {
      for (const a of v.aliases) {
        if (a) vacByKey.set(String(a).toLowerCase(), v);
      }
    }
  }

  const findVacFast = (vaccineIdOrName, fallbackSite = '') => {
    const clean = String(vaccineIdOrName || '').trim();
    if (clean) {
      if (vacById.has(clean)) return vacById.get(clean);
      const low = clean.toLowerCase();
      if (vacByKey.has(low)) return vacByKey.get(low);
      if (/^td\d|^tt\d|tetanus/i.test(clean) && vacByKey.has('td')) return vacByKey.get('td');
    }
    if (fallbackSite) {
      const sLow = String(fallbackSite).trim().toLowerCase();
      const bySite = allVaccines.find((v) =>
        (v.site && v.site.toLowerCase() === sLow) ||
        (Array.isArray(v.allowedSites) && v.allowedSites.some((s) => String(s).toLowerCase() === sLow))
      );
      if (bySite) return bySite;
    }
    return null;
  };

  const userById = new Map(allUsers.map((u) => [String(u._id), u]));
  const findUserFast = (givenBy) => {
    const clean = String(givenBy || '').trim();
    if (!clean) return null;
    if (userById.has(clean)) return userById.get(clean);
    const baseName = clean.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
    let u = allUsers.find((x) => (x.name && x.name.toLowerCase() === baseName) || (x.username && x.username.toLowerCase() === baseName));
    if (u) return u;
    if (/midwife/i.test(baseName)) {
      u = allUsers.find((x) => x.role === 'Midwife' || x.profession === 'Midwife');
      if (u) return u;
    }
    if (/bhw|health\s*worker/i.test(baseName)) {
      u = allUsers.find((x) => x.role === 'BHW' || x.profession === 'BHW');
      if (u) return u;
    }
    if (/admin/i.test(baseName)) {
      u = allUsers.find((x) => x.role === 'Admin' && ['Midwife', 'BHW'].includes(x.profession));
      if (u) return u;
    }
    return null;
  };

  const result = [];
  for (const v of vaccines) {
    const entry = v && typeof v.toObject === 'function' ? v.toObject() : { ...v };
    const vaccineDoc = findVacFast(entry.vaccineRef || entry.vaccineId, entry.site);
    if (!vaccineDoc) {
      if (enforceStrict) {
        const err = new Error(`Invalid vaccineId "${entry.vaccineId || ''}": vaccine does not exist in the master vaccines collection.`);
        err.status = 400;
        throw err;
      }
      continue;
    }
    const resolvedVacId = vaccineDoc._id;

    const rawStatus = entry.status || 'Given';
    const rawDate = entry.date || (rawStatus === 'Scheduled' ? entry.scheduledDate : entry.dateGiven) || '';

    if (enforceStrict) {
      validateLotNumberAndRemarks(entry.lotNumber, entry.remarks, rawStatus);
      entry.site = validateAndNormalizeInfantSite({
        site: entry.site,
        childDob,
        adminDate: rawDate,
        vaccineDoc,
        status: rawStatus,
      });
      const candidateUser = findUserFast(entry.administeredById || entry.administeredBy || entry.givenBy)
        || (authUser && authUser._id ? userById.get(String(authUser._id)) : null);
      if (candidateUser && (candidateUser.role === 'Midwife' || candidateUser.role === 'BHW' || (candidateUser.role === 'Admin' && ['Midwife', 'BHW'].includes(candidateUser.profession)))) {
        entry.administeredById = candidateUser._id;
        entry.administeredBy = candidateUser._id;
        if (!entry.givenBy) entry.givenBy = `${candidateUser.name} (${candidateUser.role})`;
      } else {
        const clinician = await resolveAndValidateClinician({
          administeredById: entry.administeredById || entry.administeredBy,
          givenBy: entry.givenBy,
          authUser,
        });
        entry.administeredById = clinician.administeredById;
        entry.administeredBy = clinician.administeredById;
        if (!entry.givenBy) entry.givenBy = clinician.clinicianName;
      }
    } else {
      const resolvedUser = findUserFast(entry.administeredById || entry.administeredBy || entry.givenBy);
      entry.administeredById = resolvedUser ? resolvedUser._id : (authUser && authUser._id ? authUser._id : null);
      entry.administeredBy = entry.administeredById;
    }

    entry.vaccineId = resolvedVacId;
    entry.vaccineRef = resolvedVacId;
    result.push(entry);
  }
  return result;
}

module.exports = {
  normalizePurokName,
  ensureDefaultPuroks,
  ensureDefaultVaccines,
  resolvePurok,
  resolveMotherId,
  resolveVaccineRef,
  resolveUserId,
  parseBpString,
  getManilaTodayIso,
  computeEffectiveImmStatus,
  normalizeAndValidateContact,
  validateLotNumberAndRemarks,
  calculateAgeInMonths,
  validateAndNormalizeInfantSite,
  resolveAndValidateClinician,
  computeFimStatusFromImmunizations,
  evaluatePrenatalHighRisk,
  validatePrenatalVisit,
  validateChildDob,
  buildDefaultPostpartumCheckups,
  normalizeChildVaccines,
};
