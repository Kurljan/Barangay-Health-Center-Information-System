'use strict';
const express = require('express');
const prenatalController = require('../controllers/prenatalController');
const { protectRoute, requirePermission } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

router.get('/', requirePermission('canReadMedical'), prenatalController.getPrenatalRecords);
router.get('/:id', requirePermission('canReadMedical'), prenatalController.getPrenatalRecordById);

// Patient modification restricted to Midwife and Admin-Midwife
router.post('/', requirePermission('canWriteMedical'), prenatalController.createPrenatalRecord);
router.put('/:id', requirePermission('canWriteMedical'), prenatalController.updatePrenatalRecord);
router.post('/:id/visits', requirePermission('canWriteMedical'), prenatalController.addVisit);
router.delete('/:id/visits/:visitId', requirePermission('canWriteMedical'), prenatalController.deleteVisit);
router.put('/:id/archive', requirePermission('canWriteMedical'), prenatalController.archivePrenatalRecord);

// Permanent deletion strictly Admin-Midwife
router.delete('/:id', requirePermission('canDeleteMedical'), prenatalController.deletePrenatalRecord);

module.exports = router;
