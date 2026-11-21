'use strict';
require('dotenv').config();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const OtpToken = require('../models/OtpToken');
const PasswordResetToken = require('../models/PasswordResetToken');
const { createAuditLog } = require('../middleware/audit');
const { invalidateUserAuthCache } = require('../middleware/auth');
const { getActiveConfig, invalidateConfigCache } = require('../utils/configHelper');
const Settings = require('../models/Settings');
const { getMailer, maskEmail, sendOtpEmail } = require('../utils/mailer');
const { sendSms, normalizePhNumber } = require('../utils/sms');
const { ADMIN_PROFESSIONS, SUPER_ADMIN_EMAIL, isSuperAdmin, getEffectiveProfession, getPermissions } = require('../utils/permissions');

function formatUserPayload(user) {
  const photoUrl = user.profilePhotoUrl || user.profilePhoto || null;
  return {
    id: user._id,
    name: user.name,
    username: user.username,
    email: user.email || '',
    role: user.role,
    profession: getEffectiveProfession(user),
    permissions: getPermissions(user),
    contact: user.contact || '',
    profilePhotoUrl: photoUrl,
    profilePhoto: photoUrl,
    mustChangePassword: user.mustChangePassword || false,
  };
}

function maskPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length >= 10) {
    const tail = digits.slice(-3);
    const head = digits.slice(0, 4);
    return `${head}••••${tail}`;
  }
  return phone;
}

/**
 * User Self-Registration
 * POST /api/auth/register
 */
async function register(req, res) {
  try {
    // Only authenticated Administrators can register accounts
    if (!req.user || req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Access denied. Only Administrators can register new accounts.' });
    }

    const { name, username, email, password, role, profession, contact } = req.body;
    if (!name || !username || !email || !password) {
      return res.status(400).json({ error: 'Name, username, email, and password are required.' });
    }

    const cleanUsername = username.toLowerCase().trim();
    const cleanEmail = email.toLowerCase().trim();

    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const userExists = await User.findOne({
      $or: [
        { username: cleanUsername },
        { email: cleanEmail },
      ]
    });

    if (userExists) {
      if (userExists.username === cleanUsername) {
        return res.status(400).json({ error: 'Username is already taken.' });
      }
      return res.status(400).json({ error: 'An account with this email address already exists.' });
    }

    const allowedRoles = ['Midwife', 'BHW', 'Admin'];
    const assignedRole = allowedRoles.includes(role) ? role : 'Midwife';
    const assignedProfession = assignedRole === 'Admin'
      ? (ADMIN_PROFESSIONS.includes(profession) ? profession : 'Midwife')
      : '';

    const user = await User.create({
      name: name.trim(),
      username: cleanUsername,
      email: cleanEmail,
      passwordHash: password,
      role: assignedRole,
      profession: assignedProfession,
      contact: contact ? contact.trim() : '',
      isFirstLogin: true,
      isOtpVerified: false,
      isGoogleVerified: false,
      status: 'Active',
    });

    // Generate first-login OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await bcrypt.hash(otp, 6);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await OtpToken.create({
      userId: user._id,
      email: cleanEmail,
      otpHash,
      purpose: 'FIRST_LOGIN',
      expiresAt,
    });

    // Send OTP email
    sendOtpEmail({
      to: cleanEmail,
      name: user.name,
      otp,
      purpose: 'FIRST_LOGIN',
    }).catch(err => console.error('Register OTP email error:', err.message));

    createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'create',
      target: `User: ${user.username}`,
      details: `User registered (${user.role}) — first login verification required`,
    }).catch(() => {});

    res.status(201).json({
      message: 'Account created! Verification code sent to your Gmail.',
      requiresFirstLoginVerification: true,
      userId: user._id,
      email: maskEmail(cleanEmail),
      rawEmail: cleanEmail,
      isOtpVerified: false,
      isGoogleVerified: false,
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Server error during registration.' });
  }
}

/**
 * Standard username/password login
 * POST /api/auth/login
 */
