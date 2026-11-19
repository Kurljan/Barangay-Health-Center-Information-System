'use strict';
const Report = require('../models/Report');
const { createAuditLog } = require('../middleware/audit');
const { assertTimestampWriteAllowed } = require('../utils/timestampConcurrency');

/**
 * Get reports list by type (generated or scanned)
 * GET /api/reports
 */
async function getReports(req, res) {
  try {
    const { type = 'generated' } = req.query;
    const reports = await Report.find({ type }).sort({ createdAt: -1 });
    res.json({ reports });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Save new report (generated snapshot or scanned document)
 * POST /api/reports
 */
async function createReport(req, res) {
  try {
    const { type, title } = req.body;
    const data = { ...req.body, generatedBy: req.user.username };
    const report = await Report.create(data);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: type === 'scanned' ? 'upload' : 'create',
      target: `Report: ${title}`,
      details: type === 'scanned' ? 'Uploaded scanned report' : 'Generated monthly report',
    });

    res.status(201).json({ report });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Delete a report
 * DELETE /api/reports/:id
 */
async function deleteReport(req, res) {
  try {
    await assertTimestampWriteAllowed(Report, req.params.id, req.user);
    const report = await Report.findByIdAndDelete(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found.' });

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'delete',
      target: `Report: ${report.title}`,
      details: `Deleted ${report.type} report`,
    });

    res.json({ message: 'Report deleted.' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

module.exports = {
  getReports,
  createReport,
  deleteReport,
};
