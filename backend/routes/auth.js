'use strict';
const express  = require('express');
const jwt      = require('jsonwebtoken');
const bcrypt   = require('bcryptjs');
const crypto   = require('crypto');
const nodemailer = require('nodemailer');
const User     = require('../models/User');
const PasswordResetToken = require('../models/PasswordResetToken');
const { protectRoute }   = require('../middleware/auth');
const { createAuditLog } = require('../middleware/audit');
const { OAuth2Client }   = require('google-auth-library');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const router = express.Router();

// ── Email transporter (lazy-init so startup doesn't fail if not configured) ──
function getMailer() {
  return nodemailer.createTransport({
    host:   process.env.EMAIL_HOST   || 'smtp.gmail.com',
    port:   Number(process.env.EMAIL_PORT || 587),
    secure: process.env.EMAIL_SECURE === 'true',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
}

// ── POST /api/auth/login ──────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const input = username.toLowerCase().trim();
    const user = await User.findOne({ 
      $or: [
        { username: input },
        { email: input }
      ]
    });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Account is inactive. Contact the administrator.' });
    }

    const match = await user.comparePassword(password);
    if (!match) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    // Update last login
    await User.updateOne({ _id: user._id }, { $set: { lastLogin: new Date() } });

    // Sign JWT
    const token = jwt.sign(
      { id: user._id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    createAuditLog({
      userId:   user._id,
      username: user.username,
      role:     user.role,
      action:   'login',
      target:   `User: ${user.username}`,
      details:  'User logged in successfully',
    }).catch(err => console.error('Audit log failed:', err.message));

    res.json({
      token,
      mustChangePassword: user.mustChangePassword || false,
      user: {
        id:                 user._id,
        name:               user.name,
        username:           user.username,
        email:              user.email || '',
        role:               user.role,
        contact:            user.contact,
        profilePhoto:       user.profilePhoto || null,
        mustChangePassword: user.mustChangePassword || false,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error during login.' });
  }
});

// ── POST /api/auth/google-login ───────────────────────────────
router.post('/google-login', async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ error: 'No Google token provided.' });

    const ticket = await googleClient.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const email = payload.email.toLowerCase().trim();

    // Look up user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'No account found with this Google email.' });
    }
    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Account is inactive.' });
    }

    // Update last login
    await User.updateOne({ _id: user._id }, { $set: { lastLogin: new Date() } });

    // Sign JWT
    const jwtToken = jwt.sign(
      { id: user._id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    createAuditLog({
      userId:   user._id,
      username: user.username,
      role:     user.role,
      action:   'login',
      target:   `User: ${user.username}`,
      details:  'User logged in via Google',
    }).catch(() => {});

    res.json({
      token: jwtToken,
      mustChangePassword: user.mustChangePassword || false,
      user: {
        id:                 user._id,
        name:               user.name,
        username:           user.username,
        email:              user.email || '',
        role:               user.role,
        contact:            user.contact,
        profilePhoto:       user.profilePhoto || null,
        mustChangePassword: user.mustChangePassword || false,
      },
    });
  } catch (err) {
    console.error('Google Auth Error:', err);
    res.status(401).json({ error: 'Invalid Google token.' });
  }
});

// ── GET /api/auth/google-config ───────────────────────────────
router.get('/google-config', (req, res) => {
  res.json({ clientId: process.env.GOOGLE_CLIENT_ID || '' });
});

// ── POST /api/auth/logout ─────────────────────────────────────
router.post('/logout', protectRoute, async (req, res) => {
  await createAuditLog({
    userId:   req.user._id,
    username: req.user.username,
    role:     req.user.role,
    action:   'logout',
    target:   `User: ${req.user.username}`,
    details:  'User logged out',
  });
  res.json({ message: 'Logged out successfully.' });
});

// ── GET /api/auth/me ──────────────────────────────────────────
router.get('/me', protectRoute, (req, res) => {
  res.json({ user: req.user });
});