async function login(req, res) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const input = username.toLowerCase().trim();
    const user = await User.findOne({
      $or: [
        { username: input },
        { email: input },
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

    // Check if user requires first-login verification (OTP + Google Auth)
    const config = await getActiveConfig();
    const otpNeeded = config.email.enabled && !user.isOtpVerified && !!user.email;
    const googleNeeded = config.google.enabled && !user.isGoogleVerified;

    if (user.isFirstLogin && (otpNeeded || googleNeeded)) {
      if (otpNeeded) {
        try {
          const otp = Math.floor(100000 + Math.random() * 900000).toString();
          const otpHash = await bcrypt.hash(otp, 6);
          const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
          await OtpToken.deleteMany({ userId: user._id, purpose: 'FIRST_LOGIN' });
          await OtpToken.create({
            userId: user._id,
            email: user.email,
            otpHash,
            purpose: 'FIRST_LOGIN',
            expiresAt,
          });
          // Must be awaited: serverless (Vercel) freezes the function after the response is sent
          await sendOtpEmail({
            to: user.email,
            name: user.name,
            otp,
            purpose: 'FIRST_LOGIN',
          }).catch(err => console.error('Auto-login OTP email error:', err.message));
        } catch (e) {
          console.error('Error generating login OTP:', e.message);
        }
      }

      return res.json({
        requiresFirstLoginVerification: true,
        userId: user._id,
        email: maskEmail(user.email || ''),
        rawEmail: user.email,
        isOtpVerified: !config.email.enabled || user.isOtpVerified || false,
        isGoogleVerified: !config.google.enabled || user.isGoogleVerified || false,
        emailEnabled: config.email.enabled,
        googleEnabled: config.google.enabled,
        message: 'First login verification required.',
      });
    }

    // Update login status and timestamp
    await User.updateOne(
      { _id: user._id },
      { $set: { isFirstLogin: false, lastLogin: new Date(), isOnline: true, lastActive: new Date() } }
    );

    // Sign JWT
    const token = jwt.sign(
      { id: user._id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    await createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'login',
      target: `User: ${user.username}`,
      details: 'User logged in successfully',
    }).catch(err => console.error('Audit log failed:', err.message));

    res.json({
      token,
      mustChangePassword: user.mustChangePassword || false,
      user: formatUserPayload(user),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error during login.' });
  }
}

async function persistGoogleOAuthTokens({ accessToken, refreshToken, clientId, clientSecret }) {
  try {
    let settings = await Settings.findOne() || await Settings.create({});
    if (accessToken) {
      settings.googleCalendarAccessToken = accessToken;
      settings.googleDriveAccessToken = accessToken;
    }
    if (refreshToken) {
      settings.googleCalendarRefreshToken = refreshToken;
      settings.googleDriveRefreshToken = refreshToken;
    }
    if (clientId) {
      if (!settings.googleCalendarClientId) settings.googleCalendarClientId = clientId;
      if (!settings.googleDriveClientId) settings.googleDriveClientId = clientId;
    }
    if (clientSecret) {
      if (!settings.googleCalendarClientSecret) settings.googleCalendarClientSecret = clientSecret;
      if (!settings.googleDriveClientSecret) settings.googleDriveClientSecret = clientSecret;
    }
    await settings.save();
    invalidateConfigCache();
  } catch (err) {
    console.warn('persistGoogleOAuthTokens warning:', err.message);
  }
}

async function exchangeGoogleAuthCode(code, redirectUri, config) {
  const clientId = config.google.clientId;
  const clientSecret = config.google.clientSecret || process.env.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CALENDAR_CLIENT_SECRET || '';
  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth Client Secret is not configured on the server.');
  }
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || tokenData.error) {
    throw new Error(tokenData.error_description || tokenData.error || 'Failed to exchange Google authorization code.');
  }
  await persistGoogleOAuthTokens({
    accessToken: tokenData.access_token || '',
    refreshToken: tokenData.refresh_token || '',
    clientId,
    clientSecret,
  });
  return tokenData;
}

/**
 * Google OAuth2 Login
 * POST /api/auth/google-login
 */
async function googleLogin(req, res) {
  try {
    const { token, accessToken, code, redirectUri } = req.body;
    if (!token && !accessToken && !code) return res.status(400).json({ error: 'No Google token provided.' });

    const config = await getActiveConfig();
    if (!config.google.enabled || !config.google.clientId) {
      return res.status(403).json({ error: 'Google Sign-In is disabled by system administrator.' });
    }

    let email = '';
    let googleId = '';
    let effectiveIdToken = token || '';
    let effectiveAccessToken = accessToken || '';

    if (code) {
      const exchanged = await exchangeGoogleAuthCode(code, redirectUri || `${process.env.APP_URL || 'http://localhost:3000'}/staff/login`, config);
      effectiveIdToken = exchanged.id_token || '';
      effectiveAccessToken = exchanged.access_token || '';
    }

    if (effectiveIdToken) {
      const client = new OAuth2Client(config.google.clientId);
      const ticket = await client.verifyIdToken({
        idToken: effectiveIdToken,
        audience: config.google.clientId,
      });
      const payload = ticket.getPayload();
      email = (payload.email || '').toLowerCase().trim();
      googleId = payload.sub;
    } else {
      const infoRes = await fetch(`https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(effectiveAccessToken)}`);
      if (!infoRes.ok) {
        return res.status(401).json({ error: 'Invalid or expired Google access token.' });
      }
      const info = await infoRes.json();
      const tokenAud = (info.aud || info.azp || '').trim();
      if (tokenAud && tokenAud !== config.google.clientId) {
        return res.status(401).json({ error: 'Google token client mismatch.' });
      }
      email = (info.email || '').toLowerCase().trim();
      googleId = info.sub || '';
      if (!email) {
        return res.status(401).json({ error: 'Google account email not returned. Please grant email permission.' });
      }
    }

    // Look up user by googleId or email
    let user = await User.findOne({
      $or: [
        { googleId },
        { email }
      ]
    });

    if (!user) {
      return res.status(401).json({
        error: `No BHIS account is registered with ${email}. Please register an account first.`,
      });
    }

    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Account is inactive. Contact the administrator.' });
    }

    // Link Google info if not set
    if (!user.googleId) {
      user.googleId = googleId;
      user.googleEmail = email;
    }
    user.isGoogleVerified = true;

    // Check if user is in first login verification flow
    if (user.isFirstLogin) {
      if (!config.email.enabled || !user.email || user.isOtpVerified) {
        // Both OTP (or email disabled) and Google are now verified!
        user.isFirstLogin = false;
        user.lastLogin = new Date();
        await user.save();

        const jwtToken = jwt.sign(
          { id: user._id, username: user.username, role: user.role },
          process.env.JWT_SECRET,
          { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
        );

        createAuditLog({
          userId: user._id,
          username: user.username,
          role: user.role,
          action: 'login',
          target: `User: ${user.username}`,
          details: 'User completed first login verification and logged in via Google',
        }).catch(() => {});

        return res.json({
          token: jwtToken,
          mustChangePassword: user.mustChangePassword || false,
          user: formatUserPayload(user),
        });
      } else {
        // Google is verified, but OTP still required
        await user.save();
        if (user.email) {
          try {
            const otp = Math.floor(100000 + Math.random() * 900000).toString();
            const otpHash = await bcrypt.hash(otp, 6);
            const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
            await OtpToken.deleteMany({ userId: user._id, purpose: 'FIRST_LOGIN' });
            await OtpToken.create({
              userId: user._id,
              email: user.email,
              otpHash,
              purpose: 'FIRST_LOGIN',
              expiresAt,
            });
            sendOtpEmail({
              to: user.email,
              name: user.name,
              otp,
              purpose: 'FIRST_LOGIN',
            }).catch(err => console.error('Google login OTP email error:', err.message));
          } catch (e) {}
        }

        return res.json({
          requiresFirstLoginVerification: true,
          userId: user._id,
          email: maskEmail(user.email),
          rawEmail: user.email,
          isOtpVerified: false,
          isGoogleVerified: true,
          message: 'Google authenticated! Please enter the OTP sent to your Gmail to complete verification.',
        });
      }
    }

    // Normal Google Login (already completed first login)
    await user.save();
    await User.updateOne({ _id: user._id }, { $set: { lastLogin: new Date(), isOnline: true, lastActive: new Date() } });

    const jwtToken = jwt.sign(
      { id: user._id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'login',
      target: `User: ${user.username}`,
      details: 'User logged in via Google',
    }).catch(() => {});

    res.json({
      token: jwtToken,
      mustChangePassword: user.mustChangePassword || false,
      user: formatUserPayload(user),
    });
  } catch (err) {
    console.error('Google Auth Error:', err);
    res.status(401).json({ error: 'Invalid Google token or authentication failed.' });
  }
}

/**
 * Send / Resend First Login OTP
 * POST /api/auth/first-login/send-otp
 */
async function sendFirstLoginOtp(req, res) {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required.' });

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (!user.email) return res.status(400).json({ error: 'User has no email registered.' });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await bcrypt.hash(otp, 6);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await OtpToken.deleteMany({ userId: user._id, purpose: 'FIRST_LOGIN' });
    await OtpToken.create({
      userId: user._id,
      email: user.email,
      otpHash,
      purpose: 'FIRST_LOGIN',
      expiresAt,
    });

    await sendOtpEmail({
      to: user.email,
      name: user.name,
      otp,
      purpose: 'FIRST_LOGIN',
    });

    res.json({
      success: true,
      message: `Verification code sent to ${maskEmail(user.email)}.`,
      email: maskEmail(user.email),
    });
  } catch (err) {
    console.error('sendFirstLoginOtp error:', err.message);
    res.status(500).json({ error: 'Failed to send verification OTP.' });
  }
}

