'use strict';
require('dotenv').config();
const https = require('https');
const fs = require('fs');
const path = require('path');
const { getActiveConfig } = require('./configHelper');
const Prenatal = require('../models/PrenatalPatient');
const Child = require('../models/Child');
const User = require('../models/User');
const Purok = require('../models/Purok');
const Vaccine = require('../models/Vaccine');
const AuditLog = require('../models/AuditLog');
const Settings = require('../models/Settings');

/**
 * Helper for HTTPS requests with binary or multipart bodies
 */
function httpsRequest(urlStr, { method = 'POST', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const bodyBuf = Buffer.isBuffer(body)
      ? body
      : (typeof body === 'string' ? Buffer.from(body, 'utf8') : null);

    const req = https.request({
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname + url.search,
      method,
      headers: {
        ...(bodyBuf ? { 'Content-Length': bodyBuf.length } : {}),
        ...headers,
      },
    }, (res) => {
      let raw = '';
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => {
        let parsed = raw;
        try { parsed = JSON.parse(raw); } catch (e) {}
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ statusCode: res.statusCode, data: parsed });
        } else {
          const msg = parsed?.error?.message || parsed?.error_description || parsed?.error || `HTTP ${res.statusCode}: ${raw}`;
          reject(new Error(typeof msg === 'string' ? msg : JSON.stringify(msg)));
        }
      });
    });

    req.on('error', reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

/**
 * Resolve Google OAuth access token from Drive / Calendar settings or refresh token
 */
async function resolveDriveAccessToken(cfg, explicitAccessToken) {
  if (explicitAccessToken && explicitAccessToken.trim() && !explicitAccessToken.includes('••••')) {
    return explicitAccessToken.trim();
  }

  // Prefer refresh token exchange first so expired 1-hour access tokens auto-refresh
  if (cfg.refreshToken && cfg.clientId && cfg.clientSecret) {
    try {
      const formBody = new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        refresh_token: cfg.refreshToken,
        grant_type: 'refresh_token',
      }).toString();

      const res = await httpsRequest('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody,
      });
      if (res.data && res.data.access_token) {
        return res.data.access_token;
      }
    } catch (err) {
      console.warn('⚠️ Google Drive refresh token exchange failed:', err.message);
    }
  }

  // Fallback to stored Drive access token
  if (cfg.accessToken && !cfg.accessToken.includes('••••')) {
    return cfg.accessToken.trim();
  }

  return null;
}

/**
 * Upload a file buffer / string to Google Drive using multipart upload
 */
async function uploadFileToDrive({ filename, mimeType = 'application/json', content, folderId, accessToken, customConfig }) {
  const active = customConfig || (await getActiveConfig()).googleDrive;
  if (!customConfig && !active.enabled) {
    return { skipped: true, reason: 'Google Drive integration is disabled in settings.' };
  }

  const token = await resolveDriveAccessToken(active, accessToken);
  if (!token) {
    throw new Error('Google Drive OAuth access token is required. Authorize Google Drive or paste an access token in Admin Settings.');
  }

  const targetFolder = (folderId || active.folderId || process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim();

  const metadata = {
    name: filename || `BHIS_File_${Date.now()}`,
    mimeType: mimeType || 'application/octet-stream',
    description: 'Uploaded by Barangay Kibalabag Health Information System (BHIS).',
  };
  if (targetFolder && targetFolder.length > 5) {
    metadata.parents = [targetFolder];
  }

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metaHeader = `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}`;
  const mediaHeader = `${delimiter}Content-Type: ${mimeType}\r\n\r\n`;

  const contentBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  const bodyBuf = Buffer.concat([
    Buffer.from(metaHeader, 'utf8'),
    Buffer.from(mediaHeader, 'utf8'),
    contentBuf,
    Buffer.from(closeDelimiter, 'utf8'),
  ]);

  const endpoint = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,size,createdTime';

  const res = await httpsRequest(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: bodyBuf,
  });

  return {
    success: true,
    fileId: res.data?.id,
    fileName: res.data?.name,
    webViewLink: res.data?.webViewLink,
    size: res.data?.size,
    createdTime: res.data?.createdTime,
    folderId: targetFolder || 'Root Drive',
    message: `File "${res.data?.name}" successfully uploaded to Google Drive!`,
  };
}

/**
 * Upload a diagnostic connection test file to Google Drive
 */
async function testDriveConnection({ folderId, accessToken, customConfig }) {
  const timestamp = new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' });
  const content = [
    '==================================================================',
    'BARANGAY KIBALABAG HEALTH INFORMATION SYSTEM (BHIS)',
    'GOOGLE DRIVE CLOUD STORAGE & BACKUP VERIFICATION TEST',
    '==================================================================',
    `Timestamp: ${timestamp}`,
    'Facility:  Barangay Kibalabag Health Center, Malaybalay City, Bukidnon',
    'Status:    Google Drive API Integration is ACTIVE and FUNCTIONAL.',
    'Scope:     drive.file / drive (Secure Cloud Archiving & DOH Reporting)',
    '==================================================================',
  ].join('\r\n');

  return uploadFileToDrive({
    filename: `BHIS_Drive_Connection_Test_${Date.now()}.txt`,
    mimeType: 'text/plain',
    content,
    folderId,
    accessToken,
    customConfig,
  });
}

