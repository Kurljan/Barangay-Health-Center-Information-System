'use strict';
const express = require('express');
const Vaccine = require('../models/Vaccine');
const { protectRoute, requireRole } = require('../middleware/auth');
const { createAuditLog }            = require('../middleware/audit');

const router = express.Router();
router.use(protectRoute);

// ── GET /api/vaccines ─────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const vaccines = await Vaccine.find({ isActive: true }).sort({ name: 1 });
    res.json({ vaccines });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/vaccines ────────────────────────────────────────
router.post('/', requireRole('Admin', 'Midwife'), async (req, res) => {
  try {
    const { name, description, doses } = req.body;
    if (!name) return res.status(400).json({ error: 'Vaccine name is required.' });
    
    // Check if it already exists
    const existing = await Vaccine.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') } });
    if (existing) {
      if (!existing.isActive) {
        existing.isActive = true;
        if (doses) existing.doses = doses;
        await existing.save();
        return res.json({ vaccine: existing });
      }
      return res.status(400).json({ error: 'Vaccine already registered in the system.' });
    }

    const vaccine = await Vaccine.create({ name, description, doses: doses || [] });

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
    const { name, description, doses, isActive } = req.body;
    const vaccine = await Vaccine.findById(req.params.id);
    if (!vaccine) return res.status(404).json({ error: 'Vaccine not found.' });

    if (name !== undefined) vaccine.name = name;
    if (description !== undefined) vaccine.description = description;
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
