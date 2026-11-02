'use strict';
const express = require('express');
const usersController = require('../controllers/usersController');
const { protectRoute, requireRole } = require('../middleware/auth');

const router = express.Router();

// Allow any authenticated staff (Admin, Midwife, BHW) to get active personnel list for vaccinator/provider dropdowns
router.get('/staff', protectRoute, async (req, res, next) => {
  try {
    const User = require('../models/User');
    const staff = await User.find({ status: 'Active' })
      .select('name role username contact email')
      .sort({ role: 1, name: 1 })
      .lean();
    res.json({ success: true, staff: staff || [] });
  } catch (err) {
    next(err);
  }
});

// Full User management below is strictly Admin-only
router.use(protectRoute, requireRole('Admin'));

router.get('/', usersController.getUsers);
router.post('/', usersController.createUser);
router.put('/:id', usersController.updateUser);
router.put('/:id/status', usersController.toggleUserStatus);
router.put('/:id/reset-password', usersController.resetPassword);
router.post('/:id/temp-password', usersController.generateTempPassword);
router.delete('/:id', usersController.deleteUser);

module.exports = router;
