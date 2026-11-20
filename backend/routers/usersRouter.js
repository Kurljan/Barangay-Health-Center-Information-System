'use strict';
const express = require('express');
const usersController = require('../controllers/usersController');
const { protectRoute, requirePermission } = require('../middleware/auth');

const router = express.Router();

// Allow any authenticated staff (Admin, Midwife, BHW) to get active clinical personnel list for vaccinator/provider dropdowns
router.get('/staff', protectRoute, async (req, res, next) => {
  try {
    const User = require('../models/User');
    const staff = await User.find({
      status: 'Active',
      $or: [
        { role: { $in: ['Midwife', 'BHW'] } },
        { role: 'Admin', profession: { $in: ['Midwife', 'BHW'] } },
      ],
    })
      .select('name role profession username contact email')
      .sort({ role: 1, name: 1 })
      .lean();
    res.json({ success: true, staff: staff || [] });
  } catch (err) {
    next(err);
  }
});

// Full User management below is strictly system-admin only
router.use(protectRoute, requirePermission('canManageSystem'));

router.get('/', usersController.getUsers);
router.post('/', usersController.createUser);
router.put('/:id', usersController.updateUser);
router.post('/:id/confirm-profession', usersController.confirmProfessionChange);
router.put('/:id/status', usersController.toggleUserStatus);
router.put('/:id/reset-password', usersController.resetPassword);
router.post('/:id/temp-password', usersController.generateTempPassword);
router.delete('/:id', usersController.deleteUser);

module.exports = router;
