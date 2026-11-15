'use strict';
const express = require('express');
const childrenController = require('../controllers/childrenController');
const { protectRoute, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

router.get('/', childrenController.getChildren);
router.get('/:id', childrenController.getChildById);

// Child modifications restricted to Midwife and Admin
router.post('/', requireRole('Midwife', 'Admin'), childrenController.createChild);
router.put('/:id', requireRole('Midwife', 'Admin'), childrenController.updateChild);
router.put('/:id/archive', requireRole('Midwife', 'Admin'), childrenController.archiveChild);
router.put('/:id/restore', requireRole('Midwife', 'Admin'), childrenController.restoreChild);
router.delete('/:id', requireRole('Midwife', 'Admin'), childrenController.deleteChild);

router.put('/:id/vaccines', requireRole('Midwife', 'Admin'), childrenController.syncVaccines);
router.post('/:id/schedule', requireRole('Midwife', 'Admin'), childrenController.addOrUpdateSchedule);
router.delete('/:id/schedule/:vaccineId/:dose', requireRole('Midwife', 'Admin'), childrenController.cancelSchedule);

module.exports = router;
