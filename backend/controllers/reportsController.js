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
    const { type, title, docType, fileType, fileName, dataUrl } = req.body || {};
    const cleanTitle = String(title || '').trim();
    const scriptPattern = /[<>]|javascript:|data\s*:|on[a-z]+\s*=/i;

    if (!cleanTitle) {
      return res.status(400).json({ error: 'Report title / description is required.' });
    }
    if (cleanTitle.length > 120) {
      return res.status(400).json({ error: 'Report title must be 120 characters or fewer.' });
    }
    if (scriptPattern.test(cleanTitle)) {
      return res.status(400).json({ error: 'Invalid title: HTML tags and scripts are not allowed.' });
    }

    if (type === 'scanned') {
      const allowedDocTypes = ['Prenatal Report', 'Immunization Report', 'FHSIS Form', 'Tally Sheet', 'Other'];
      if (docType && !allowedDocTypes.includes(docType)) {
        return res.status(400).json({ error: 'Invalid document type.' });
      }
      const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
      if (!allowedMimes.includes(fileType)) {
        return res.status(400).json({ error: 'Invalid file type. Only JPG, PNG, WEBP images and PDF documents are allowed.' });
      }
      const cleanFileName = String(fileName || '').trim();
      if (!/\.(jpe?g|png|webp|pdf)$/i.test(cleanFileName) || /[<>\\/]|\.\./.test(cleanFileName) || scriptPattern.test(cleanFileName)) {
        return res.status(400).json({ error: 'Invalid file name or extension.' });
      }
      const dataUrlMatch = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/);
      if (!dataUrlMatch || dataUrlMatch[1] !== fileType) {
        return res.status(400).json({ error: 'Invalid or mismatched file data. Only valid JPG, PNG, WEBP, or PDF files are accepted.' });
      }
      const buf = Buffer.from(dataUrlMatch[2], 'base64');
      if (!buf.length || buf.length > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'File must be between 1 byte and 10 MB.' });
      }
      // Verify file magic bytes match declared MIME type (blocks renamed scripts/HTML/executables)
      const isJpeg = fileType === 'image/jpeg' && buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      const isPng = fileType === 'image/png' && buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const isWebp = fileType === 'image/webp' && buf.length >= 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
      const isPdf = fileType === 'application/pdf' && buf.length >= 5 && buf.slice(0, 5).toString('ascii') === '%PDF-';
      if (!isJpeg && !isPng && !isWebp && !isPdf) {
        return res.status(400).json({ error: 'File content does not match its declared image/PDF format. Potentially unsafe file rejected.' });
      }
      // Block embedded JavaScript/script actions inside PDFs or polyglot files
      const asciiScan = buf.toString('latin1');
      if (isPdf && /\/(JavaScript|JS|Launch|OpenAction)\b/i.test(asciiScan)) {
        return res.status(400).json({ error: 'PDF contains embedded scripts or executable actions and was rejected for security.' });
      }
      if (/<script\b/i.test(asciiScan.slice(0, 4096))) {
        return res.status(400).json({ error: 'Embedded script content detected. File rejected.' });
      }
    }

    const data = { ...req.body, title: cleanTitle, generatedBy: req.user.username };
    const report = await Report.create(data);

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: type === 'scanned' ? 'upload' : 'create',
      target: `Report: ${cleanTitle}`,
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
