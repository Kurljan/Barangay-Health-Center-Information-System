'use strict';
const express = require('express');
const { protectRoute } = require('../middleware/auth');
const { getPermissions } = require('../utils/permissions');
const { acquireReadSession, releaseReadSession } = require('../utils/timestampConcurrency');

const PrenatalPatient = require('../models/PrenatalPatient');
const Child = require('../models/Child');
const User = require('../models/User');
const Vaccine = require('../models/Vaccine');
const Settings = require('../models/Settings');
const Report = require('../models/Report');
const Purok = require('../models/Purok');

const RESOURCE_MAP = {
  prenatal: { model: PrenatalPatient, perm: 'canWriteMedical' },
  children: { model: Child, perm: 'canWriteMedical' },
  vaccines: { model: Vaccine, perm: 'canWriteMedical' },
  reports:  { model: Report, perm: 'canWriteMedical' },
  users:    { model: User, perm: 'canManageSystem' },
  settings: { model: Settings, perm: 'canManageSystem' },
  purok:    { model: Purok, perm: 'canManageSystem' },
};

const router = express.Router();
router.use(protectRoute);

router.post('/:resource/:id/acquire', async (req, res) => {
  try {
    const entry = RESOURCE_MAP[req.params.resource];
    if (!entry) return res.status(400).json({ error: 'Unknown resource.' });
    const perms = req.permissions || getPermissions(req.user);
    if (!perms[entry.perm]) {
      return res.status(403).json({ error: 'Access denied for this resource.' });
    }
    const result = await acquireReadSession(entry.model, req.params.id, req.user);
    if (result.notFound) return res.status(404).json({ error: 'Record not found.' });
    if (!result.acquired) {
      return res.status(409).json(result);
    }
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/:resource/:id/release', async (req, res) => {
  try {
    const entry = RESOURCE_MAP[req.params.resource];
    if (!entry) return res.status(400).json({ error: 'Unknown resource.' });
    await releaseReadSession(entry.model, req.params.id, req.user);
    return res.json({ released: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
