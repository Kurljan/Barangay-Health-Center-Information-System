'use strict';
const Settings = require('../models/Settings');
const { createAuditLog } = require('../middleware/audit');

/**
 * Get health center and barangay settings (Singleton)
 * GET /api/settings
 */
async function getSettings(req, res) {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({});
    }
    res.json({ settings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Update health center and barangay configuration
 * PUT /api/settings
 */
async function updateSettings(req, res) {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create(req.body);
    } else {
      Object.assign(settings, req.body);
      await settings.save();
    }

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: 'System Settings',
      details: 'Updated barangay configuration',
    });

    res.json({ settings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getSettings,
  updateSettings,
};
