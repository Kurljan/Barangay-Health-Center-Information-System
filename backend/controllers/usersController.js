'use strict';
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const OtpToken = require('../models/OtpToken');
const { sendNewAccountEmail, sendSuperAdminApprovalRequest } = require('../utils/mailer');
const { createAuditLog } = require('../middleware/audit');
const { invalidateUserAuthCache } = require('../middleware/auth');
const { escapeRegex } = require('../utils/regexHelper');
const {
  ADMIN_PROFESSIONS,
  SUPER_ADMIN_EMAIL,
  isSuperAdmin,
  getEffectiveProfession,
  getExpectedMasterCode,
} = require('../utils/permissions');
const { assertTimestampWriteAllowed, commitWriteTimestamp } = require('../utils/timestampConcurrency');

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

    const pNum = Math.max(1, Number(page) || 1);
    const lNum = Math.max(1, Number(limit) || 20);
    const [total, rawUsers] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('-passwordHash')
        .sort({ createdAt: -1 })
        .skip((pNum - 1) * lNum)
        .limit(lNum)
        .lean()
    ]);

    const users = rawUsers.map((u) => {
      const photoUrl = u.profilePhotoUrl || u.profilePhoto || null;
      return {
        ...u,
        profilePhotoUrl: photoUrl,
        profilePhoto: photoUrl,
      };
    });

    res.json({ users, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^09\d{9}$/;
const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;

/**
 * Create new user account
 * POST /api/users
 */
async function createUser(req, res) {
  try {
    const { name, username, password, role, profession, contact, email } = req.body;
    if (!name || !username || !password || !role) {
      return res.status(400).json({ error: 'Name, username, password, and role are required.' });
    }
    const cleanName = String(name).trim();
    const cleanUsername = String(username).toLowerCase().trim();
    const cleanEmail = email ? String(email).trim().toLowerCase() : '';
    const cleanContact = contact ? String(contact).trim() : '';

    if (/[0-9]/.test(cleanName)) {
      return res.status(400).json({ error: 'Full Name cannot contain numbers.' });
    }
    if (!USERNAME_REGEX.test(cleanUsername)) {
      return res.status(400).json({ error: 'Username must be 3–32 characters (letters, numbers, ., _, -).' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (cleanContact && !PHONE_REGEX.test(cleanContact)) {
      return res.status(400).json({ error: 'Contact number must be an 11-digit Philippine mobile number starting with 09.' });
    }
    if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const exists = await User.findOne({ username: cleanUsername });
    if (exists) return res.status(400).json({ error: 'Username already taken.' });

    const assignedProfession = role === 'Admin'
      ? (ADMIN_PROFESSIONS.includes(profession) ? profession : 'Midwife')
      : '';

    const user = await User.create({
      name: cleanName,
      username: cleanUsername,
      passwordHash: password,
      role,
      profession: assignedProfession,
      contact: cleanContact,
      email: cleanEmail,
      isFirstLogin: true,
      isOtpVerified: false,
      isGoogleVerified: false
    });

    // Send notification email to the client's email with login link only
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

async function verifySuperAdminCode(code) {
  if (!code) return false;
  const trimmed = String(code).trim().toUpperCase();
  const suPin = (process.env.SU_PIN || 'BHIS-MASTER-D8422-D403').trim().toUpperCase();
  if (trimmed === suPin) return true;
  const superAdmin = await User.findOne({ email: SUPER_ADMIN_EMAIL, role: 'Admin' }).select('_id username').lean();
  return trimmed === getExpectedMasterCode(superAdmin);
}

/**
 * Update user account details
 * PUT /api/users/:id
 */
async function updateUser(req, res) {
  try {
    const { expectedWriteTS, name, contact, role, profession, email, status, superAdminCode } = req.body;
    await assertTimestampWriteAllowed(User, req.params.id, req.user, expectedWriteTS);
    const targetUser = await User.findById(req.params.id).select('-passwordHash');
    if (!targetUser) return res.status(404).json({ error: 'User not found.' });

    const updates = {};
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName || /[0-9]/.test(cleanName)) {
        return res.status(400).json({ error: 'Full Name must be non-empty and cannot contain numbers.' });
      }
      updates.name = cleanName;
    }
    if (contact !== undefined) {
      const cleanContact = String(contact).trim();
      if (cleanContact && !PHONE_REGEX.test(cleanContact)) {
        return res.status(400).json({ error: 'Contact number must be an 11-digit Philippine mobile number starting with 09.' });
      }
      updates.contact = cleanContact;
    }
    if (role !== undefined) updates.role = role;
    if (email !== undefined) {
      const cleanEmail = email ? String(email).trim().toLowerCase() : '';
      if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (cleanEmail === SUPER_ADMIN_EMAIL && !isSuperAdmin(targetUser)) {
        return res.status(403).json({ error: 'This email address is reserved for the Super Administrator.' });
      }
      if (cleanEmail) {
        const dupEmail = await User.findOne({ email: cleanEmail, _id: { $ne: targetUser._id } }).select('_id').lean();
        if (dupEmail) {
          return res.status(400).json({ error: 'That email address is already linked to another staff account.' });
        }
      }
      updates.email = cleanEmail;
    }
    if (status !== undefined) updates.status = status;

    const isSelfEdit = String(req.user._id) === String(targetUser._id);
    if (!isSuperAdmin(req.user) && !isSelfEdit && targetUser.role === 'Admin') {
      return res.status(403).json({
        error: 'Access Denied: You can edit Midwife and BHW accounts as well as your own account, but only the Super Administrator can edit other Admin accounts.',
      });
    }

    const nextRole = role !== undefined ? role : targetUser.role;
    const currentEffectiveProf = getEffectiveProfession(targetUser);
    let pendingSuperAdminApproval = false;
    let requestedProfession = '';

    if (nextRole !== 'Admin') {
      updates.profession = '';
    } else if (profession !== undefined && ADMIN_PROFESSIONS.includes(profession)) {
      updates.profession = profession;
      updates.pendingProfession = { profession: '', codeHash: '', requestedBy: '', requestedAt: null, expiresAt: null };
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true, select: '-passwordHash' }
    );
    invalidateUserAuthCache(user._id);
    await commitWriteTimestamp(User, user._id, req.user);

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: pendingSuperAdminApproval
        ? `Updated user details; requested profession change to ${requestedProfession} (awaiting Super Admin confirmation)`
        : `Updated user details${updates.profession ? ` (Profession: ${updates.profession})` : ''}`,
    });

    if (pendingSuperAdminApproval) {
      return res.status(202).json({
        user,
        pendingSuperAdminApproval: true,
        requestedProfession,
        message: 'Profession change requires Super Admin (IT) confirmation. Enter the confirmation code sent to the Super Admin or the Master Control Code.',
      });
    }

    res.json({ user });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

/**
 * Confirm a pending profession change with Super Admin OTP or Master Control Code
 * POST /api/users/:id/confirm-profession
 */
async function confirmProfessionChange(req, res) {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ error: 'Confirmation code is required.' });

    const user = await User.findById(req.params.id).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (!user.pendingProfession || !user.pendingProfession.profession) {
      return res.status(400).json({ error: 'No pending profession change request for this user.' });
    }
    if (user.pendingProfession.expiresAt && new Date(user.pendingProfession.expiresAt) < new Date()) {
      return res.status(410).json({ error: 'Confirmation code expired. Please submit the profession change again.' });
    }

    const isMaster = await verifySuperAdminCode(code);
    const isOtpValid = user.pendingProfession.codeHash
      ? await bcrypt.compare(String(code).trim(), user.pendingProfession.codeHash)
      : false;

    if (!isMaster && !isOtpValid) {
      return res.status(403).json({ error: 'Invalid Super Admin confirmation code.' });
    }

    const nextProf = user.pendingProfession.profession;
    user.profession = nextProf;
    user.pendingProfession = { profession: '', codeHash: '', requestedBy: '', requestedAt: null, expiresAt: null };
    await user.save();
    invalidateUserAuthCache(user._id);
    await commitWriteTimestamp(User, user._id, req.user);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: `Confirmed Admin profession change to ${nextProf} via Super Admin authorization`,
    });

    res.json({
      user,
      message: `Profession updated to ${nextProf} after Super Admin confirmation.`,
    });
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
    await assertTimestampWriteAllowed(User, req.params.id, req.user, req.body?.expectedWriteTS);
    const user = await User.findById(req.params.id).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot change your own status.' });
    }
    if (!isSuperAdmin(req.user) && user.role === 'Admin') {
      return res.status(403).json({ error: 'Access Denied: Only the Super Administrator can archive or restore other Admin accounts.' });
    }

    user.status = user.status === 'Active' ? 'Archived' : 'Active';
    await user.save({ validateBeforeSave: false });
    invalidateUserAuthCache(user._id);
    await commitWriteTimestamp(User, user._id, req.user);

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
    res.status(err.status || 500).json({ error: err.message });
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
    if (!isSuperAdmin(req.user) && user.role === 'Admin' && user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access Denied: Only the Super Administrator can reset passwords for other Admin accounts.' });
    }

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
    if (!isSuperAdmin(req.user) && user.role === 'Admin' && user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access Denied: Only the Super Administrator can reset passwords for other Admin accounts.' });
    }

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
    await assertTimestampWriteAllowed(User, req.params.id, req.user);
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (!isSuperAdmin(req.user) && user.role === 'Admin' && user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access Denied: Only the Super Administrator can reset passwords for other Admin accounts.' });
    }
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }
    if (!isSuperAdmin(req.user) && user.role === 'Admin') {
      return res.status(403).json({ error: 'Access Denied: Only the Super Administrator can delete other Admin accounts.' });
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
    res.status(err.status || 500).json({ error: err.message });
  }
}

module.exports = {
  getUsers,
  createUser,
  updateUser,
  confirmProfessionChange,
  toggleUserStatus,
  resetPassword,
  generateTempPassword,
  deleteUser,
};
