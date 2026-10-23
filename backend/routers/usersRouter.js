'use strict';
const express = require('express');
const usersController = require('../controllers/usersController');
const { protectRoute, requireRole } = require('../middleware/auth');

const router = express.Router();

// User management is strictly Admin-only
router.use(protectRoute, requireRole('Admin'));

router.get('/', usersController.getUsers);
router.post('/', usersController.createUser);
router.put('/:id', usersController.updateUser);
router.put('/:id/status', usersController.toggleUserStatus);
router.put('/:id/reset-password', usersController.resetPassword);
router.post('/:id/temp-password', usersController.generateTempPassword);
router.delete('/:id', usersController.deleteUser);

module.exports = router;
