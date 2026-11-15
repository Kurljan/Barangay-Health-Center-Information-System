'use strict';
require('dotenv').config();
const https = require('https');
const { getActiveConfig } = require('./configHelper');
const { getMailer } = require('./mailer');

/**
 * Helper for HTTPS JSON/Form requests
 */
function httpsRequest(urlStr, { method = 'POST', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const bodyStr = body
      ? (typeof body === 'string' ? body : JSON.stringify(body))
      : null;

    const req = https.request({
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname + url.search,
      method,
      headers: {
        ...(bodyStr && typeof body !== 'string' ? { 'Content-Type': 'application/json' } : {}),
        ...(bodyStr ? { 'Content-Length': Buffer.byteLength(bodyStr) } : {}),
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
          const msg = parsed?.error?.message || parsed?.error_description || parsed?.error || `HTTP ${res.statusCode}`;
          reject(new Error(typeof msg === 'string' ? msg : JSON.stringify(msg)));
        }
      });
    });

    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

/**
 * Obtain a valid Google OAuth2 access token from refresh token or stored access token
 */
async function resolveAccessToken(cfg, explicitAccessToken) {
  if (explicitAccessToken && explicitAccessToken.trim() && !explicitAccessToken.includes('••••')) {
    return explicitAccessToken.trim();
  }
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
      console.warn('⚠️ Google Calendar refresh token exchange failed, falling back to accessToken:', err.message);
    }
  }
  if (cfg.accessToken && !cfg.accessToken.includes('••••')) {
    return cfg.accessToken.trim();
  }
  return null;
}

/**
 * Build RFC 5545 iCalendar (.ics) invitation for Gmail/Google Calendar auto-import
 */
