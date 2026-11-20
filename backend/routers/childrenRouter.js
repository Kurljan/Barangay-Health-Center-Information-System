'use strict';
const express = require('express');
const childrenController = require('../controllers/childrenController');
const { protectRoute, requirePermission } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

router.get('/', requirePermission('canReadMedical'), childrenController.getChildren);
router.get('/:id', requirePermission('canReadMedical'), childrenController.getChildById);

// Child modifications restricted to Midwife and Admin-Midwife
router.post('/', requirePermission('canWriteMedical'), childrenController.createChild);
router.put('/:id', requirePermission('canWriteMedical'), childrenController.updateChild);
router.put('/:id/archive', requirePermission('canWriteMedical'), childrenController.archiveChild);
router.put('/:id/restore', requirePermission('canWriteMedical'), childrenController.restoreChild);
router.delete('/:id', requirePermission('canDeleteMedical'), childrenController.deleteChild);

router.put('/:id/vaccines', requirePermission('canWriteMedical'), childrenController.syncVaccines);
router.post('/:id/schedule', requirePermission('canWriteMedical'), childrenController.addOrUpdateSchedule);
router.delete('/:id/schedule/:vaccineId/:dose', requirePermission('canWriteMedical'), childrenController.cancelSchedule);

module.exports = router;