/**
 * Verify First Login OTP
 * POST /api/auth/first-login/verify-otp
 */
async function verifyFirstLoginOtp(req, res) {
  try {
    const { userId, otp } = req.body;
    if (!userId || !otp) {
      return res.status(400).json({ error: 'User ID and OTP code are required.' });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const records = await OtpToken.find({
      userId: user._id,
      purpose: 'FIRST_LOGIN',
      used: false,
    }).sort({ createdAt: -1 });

    let matchedRecord = null;
    for (const record of records) {
      if ((record.attempts || 0) >= 5) {
        continue;
      }
      const isMatch = await bcrypt.compare(otp.trim(), record.otpHash);
      if (isMatch) {
        matchedRecord = record;
        break;
      }
    }

    if (!matchedRecord) {
      const latestRecord = records[0];
      if (latestRecord) {
        latestRecord.attempts = (latestRecord.attempts || 0) + 1;
        if (latestRecord.attempts >= 5) {
          latestRecord.used = true;
          await latestRecord.save();
          return res.status(429).json({
            error: 'Too many incorrect attempts (5/5). This verification code has been invalidated. Please request a new one.',
          });
        }
        await latestRecord.save();
        const remaining = 5 - latestRecord.attempts;
        return res.status(400).json({
          error: `Invalid verification code. ${remaining} attempt(s) remaining.`,
        });
      }
      return res.status(400).json({ error: 'Invalid verification code.' });
    }

    if (new Date() > matchedRecord.expiresAt) {
      return res.status(410).json({ error: 'Verification code has expired. Please request a new one.' });
    }

    matchedRecord.used = true;
    await matchedRecord.save();

    user.isOtpVerified = true;

    // Check if Google is also verified or if Google authentication is disabled
    const config = await getActiveConfig();
    const isGoogleSatisfied = user.isGoogleVerified || !config.google.enabled;

    if (isGoogleSatisfied) {
      user.isFirstLogin = false;
      user.lastLogin = new Date();
      await user.save();

      const token = jwt.sign(
        { id: user._id, username: user.username, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
      );

      createAuditLog({
        userId: user._id,
        username: user.username,
        role: user.role,
        action: 'login',
        target: `User: ${user.username}`,
        details: 'First login verification completed (OTP + Google Auth)',
      }).catch(() => {});

      return res.json({
        verified: true,
        complete: true,
        token,
        user: formatUserPayload(user),
      });
    }

    await user.save();
    return res.json({
      verified: true,
      complete: false,
      isOtpVerified: true,
      isGoogleVerified: false,
      message: 'OTP verified successfully! Please complete Google Authentication to finish setup.',
    });
  } catch (err) {
    console.error('verifyFirstLoginOtp error:', err);
    res.status(500).json({ error: 'Server error during OTP verification.' });
  }
}

/**
 * Verify First Login Google Auth
 * POST /api/auth/first-login/verify-google
 */
async function verifyFirstLoginGoogle(req, res) {
  try {
    const { userId, token } = req.body;
    if (!userId || !token) {
      return res.status(400).json({ error: 'User ID and Google token are required.' });
    }

    const config = await getActiveConfig();
    if (!config.google.enabled || !config.google.clientId) {
      return res.status(403).json({ error: 'Google verification is disabled by system administrator.' });
    }

    const client = new OAuth2Client(config.google.clientId);
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: config.google.clientId,
    });
    const payload = ticket.getPayload();
    const googleEmail = payload.email.toLowerCase().trim();
    const googleId = payload.sub;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Account is inactive. Please contact the administrator.' });
    }
    if (!user.isFirstLogin) {
      return res.status(403).json({ error: 'First-login verification is already completed. Please use normal sign in.' });
    }
    if (user.email && user.email.toLowerCase().trim() !== googleEmail) {
      return res.status(403).json({ error: 'Google account email does not match the registered email for this staff account.' });
    }

    // Link Google ID and email
    user.googleId = googleId;
    user.googleEmail = googleEmail;
    user.isGoogleVerified = true;

    // Check if OTP is also verified (or email service is disabled / user has no email)
    if (!config.email.enabled || !user.email || user.isOtpVerified) {
      user.isFirstLogin = false;
      user.lastLogin = new Date();
      await user.save();

      const jwtToken = jwt.sign(
        { id: user._id, username: user.username, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
      );

      createAuditLog({
        userId: user._id,
        username: user.username,
        role: user.role,
        action: 'login',
        target: `User: ${user.username}`,
        details: 'First login verification completed (OTP + Google Auth)',
      }).catch(() => {});

      return res.json({
        verified: true,
        complete: true,
        token: jwtToken,
        user: formatUserPayload(user),
      });
    }

    await user.save();
    return res.json({
      verified: true,
      complete: false,
      isGoogleVerified: true,
      isOtpVerified: false,
      message: 'Google Authentication verified! Please verify your Gmail OTP to finish setup.',
    });
  } catch (err) {
    console.error('verifyFirstLoginGoogle error:', err);
    res.status(401).json({ error: 'Invalid Google token or authentication failed.' });
  }
}

