'use strict';
const Vaccine = require('../models/Vaccine');
const { createAuditLog } = require('../middleware/audit');
const { assertTimestampWriteAllowed, commitWriteTimestamp } = require('../utils/timestampConcurrency');

// Official Philippine DOH Expanded Program on Immunization (EPI) Schedule
const DOH_VACCINES = [
  {
    name: 'BCG (Bacille Calmette-Guérin)',
    code: 'bcg',
    description: 'Protects against severe extrapulmonary Tuberculosis, including TB meningitis and miliary TB.',
    route: 'Intradermal (ID)',
    site: 'Right Deltoid (Upper Arm)',
    dosage: '0.05 mL',
    aliases: ['bcg', 'tb'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 0, label: 'At Birth (within 24h)', recommendedAge: 'At Birth' }
    ]
  },
  {
    name: 'Hepatitis B (Birth Dose)',
    code: 'hepb',
    description: 'Protects against Hepatitis B virus infection and prevents vertical mother-to-infant transmission.',
    route: 'Intramuscular (IM)',
    site: 'Anterolateral Thigh (Vastus Lateralis)',
    dosage: '0.5 mL',
    aliases: ['hepb', 'hepa-b', 'hepb-birth'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 0, label: 'At Birth (<24h)', recommendedAge: 'At Birth (<24 hours)' }
    ]
  },
  {
    name: 'Pentavalent (DTP-HepB-Hib)',
    code: 'pentavalent',
    description: '5-in-1 combo protecting against Diphtheria, Tetanus, Pertussis (Whooping cough), Hepatitis B, and Haemophilus influenzae type B.',
    route: 'Intramuscular (IM)',
    site: 'Left Anterolateral Thigh',
    dosage: '0.5 mL',
    aliases: ['pentavalent', 'dpt', 'penta', 'dtp-hepb-hib'],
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
    description: 'Bivalent live attenuated oral vaccine protecting against Type 1 and Type 3 poliovirus paralysis.',
    route: 'Oral (PO)',
    site: 'Mouth (Oral Drops)',
    dosage: '2 drops',
    aliases: ['opv', 'polio', 'oral-polio'],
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
    description: 'Injectable trivalent inactivated poliovirus vaccine to boost systemic mucosal and humoral immunity.',
    route: 'Intramuscular (IM)',
    site: 'Right Anterolateral Thigh',
    dosage: '0.5 mL',
    aliases: ['ipv', 'injectable-polio'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 98, label: '14 Weeks (3½ mos)', recommendedAge: '3½ months (14 weeks)' },
      { dose: 2, dayOffset: 270, label: '9 Months', recommendedAge: '9 months' }
    ]
  },
  {
    name: 'PCV (Pneumococcal Conjugate Vaccine)',
    code: 'pcv',
    description: 'Protects against Streptococcus pneumoniae causing invasive pneumococcal disease, pneumonia, and bacteremia.',
    route: 'Intramuscular (IM)',
    site: 'Left Anterolateral Thigh',
    dosage: '0.5 mL',
    aliases: ['pcv', 'pneumococcal', 'pcv13'],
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
    description: 'Live viral vaccine for long-term immunity against Measles (Tigdas), Mumps (Beke), and Rubella (German Measles).',
    route: 'Subcutaneous (SC)',
    site: 'Upper Outer Triceps (Arm)',
    dosage: '0.5 mL',
    aliases: ['mmr', 'measles', 'mcv', 'tigdas'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 270, label: '9 Months (MCV1)', recommendedAge: '9 months' },
      { dose: 2, dayOffset: 365, label: '12 Months (MCV2)', recommendedAge: '12 months (1 year)' }
    ]
  },
  {
    name: 'Rotavirus Vaccine',
    code: 'rotavirus',
    description: 'Oral live vaccine protecting infants against severe rotavirus gastroenteritis and childhood dehydrating diarrhea.',
    route: 'Oral (PO)',
    site: 'Mouth (Oral Drops)',
    dosage: '1.5 mL',
    aliases: ['rotavirus', 'rota', 'rv'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 42, label: '6 Weeks (1½ mos)', recommendedAge: '1½ months (6 weeks)' },
      { dose: 2, dayOffset: 70, label: '10 Weeks (2½ mos)', recommendedAge: '2½ months (10 weeks)' }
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
    if (cachedVaccines && (Date.now() - lastVaccinesFetch < VACCINES_CACHE_TTL)) {
      return res.json({ vaccines: cachedVaccines });
    }

    let vaccines = await Vaccine.find({ isActive: true }).sort({ createdAt: 1 }).lean();

    if (!vaccines || vaccines.length === 0) {
      const existingCount = await Vaccine.countDocuments();
      if (existingCount === 0) {
        await Vaccine.insertMany(DOH_VACCINES);
        vaccines = await Vaccine.find({ isActive: true }).sort({ createdAt: 1 }).lean();
      }
    }

    cachedVaccines = vaccines;
    lastVaccinesFetch = Date.now();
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
    const { name, code, description, route, site, dosage, aliases, doses } = req.body;
    if (!name) return res.status(400).json({ error: 'Vaccine name is required.' });

    // Check if it already exists
    const existing = await Vaccine.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') } });
    if (existing) {
      if (!existing.isActive) {
        existing.isActive = true;
        if (code !== undefined) existing.code = code;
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
      description: description || '',
      route: route || '',
      site: site || '',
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
    const { expectedWriteTS, name, code, description, route, site, dosage, aliases, doses, isActive } = req.body;
    await assertTimestampWriteAllowed(Vaccine, req.params.id, req.user, expectedWriteTS);
    const vaccine = await Vaccine.findById(req.params.id);
    if (!vaccine) return res.status(404).json({ error: 'Vaccine not found.' });

    if (name !== undefined) vaccine.name = name;
    if (code !== undefined) vaccine.code = code;
    if (description !== undefined) vaccine.description = description;
    if (route !== undefined) vaccine.route = route;
    if (site !== undefined) vaccine.site = site;
    if (dosage !== undefined) vaccine.dosage = dosage;
    if (aliases !== undefined) vaccine.aliases = aliases;
    if (doses !== undefined) vaccine.doses = doses;
    if (isActive !== undefined) vaccine.isActive = isActive;
    await vaccine.save();
    await commitWriteTimestamp(Vaccine, vaccine._id);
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
    for (const vData of DOH_VACCINES) {
      const existing = await Vaccine.findOne({
        $or: [
          { code: vData.code },
          { name: { $regex: new RegExp(`^${vData.name}$`, 'i') } }
        ]
      });

      if (existing) {
        existing.name = vData.name;
        existing.code = vData.code;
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

    const vaccines = await Vaccine.find({ isActive: true }).sort({ createdAt: 1 }).lean();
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
  getVaccines,
  createVaccine,
  updateVaccine,
  deleteVaccine,
  seedDOHVaccines,
};
