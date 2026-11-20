'use strict';
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getPermissions, getEffectiveProfession } = require('../utils/permissions');

// Fast in-memory auth user cache to avoid hitting MongoDB Atlas on every parallel API call
const USER_CACHE_TTL_MS = 30 * 1000; // 30 seconds
const userAuthCache = new Map(); // userId -> { user, expiresAt }
const inFlightUserLookups = new Map(); // userId -> Promise

function invalidateUserAuthCache(userId) {
  if (!userId) {
    userAuthCache.clear();
    return;
  }
  userAuthCache.delete(String(userId));
}

async function getCachedAuthUser(userId) {
  const key = String(userId);
  const now = Date.now();
  const cached = userAuthCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }
  if (inFlightUserLookups.has(key)) {
    return inFlightUserLookups.get(key);
  }
  const lookupPromise = User.findById(key).select('-passwordHash').lean()
    .then(user => {
      if (user) {
        user.profilePhotoUrl = user.profilePhotoUrl || user.profilePhoto || null;
        user.profilePhoto = user.profilePhotoUrl;
        userAuthCache.set(key, { user, expiresAt: Date.now() + USER_CACHE_TTL_MS });
      } else {
        userAuthCache.delete(key);
      }
      return user;
    })
    .finally(() => {
      inFlightUserLookups.delete(key);
    });
  inFlightUserLookups.set(key, lookupPromise);
  return lookupPromise;
}

/*
 protectRoute — Verifies the JWT token in the Authorization header.
 Attaches the decoded user to req.user.
 */
const protectRoute = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided. Please log in.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

    const user = await getCachedAuthUser(decoded.id);
    if (!user) {
      return res.status(401).json({ error: 'User no longer exists.' });
    }
    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Account is inactive. Contact the administrator.' });
    }

    req.user = user;
    req.user.effectiveProfession = getEffectiveProfession(user);
    req.permissions = getPermissions(user);

    // Track user active presence (throttled to at most once per 60 seconds, non-blocking)
    const now = Date.now();
    const lastActiveTime = user.lastActive ? new Date(user.lastActive).getTime() : 0;
    if (!user.isOnline || (now - lastActiveTime > 60000)) {
      user.isOnline = true;
      user.lastActive = new Date();
      User.updateOne(
        { _id: user._id },
        { $set: { isOnline: true, lastActive: user.lastActive } }
      ).catch(() => {});
    }

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ error: 'Invalid token.' });
  }
};

/*
--requireRole — Role-based access guard.
--Usage: requireRole('Admin') or requireRole('Admin', 'Midwife')
 */
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role(s): ${roles.join(', ')}.`,
      });
    }
    next();
  };
};

/*
 optionalAuth — Soft token inspection. Attaches req.user if valid token provided, but doesn't block if missing.
 */
const optionalAuth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      if (decoded && decoded.id) {
        req.user = decoded;
      }
    }
  } catch (err) {
    // Ignore error for optional authentication
  }
  next();
};

/*
--requirePermission — Centralized permission-matrix guard.
--Usage: requirePermission('canManageSystem') or requirePermission('canReadMedical')
 */
const requirePermission = (...perms) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }
    const userPerms = req.permissions || getPermissions(req.user);
    const allowed = perms.every(p => Boolean(userPerms[p]));
    if (!allowed) {
      return res.status(403).json({
        error: `Access denied. Missing permission: ${perms.join(', ')}.`,
      });
    }
    next();
  };
};

module.exports = { protectRoute, requireRole, requirePermission, optionalAuth, invalidateUserAuthCache };
