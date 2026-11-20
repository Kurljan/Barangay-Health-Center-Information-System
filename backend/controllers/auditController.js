'use strict';
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const { createAuditLog } = require('../middleware/audit');
const { escapeRegex } = require('../utils/regexHelper');

/**
 * Get audit trail logs with search, action, and date range filters
 * GET /api/audit
 */
async function getAuditLogs(req, res) {
  try {
    const { search = '', action = 'all', dateFrom, dateTo, page = 1, limit = 50 } = req.query;
    const filter = {};

    if (action !== 'all') filter.action = action;

    if (search && search.trim()) {
      const re = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ username: re }, { target: re }, { details: re }];
    }

    if (dateFrom || dateTo) {
      filter.timestamp = {};
      if (dateFrom) {
        const fromDateStr = dateFrom.includes('T') ? dateFrom : `${dateFrom}T00:00:00.000+08:00`;
        filter.timestamp.$gte = new Date(fromDateStr);
      }
      if (dateTo) {
        const toDateStr = dateTo.includes('T') ? dateTo : `${dateTo}T23:59:59.999+08:00`;
        filter.timestamp.$lte = new Date(toDateStr);
      }
    }

    const pNum = Math.max(1, Number(page) || 1);
    const lNum = Math.max(1, Number(limit) || 50);

    const [total, rawLogs, usersList, summaryFacet] = await Promise.all([
      AuditLog.countDocuments(filter),
      AuditLog.find(filter)
        .sort({ timestamp: -1 })
        .skip((pNum - 1) * lNum)
        .limit(lNum)
        .lean(),
      User.find({}).select('_id username name').lean().catch(() => []),
      AuditLog.aggregate([
        {
          $group: {
            _id: null,
            totalAll: { $sum: 1 },
            loginCount: {
              $sum: { $cond: [{ $in: ['$action', ['login', 'logout']] }, 1, 0] }
            },
            clinicalCount: {
              $sum: { $cond: [{ $in: ['$action', ['create', 'edit', 'update']] }, 1, 0] }
            },
            systemCount: {
              $sum: { $cond: [{ $in: ['$action', ['delete', 'archive', 'export', 'view']] }, 1, 0] }
            }
          }
        }
      ]).catch(() => [])
    ]);

    const nameById = new Map();
    const nameByUsername = new Map();
    (usersList || []).forEach(u => {
      if (u._id && u.name) nameById.set(String(u._id), u.name);
      if (u.username && u.name) nameByUsername.set(String(u.username).toLowerCase(), u.name);
    });
    const logs = (rawLogs || []).map(l => ({
      ...l,
      userFullName:
        (l.userId && nameById.get(String(l.userId))) ||
        (l.username && nameByUsername.get(String(l.username).toLowerCase())) ||
        '',
    }));

    const summary = (summaryFacet && summaryFacet[0]) || {
      totalAll: total,
      loginCount: 0,
      clinicalCount: 0,
      systemCount: 0
    };

    res.json({ logs, total, page: Number(page), pages: Math.ceil(total / limit), summary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Clear audit logs older than a specific date
 * DELETE /api/audit/clear
 */
async function clearAuditLogs(req, res) {
  try {
    const { beforeDate } = req.body;
    if (!beforeDate) return res.status(400).json({ error: 'beforeDate is required.' });

    const result = await AuditLog.deleteMany({ timestamp: { $lt: new Date(beforeDate) } });

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'delete',
      target: 'Audit Logs',
      details: `Cleared ${result.deletedCount} logs older than ${beforeDate}`,
    });

    res.json({ message: `Cleared ${result.deletedCount} logs.`, deletedCount: result.deletedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Create manual audit log entry (for client-side views, exports, etc.)
 * POST /api/audit
 */
async function createManualAuditLog(req, res) {
  try {
    const { action, target, details } = req.body;
    if (!action || !target) {
      return res.status(400).json({ error: 'Action and target are required for audit log.' });
    }

    const validActions = ['login', 'logout', 'create', 'update', 'edit', 'delete', 'view', 'export', 'archive', 'restore', 'reset_password', 'upload'];
    const safeAction = validActions.includes(action) ? action : 'view';

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: safeAction,
      target: String(target).substring(0, 200),
      details: details ? String(details).substring(0, 500) : '',
    });

    res.status(201).json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Get dedicated activity logs for the currently logged-in user
 * GET /api/audit/me
 */
async function getMyActivityLogs(req, res) {
  try {
    const { search = '', action = 'all', dateFrom, dateTo, page = 1, limit = 30 } = req.query;
    const ownerScope = { $or: [{ userId: req.user._id }, { username: req.user.username }] };
    const clauses = [ownerScope];

    if (action !== 'all') clauses.push({ action });

    if (search && search.trim()) {
      const re = new RegExp(escapeRegex(search.trim()), 'i');
      clauses.push({ $or: [{ target: re }, { details: re }, { action: re }] });
    }

    if (dateFrom || dateTo) {
      const ts = {};
      if (dateFrom) {
        ts.$gte = new Date(dateFrom.includes('T') ? dateFrom : `${dateFrom}T00:00:00.000+08:00`);
      }
      if (dateTo) {
        ts.$lte = new Date(dateTo.includes('T') ? dateTo : `${dateTo}T23:59:59.999+08:00`);
      }
      clauses.push({ timestamp: ts });
    }

    const filter = clauses.length === 1 ? ownerScope : { $and: clauses };
    const pNum = Math.max(1, Number(page) || 1);
    const lNum = Math.max(1, Number(limit) || 30);

    const [total, rawLogs, usersList, summaryFacet] = await Promise.all([
      AuditLog.countDocuments(filter),
      AuditLog.find(filter)
        .sort({ timestamp: -1 })
        .skip((pNum - 1) * lNum)
        .limit(lNum)
        .lean(),
      User.find({}).select('_id username name').lean().catch(() => []),
      AuditLog.aggregate([
        { $match: ownerScope },
        {
          $group: {
            _id: null,
            totalAll: { $sum: 1 },
            loginCount: {
              $sum: { $cond: [{ $in: ['$action', ['login', 'logout']] }, 1, 0] }
            },
            clinicalCount: {
              $sum: { $cond: [{ $in: ['$action', ['create', 'edit', 'update']] }, 1, 0] }
            },
            systemCount: {
              $sum: { $cond: [{ $in: ['$action', ['delete', 'archive', 'export', 'view']] }, 1, 0] }
            }
          }
        }
      ]).catch(() => [])
    ]);

    const nameById = new Map();
    const nameByUsername = new Map();
    (usersList || []).forEach(u => {
      if (u._id && u.name) nameById.set(String(u._id), u.name);
      if (u.username && u.name) nameByUsername.set(String(u.username).toLowerCase(), u.name);
    });
    const logs = (rawLogs || []).map(l => ({
      ...l,
      userFullName:
        (l.userId && nameById.get(String(l.userId))) ||
        (l.username && nameByUsername.get(String(l.username).toLowerCase())) ||
        '',
    }));

    const summary = (summaryFacet && summaryFacet[0]) || {
      totalAll: total,
      loginCount: 0,
      clinicalCount: 0,
      systemCount: 0
    };

    res.json({ logs, total, page: Number(page), pages: Math.ceil(total / limit), summary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getAuditLogs,
  getMyActivityLogs,
  clearAuditLogs,
  createManualAuditLog,
};
