'use strict';
const express = require('express');
const prenatalController = require('../controllers/prenatalController');
const { protectRoute, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

router.get('/', prenatalController.getPrenatalRecords);
router.get('/:id', prenatalController.getPrenatalRecordById);

// Patient modification restricted to Midwife and Admin
router.post('/', requireRole('Midwife', 'Admin'), prenatalController.createPrenatalRecord);
router.put('/:id', requireRole('Midwife', 'Admin'), prenatalController.updatePrenatalRecord);
router.post('/:id/visits', requireRole('Midwife', 'Admin'), prenatalController.addVisit);
router.delete('/:id/visits/:visitId', requireRole('Midwife', 'Admin'), prenatalController.deleteVisit);
router.put('/:id/archive', requireRole('Midwife', 'Admin'), prenatalController.archivePrenatalRecord);

// Permanent deletion is strictly Admin-only
router.delete('/:id', requireRole('Admin'), prenatalController.deletePrenatalRecord);

module.exports = router;