/**
 * Send Password Reset OTP via Gmail or SMS (TextBee / Semaphore)
 * POST /api/auth/forgot-password-otp/send
 */
async function sendForgotPasswordOtp(req, res) {
  try {
    const config = await getActiveConfig();
    const { identifier, channel = 'email', phone = '' } = req.body || {};
    const mode = String(channel || 'email').toLowerCase() === 'sms' ? 'sms' : 'email';

    if (mode === 'sms' && !config.sms.enabled) {
      return res.status(403).json({ error: 'Password reset via SMS is currently disabled by the system administrator.' });
    }
    if (mode === 'email' && !config.email.enabled) {
      return res.status(403).json({ error: 'Password reset via email is currently disabled by the system administrator.' });
    }

    if (!identifier && !phone) {
      return res.status(400).json({
        error: mode === 'sms'
          ? 'Please enter your username and mobile number.'
          : 'Please enter your username or registered email address.',
      });
    }

    const cleanInput = String(identifier || phone || '').toLowerCase().trim();
    const digitsOnly = cleanInput.replace(/\D/g, '');
    const last10 = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : '';

    const orConditions = [
      { username: cleanInput },
      { email: cleanInput },
    ];
    if (last10) {
      orConditions.push({ contact: new RegExp(last10 + '$') });
    }
    if (phone && String(phone).trim()) {
      const pDigits = String(phone).replace(/\D/g, '');
      const pLast10 = pDigits.length >= 10 ? pDigits.slice(-10) : '';
      if (pLast10) {
        orConditions.push({ contact: new RegExp(pLast10 + '$') });
      }
    }

    const user = await User.findOne({ $or: orConditions });

    if (!user) {
      return res.status(404).json({
        error: mode === 'sms'
          ? 'No user account found with that username or mobile number.'
          : 'No user account found with that username or email.',
      });
    }

    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Account is inactive. Please contact the administrator.' });
    }

    // Invalidate existing forgot-password OTPs for this user
    await OtpToken.deleteMany({ userId: user._id, purpose: 'FORGOT_PASSWORD' });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await bcrypt.hash(otp, 6);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    if (mode === 'sms') {
      const registeredContact = user.contact && String(user.contact).trim() ? String(user.contact).trim() : '';
      if (!registeredContact) {
        return res.status(400).json({
          error: 'This account has no registered mobile number. Please use Gmail OTP or contact your System Administrator.',
        });
      }
      const normalizedRegistered = normalizePhNumber(registeredContact);
      if (phone && String(phone).trim()) {
        const normalizedProvided = normalizePhNumber(String(phone).trim());
        if (!normalizedProvided || normalizedProvided !== normalizedRegistered) {
          return res.status(403).json({
            error: 'The mobile number provided does not match the registered contact number for this account.',
          });
        }
      }
      const targetPhone = registeredContact;
      if (!normalizedRegistered) {
        return res.status(400).json({
          error: 'Registered mobile number on this account is invalid. Please contact your System Administrator.',
        });
      }

      await OtpToken.create({
        userId: user._id,
        email: user.email || targetPhone,
        otpHash,
        purpose: 'FORGOT_PASSWORD',
        expiresAt,
      });

      const smsMessage = `BHIS Password Reset: Hi ${user.name || user.username}, your 6-digit verification OTP code is ${otp}. Valid for 15 minutes. Do not share this code.`;
      await sendSms({
        to: targetPhone,
        message: smsMessage,
      });

      const maskedPhone = maskPhone(targetPhone);

      createAuditLog({
        userId: user._id,
        username: user.username,
        role: user.role,
        action: 'update',
        target: `User: ${user.username}`,
        details: `Password reset OTP requested and sent via SMS to ${maskedPhone}`,
      }).catch(() => {});

      return res.json({
        success: true,
        channel: 'sms',
        message: `A 6-digit verification OTP code was sent via SMS to ${maskedPhone}.`,
        userId: user._id,
        email: maskedPhone,
        target: maskedPhone,
      });
    }

    // Default: Email (Gmail) OTP flow
    if (!user.email) {
      return res.status(400).json({ error: 'This user account has no registered email. Please use the SMS option or contact an administrator.' });
    }

    await OtpToken.create({
      userId: user._id,
      email: user.email,
      otpHash,
      purpose: 'FORGOT_PASSWORD',
      expiresAt,
    });

    await sendOtpEmail({
      to: user.email,
      name: user.name,
      otp,
      purpose: 'FORGOT_PASSWORD',
    });

    createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: `Password reset OTP requested and sent to ${maskEmail(user.email)}`,
    }).catch(() => {});

    res.json({
      success: true,
      channel: 'email',
      message: `A 6-digit verification OTP code was sent to ${maskEmail(user.email)}.`,
      userId: user._id,
      email: maskEmail(user.email),
      target: maskEmail(user.email),
    });
  } catch (err) {
    console.error('sendForgotPasswordOtp error:', err.message);
    if (err.code === 'EAUTH' || err.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'Email service error. Please contact the administrator.' });
    }
    res.status(500).json({ error: err.message || 'Server error while sending password reset OTP.' });
  }
}

