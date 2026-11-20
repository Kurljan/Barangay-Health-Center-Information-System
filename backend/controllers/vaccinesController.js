'use strict';
const Vaccine = require('../models/Vaccine');
const { createAuditLog } = require('../middleware/audit');
const { assertTimestampWriteAllowed, commitWriteTimestamp } = require('../utils/timestampConcurrency');

// Official Philippine DOH Expanded Program on Immunization (EPI) Schedule
const DOH_VACCINES = [
  {
    name: 'BCG (Bacille Calmette-Guérin)',
    code: 'bcg',
    totalDoses: 1,
    recommendedAgeWeeks: 0,
    allowedSites: ['Anterolateral Thigh (Vastus Lateralis)'],
    isMaternal: false,
    description: 'Protects against severe extrapulmonary Tuberculosis, including TB meningitis and miliary TB.',
    route: 'Intradermal (ID)',
    site: 'Anterolateral Thigh (Vastus Lateralis)',
    dosage: '0.05 mL',
    aliases: ['bcg', 'tb', '6ad6f03a07e8349343b921c7'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 0, label: 'At Birth (within 24h)', recommendedAge: 'At Birth' }
    ]
  },
  {
    name: 'Hepatitis B (Birth Dose)',
    code: 'hepb',
    totalDoses: 1,
    recommendedAgeWeeks: 0,
    allowedSites: ['Anterolateral Thigh (Vastus Lateralis)', 'Left Anterolateral Thigh', 'Right Anterolateral Thigh'],
    isMaternal: false,
    description: 'Protects against Hepatitis B virus infection and prevents vertical mother-to-infant transmission.',
    route: 'Intramuscular (IM)',
    site: 'Anterolateral Thigh (Vastus Lateralis)',
    dosage: '0.5 mL',
    aliases: ['hepb', 'hepa-b', 'hepb-birth', '6ad6f03a07e8349343b921cb'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 0, label: 'At Birth (<24h)', recommendedAge: 'At Birth (<24 hours)' }
    ]
  },
  {
    name: 'Pentavalent (DTP-HepB-Hib)',
    code: 'pentavalent',
    totalDoses: 3,
    recommendedAgeWeeks: [6, 10, 14],
    allowedSites: ['Left Anterolateral Thigh', 'Anterolateral Thigh (Vastus Lateralis)'],
    isMaternal: false,
    description: '5-in-1 combo protecting against Diphtheria, Tetanus, Pertussis (Whooping cough), Hepatitis B, and Haemophilus influenzae type B.',
    route: 'Intramuscular (IM)',
    site: 'Left Anterolateral Thigh',
    dosage: '0.5 mL',
    aliases: ['pentavalent', 'dpt', 'penta', 'dtp-hepb-hib', '6ad6f03a07e8349343b921cf'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 42, label: '6 Weeks (1½ mos)', recommendedAge: '1½ months (6 weeks)' },
      { dose: 2, dayOffset: 70, label: '10 Weeks (2½ mos)', recommendedAge: '2½ months (10 weeks)' },
      { dose: 3, dayOffset: 98, label: '14 Weeks (3½ mos)', recommendedAge: '3½ months (14 weeks)' }
    ]
  },
  {
    name: 'OPV (Oral Polio Vaccine)',
    code: 'opv',
    totalDoses: 3,
    recommendedAgeWeeks: [6, 10, 14],
    allowedSites: ['Mouth (Oral Drops)', 'Mouth'],
    isMaternal: false,
    description: 'Bivalent live attenuated oral vaccine protecting against Type 1 and Type 3 poliovirus paralysis.',
    route: 'Oral (PO)',
    site: 'Mouth (Oral Drops)',
    dosage: '2 drops',
    aliases: ['opv', 'polio', 'oral-polio', '6ad6f03a07e8349343b921d5'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 42, label: '6 Weeks (1½ mos)', recommendedAge: '1½ months (6 weeks)' },
      { dose: 2, dayOffset: 70, label: '10 Weeks (2½ mos)', recommendedAge: '2½ months (10 weeks)' },
      { dose: 3, dayOffset: 98, label: '14 Weeks (3½ mos)', recommendedAge: '3½ months (14 weeks)' }
    ]
  },
  {
    name: 'IPV (Inactivated Polio Vaccine)',
    code: 'ipv',
    totalDoses: 2,
    recommendedAgeWeeks: [14, 39],
    allowedSites: ['Right Anterolateral Thigh', 'Anterolateral Thigh (Vastus Lateralis)'],
    isMaternal: false,
    description: 'Injectable trivalent inactivated poliovirus vaccine to boost systemic mucosal and humoral immunity.',
    route: 'Intramuscular (IM)',
    site: 'Right Anterolateral Thigh',
    dosage: '0.5 mL',
    aliases: ['ipv', 'injectable-polio', '6ad6f03a07e8349343b921db'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 98, label: '14 Weeks (3½ mos)', recommendedAge: '3½ months (14 weeks)' },
      { dose: 2, dayOffset: 270, label: '9 Months', recommendedAge: '9 months' }
    ]
  },
  {
    name: 'PCV (Pneumococcal Conjugate Vaccine)',
    code: 'pcv',
    totalDoses: 3,
    recommendedAgeWeeks: [6, 10, 14],
    allowedSites: ['Left Anterolateral Thigh', 'Right Anterolateral Thigh', 'Anterolateral Thigh (Vastus Lateralis)'],
    isMaternal: false,
    description: 'Protects against Streptococcus pneumoniae causing invasive pneumococcal disease, pneumonia, and bacteremia.',
    route: 'Intramuscular (IM)',
    site: 'Left Anterolateral Thigh',
    dosage: '0.5 mL',
    aliases: ['pcv', 'pneumococcal', 'pcv13', '6ad6f03a07e8349343b921e0'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 42, label: '6 Weeks (1½ mos)', recommendedAge: '1½ months (6 weeks)' },
      { dose: 2, dayOffset: 70, label: '10 Weeks (2½ mos)', recommendedAge: '2½ months (10 weeks)' },
      { dose: 3, dayOffset: 98, label: '14 Weeks (3½ mos)', recommendedAge: '3½ months (14 weeks)' }
    ]
  },
  {
    name: 'MMR (Measles, Mumps, Rubella)',
    code: 'mmr',
    totalDoses: 2,
    recommendedAgeWeeks: [39, 52],
    allowedSites: ['Upper Outer Triceps (Arm)', 'Left Deltoid (Upper Arm)', 'Right Deltoid (Upper Arm)'],
    isMaternal: false,
    description: 'Live viral vaccine for long-term immunity against Measles (Tigdas), Mumps (Beke), and Rubella (German Measles).',
    route: 'Subcutaneous (SC)',
    site: 'Upper Outer Triceps (Arm)',
    dosage: '0.5 mL',
    aliases: ['mmr', 'measles', 'mcv', 'tigdas', '6ad6f03a07e8349343b921e6'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 270, label: '9 Months (MCV1)', recommendedAge: '9 months' },
      { dose: 2, dayOffset: 365, label: '12 Months (MCV2)', recommendedAge: '12 months (1 year)' }
    ]
  },
  {
    name: 'Rotavirus Vaccine',
    code: 'rotavirus',
    totalDoses: 2,
    recommendedAgeWeeks: [6, 10],
    allowedSites: ['Mouth (Oral Drops)', 'Mouth'],
    isMaternal: false,
    description: 'Oral live vaccine protecting infants against severe rotavirus gastroenteritis and childhood dehydrating diarrhea.',
    route: 'Oral (PO)',
    site: 'Mouth (Oral Drops)',
    dosage: '1.5 mL',
    aliases: ['rotavirus', 'rota', 'rv', '6ad6f03a07e8349343b921eb'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 42, label: '6 Weeks (1½ mos)', recommendedAge: '1½ months (6 weeks)' },
      { dose: 2, dayOffset: 70, label: '10 Weeks (2½ mos)', recommendedAge: '2½ months (10 weeks)' }
    ]
  }
];