// ── PUT /api/auth/change-username ─────────────────────────────
router.put('/change-username', protectRoute, async (req, res) => {
  try {
    const { newUsername, password } = req.body;
    if (!newUsername || !password) return res.status(400).json({ error: 'Username and password are required.' });

    const user = await User.findById(req.user._id);
    const match = await user.comparePassword(password);
    if (!match) return res.status(400).json({ error: 'Current password is incorrect.' });

    const exists = await User.findOne({ username: newUsername.toLowerCase().trim() });
    if (exists && exists._id.toString() !== user._id.toString()) {
      return res.status(400).json({ error: 'That username is already taken.' });
    }

    const old = user.username;
    user.username = newUsername.toLowerCase().trim();
    await user.save();

    await createAuditLog({
      userId: user._id, username: user.username, role: user.role,
      action: 'update', target: `User: ${old}`,
      details: `Changed username to ${user.username}`,
    });

    res.json({ message: 'Username updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
});

// ── PUT /api/auth/change-email ─────────────────────────────
router.put('/change-email', protectRoute, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findById(req.user._id);
    const match = await user.comparePassword(password);
    if (!match) {
      return res.status(400).json({ error: 'Incorrect password.' });
    }

    const old = user.email || 'None';
    user.email = email.toLowerCase().trim();
    await user.save();

    await createAuditLog({
      userId: user._id, username: user.username, role: user.role,
      action: 'update', target: `User: ${user.username}`,
      details: `Changed email from ${old} to ${user.email}`,
    });

    res.json({ message: 'Email updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
});

// ── PUT /api/auth/change-password ─────────────────────────────
router.put('/change-password', protectRoute, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new passwords are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user._id);
    const match = await user.comparePassword(currentPassword);
    if (!match) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    user.passwordHash = newPassword;   // pre('save') will hash it
    user.mustChangePassword = false;   // clear forced-change flag
    await user.save();

    await createAuditLog({
      userId:   user._id,
      username: user.username,
      role:     user.role,
      action:   'update',
      target:   `User: ${user.username}`,
      details:  'Password changed by user',
    });

    res.json({ message: 'Password changed successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
});

// ── PUT /api/auth/force-change-password ───────────────────────
// Called on first login when mustChangePassword=true; no current-password check
router.put('/force-change-password', protectRoute, async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user._id);
    user.passwordHash = newPassword;
    user.mustChangePassword = false;
    await user.save();

    await createAuditLog({
      userId:   user._id,
      username: user.username,
      role:     user.role,
      action:   'update',
      target:   `User: ${user.username}`,
      details:  'Forced password change completed on first login',
    });

    res.json({ message: 'Password updated. You can now access the system.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
});

// ── PUT /api/auth/upload-photo ────────────────────────────────
router.put('/upload-photo', protectRoute, async (req, res) => {
  try {
    const { photo } = req.body;
    if (!photo) return res.status(400).json({ error: 'No photo provided.' });
    if (!photo.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Invalid image format.' });
    }
    if (photo.length > 2 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image too large. Maximum 1.5MB.' });
    }
    await User.findByIdAndUpdate(req.user._id, { profilePhoto: photo });
    res.json({ message: 'Profile photo updated.', profilePhoto: photo });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
});

// ── DELETE /api/auth/remove-photo ─────────────────────────────
router.delete('/remove-photo', protectRoute, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { profilePhoto: null });
    res.json({ message: 'Profile photo removed.' });
  } catch (err) {
    res.status(500).json({ error: 'Server error.' });
  }
});

// ═══════════════════════════════════════════════════════════════
// WAY 1 — EMAIL-BASED TOKEN RESET
// ═══════════════════════════════════════════════════════════════

// ── POST /api/auth/forgot-password ───────────────────────────
// Public. Admin triggers on behalf of any user (provides username).
// In a real deployment the user could call this themselves via login page.
router.post('/forgot-password', protectRoute, async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required.' });

    const target = await User.findById(userId);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (!target.email) {
      return res.status(400).json({
        error: 'This user has no email address registered. Add one in Edit User first.',
      });
    }

    // Invalidate any previous tokens for this user
    await PasswordResetToken.deleteMany({ userId: target._id });

    // Generate a cryptographically secure 48-char hex token
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = await bcrypt.hash(rawToken, 8);
    const expiresAt = new Date(Date.now() + 25 * 60 * 1000); // 25 min

    await PasswordResetToken.create({ userId: target._id, tokenHash, expiresAt });

    const resetUrl = `${process.env.APP_URL || 'http://localhost:3000'}/app.html#/reset-password?token=${rawToken}&uid=${target._id}`;

    // Send email
    const mailer = getMailer();
    await mailer.sendMail({
      from:    process.env.EMAIL_FROM || 'BHIS System <noreply@bhis.local>',
      to:      target.email,
      subject: 'BHIS — Password Reset Request',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">
          <h2 style="color:#1a2538;">Password Reset — Kibalabag BHIS</h2>
          <p>Hello <strong>${target.name}</strong>,</p>
          <p>A password reset was requested for your account (<code>${target.username}</code>).</p>
          <p>Click the button below to set a new password. This link expires in <strong>25 minutes</strong>.</p>
          <a href="${resetUrl}" style="display:inline-block;margin:18px 0;padding:12px 28px;background:#1a2538;color:#fff;text-decoration:none;border-radius:6px;font-weight:600;">
            Reset My Password
          </a>
          <p style="color:#666;font-size:0.85rem;">If you did not request this, ignore this email. Your password will not change.</p>
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0;">
          <p style="color:#aaa;font-size:0.75rem;">Kibalabag Barangay Health Information System &mdash; Internal Use Only</p>
        </div>
      `,
    });

    await createAuditLog({
      userId:   req.user._id,
      username: req.user.username,
      role:     req.user.role,
      action:   'update',
      target:   `User: ${target.username}`,
      details:  `Password reset email sent to ${target.email}`,
    });

    res.json({ message: `Reset link sent to ${target.email}` });
  } catch (err) {
    console.error('[forgot-password]', err.message);
    if (err.code === 'EAUTH' || err.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'Email service not configured. Check .env EMAIL_* settings.' });
    }
    res.status(500).json({ error: 'Server error.' });
  }
});

// ── GET /api/auth/validate-reset-token ───────────────────────
// Public. Validate token before showing the reset form.
router.get('/validate-reset-token', async (req, res) => {
  try {
    const { token, uid } = req.query;
    if (!token || !uid) return res.status(400).json({ valid: false, error: 'Missing token or uid.' });

    const records = await PasswordResetToken.find({ userId: uid, used: false });
    for (const record of records) {
      const match = await bcrypt.compare(token, record.tokenHash);
      if (match) {
        if (new Date() > record.expiresAt) {
          return res.status(410).json({ valid: false, error: 'Reset link has expired.' });
        }
        return res.json({ valid: true });
      }
    }
    return res.status(404).json({ valid: false, error: 'Invalid or already-used reset link.' });
  } catch (err) {
    res.status(500).json({ valid: false, error: 'Server error.' });
  }
});

// ── POST /api/auth/reset-via-token ───────────────────────────
// Public. User submits new password with their token.
router.post('/reset-via-token', async (req, res) => {
  try {
    const { token, uid, newPassword } = req.body;
    if (!token || !uid || !newPassword) {
      return res.status(400).json({ error: 'Token, uid, and newPassword are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const records = await PasswordResetToken.find({ userId: uid, used: false });
    let matched = null;
    for (const record of records) {
      const match = await bcrypt.compare(token, record.tokenHash);
      if (match) { matched = record; break; }
    }

    if (!matched) {
      return res.status(404).json({ error: 'Invalid or already-used reset link.' });
    }
    if (new Date() > matched.expiresAt) {
      return res.status(410).json({ error: 'Reset link has expired.' });
    }

    // Mark token as used
    matched.used = true;
    await matched.save();

    // Set new password
    const user = await User.findById(uid);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    user.passwordHash = newPassword;
    user.mustChangePassword = false;
    await user.save();

    await createAuditLog({
      userId:   user._id,
      username: user.username,
      role:     user.role,
      action:   'update',
      target:   `User: ${user.username}`,
      details:  'Password reset via email token',
    });

    res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    console.error('[reset-via-token]', err.message);
    res.status(500).json({ error: 'Server error.' });
  }
});

module.exports = router;
