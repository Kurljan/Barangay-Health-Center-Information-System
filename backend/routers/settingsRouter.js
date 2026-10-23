'use strict';
const express = require('express');
const settingsController = require('../controllers/settingsController');
const { protectRoute, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', settingsController.getSettings);
router.put('/', protectRoute, requireRole('Admin'), settingsController.updateSettings);

module.exports = router;