function buildIcsContent({ title, date, startTime, endTime, location, description, organizerEmail, attendeeEmail }) {
  const cleanDate = String(date || new Date().toISOString().split('T')[0]).split('T')[0].replace(/-/g, '');
  const cleanStart = String(startTime || '08:30:00').replace(/:/g, '').slice(0, 6).padEnd(6, '0');
  const cleanEnd = String(endTime || '11:30:00').replace(/:/g, '').slice(0, 6).padEnd(6, '0');
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const uid = `bhis-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@kibalabag.bhis`;
  const escIcs = (str) => String(str || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kibalabag BHIS//Health Center Scheduler//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=Asia/Manila:${cleanDate}T${cleanStart}`,
    `DTEND;TZID=Asia/Manila:${cleanDate}T${cleanEnd}`,
    `SUMMARY:${escIcs(title || 'BHIS Health Center Appointment')}`,
    `LOCATION:${escIcs(location || 'Kibalabag Barangay Health Center')}`,
    `DESCRIPTION:${escIcs(description || 'Scheduled via Barangay Health Information System')}`,
    `ORGANIZER;CN="Kibalabag Health Center":mailto:${organizerEmail}`,
    `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=TRUE:mailto:${attendeeEmail}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT1440M',
    'ACTION:DISPLAY',
    `DESCRIPTION:Reminder: ${escIcs(title || 'BHIS Appointment')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

/**
 * Automatically creates BOTH a Google Calendar Event AND a Google Task for a booked schedule
 * (Uses OAuth2 REST API if connected, or falls back to Gmail SMTP .ics Calendar Invite)
 */
async function syncScheduleToGoogleCalendarAndTasks({
  title,
  date,
  startTime = '08:30:00',
  endTime = '11:30:00',
  location = 'Kibalabag Barangay Health Center',
  description = '',
  accessToken = null,
  customConfig = null,
}) {
  const active = customConfig || (await getActiveConfig()).googleCalendar;
  if (!customConfig && !active.enabled) {
    return { skipped: true, reason: 'Google Calendar integration is disabled.' };
  }

  const cleanDate = String(date || new Date().toISOString().split('T')[0]).split('T')[0];
  const token = await resolveAccessToken(active, accessToken);
  if (!token) {
    // Fallback: Send native .ics Calendar Invitation via configured Gmail SMTP (works with App Password!)
    const mailerResult = await getMailer();
    if (mailerResult && !mailerResult.disabled && !mailerResult.unconfigured && mailerResult.transport) {
      const targetEmail = (active.calendarId && active.calendarId.includes('@'))
        ? active.calendarId.trim()
        : mailerResult.config.user;

      const icsContent = buildIcsContent({
        title,
        date: cleanDate,
        startTime,
        endTime,
        location,
        description,
        organizerEmail: mailerResult.config.user,
        attendeeEmail: targetEmail,
      });

      await mailerResult.transport.sendMail({
        from: mailerResult.config.from || mailerResult.config.user,
        to: targetEmail,
        subject: `📅 BHIS Schedule: ${title || 'Health Center Appointment'} (${cleanDate})`,
        text: `${title || 'BHIS Health Center Appointment'}\nDate: ${cleanDate} (${startTime} - ${endTime})\nLocation: ${location}\n\n${description || ''}`,
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:540px;padding:18px;border:1px solid #e2e8f0;border-radius:10px;">
            <h3 style="margin:0 0 8px;color:#0e382c;">📅 ${title || 'BHIS Health Center Appointment'}</h3>
            <p style="margin:4px 0;font-size:14px;color:#334155;"><strong>Date:</strong> ${cleanDate} (${startTime} – ${endTime})</p>
            <p style="margin:4px 0;font-size:14px;color:#334155;"><strong>Location:</strong> ${location}</p>
            <pre style="background:#f8fafc;padding:12px;border-radius:8px;font-size:13px;color:#1e293b;white-space:pre-wrap;">${description || ''}</pre>
            <p style="font-size:12px;color:#64748b;margin-top:12px;">Sent via Kibalabag BHIS Gmail Calendar Sync (.ics invitation).</p>
          </div>
        `,
        icalEvent: {
          filename: 'bhis-schedule.ics',
          method: 'REQUEST',
          content: icsContent,
        },
      });

      return {
        success: true,
        viaGmailIcs: true,
        targetEmail,
        message: `Schedule sent as a Google Calendar (.ics) invite via Gmail to ${targetEmail} (${cleanDate})!`,
      };
    }

    return {
      skipped: true,
      needsAuth: true,
      reason: 'Google Calendar OAuth not connected and Gmail SMTP is not configured.',
    };
  }

  const calendarId = encodeURIComponent(active.calendarId || 'primary');

  let eventResult = null;
  let taskResult = null;
  const errors = [];

  // 1. Insert Event into Google Calendar API v3
  try {
    const eventPayload = {
      summary: title || 'BHIS Health Center Appointment',
      location: location || 'Kibalabag Barangay Health Center',
      description: description || 'Scheduled clinical appointment via Barangay Health Information System.',
      start: {
        dateTime: `${cleanDate}T${startTime}+08:00`,
        timeZone: 'Asia/Manila',
      },
      end: {
        dateTime: `${cleanDate}T${endTime}+08:00`,
        timeZone: 'Asia/Manila',
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'popup', minutes: 1440 }, // 1 day before
          { method: 'popup', minutes: 120 },  // 2 hours before
          { method: 'email', minutes: 1440 },
        ],
      },
    };

    const calRes = await httpsRequest(
      `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: eventPayload,
      }
    );
    eventResult = calRes.data;
  } catch (err) {
    errors.push(`Calendar Event: ${err.message}`);
  }

  // 2. Insert Task into Google Tasks API v1 (@default tasklist)
  try {
    const taskPayload = {
      title: title || 'BHIS Health Center Appointment',
      notes: `${description ? description + '\n' : ''}Location: ${location || 'Kibalabag Barangay Health Center'}`,
      due: `${cleanDate}T09:00:00.000Z`,
    };

    const taskRes = await httpsRequest(
      'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: taskPayload,
      }
    );
    taskResult = taskRes.data;
  } catch (err) {
    errors.push(`Google Tasks: ${err.message}`);
  }

  if (!eventResult && !taskResult) {
    throw new Error(errors.join(' | ') || 'Failed to sync with Google Calendar & Tasks.');
  }

  return {
    success: true,
    synced: true,
    calendarEventId: eventResult?.id || null,
    calendarHtmlLink: eventResult?.htmlLink || null,
    eventLink: eventResult?.htmlLink || null,
    taskId: taskResult?.id || null,
    taskCreated: !!taskResult,
    message: (eventResult && taskResult)
      ? `Schedule automatically added to Google Calendar & Google Tasks (${cleanDate})!`
      : eventResult
        ? `Schedule automatically added to Google Calendar (${cleanDate})!`
        : `Schedule automatically added to Google Tasks (${cleanDate})!`,
    warnings: errors.length ? errors : undefined,
  };
}

/**
 * Helper for Prenatal Schedule auto-sync
 */
async function syncPrenatalScheduleToGoogle(record, accessToken = null) {
  if (!record || !record.nextVisitDate) return null;
  const patientName = record.name || `${record.firstName || ''} ${record.lastName || ''}`.trim() || 'Patient';
  const milestone = record.targetVisitLabel || 'Prenatal Check-up Visit';
  const notes = record.scheduledVisitNotes || 'Bring prenatal record book and laboratory results.';

  return syncScheduleToGoogleCalendarAndTasks({
    title: `[Prenatal] ${patientName} — ${milestone}`,
    date: record.nextVisitDate,
    startTime: '08:30:00',
    endTime: '11:30:00',
    location: 'Kibalabag Barangay Health Center',
    description: [
      `Maternal Prenatal Check-up Appointment`,
      `Patient: ${patientName}`,
      `Family Serial No: ${record.familySerialNo || '—'}`,
      `Address: ${record.address || '—'}`,
      `Milestone: ${milestone}`,
      `Directives / Notes: ${notes}`,
    ].join('\n'),
    accessToken,
  });
}

/**
 * Helper for Child Vaccine Schedule auto-sync
 */
async function syncChildVaccineScheduleToGoogle(child, scheduleItem, accessToken = null) {
  if (!child || !scheduleItem || !scheduleItem.date) return null;
  const childName = child.name || 'Child Patient';
  const vaccineLabel = `${scheduleItem.vaccineId || 'Vaccine'} (Dose ${scheduleItem.dose || 1})`;
  const timeSlot = String(scheduleItem.scheduledTime || '').toLowerCase().includes('afternoon')
    ? { start: '13:00:00', end: '16:00:00' }
    : { start: '08:30:00', end: '11:30:00' };

  return syncScheduleToGoogleCalendarAndTasks({
    title: `[Immunization] ${childName} — ${vaccineLabel}`,
    date: scheduleItem.date,
    startTime: timeSlot.start,
    endTime: timeSlot.end,
    location: scheduleItem.venue || 'Kibalabag Barangay Health Center',
    description: [
      `Childhood Immunization (EPI) Appointment`,
      `Child Name: ${childName}`,
      `Mother's Name: ${child.motherName || '—'}`,
      `Vaccine & Dose: ${vaccineLabel}`,
      `Assigned Staff: ${scheduleItem.givenBy || 'Health Center Midwife'}`,
      `Remarks / Notes: ${scheduleItem.remarks || 'Bring child immunization card.'}`,
    ].join('\n'),
    accessToken,
  });
}

async function cleanupTestCalendarAndTasks(accessToken = null) {
  const active = (await getActiveConfig()).googleCalendar;
  const token = await resolveAccessToken(active, accessToken);
  if (!token) return { deletedEvents: 0, deletedTasks: 0 };

  const calendarId = encodeURIComponent(active.calendarId || 'primary');
  let deletedEvents = 0;
  let deletedTasks = 0;

  try {
    const evRes = await httpsRequest(
      `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?q=${encodeURIComponent('[BHIS Test]')}`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    );
    const items = evRes.data?.items || [];
    for (const ev of items) {
      if (ev.id && String(ev.summary || '').includes('[BHIS Test]')) {
        await httpsRequest(
          `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(ev.id)}`,
          { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
        ).catch(() => {});
        deletedEvents++;
      }
    }
  } catch (e) {}

  try {
    const taskRes = await httpsRequest(
      'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=true&showHidden=true',
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
    );
    const tasks = taskRes.data?.items || [];
    for (const t of tasks) {
      if (t.id && String(t.title || '').includes('[BHIS Test]')) {
        await httpsRequest(
          `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(t.id)}`,
          { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
        ).catch(() => {});
        deletedTasks++;
      }
    }
  } catch (e) {}

  return { deletedEvents, deletedTasks };
}

module.exports = {
  syncScheduleToGoogleCalendarAndTasks,
  syncPrenatalScheduleToGoogle,
  syncChildVaccineScheduleToGoogle,
  cleanupTestCalendarAndTasks,
};

