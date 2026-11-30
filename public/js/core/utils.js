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

function todayStr() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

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
  isEnabled() {
    if (window.State && State.cache && State.cache.settings && State.cache.settings.googleCalendarEnabled !== undefined) {
      return State.cache.settings.googleCalendarEnabled !== false;
    }
    if (window.BHIS_API_FLAGS && window.BHIS_API_FLAGS.googleCalendarEnabled !== undefined) {
      return window.BHIS_API_FLAGS.googleCalendarEnabled !== false;
    }
    return true;
  },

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

  /**
   * Requests a Google OAuth2 Access Token for Google Calendar Events + Google Tasks
   * and saves it to the backend so future bookings automatically sync.
   */
  requestOAuthToken(customClientId = null) {
    return new Promise(async (resolve, reject) => {
      try {
        let clientId = customClientId;
        if (!clientId) {
          const cachedSettings = (window.State && State.cache && State.cache.settings) || {};
          clientId = cachedSettings.googleCalendarClientId || cachedSettings.googleClientId || '';
        }
        if (!clientId) {
          try {
            const cfgRes = await API.get('/auth/google-config');
            clientId = cfgRes.googleClientId || '';
          } catch (e) {}
        }
        if (!clientId) {
          return reject(new Error('Google OAuth Client ID is not configured in Settings / .env.'));
        }
        if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
          return reject(new Error('Google Identity Services SDK not loaded. Check your internet connection.'));
        }

        const tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/tasks',
          callback: async (tokenResponse) => {
            if (tokenResponse && tokenResponse.access_token) {
              try {
                sessionStorage.setItem('bhis_gcal_access_token', tokenResponse.access_token);
                await API.post('/settings/google-calendar/token', {
                  accessToken: tokenResponse.access_token
                });
              } catch (e) {
                console.warn('Could not persist Google Calendar token to backend:', e.message);
              }
              resolve(tokenResponse.access_token);
            } else {
              reject(new Error(tokenResponse?.error_description || tokenResponse?.error || 'Google Calendar authorization cancelled.'));
            }
          },
          error_callback: (err) => {
            reject(new Error(err?.message || 'Google authorization popup was closed or blocked.'));
          }
        });

        tokenClient.requestAccessToken({ prompt: 'consent' });
      } catch (err) {
        reject(err);
      }
    });
  },

  /**
   * Automatically syncs a booked schedule to Google Calendar Events & Google Tasks
   */
  async autoSyncSchedule({ title, description, location, date, startHour = 8, durationMinutes = 180, existingSyncResult = null }) {
    if (!this.isEnabled()) {
      return { synced: false, disabled: true, reason: 'Google Calendar & Tasks API is turned OFF in Settings.' };
    }
    // 1. If backend already synced it during schedule save, return immediately
    if (existingSyncResult && existingSyncResult.synced) {
      return existingSyncResult;
    }

    // 2. Try syncing via backend using stored or session OAuth token
    const sessionToken = sessionStorage.getItem('bhis_gcal_access_token') || '';
    try {
      const res = await API.post('/settings/google-calendar/sync', {
        title,
        description,
        location,
        date: String(date).split('T')[0],
        startHour,
        durationMinutes,
        accessToken: sessionToken || undefined
      });
      if (res && res.synced) {
        return res;
      }
    } catch (e) {
      console.warn('[GoogleCalendar.autoSyncSchedule] Initial sync attempt:', e.message);
    }

    return existingSyncResult || { synced: false, reason: 'Requires 1-Click Google Calendar & Tasks OAuth authorization' };
  },

  showNotificationModal({ title, dateFormatted, timeFormatted, location, gCalUrl, icsOpts, patientName, syncResult = null }) {
    const isSynced = !!(syncResult && syncResult.synced);
    const eventLink = (syncResult && syncResult.eventLink) ? syncResult.eventLink : gCalUrl;
    const taskCreated = !!(syncResult && syncResult.taskCreated);

    UI.showModal(`
      <div class="modal-header" style="border-bottom:1px solid #e2e8f0;padding-bottom:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="background:#e0f2fe;color:#0284c7;width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;">
            <i data-lucide="bell-ring" style="width:20px;height:20px;"></i>
          </div>
          <div>
            <h3 style="margin:0;font-size:1.05rem;">Google Calendar &amp; Tasks Schedule Sync</h3>
            <p class="text-muted" style="margin:2px 0 0;font-size:0.78rem;">Automated Google Calendar Event &amp; Google Tasks appointment integration</p>
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <div style="padding:16px 0;">
        <div id="gcal-sync-status-banner" style="margin-bottom:14px;">
          ${isSynced ? `
            <div style="background:#ecfdf5;border:1px solid #10b981;border-radius:10px;padding:12px 14px;display:flex;align-items:flex-start;gap:10px;color:#065f46;">
              <i class="ph-fill ph-check-circle" style="font-size:1.25rem;color:#059669;margin-top:1px;"></i>
              <div style="font-size:0.83rem;line-height:1.45;">
                <div style="font-weight:700;font-size:0.88rem;">Automatically Added to Google Calendar ${taskCreated ? '&amp; Google Tasks' : ''}!</div>
                <div>This booked schedule has been automatically inserted into your connected Google Calendar events${taskCreated ? ' and Google Tasks list' : ''}.</div>
              </div>
            </div>
          ` : `
            <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;color:#92400e;">
              <div style="font-size:0.82rem;line-height:1.4;flex:1;min-width:200px;">
                <div style="font-weight:700;">Connect Google Calendar &amp; Tasks for 100% Automatic Sync</div>
                <div>Authorize once to automatically insert all booked schedules directly into Google Calendar &amp; Google Tasks.</div>
              </div>
              <button type="button" class="btn btn-sm" id="btn-auto-authorize-gcal" style="background:#0284c7;color:#fff;font-weight:700;font-size:0.78rem;padding:8px 12px;border-radius:8px;border:none;cursor:pointer;white-space:nowrap;">
                ⚡ Authorize &amp; Auto-Add to Tasks
              </button>
            </div>
          `}
        </div>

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
          <a href="${eventLink}" target="_blank" rel="noopener noreferrer" id="btn-open-gcal-link" class="btn btn-dark" style="background:#0f766e;color:#fff;display:flex;align-items:center;justify-content:center;gap:8px;padding:11px 16px;font-weight:600;font-size:0.88rem;text-decoration:none;border-radius:8px;">
            <svg style="width:18px;height:18px;" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zm-7 5h5v5h-5z"/>
            </svg>
            ${isSynced ? 'View Synced Event in Google Calendar' : 'Open in Google Calendar (Add Event &amp; Reminder)'}
          </a>

          <button type="button" class="btn btn-outline" id="btn-download-ics" style="display:flex;align-items:center;justify-content:center;gap:8px;padding:10px 16px;font-size:0.85rem;border-radius:8px;">
            <i data-lucide="download"></i> Download .ICS Calendar Invite (Phone / Outlook / Apple)
          </button>
        </div>

        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:10px 12px;margin-top:16px;font-size:0.78rem;color:#1e40af;display:flex;gap:8px;align-items:flex-start;">
          <i data-lucide="info" style="width:16px;height:16px;flex-shrink:0;margin-top:2px;"></i>
          <div>
            <strong>Google Calendar &amp; Tasks Sync:</strong> Schedules are automatically added as both a Google Calendar Event (with 24-hour &amp; 2-hour push notifications) and a Google Task due on the appointment date.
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

    const authBtn = document.getElementById('btn-auto-authorize-gcal');
    if (authBtn && icsOpts) {
      authBtn.onclick = async () => {
        authBtn.disabled = true;
        authBtn.textContent = 'Authorizing Google…';
        try {
          const token = await GoogleCalendar.requestOAuthToken();
          authBtn.textContent = 'Syncing to Calendar & Tasks…';
          const res = await API.post('/settings/google-calendar/sync', {
            title: icsOpts.title || title,
            description: icsOpts.description || '',
            location: icsOpts.location || location,
            date: String(icsOpts.startDate || '').split('T')[0],
            startHour: 8,
            durationMinutes: 180,
            accessToken: token
          });
          if (res && res.synced) {
            UI.toast('Schedule automatically added to Google Calendar & Google Tasks!', 'success');
            const banner = document.getElementById('gcal-sync-status-banner');
            if (banner) {
              banner.innerHTML = `
                <div style="background:#ecfdf5;border:1px solid #10b981;border-radius:10px;padding:12px 14px;display:flex;align-items:flex-start;gap:10px;color:#065f46;">
                  <i class="ph-fill ph-check-circle" style="font-size:1.25rem;color:#059669;margin-top:1px;"></i>
                  <div style="font-size:0.83rem;line-height:1.45;">
                    <div style="font-weight:700;font-size:0.88rem;">Automatically Added to Google Calendar ${res.taskCreated ? '&amp; Google Tasks' : ''}!</div>
                    <div>Connected! All future booked schedules will now automatically sync to Google Calendar and Google Tasks.</div>
                  </div>
                </div>
              `;
            }
            const linkBtn = document.getElementById('btn-open-gcal-link');
            if (linkBtn && res.eventLink) {
              linkBtn.href = res.eventLink;
              linkBtn.textContent = 'View Synced Event in Google Calendar';
            }
          } else {
            UI.toast(res?.reason || 'Could not sync event.', 'warning');
            authBtn.disabled = false;
            authBtn.textContent = '⚡ Authorize & Auto-Add to Tasks';
          }
        } catch (err) {
          UI.toast(err.message || 'Authorization failed', 'error');
          authBtn.disabled = false;
          authBtn.textContent = '⚡ Authorize & Auto-Add to Tasks';
        }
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

// ── Timestamp-Based Concurrency Control (FIFO) ──
window.Concurrency = {
  _lock: null,
  _expectedWriteTS: null,

  getExpectedWriteTS() {
    return this._expectedWriteTS;
  },

  async acquire(resource, id, fallbackWriteTS = null, opts = {}) {
    if (!resource || !id) return { acquired: true };
    const scope = opts.scope || 'modal';

    // Release any previous different lock cleanly (e.g. when switching patients in a dropdown)
    if (this._lock && (this._lock.resource !== resource || String(this._lock.id) !== String(id))) {
      await this.release();
    }

    const host = scope === 'page'
      ? document.getElementById('main-content')
      : document.getElementById('modal-container');
    if (host) {
      host.querySelectorAll('.fifo-lock-banner').forEach(b => b.remove());
      host.querySelectorAll('button[data-fifo-locked="1"]').forEach(b => {
        b.disabled = false;
        b.removeAttribute('data-fifo-locked');
        if (b.title === 'Locked by earlier viewer (FIFO Timestamp)') b.title = '';
      });
    }

    this._expectedWriteTS = fallbackWriteTS || null;
    try {
      const res = await API.post(`/concurrency/${resource}/${id}/acquire`, {});
      this._lock = { resource, id, scope };
      if (res && res.writeTS) this._expectedWriteTS = res.writeTS;
      return res;
    } catch (err) {
      this._lock = null;
      if (host && host.innerHTML.trim()) {
        const banner = document.createElement('div');
        banner.className = 'alert alert-danger fifo-lock-banner';
        banner.style.cssText = 'margin:12px 20px 0;padding:10px 14px;border-radius:10px;font-size:0.84rem;font-weight:600;';
        banner.textContent = `🔒 Read-Only (FIFO Timestamp): ${err.message || 'Another user viewed this record first and currently holds edit rights.'}`;
        const form = host.querySelector('form');
        if (form && scope === 'modal') form.prepend(banner);
        else host.prepend(banner);
        host.querySelectorAll('button[type="submit"]').forEach(b => {
          b.disabled = true;
          b.setAttribute('data-fifo-locked', '1');
          b.title = 'Locked by earlier viewer (FIFO Timestamp)';
        });
      }
      return { acquired: false, conflict: true, error: err.message };
    }
  },

  async release(scope = null) {
    const cur = this._lock;
    if (!cur) {
      if (!scope) this._expectedWriteTS = null;
      return;
    }
    if (scope && cur.scope && cur.scope !== scope) return;
    this._lock = null;
    this._expectedWriteTS = null;
    try {
      await API.delete(`/concurrency/${cur.resource}/${cur.id}/release`);
    } catch (_) {}
  },
};
window.rk_esc = rk_esc;
window.GoogleCalendar = GoogleCalendar;

// ──────────────────────────────────────────────────────────────
// SHARED SECTIONED PDF REPORT RENDERER (Pinned Name per Section)
// ──────────────────────────────────────────────────────────────
const BHISReportPDF = {
  cleanCell(v) {
    return String(v == null ? '' : v)
      .replace(/—/g, '-')
      .replace(/–/g, '-')
      .replace(/≥/g, '>=')
      .replace(/≤/g, '<=')
      .replace(/½/g, '1/2')
      .replace(/·/g, '|')
      .replace(/\s+/g, ' ')
      .trim();
  },

  _buildSections(headers) {
    const cleanHeaders = headers.map((h) => this.cleanCell(h));
    const findIdx = (patterns) => cleanHeaders.findIndex((h) => patterns.some((rx) => rx.test(h)));

    const numIdx = findIdx([/^#$/]);
    const nameIdx = findIdx([/^patient name$/i, /^child name$/i, /^full name$/i, /^name$/i]);
    const pinIndices = [];
    if (numIdx !== -1) pinIndices.push(numIdx);
    if (nameIdx !== -1 && nameIdx !== numIdx) pinIndices.push(nameIdx);

    const isPrenatal = cleanHeaders.some((h) => /iron folic acid/i.test(h) || /tetanus toxoid/i.test(h) || /^lmp/i.test(h));
    const isImmunization = !isPrenatal && cleanHeaders.some((h) => /^child name$/i.test(h)) && cleanHeaders.some((h) => /vaccines/i.test(h));

    const matchGroup = (patterns, used) => {
      const cols = [];
      patterns.forEach((rx) => {
        cleanHeaders.forEach((h, idx) => {
          if (!used.has(idx) && !pinIndices.includes(idx) && rx.test(h)) {
            cols.push(idx);
            used.add(idx);
          }
        });
      });
      return cols;
    };

    const used = new Set(pinIndices);
    const sections = [];

    if (isPrenatal && cleanHeaders.length > 10) {
      const defs = [
        {
          title: 'Client Profile & Obstetric History',
          patterns: [
            /family serial/i, /^age category$/i, /^address/i, /socio-economic/i,
            /^gravida/i, /^para/i, /^lmp/i, /^edc/i, /current aog/i, /^status$/i, /^high-risk$/i,
          ],
        },
        {
          title: 'Prenatal Care & Supplementation',
          patterns: [
            /nutritional assessment/i, /iron folic acid/i, /calcium carbonate/i,
            /iodine capsule/i, /deworming tablet/i,
          ],
        },
        {
          title: 'Maternal Immunization & Infectious Disease Surveillance',
          patterns: [
            /tetanus toxoid/i, /^fim status$/i, /syphilis/i, /hepatitis b/i,
            /hiv screening/i, /gestational diabetes/i,
          ],
        },
        {
          title: 'Laboratory, Clinic Visits, Delivery & Postpartum Care',
          patterns: [
            /cbc/i, /given iron/i, /clinic visits/i, /last visit/i,
            /delivery date/i, /delivery outcome/i, /delivery type/i,
            /birth weight/i, /postpartum/i, /date registered/i,
          ],
        },
      ];

      defs.forEach((d) => {
        const cols = matchGroup(d.patterns, used);
        if (cols.length) sections.push({ title: d.title, indices: [...pinIndices, ...cols] });
      });

      // Ignore redundant empty 'Age' or 'Barangay' if already shown in header, or append truly unmapped columns
      const leftover = cleanHeaders
        .map((_, idx) => idx)
        .filter((idx) => !used.has(idx) && !/^age$/i.test(cleanHeaders[idx]) && !/^barangay$/i.test(cleanHeaders[idx]));
      if (leftover.length) {
        if (sections.length) sections[sections.length - 1].indices.push(...leftover);
        else sections.push({ title: 'Additional Clinical Details', indices: [...pinIndices, ...leftover] });
      }
    } else if (isImmunization && cleanHeaders.length > 7) {
      const s1Cols = matchGroup([
        /^sex$/i, /^dob$/i, /date of birth/i, /^age/i, /mother/i,
        /^address/i, /^barangay$/i, /doh benchmark/i, /completion/i,
        /doses administered/i, /^status$/i, /date registered/i,
      ], used);
      if (s1Cols.length) {
        sections.push({ title: 'Child Profile, Guardian & Immunization Status', indices: [...pinIndices, ...s1Cols] });
      }

      const vaxCol = cleanHeaders.findIndex((h) => /vaccines/i.test(h));
      if (vaxCol !== -1) {
        used.add(vaxCol);
        const contextCols = [];
        [
          cleanHeaders.findIndex((h) => /doh benchmark/i.test(h)),
          cleanHeaders.findIndex((h) => /doses administered/i.test(h)),
          cleanHeaders.findIndex((h) => /completion/i.test(h)),
          cleanHeaders.findIndex((h) => /^status$/i.test(h)),
        ].forEach((idx) => {
          if (idx !== -1 && !pinIndices.includes(idx) && idx !== vaxCol) contextCols.push(idx);
        });
        sections.push({
          title: 'Detailed Vaccination History (Doses & Dates)',
          indices: [...pinIndices, ...contextCols, vaxCol],
        });
      }
    } else if (cleanHeaders.length > 10 && pinIndices.length > 0) {
      const remaining = cleanHeaders.map((_, idx) => idx).filter((idx) => !pinIndices.includes(idx));
      const chunkSize = 7;
      for (let i = 0; i < remaining.length; i += chunkSize) {
        const part = Math.floor(i / chunkSize) + 1;
        sections.push({
          title: `Report Details — Part ${part}`,
          indices: [...pinIndices, ...remaining.slice(i, i + chunkSize)],
        });
      }
    } else {
      sections.push({
        title: '',
        indices: cleanHeaders.map((_, idx) => idx),
      });
    }

    return { cleanHeaders, sections, numIdx, nameIdx };
  },

  renderSectionedTable(doc, {
    headers = [],
    rows = [],
    startY = 28,
    headFillColor = [13, 115, 119],
    accentColor = [13, 115, 119],
    reportTitle = '',
    facilityLine = '',
    footerLeft = 'Barangay Health Information System (BHIS)',
  } = {}) {
    const { cleanHeaders, sections, numIdx, nameIdx } = this._buildSections(headers);
    const cleanRows = (rows || []).map((r) => (Array.isArray(r) ? r.map((c) => this.cleanCell(c)) : []));
    const totalSections = sections.length;
    const pageWidth = doc.internal.pageSize.getWidth();
    const marginX = 10;

    sections.forEach((sec, sIdx) => {
      let curY = startY;
      if (sIdx > 0) {
        doc.addPage();
        // Compact continuation header on each section page
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(this.cleanCell(facilityLine || 'Barangay Health Center'), marginX, 12);
        if (reportTitle) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(71, 85, 105);
          doc.text(this.cleanCell(reportTitle), marginX, 17);
        }
        curY = 21;
      }

      if (sec.title && totalSections > 1) {
        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(marginX, curY, pageWidth - marginX * 2, 7, 1.2, 1.2, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
        doc.text(`SECTION ${sIdx + 1} OF ${totalSections}  —  ${sec.title.toUpperCase()}`, marginX + 3, curY + 4.8);
        curY += 9;
      }

      const secHeaders = sec.indices.map((idx) => cleanHeaders[idx] || '');
      const secBody = cleanRows.map((row) => sec.indices.map((idx) => (row[idx] != null ? row[idx] : '-')));

      // Build column styles so # and Name are cleanly pinned & highlighted on every section
      const columnStyles = {};
      sec.indices.forEach((origIdx, localIdx) => {
        const hName = cleanHeaders[origIdx] || '';
        if (origIdx === numIdx) {
          columnStyles[localIdx] = { cellWidth: 8, halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249] };
        } else if (origIdx === nameIdx) {
          columnStyles[localIdx] = { cellWidth: 36, fontStyle: 'bold', textColor: [15, 23, 42], fillColor: [248, 250, 252] };
        } else if (/family serial/i.test(hName)) {
          columnStyles[localIdx] = { cellWidth: 22 };
        } else if (/iron folic|calcium|tetanus|vaccines|postpartum/i.test(hName)) {
          columnStyles[localIdx] = { cellWidth: 'auto', minCellWidth: 32 };
        }
      });

      doc.autoTable({
        startY: curY,
        head: [secHeaders],
        body: secBody,
        theme: 'grid',
        tableWidth: pageWidth - marginX * 2,
        styles: {
          fontSize: 6.6,
          cellPadding: 1.8,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
          lineWidth: 0.15,
          overflow: 'linebreak',
          valign: 'middle',
        },
        headStyles: {
          fillColor: headFillColor,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'left',
          fontSize: 6.8,
        },
        alternateRowStyles: {
          fillColor: [250, 252, 254],
        },
        columnStyles,
        margin: { left: marginX, right: marginX, top: 16, bottom: 16 },
        showHead: 'everyPage',
      });
    });

    // Stamp accurate "Page X of Y" footers on every page AFTER all sections finish
    const pageCount = doc.internal.getNumberOfPages();
    const generatedStr = new Date().toLocaleDateString('en-PH');
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      const ph = doc.internal.pageSize.getHeight();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(130);
      doc.text(`${this.cleanCell(footerLeft)} | Generated: ${generatedStr}`, marginX, ph - 6);
      doc.text(`Page ${i} of ${pageCount}`, pageWidth - 28, ph - 6);
    }

    return doc.lastAutoTable ? doc.lastAutoTable.finalY : startY + 50;
  },
};
window.BHISReportPDF = BHISReportPDF;
