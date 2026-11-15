'use strict';
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const OtpToken = require('../models/OtpToken');
const { sendNewAccountEmail } = require('../utils/mailer');
const { createAuditLog } = require('../middleware/audit');
const { invalidateUserAuthCache } = require('../middleware/auth');
const { escapeRegex } = require('../utils/regexHelper');

/**
 * Get all users with filters and pagination
 * GET /api/users
 */
async function getUsers(req, res) {
  try {
    const { search = '', role = 'all', status = 'all', page = 1, limit = 20 } = req.query;
    const filter = {};
    if (role !== 'all') filter.role = role;
    if (status !== 'all') filter.status = status;
    if (search && search.trim()) {
      const re = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: re }, { username: re }, { email: re }];
    }

    const [total, users] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('-passwordHash')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit))
        .lean()
    ]);

    res.json({ users, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Create new user account
 * POST /api/users
 */
async function createUser(req, res) {
  try {
    const { name, username, password, role, contact, email } = req.body;
    if (!name || !username || !password || !role) {
      return res.status(400).json({ error: 'Name, username, password, and role are required.' });
    }

    const exists = await User.findOne({ username: username.toLowerCase().trim() });
    if (exists) return res.status(400).json({ error: 'Username already taken.' });

    const user = await User.create({
      name,
      username,
      passwordHash: password,
      role,
      contact: contact || '',
      email: email ? email.trim().toLowerCase() : '',
      isFirstLogin: true,
      isOtpVerified: false,
      isGoogleVerified: false
    });

    // Send notification email to the client's email with login link only
    const cleanEmail = email ? email.trim().toLowerCase() : '';
    if (cleanEmail) {
      try {
        await sendNewAccountEmail({
          to: cleanEmail,
          name: user.name,
        });
      } catch (mailErr) {
        console.error('Failed to send account creation email:', mailErr.message);
      }
    }

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'create',
      target: `User: ${username}`,
      details: `Created ${role} account for ${name} (account email sent)`,
    });

    res.status(201).json({
      user,
      message: `Account created for ${name}. Notification email sent to client.`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Update user account details
 * PUT /api/users/:id
 */
async function updateUser(req, res) {
  try {
    const { name, contact, role, email, status } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (contact !== undefined) updates.contact = contact;
    if (role !== undefined) updates.role = role;
    if (email !== undefined) updates.email = email ? email.trim().toLowerCase() : '';
    if (status !== undefined) updates.status = status;

    const user = await User.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true, select: '-passwordHash' }
    );
    if (!user) return res.status(404).json({ error: 'User not found.' });
    invalidateUserAuthCache(user._id);

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: `Updated user details`,
    });

    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Toggle user status (Active <-> Archived)
 * PUT /api/users/:id/status
 */
async function toggleUserStatus(req, res) {
  try {
    const user = await User.findById(req.params.id).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot change your own status.' });
    }

    user.status = user.status === 'Active' ? 'Archived' : 'Active';
    await user.save({ validateBeforeSave: false });
    invalidateUserAuthCache(user._id);

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: user.status === 'Active' ? 'restore' : 'archive',
      target: `User: ${user.username}`,
      details: `User status changed to ${user.status}`,
    });

    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Admin reset password directly
 * PUT /api/users/:id/reset-password
 */
async function resetPassword(req, res) {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    user.passwordHash = newPassword; // pre('save') hashes it
    await user.save();

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'reset_password',
      target: `User: ${user.username}`,
      details: `Password reset by admin`,
    });

    res.json({ message: 'Password reset successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Generate secure temporary password (forces change on next login)
 * POST /api/users/:id/temp-password
 */
async function generateTempPassword(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    // Generate: 3 chars lowercase + 3 chars uppercase + 3 digits + 2 symbols
    const lower = 'abcdefghjkmnpqrstuvwxyz';
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const digits = '23456789';
    const symbols = '!@#$%';
    const pick = (set, n) => Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join('');
    const parts = pick(lower, 3) + pick(upper, 3) + pick(digits, 3) + pick(symbols, 2);
    const tempPassword = parts.split('').sort(() => Math.random() - 0.5).join('');

    user.passwordHash = tempPassword; // pre('save') hashes it
    user.mustChangePassword = true; // force change on next login
    await user.save();

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'reset_password',
      target: `User: ${user.username}`,
      details: `Admin generated temporary password — user must change on next login`,
    });

    res.json({
      message: `Temporary password generated. Share it securely with ${user.name}.`,
      tempPassword,
      mustChangePassword: true,
    });
  } catch (err) {
    console.error('[temp-password]', err.message);
    res.status(500).json({ error: err.message });
  }
}

/**
 * Permanently delete user
 * DELETE /api/users/:id
 */
async function deleteUser(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }

    await user.deleteOne();
    invalidateUserAuthCache(user._id);

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'delete',
      target: `User: ${user.username}`,
      details: `Permanently deleted user account`,
    });

    res.json({ message: 'User deleted.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getUsers,
  createUser,
  updateUser,
  toggleUserStatus,
  resetPassword,
  generateTempPassword,
  deleteUser,
};