/**
 * Step 2a: Verify OTP only (does NOT change password yet)
 * POST /api/auth/forgot-password-otp/verify-otp
 * Returns a short-lived resetToken the client must present to do-reset.
 */
async function verifyForgotPasswordOtp(req, res) {
  try {
    const config = await getActiveConfig();
    if (!config.email.enabled && !config.sms.enabled) {
      return res.status(403).json({ error: 'Password reset is currently disabled by the system administrator.' });
    }

    const { userId, otp, channel = 'email' } = req.body;
    if (!userId || !otp) {
      return res.status(400).json({ error: 'User ID and OTP code are required.' });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const records = await OtpToken.find({
      userId: user._id,
      purpose: 'FORGOT_PASSWORD',
      used: false,
    }).sort({ createdAt: -1 });

    let matchedRecord = null;
    for (const record of records) {
      if ((record.attempts || 0) >= 5) {
        continue;
      }
      const isMatch = await bcrypt.compare(otp.trim(), record.otpHash);
      if (isMatch) { matchedRecord = record; break; }
    }

    if (!matchedRecord) {
      // Increment attempt counter on the latest active OTP token
      const latestRecord = records[0];
      if (latestRecord) {
        latestRecord.attempts = (latestRecord.attempts || 0) + 1;
        if (latestRecord.attempts >= 5) {
          latestRecord.used = true;
          await latestRecord.save();
          return res.status(429).json({
            error: 'Too many incorrect attempts (5/5). This OTP code has been invalidated for security. Please request a new code.',
          });
        }
        await latestRecord.save();
        const remaining = 5 - latestRecord.attempts;
        return res.status(400).json({
          error: `Invalid or incorrect OTP code. ${remaining} attempt(s) remaining.`,
        });
      }
      return res.status(400).json({ error: 'Invalid or incorrect OTP code.' });
    }

    if (new Date() > matchedRecord.expiresAt) {
      return res.status(410).json({ error: 'OTP code has expired. Please request a new code.' });
    }

    // Mark OTP as used immediately so it cannot be reused
    matchedRecord.used = true;
    await matchedRecord.save();

    // Issue a short-lived password-reset JWT (5 minutes) so only this verified
    // user can proceed to the change-password step.
    const resetToken = jwt.sign(
      { sub: user._id.toString(), purpose: 'FORGOT_PASSWORD_RESET', channel: channel === 'sms' ? 'sms' : 'email' },
      process.env.JWT_SECRET,
      { expiresIn: '5m' }
    );

    res.json({
      success: true,
      resetToken,
      message: 'OTP verified! You may now set your new password.',
    });
  } catch (err) {
    console.error('verifyForgotPasswordOtp error:', err);
    res.status(500).json({ error: 'Server error while verifying OTP.' });
  }
}

/**
 * Step 2b: Set new password using the resetToken from verifyForgotPasswordOtp
 * POST /api/auth/forgot-password-otp/do-reset
 */
async function doResetPassword(req, res) {
  try {
    const config = await getActiveConfig();
    if (!config.email.enabled && !config.sms.enabled) {
      return res.status(403).json({ error: 'Password reset is currently disabled by the system administrator.' });
    }

    const { resetToken, newPassword } = req.body;
    if (!resetToken || !newPassword) {
      return res.status(400).json({ error: 'Reset token and new password are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    let payload;
    try {
      payload = jwt.verify(resetToken, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch (e) {
      return res.status(401).json({ error: 'Reset session expired or invalid. Please start over.' });
    }

    if (payload.purpose !== 'FORGOT_PASSWORD_RESET') {
      return res.status(401).json({ error: 'Invalid reset token.' });
    }

    const user = await User.findById(payload.sub);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    user.passwordHash = newPassword; // pre('save') hashes it
    user.mustChangePassword = false;
    await user.save();
    invalidateUserAuthCache(user._id);

    createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: `Password successfully reset via ${payload.channel === 'sms' ? 'SMS OTP' : 'Gmail OTP'}`,
    }).catch(() => {});

    res.json({
      success: true,
      message: 'Password reset successfully! You can now sign in with your new password.',
    });
  } catch (err) {
    console.error('doResetPassword error:', err);
    res.status(500).json({ error: 'Server error while resetting password.' });
  }
}

/**
 * LEGACY: Verify OTP and Reset Password in one step (kept for backward compat)
 * POST /api/auth/forgot-password-otp/verify-reset
 */
async function verifyResetPasswordOtp(req, res) {
  try {
    const config = await getActiveConfig();
    if (!config.email.enabled && !config.sms.enabled) {
      return res.status(403).json({ error: 'Password reset is currently disabled by the system administrator.' });
    }

    const { userId, otp, newPassword } = req.body;
    if (!userId || !otp || !newPassword) {
      return res.status(400).json({ error: 'User ID, OTP code, and new password are required.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const records = await OtpToken.find({
      userId: user._id,
      purpose: 'FORGOT_PASSWORD',
      used: false,
    }).sort({ createdAt: -1 });

    let matchedRecord = null;
    for (const record of records) {
      const isMatch = await bcrypt.compare(otp.trim(), record.otpHash);
      if (isMatch) { matchedRecord = record; break; }
    }

    if (!matchedRecord) {
      return res.status(400).json({ error: 'Invalid or incorrect OTP code.' });
    }
    if (new Date() > matchedRecord.expiresAt) {
      return res.status(410).json({ error: 'OTP code has expired. Please request a new code.' });
    }

    matchedRecord.used = true;
    await matchedRecord.save();

    user.passwordHash = newPassword;
    user.mustChangePassword = false;
    await user.save();
    invalidateUserAuthCache(user._id);

    createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: 'Password successfully reset via Gmail OTP',
    }).catch(() => {});

    res.json({
      success: true,
      message: 'Password reset successfully! You can now sign in with your new password.',
    });
  } catch (err) {
    console.error('verifyResetPasswordOtp error:', err);
    res.status(500).json({ error: 'Server error while resetting password.' });
  }
}

/**
 * Get Google client ID config
 * GET /api/auth/google-config
 */
async function getGoogleConfig(req, res) {
  try {
    const config = await getActiveConfig();
    res.json({
      enabled: config.google.enabled && !!config.google.clientId,
      clientId: config.google.enabled ? config.google.clientId : '',
      isConfigured: !!config.google.clientId,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Logout
 * POST /api/auth/logout
 */
async function logout(req, res) {
  if (req.user && req.user._id) {
    await User.updateOne(
      { _id: req.user._id },
      { $set: { isOnline: false, lastActive: new Date(Date.now() - 3600000) } }
    ).catch(() => {});
  }
  await createAuditLog({
    userId: req.user._id,
    username: req.user.username,
    role: req.user.role,
    action: 'logout',
    target: `User: ${req.user.username}`,
    details: 'User logged out',
  });
  res.json({ message: 'Logged out successfully.' });
}

/**
 * Get current authenticated user
 * GET /api/auth/me
 */
function getMe(req, res) {
  res.json({ user: formatUserPayload(req.user) });
}

/**
 * Change username
 * PUT /api/auth/change-username
 */
async function changeUsername(req, res) {
  try {
    const cleanUsername = String(req.body?.newUsername || '').toLowerCase().trim().replace(/^@+/, '');
    if (!cleanUsername) return res.status(400).json({ error: 'New username is required.' });

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const exists = await User.findOne({ username: cleanUsername });
    if (exists && exists._id.toString() !== user._id.toString()) {
      return res.status(400).json({ error: 'That username is already taken.' });
    }

    const old = user.username;
    user.username = cleanUsername;
    await user.save();
    invalidateUserAuthCache(user._id);

    await createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'update',
      target: `User: ${old}`,
      details: `Changed username to ${user.username}`,
    });

    res.json({ message: 'Username updated successfully.', username: user.username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
}

/**
 * Change email
 * PUT /api/auth/change-email
 */
async function changeEmail(req, res) {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: 'Email is required.' });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const cleanNewEmail = String(email).toLowerCase().trim();
    if (cleanNewEmail === SUPER_ADMIN_EMAIL && !isSuperAdmin(user)) {
      return res.status(403).json({ error: 'This email address is reserved for the Super Administrator.' });
    }
    const existingEmailUser = await User.findOne({ email: cleanNewEmail, _id: { $ne: user._id } }).select('_id').lean();
    if (existingEmailUser) {
      return res.status(400).json({ error: 'That email address is already linked to another account.' });
    }

    const old = user.email || 'None';
    user.email = cleanNewEmail;
    await user.save();
    invalidateUserAuthCache(user._id);

    await createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: `Changed email from ${old} to ${user.email}`,
    });

    res.json({ message: 'Email updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
}

/**
 * Update personal profile (Name, Contact Number, and Admin Role+Profession)
 * PUT /api/auth/update-profile
 */
async function updateProfile(req, res) {
  try {
    const { name, contact, role, profession } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const oldName = user.name;
    const oldContact = user.contact || '';
    const oldProf = user.profession || '';

    if (name !== undefined && String(name).trim()) {
      const cleanName = String(name).trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        return res.status(400).json({ error: 'Full Name must be between 2 and 80 characters.' });
      }
      if (/[^A-Za-zÀ-ÿ '\-.]/.test(cleanName)) {
        return res.status(400).json({ error: 'Full Name can only contain letters, spaces, hyphens, apostrophes, and periods.' });
      }
      user.name = cleanName;
    }
    if (contact !== undefined) {
      user.contact = String(contact).trim();
    }
    if (user.role === 'Admin' && profession !== undefined) {
      if (ADMIN_PROFESSIONS.includes(profession)) {
        user.profession = profession;
      } else if (profession === '') {
        user.profession = '';
      }
    }

    await user.save();
    invalidateUserAuthCache(user._id);

    await createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: `Updated personal profile (Name: "${oldName}" -> "${user.name}", Profession: "${oldProf}" -> "${user.profession || ''}", Contact: "${oldContact}" -> "${user.contact}")`,
    });

    res.json({
      message: 'Profile & role+profession updated successfully.',
      user: formatUserPayload(user),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error while updating profile.' });
  }
}

/**
 * Change password
 * PUT /api/auth/change-password
 */
async function changePassword(req, res) {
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

    user.passwordHash = newPassword; // pre('save') hashes it
    user.mustChangePassword = false;
    await user.save();
    invalidateUserAuthCache(user._id);

    await createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: 'Password changed by user',
    });

    let emailSent = false;
    if (user.email) {
      try {
        const config = await getActiveConfig();
        if (config.email.enabled) {
          const mailer = await getMailer();
          if (mailer && mailer.transport) {
            await mailer.transport.sendMail({
              from: config.email.from || `BHIS System <${config.email.user}>`,
              to: user.email,
              subject: '[BHIS Security Confirmation] Your Password Was Changed',
              html: `
                <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
                  <h2 style="color:#0e382c;margin:0 0 12px;">Password Changed Confirmation</h2>
                  <p style="color:#334155;font-size:14px;line-height:1.5;">
                    Hello <strong>${user.name || user.username}</strong>,
                  </p>
                  <p style="color:#334155;font-size:14px;line-height:1.5;">
                    Your Barangay Health Information System (BHIS) account password for <strong>@${user.username}</strong> was updated on <strong>${new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</strong>.
                  </p>
                  <p style="color:#64748b;font-size:12px;margin-top:16px;">
                    If you did not authorize this change, please contact your System Administrator immediately.
                  </p>
                </div>
              `,
            });
            emailSent = true;
          }
        }
      } catch (mailErr) {
        console.warn('Password change confirmation email error:', mailErr.message);
      }
    }

    res.json({
      message: emailSent
        ? `Password changed successfully. A confirmation email was sent to ${maskEmail(user.email)}.`
        : 'Password changed successfully.',
      emailSent,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
}

/**
 * Force password change on first login
 * PUT /api/auth/force-change-password
 */
async function forceChangePassword(req, res) {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user._id);
    user.passwordHash = newPassword;
    user.mustChangePassword = false;
    await user.save();
    invalidateUserAuthCache(user._id);

    await createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: 'Forced password change completed on first login',
    });

    res.json({ message: 'Password updated. You can now access the system.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
}

/**
 * Upload profile photo
 * PUT /api/auth/upload-photo
 */
async function uploadPhoto(req, res) {
  try {
    const { photo } = req.body;
    if (!photo) return res.status(400).json({ error: 'No photo provided.' });
    let photoUrl = String(photo).trim();

    if (photoUrl.startsWith('data:image/')) {
      if (photoUrl.length > 2 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image too large. Maximum 1.5MB.' });
      }
      const match = photoUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (!match) {
        return res.status(400).json({ error: 'Invalid image format.' });
      }
      const rawExt = match[1].toLowerCase().replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '');
      const ext = ['jpg', 'png', 'webp', 'gif', 'svg'].includes(rawExt) ? rawExt : 'png';
      const buf = Buffer.from(match[2], 'base64');
      try {
        const fs = require('fs');
        const path = require('path');
        const avatarsDir = path.join(__dirname, '..', '..', 'public', 'uploads', 'avatars');
        fs.mkdirSync(avatarsDir, { recursive: true });
        const fileName = `avatar_${req.user._id}.${ext}`;
        fs.writeFileSync(path.join(avatarsDir, fileName), buf);
        photoUrl = `/uploads/avatars/${fileName}?v=${Date.now()}`;
      } catch (fsErr) {
        // Fallback if filesystem is read-only (e.g., serverless runtime)
        photoUrl = `/uploads/avatars/avatar_${req.user._id}.${ext}`;
      }
    } else if (!photoUrl.startsWith('/') && !photoUrl.startsWith('http://') && !photoUrl.startsWith('https://') && !photoUrl.startsWith('assets/')) {
      return res.status(400).json({ error: 'Invalid image format.' });
    }

    await User.updateOne(
      { _id: req.user._id },
      { $set: { profilePhotoUrl: photoUrl }, $unset: { profilePhoto: '' } }
    );
    invalidateUserAuthCache(req.user._id);
    res.json({ message: 'Profile photo updated.', profilePhotoUrl: photoUrl, profilePhoto: photoUrl });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
}

/**
 * Remove profile photo
 * DELETE /api/auth/remove-photo
 */
async function removePhoto(req, res) {
  try {
    await User.updateOne(
      { _id: req.user._id },
      { $set: { profilePhotoUrl: null }, $unset: { profilePhoto: '' } }
    );
    invalidateUserAuthCache(req.user._id);
    res.json({ message: 'Profile photo removed.', profilePhotoUrl: null, profilePhoto: null });
  } catch (err) {
    res.status(500).json({ error: 'Server error.' });
  }
}

/**
 * Forgot password (legacy email link method)
 * POST /api/auth/forgot-password
 */
async function forgotPassword(req, res) {
  try {
    const config = await getActiveConfig();
    if (!config.email.enabled) {
      return res.status(403).json({ error: 'Email service is currently disabled by the system administrator.' });
    }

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

    const resetUrl = `${process.env.APP_URL || 'http://localhost:3000'}/reset-password?token=${rawToken}&uid=${target._id}`;

    // Send email
    const mailer = await getMailer();
    if (!mailer || !mailer.transport) {
      return res.status(503).json({ error: 'Email service is not configured. Check Admin Settings or .env EMAIL_* credentials.' });
    }
    await mailer.transport.sendMail({
      from: process.env.EMAIL_FROM || 'BHIS System <maxismad63@gmail.com>',
      to: target.email,
      subject: 'BHIS — Password Reset Request',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">
          <h2 style="color:#1a2538;">Password Reset — Barangay Health Information System</h2>
          <p>Hello <strong>${target.name}</strong>,</p>
          <p>A password reset was requested for your account (<code>${target.username}</code>).</p>
          <p>Click the button below to set a new password. This link expires in <strong>25 minutes</strong>.</p>
          <a href="${resetUrl}" style="display:inline-block;margin:18px 0;padding:12px 28px;background:#1a2538;color:#fff;text-decoration:none;border-radius:6px;font-weight:600;">
            Reset My Password
          </a>
          <p style="color:#666;font-size:0.85rem;">If you did not request this, ignore this email. Your password will not change.</p>
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0;">
          <p style="color:#aaa;font-size:0.75rem;">Barangay Health Information System &mdash; Internal Use Only</p>
        </div>
      `,
    });

    if (req.user) {
      await createAuditLog({
        userId: req.user._id,
        username: req.user.username,
        role: req.user.role,
        action: 'update',
        target: `User: ${target.username}`,
        details: `Password reset email sent to ${target.email}`,
      });
    }

    res.json({ message: `Reset link sent to ${target.email}` });
  } catch (err) {
    console.error('[forgot-password]', err.message);
    if (err.code === 'EAUTH' || err.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'Email service not configured. Check .env EMAIL_* settings.' });
    }
    res.status(500).json({ error: 'Server error.' });
  }
}

/**
 * Validate token before showing reset form (legacy link)
 * GET /api/auth/validate-reset-token
 */
async function validateResetToken(req, res) {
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
}

/**
 * Reset password using token (legacy link)
 * POST /api/auth/reset-via-token
 */
async function resetViaToken(req, res) {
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

    matched.used = true;
    await matched.save();

    const user = await User.findById(uid);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    user.passwordHash = newPassword;
    user.mustChangePassword = false;
    await user.save();
    invalidateUserAuthCache(user._id);

    await createAuditLog({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'update',
      target: `User: ${user.username}`,
      details: 'Password reset via email token',
    });

    res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    console.error('[reset-via-token]', err.message);
    res.status(500).json({ error: 'Server error.' });
  }
}

/**
 * Exchange Google OAuth2 authorization code for tokens (already logged-in user)
 * POST /api/auth/google-exchange
 */
async function googleExchange(req, res) {
  try {
    const { code, redirectUri } = req.body || {};
    if (!code) return res.status(400).json({ error: 'Authorization code is required.' });
    const config = await getActiveConfig();
    const exchanged = await exchangeGoogleAuthCode(
      code,
      redirectUri || `${process.env.APP_URL || 'http://localhost:3000'}/staff/login`,
      config
    );
    res.json({
      success: true,
      hasRefreshToken: !!exchanged.refresh_token,
      message: 'Google Calendar & Drive authorization saved with automatic token refresh.',
    });
  } catch (err) {
    console.error('googleExchange error:', err);
    res.status(400).json({ error: err.message || 'Failed to exchange Google authorization code.' });
  }
}

module.exports = {
  register,
  login,
  googleLogin,
  googleExchange,
  sendFirstLoginOtp,
  verifyFirstLoginOtp,
  verifyFirstLoginGoogle,
  sendForgotPasswordOtp,
  verifyForgotPasswordOtp,
  doResetPassword,
  verifyResetPasswordOtp,
  getGoogleConfig,
  logout,
  getMe,
  updateProfile,
  changeUsername,
  changeEmail,
  changePassword,
  forceChangePassword,
  uploadPhoto,
  removePhoto,
  forgotPassword,
  validateResetToken,
  resetViaToken,
};
