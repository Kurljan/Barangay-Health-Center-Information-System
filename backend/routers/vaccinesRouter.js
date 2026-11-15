'use strict';
const express = require('express');
const vaccinesController = require('../controllers/vaccinesController');
const { protectRoute, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

router.get('/', vaccinesController.getVaccines);
router.post('/seed-doh', requireRole('Admin', 'Midwife'), vaccinesController.seedDOHVaccines);
router.post('/', requireRole('Admin', 'Midwife'), vaccinesController.createVaccine);
router.put('/:id', requireRole('Admin', 'Midwife'), vaccinesController.updateVaccine);
router.delete('/:id', requireRole('Admin', 'Midwife'), vaccinesController.deleteVaccine);

module.exports = router;