const MATERNAL_VACCINES = [
  {
    name: 'Tetanus Diphtheria (Td / TT)',
    code: 'td',
    totalDoses: 5,
    recommendedAgeWeeks: [0, 4, 28, 80, 132],
    allowedSites: ['Left Deltoid (Upper Arm)', 'Right Deltoid (Upper Arm)'],
    isMaternal: true,
    description: 'Maternal immunization against Tetanus and Diphtheria to prevent maternal and neonatal tetanus.',
    route: 'Intramuscular (IM)',
    site: 'Left Deltoid (Upper Arm)',
    dosage: '0.5 mL',
    aliases: ['td', 'tt', 'tetanus', 'td1/tt1', 'td2/tt2', 'td3/tt3', 'td4/tt4', 'td5/tt5'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 0, label: 'Td1/TT1 (As early as possible)', recommendedAge: 'First prenatal contact' },
      { dose: 2, dayOffset: 28, label: 'Td2/TT2 (4 weeks after Td1)', recommendedAge: 'At least 4 weeks after Td1' },
      { dose: 3, dayOffset: 196, label: 'Td3/TT3 (6 months after Td2)', recommendedAge: 'At least 6 months after Td2' },
      { dose: 4, dayOffset: 560, label: 'Td4/TT4 (1 year after Td3)', recommendedAge: 'At least 1 year after Td3' },
      { dose: 5, dayOffset: 924, label: 'Td5/TT5 (1 year after Td4)', recommendedAge: 'At least 1 year after Td4' }
    ]
  }
];

