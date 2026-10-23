'use strict';
const express = require('express');
const Vaccine = require('../models/Vaccine');
const { protectRoute, requireRole } = require('../middleware/auth');
const { createAuditLog }            = require('../middleware/audit');

const router = express.Router();
router.use(protectRoute);

// ── Official Philippine DOH Expanded Program on Immunization (EPI) Schedule ──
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
    description: 'Injectable trivalent inactivated poliovirus vaccine conferring circulating systemic humoral immunity against polioviruses.',
    route: 'Intramuscular (IM)',
    site: 'Right Anterolateral Thigh',
    dosage: '0.5 mL',
    aliases: ['ipv', 'inactivated-polio'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 98, label: '14 Weeks (3½ mos)', recommendedAge: '3½ months (14 weeks)' },
      { dose: 2, dayOffset: 274, label: '9 Months', recommendedAge: '9 months' }
    ]
  },
  {
    name: 'PCV (Pneumococcal Conjugate)',
    code: 'pcv',
    description: 'Protects against invasive pneumococcal infections including bacteremic pneumonia, meningitis, and sepsis.',
    route: 'Intramuscular (IM)',
    site: 'Right Anterolateral Thigh',
    dosage: '0.5 mL',
    aliases: ['pcv', 'pneumococcal'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 42, label: '6 Weeks (1½ mos)', recommendedAge: '1½ months (6 weeks)' },
      { dose: 2, dayOffset: 70, label: '10 Weeks (2½ mos)', recommendedAge: '2½ months (10 weeks)' },
      { dose: 3, dayOffset: 98, label: '14 Weeks (3½ mos)', recommendedAge: '3½ months (14 weeks)' }
    ]
  },
  {
    name: 'Rotavirus Vaccine',
    code: 'rotavirus',
    description: 'Oral live attenuated vaccine protecting infants against severe, dehydrating rotavirus gastroenteritis and diarrhea.',
    route: 'Oral (PO)',
    site: 'Mouth (Oral Suspension)',
    dosage: '1.5 mL',
    aliases: ['rotavirus', 'rota'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 42, label: '6 Weeks (1½ mos)', recommendedAge: '1½ months (6 weeks)' },
      { dose: 2, dayOffset: 70, label: '10 Weeks (2½ mos)', recommendedAge: '2½ months (10 weeks)' }
    ]
  },
  {
    name: 'MMR (Measles, Mumps, Rubella)',
    code: 'mmr',
    description: 'Protects against Measles (Tigdas), Mumps (Biki), and Rubella (German Measles). Given as MCV1 and MCV2.',
    route: 'Subcutaneous (SC)',
    site: 'Upper Outer Arm (Deltoid)',
    dosage: '0.5 mL',
    aliases: ['mmr', 'mcv', 'measles'],
    isActive: true,
    doses: [
      { dose: 1, dayOffset: 274, label: '9 Months (MCV1)', recommendedAge: '9 months (MCV1)' },
      { dose: 2, dayOffset: 365, label: '12 Months (MCV2)', recommendedAge: '12 months / 1 yr (MCV2)' }
    ]
  }
];

// Helper to seed or update DOH vaccines in DB
async function seedDOHVaccines() {
  const results = [];
  for (const vData of DOH_VACCINES) {
    // Search by code, name, or aliases
    let existing = await Vaccine.findOne({
      $or: [
        { code: vData.code },
        { name: { $regex: new RegExp(`^${vData.name}$`, 'i') } },
        { aliases: { $in: [vData.code, ...(vData.aliases || [])] } }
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
      results.push(existing);
    } else {
      const created = await Vaccine.create(vData);
      results.push(created);
    }
  }
  return results;
}

// ── GET /api/vaccines ─────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    let vaccines = await Vaccine.find({ isActive: true }).sort({ name: 1 });
    // If no vaccines or only dummy non-DOH vaccines exist, automatically seed official DOH vaccines
    const hasDOH = vaccines.some(v => v.code === 'bcg' || v.code === 'pentavalent' || /bcg/i.test(v.name));
    if (vaccines.length === 0 || !hasDOH) {
      await seedDOHVaccines();
      vaccines = await Vaccine.find({ isActive: true }).sort({ name: 1 });
    }
    res.json({ vaccines });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/vaccines/seed-doh ──────────────────────────────
router.post('/seed-doh', requireRole('Admin', 'Midwife'), async (req, res) => {
  try {
    const seeded = await seedDOHVaccines();
    await createAuditLog({
      userId: req.user._id, username: req.user.username, role: req.user.role,
      action: 'create', target: 'DOH Vaccine Masterlist',
      details: `Initialized / synchronized ${seeded.length} official Philippine DOH EPI vaccines`,
    });
    res.json({ message: 'Philippine DOH EPI vaccine schedule loaded successfully.', count: seeded.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/vaccines ────────────────────────────────────────
router.post('/', requireRole('Admin', 'Midwife'), async (req, res) => {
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

    await createAuditLog({
      userId: req.user._id, username: req.user.username, role: req.user.role,
      action: 'create', target: `Vaccine: ${vaccine.name}`,
      details: `Added new vaccine type to system masterlist`,
    });

    res.status(201).json({ vaccine });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── PUT /api/vaccines/:id ───────────────────────────────────
router.put('/:id', requireRole('Admin', 'Midwife'), async (req, res) => {
  try {
    const { name, code, description, route, site, dosage, aliases, doses, isActive } = req.body;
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

    await createAuditLog({
      userId: req.user._id, username: req.user.username, role: req.user.role,
      action: 'edit', target: `Vaccine: ${vaccine.name}`,
      details: `Updated vaccine type in system masterlist`,
    });

    res.json({ vaccine });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/vaccines/:id ──────────────────────────────────
router.delete('/:id', requireRole('Admin', 'Midwife'), async (req, res) => {
  try {
    const vaccine = await Vaccine.findById(req.params.id);
    if (!vaccine) return res.status(404).json({ error: 'Vaccine not found.' });

    // Hard delete
    await Vaccine.findByIdAndDelete(req.params.id);

    await createAuditLog({
      userId: req.user._id, username: req.user.username, role: req.user.role,
      action: 'delete', target: `Vaccine: ${vaccine.name}`,
      details: `Removed vaccine type from system masterlist`,
    });

    res.json({ message: 'Vaccine removed successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
