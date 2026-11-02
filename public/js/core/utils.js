'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   utils.js — Formatting, calculations, sanitization, and dates
   ================================================================ */

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
}

function hashPw(pw) {
  let h = 5381;
  for (let i = 0; i < pw.length; i++) { h = ((h << 5) + h) ^ pw.charCodeAt(i); }
  return 'h_' + Math.abs(h).toString(16);
}

function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}

function fmtMDY(d) {
  if (!d) return '—';
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(d)) return d;
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const yy = String(dt.getFullYear()).slice(-2);
  return `${mm}/${dd}/${yy}`;
}

function fmtDT(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return '—';
  return dt.toLocaleString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function daysDiff(a, b) {
  if (!a || !b) return 0;
  let da = new Date(a), db = new Date(b);
  if (isNaN(da.getTime()) || isNaN(db.getTime())) return 0;
  if (da.getFullYear() < 100) da.setFullYear(da.getFullYear() + 2000);
  if (db.getFullYear() < 100) db.setFullYear(db.getFullYear() + 2000);
  return Math.round((db - da) / 86400000);
}

function calcEDD(lmp) {
  if (!lmp) return '';
  let d = new Date(lmp);
  if (isNaN(d.getTime())) return '';
  if (d.getFullYear() < 100) d.setFullYear(d.getFullYear() + 2000);
  d.setDate(d.getDate() + 280);
  return d.toISOString().split('T')[0];
}

function calcAOG(lmp) {
  if (!lmp) return 0;
  let d = new Date(lmp);
  if (isNaN(d.getTime())) return 0;
  if (d.getFullYear() < 100) d.setFullYear(d.getFullYear() + 2000);
  const diffWeeks = Math.max(0, Math.floor((new Date() - d) / (7 * 86400000)));
  return diffWeeks > 45 ? 40 : diffWeeks;
}

function calcAge(dob) {
  if (!dob) return '—';
  const diffDays = daysDiff(dob, new Date());
  if (diffDays < 0) return '0 days';
  const mos = Math.floor(diffDays / 30.44);
  if (mos < 1) return diffDays + ' days';
  if (mos < 24) return mos + ' mos';
  const yrs = Math.floor(mos / 12);
  return `${yrs} yrs`;
}

function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function todayStr() { return new Date().toISOString().split('T')[0]; }

function monthName(n) {
  return ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'][n - 1] || '';
}

function toDateInputValue(d) {
  if (!d) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(d)) {
    const parts = d.split('/');
    let [m, day, y] = parts;
    if (y.length === 2) y = (parseInt(y, 10) > 50 ? '19' : '20') + y;
    return `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  const dt = new Date(d);
  if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
  return '';
}

function rk_esc(session) {
  return session && session.id ? String(session.id).replace(/'/g, '') : '';
}

// ──────────────────────────────────────────────────────────────
// GOOGLE CALENDAR & NOTIFICATION REMINDERS
// ──────────────────────────────────────────────────────────────
const GoogleCalendar = {
  createUrl({ title, startDate, endDate, allDay = false, location = '', description = '' }) {
    if (!startDate) return '';
    let startStr = '';
    let endStr = '';

    if (allDay) {
      const s = startDate.replace(/-/g, '');
      const d = new Date(startDate);
      d.setDate(d.getDate() + 1);
      const e = d.toISOString().split('T')[0].replace(/-/g, '');
      startStr = s;
      endStr = e;
    } else {
      const dStr = startDate.split('T')[0].replace(/-/g, '');
      let sTime = '083000';
      let eTime = '113000';
      if (startDate.includes('T')) {
        sTime = startDate.split('T')[1].replace(/:/g, '').slice(0, 6);
      }
      if (endDate && endDate.includes('T')) {
        eTime = endDate.split('T')[1].replace(/:/g, '').slice(0, 6);
      }
      startStr = `${dStr}T${sTime}`;
      endStr = `${dStr}T${eTime}`;
    }

    const base = 'https://calendar.google.com/calendar/render?action=TEMPLATE';
    const qText = encodeURIComponent(title || 'Barangay Health Center Appointment');
    const qDates = encodeURIComponent(`${startStr}/${endStr}`);
    const qDetails = encodeURIComponent(description || '');
    const qLoc = encodeURIComponent(location || 'Barangay Health Center');

    return `${base}&text=${qText}&dates=${qDates}&details=${qDetails}&location=${qLoc}`;
  },

  openEvent(opts) {
    const url = this.createUrl(opts);
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  generateIcs({ title, startDate, endDate, allDay = false, location = '', description = '' }) {
    if (!startDate) return '';
    const nowIso = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const uid = 'bhis-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6) + '@kibalabag.bhis';

    let dtStart = '';
    let dtEnd = '';
    if (allDay) {
      dtStart = `;VALUE=DATE:${startDate.replace(/-/g, '')}`;
      const d = new Date(startDate);
      d.setDate(d.getDate() + 1);
      dtEnd = `;VALUE=DATE:${d.toISOString().split('T')[0].replace(/-/g, '')}`;
    } else {
      const dStr = startDate.split('T')[0].replace(/-/g, '');
      const sTime = startDate.includes('T') ? startDate.split('T')[1].replace(/:/g, '').slice(0, 6) : '083000';
      const eTime = endDate && endDate.includes('T') ? endDate.split('T')[1].replace(/:/g, '').slice(0, 6) : '113000';
      dtStart = `:${dStr}T${sTime}`;
      dtEnd = `:${dStr}T${eTime}`;
    }

    const cleanDesc = (description || '').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const cleanTitle = (title || 'Barangay Health Center Appointment').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const cleanLoc = (location || 'Barangay Health Center').replace(/,/g, '\\,').replace(/;/g, '\\;');

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Kibalabag BHIS//Health Appointment Schedule//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${nowIso}`,
      `SUMMARY:${cleanTitle}`,
      `DESCRIPTION:${cleanDesc}`,
      `LOCATION:${cleanLoc}`,
      `DTSTART${dtStart}`,
      `DTEND${dtEnd}`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      'DESCRIPTION:Reminder: Health Center Appointment Tomorrow',
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-PT2H',
      'ACTION:DISPLAY',
      'DESCRIPTION:Reminder: Health Center Appointment in 2 Hours',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
  },

  downloadIcs(opts, filename = 'health-appointment.ics') {
    const icsContent = this.generateIcs(opts);
    if (!icsContent) return;
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  },

  showNotificationModal({ title, dateFormatted, timeFormatted, location, gCalUrl, icsOpts, patientName }) {
    UI.showModal(`
      <div class="modal-header" style="border-bottom:1px solid #e2e8f0;padding-bottom:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="background:#e0f2fe;color:#0284c7;width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;">
            <i data-lucide="bell-ring" style="width:20px;height:20px;"></i>
          </div>
          <div>
            <h3 style="margin:0;font-size:1.05rem;">Google Calendar &amp; Notification Reminder</h3>
            <p class="text-muted" style="margin:2px 0 0;font-size:0.78rem;">Set phone push alerts &amp; email reminders for this scheduled visit</p>
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <div style="padding:16px 0;">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin-bottom:16px;">
          <div style="font-weight:700;font-size:0.95rem;color:#1e293b;margin-bottom:6px;">${esc(title)}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(160px, 1fr));gap:8px;font-size:0.82rem;">
            <div><span class="text-muted">Appointment Date:</span> <strong>${esc(dateFormatted)}</strong></div>
            <div><span class="text-muted">Session / Time:</span> <strong>${esc(timeFormatted || 'Morning (8:00 AM – 11:30 AM)')}</strong></div>
            <div style="grid-column:1/-1;"><span class="text-muted">Clinic Facility:</span> <strong>${esc(location || 'Barangay Health Center')}</strong></div>
            ${patientName ? `<div style="grid-column:1/-1;"><span class="text-muted">Patient / Child:</span> <strong>${esc(patientName)}</strong></div>` : ''}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <a href="${gCalUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-dark" style="background:#0f766e;color:#fff;display:flex;align-items:center;justify-content:center;gap:8px;padding:11px 16px;font-weight:600;font-size:0.88rem;text-decoration:none;border-radius:8px;">
            <svg style="width:18px;height:18px;" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zm-7 5h5v5h-5z"/>
            </svg>
            Open in Google Calendar (Add &amp; Set Notification)
          </a>

          <button type="button" class="btn btn-outline" id="btn-download-ics" style="display:flex;align-items:center;justify-content:center;gap:8px;padding:10px 16px;font-size:0.85rem;border-radius:8px;">
            <i data-lucide="download"></i> Download .ICS Calendar Invite (Phone / Outlook / Apple)
          </button>
        </div>

        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:10px 12px;margin-top:16px;font-size:0.78rem;color:#1e40af;display:flex;gap:8px;align-items:flex-start;">
          <i data-lucide="info" style="width:16px;height:16px;flex-shrink:0;margin-top:2px;"></i>
          <div>
            <strong>Google Calendar Reminders:</strong> Opening this event in Google Calendar enables push notifications directly on Android and iPhone devices 1 day before and 2 hours before the scheduled clinic session.
          </div>
        </div>
      </div>

      <div class="modal-footer" style="margin-top:0;">
        <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Close</button>
      </div>
    `);

    const dlBtn = document.getElementById('btn-download-ics');
    if (dlBtn) {
      dlBtn.onclick = () => {
        GoogleCalendar.downloadIcs(icsOpts, `${(patientName || 'appointment').replace(/\s+/g, '_')}_appointment.ics`);
      };
    }
    if (window.lucide) lucide.createIcons();
  }
};

// Attach to window
window.uid = uid;
window.hashPw = hashPw;
window.fmtDate = fmtDate;
window.fmtMDY = fmtMDY;
window.fmtDT = fmtDT;
window.daysDiff = daysDiff;
window.calcEDD = calcEDD;
window.calcAOG = calcAOG;
window.calcAge = calcAge;
window.esc = esc;
window.todayStr = todayStr;
window.monthName = monthName;
window.toDateInputValue = toDateInputValue;
window.rk_esc = rk_esc;
window.GoogleCalendar = GoogleCalendar;