let cachedVaccines = null;
let lastVaccinesFetch = 0;
const VACCINES_CACHE_TTL = 5 * 60 * 1000;

function invalidateVaccinesCache() {
  cachedVaccines = null;
  lastVaccinesFetch = 0;
}

/**
 * Get vaccine masterlist (auto-seeds DOH EPI standards if empty)
 * GET /api/vaccines
 */
async function getVaccines(req, res) {
  try {
    const includeMaternal = req.query && (req.query.includeMaternal === 'true' || req.query.isMaternal === 'true');
    const baseFilter = includeMaternal ? { isActive: true } : { isActive: true, isMaternal: { $ne: true } };

    if (!includeMaternal && cachedVaccines && (Date.now() - lastVaccinesFetch < VACCINES_CACHE_TTL)) {
      return res.json({ vaccines: cachedVaccines });
    }

    let vaccines = await Vaccine.find(baseFilter).sort({ createdAt: 1 }).lean();

    if (!vaccines || vaccines.length === 0) {
      const existingCount = await Vaccine.countDocuments();
      if (existingCount === 0) {
        await Vaccine.insertMany([...DOH_VACCINES, ...MATERNAL_VACCINES]);
        vaccines = await Vaccine.find(baseFilter).sort({ createdAt: 1 }).lean();
      }
    }

    if (!includeMaternal) {
      cachedVaccines = vaccines;
      lastVaccinesFetch = Date.now();
    }
    res.json({ vaccines });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Register new vaccine in masterlist
 * POST /api/vaccines
 */
async function createVaccine(req, res) {
  try {
    const { name, code, totalDoses, recommendedAgeWeeks, allowedSites, isMaternal, description, route, site, dosage, aliases, doses } = req.body;
    if (!name) return res.status(400).json({ error: 'Vaccine name is required.' });

    // Check if it already exists
    const { escapeRegex } = require('../utils/regexHelper');
    const existing = await Vaccine.findOne({ name: { $regex: new RegExp(`^${escapeRegex(String(name).trim())}$`, 'i') } });
    if (existing) {
      if (!existing.isActive) {
        existing.isActive = true;
        if (code !== undefined) existing.code = code;
        if (totalDoses !== undefined) existing.totalDoses = totalDoses;
        if (recommendedAgeWeeks !== undefined) existing.recommendedAgeWeeks = recommendedAgeWeeks;
        if (allowedSites !== undefined) existing.allowedSites = allowedSites;
        if (isMaternal !== undefined) existing.isMaternal = isMaternal;
        if (description !== undefined) existing.description = description;
        if (route !== undefined) existing.route = route;
        if (site !== undefined) existing.site = site;
        if (dosage !== undefined) existing.dosage = dosage;
        if (aliases !== undefined) existing.aliases = aliases;
        if (doses !== undefined) existing.doses = doses;
        await existing.save();
        invalidateVaccinesCache();
        return res.json({ vaccine: existing });
      }
      return res.status(400).json({ error: 'Vaccine already registered in the system.' });
    }

    const vaccine = await Vaccine.create({
      name,
      code: code || name.toLowerCase().replace(/[^a-z0-9]/g, ''),
      totalDoses: totalDoses || (Array.isArray(doses) && doses.length ? doses.length : 1),
      recommendedAgeWeeks,
      allowedSites: Array.isArray(allowedSites) && allowedSites.length ? allowedSites : (site ? [site] : []),
      isMaternal: Boolean(isMaternal),
      description: description || '',
      route: route || '',
      site: site || (Array.isArray(allowedSites) && allowedSites[0]) || '',
      dosage: dosage || '',
      aliases: aliases || [],
      doses: doses || []
    });
    invalidateVaccinesCache();

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'create',
      target: `Vaccine: ${vaccine.name}`,
      details: 'Added new vaccine type to system masterlist',
    });

    res.status(201).json({ vaccine });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Update vaccine details
 * PUT /api/vaccines/:id
 */
async function updateVaccine(req, res) {
  try {
    const { expectedWriteTS, name, code, totalDoses, recommendedAgeWeeks, allowedSites, isMaternal, description, route, site, dosage, aliases, doses, isActive } = req.body;
    await assertTimestampWriteAllowed(Vaccine, req.params.id, req.user, expectedWriteTS);
    const vaccine = await Vaccine.findById(req.params.id);
    if (!vaccine) return res.status(404).json({ error: 'Vaccine not found.' });

    if (name !== undefined) vaccine.name = name;
    if (code !== undefined) vaccine.code = code;
    if (totalDoses !== undefined) vaccine.totalDoses = totalDoses;
    if (recommendedAgeWeeks !== undefined) vaccine.recommendedAgeWeeks = recommendedAgeWeeks;
    if (allowedSites !== undefined) vaccine.allowedSites = allowedSites;
    if (isMaternal !== undefined) vaccine.isMaternal = isMaternal;
    if (description !== undefined) vaccine.description = description;
    if (route !== undefined) vaccine.route = route;
    if (site !== undefined) vaccine.site = site;
    if (dosage !== undefined) vaccine.dosage = dosage;
    if (aliases !== undefined) vaccine.aliases = aliases;
    if (doses !== undefined) vaccine.doses = doses;
    if (isActive !== undefined) vaccine.isActive = isActive;
    await vaccine.save();
    await commitWriteTimestamp(Vaccine, vaccine._id, req.user);
    invalidateVaccinesCache();

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: `Vaccine: ${vaccine.name}`,
      details: 'Updated vaccine type in system masterlist',
    });

    res.json({ vaccine });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Seed / Reset official Philippine DOH EPI Vaccine Masterlist
 * POST /api/vaccines/seed-doh
 */
async function seedDOHVaccines(req, res) {
  try {
    const { escapeRegex } = require('../utils/regexHelper');
    for (const vData of [...DOH_VACCINES, ...MATERNAL_VACCINES]) {
      const existing = await Vaccine.findOne({
        $or: [
          { code: vData.code },
          { name: { $regex: new RegExp(`^${escapeRegex(vData.name)}$`, 'i') } }
        ]
      });

      if (existing) {
        existing.name = vData.name;
        existing.code = vData.code;
        existing.totalDoses = vData.totalDoses;
        existing.recommendedAgeWeeks = vData.recommendedAgeWeeks;
        existing.allowedSites = vData.allowedSites;
        existing.isMaternal = Boolean(vData.isMaternal);
        existing.description = vData.description;
        existing.route = vData.route;
        existing.site = vData.site;
        existing.dosage = vData.dosage;
        existing.aliases = vData.aliases;
        existing.doses = vData.doses;
        existing.isActive = true;
        await existing.save();
      } else {
        await Vaccine.create(vData);
      }
    }

    invalidateVaccinesCache();

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'create',
      target: 'Vaccine Masterlist',
      details: 'Reset and synchronized official Philippine DOH EPI vaccine schedule',
    });

    const vaccines = await Vaccine.find({ isActive: true, isMaternal: { $ne: true } }).sort({ createdAt: 1 }).lean();
    res.json({ message: 'Official DOH EPI Vaccine Schedule loaded successfully.', vaccines });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Delete vaccine from masterlist
 * DELETE /api/vaccines/:id
 */
async function deleteVaccine(req, res) {
  try {
    await assertTimestampWriteAllowed(Vaccine, req.params.id, req.user);
    const vaccine = await Vaccine.findById(req.params.id);
    if (!vaccine) return res.status(404).json({ error: 'Vaccine not found.' });

    await Vaccine.findByIdAndDelete(req.params.id);
    invalidateVaccinesCache();

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'delete',
      target: `Vaccine: ${vaccine.name}`,
      details: 'Removed vaccine type from system masterlist',
    });

    res.json({ message: 'Vaccine removed successfully.' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

module.exports = {
  DOH_VACCINES,
  MATERNAL_VACCINES,
  getVaccines,
  createVaccine,
  updateVaccine,
  deleteVaccine,
  seedDOHVaccines,
};