function extractBase64AvatarIfNeeded(userDoc) {
  const u = { ...userDoc };
  delete u.passwordHash;
  delete u.password;
  if (u.pendingProfession && typeof u.pendingProfession === 'object') {
    u.pendingProfession = { ...u.pendingProfession };
    delete u.pendingProfession.codeHash;
  }
  const rawPhoto = u.profilePhotoUrl || u.profilePhoto || null;
  if (rawPhoto && String(rawPhoto).startsWith('data:image/')) {
    const match = String(rawPhoto).match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    const rawExt = match ? match[1].toLowerCase().replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '') : 'png';
    const ext = ['jpg', 'png', 'webp', 'gif', 'svg'].includes(rawExt) ? rawExt : 'png';
    const fileName = `avatar_${u._id}.${ext}`;
    const publicRelUrl = `/uploads/avatars/${fileName}`;
    if (match) {
      try {
        const avatarsDir = path.join(__dirname, '..', '..', 'public', 'uploads', 'avatars');
        fs.mkdirSync(avatarsDir, { recursive: true });
        fs.writeFileSync(path.join(avatarsDir, fileName), Buffer.from(match[2], 'base64'));
      } catch (_) {}
    }
    u.profilePhotoUrl = publicRelUrl;
  } else {
    u.profilePhotoUrl = rawPhoto || null;
  }
  delete u.profilePhoto;
  return u;
}

/**
 * Export and upload an encrypted/formatted JSON database snapshot to Google Drive
 */
async function backupDatabaseToDrive({ user, folderId, accessToken, customConfig }) {
  const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
  const dateFormatted = new Date().toISOString().split('T')[0];

  // Fetch full 3NF clinical and lookup collections using parallel lean queries
  const PrenatalVisit = require('../models/PrenatalVisit');
  const PrenatalSupplement = require('../models/PrenatalSupplement');
  const PrenatalLab = require('../models/PrenatalLab');
  const PrenatalDelivery = require('../models/PrenatalDelivery');
  const PostpartumVisit = require('../models/PostpartumVisit');
  const ImmunizationRecord = require('../models/ImmunizationRecord');

  const [
    prenatals,
    children,
    rawUsers,
    puroks,
    vaccines,
    settingsDoc,
    prenatalVisits,
    prenatalSupplements,
    prenatalLabs,
    prenatalDeliveries,
    postpartumVisits,
    immunizationRecords,
  ] = await Promise.all([
    Prenatal.find({}).lean(),
    Child.find({}).lean(),
    User.find({}).select('-passwordHash -pendingProfession.codeHash -profilePhoto').lean(),
    Purok.find({}).lean(),
    Vaccine.find({}).lean(),
    Settings.findOne({}).lean(),
    PrenatalVisit.find({}).lean().catch(() => []),
    PrenatalSupplement.find({}).lean().catch(() => []),
    PrenatalLab.find({}).lean().catch(() => []),
    PrenatalDelivery.find({}).lean().catch(() => []),
    PostpartumVisit.find({}).lean().catch(() => []),
    ImmunizationRecord.find({}).lean().catch(() => []),
  ]);

  const users = rawUsers.map(extractBase64AvatarIfNeeded);

  const backupData = {
    system: 'Barangay Kibalabag Health Information System (BHIS)',
    version: '1.0.0',
    exportDate: new Date().toISOString(),
    exportedBy: user ? { id: user._id, username: user.username, role: user.role } : 'System Scheduled Backup',
    facility: {
      barangay: settingsDoc?.barangayName || 'Kibalabag',
      municipality: settingsDoc?.municipality || 'Malaybalay City',
      healthCenter: settingsDoc?.healthCenterName || 'Kibalabag Barangay Health Center',
    },
    summaryCounts: {
      prenatalPatients: prenatals.filter((p) => !p.archived).length,
      children: children.filter((c) => !c.archived).length,
      staffUsers: users.filter((u) => u.status !== 'Archived').length,
      puroks: puroks.filter((p) => p.isActive !== false).length,
      vaccines: vaccines.filter((v) => v.isActive !== false).length,
      prenatalVisits: prenatalVisits.length,
      immunizationRecords: immunizationRecords.length,
    },
    data: {
      puroks,
      vaccines,
      prenatalPatients: prenatals,
      prenatalVisits,
      prenatalSupplements,
      prenatalLabs,
      prenatalDeliveries,
      postpartumVisits,
      children,
      immunizationRecords,
      staffUsers: users,
    },
  };

  const jsonContent = JSON.stringify(backupData, null, 2);
  const filename = `BHIS_Database_Backup_Kibalabag_${dateFormatted}_${timestampStr}.json`;

  const result = await uploadFileToDrive({
    filename,
    mimeType: 'application/json',
    content: jsonContent,
    folderId,
    accessToken,
    customConfig,
  });

  return {
    ...result,
    backupStats: backupData.summaryCounts,
    filename,
  };
}

async function cleanupTestDriveFiles(accessToken = null) {
  const active = (await getActiveConfig()).googleDrive;
  const token = await resolveDriveAccessToken(active, accessToken);
  if (!token) return { deletedFiles: 0 };

  let deletedFiles = 0;
  try {
    const q = encodeURIComponent("name contains 'BHIS_Drive_Connection_Test_' and trashed = false");
    const listRes = await httpsRequest(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    );
    const files = listRes.data?.files || [];
    for (const f of files) {
      if (f.id) {
        await httpsRequest(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}`,
          { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
        ).catch(() => {});
        deletedFiles++;
      }
    }
  } catch (e) {}

  return { deletedFiles };
}

function triggerAutoDriveBackup(user) {
  getActiveConfig()
    .then((cfg) => {
      if (!cfg?.googleDrive?.enabled || !cfg?.googleDrive?.hasToken) return null;
      return backupDatabaseToDrive({ user });
    })
    .catch((err) => {
      console.warn('Auto Google Drive backup skipped:', err.message);
    });
}

module.exports = {
  uploadFileToDrive,
  testDriveConnection,
  backupDatabaseToDrive,
  cleanupTestDriveFiles,
  triggerAutoDriveBackup,
};

