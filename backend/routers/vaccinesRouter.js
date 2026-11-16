'use strict';
const express = require('express');
const vaccinesController = require('../controllers/vaccinesController');
const { protectRoute, requirePermission } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

router.get('/', requirePermission('canReadMedical'), vaccinesController.getVaccines);
router.post('/seed-doh', requirePermission('canWriteMedical'), vaccinesController.seedDOHVaccines);
router.post('/', requirePermission('canWriteMedical'), vaccinesController.createVaccine);
router.put('/:id', requirePermission('canWriteMedical'), vaccinesController.updateVaccine);
router.delete('/:id', requirePermission('canWriteMedical'), vaccinesController.deleteVaccine);

module.exports = router;
