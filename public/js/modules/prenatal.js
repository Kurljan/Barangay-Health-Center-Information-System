'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   prenatal.js — Maternal Care, 7-Section Clinical Form, & Visits
   ================================================================ */

window.Pages = window.Pages || {};

Object.assign(window.Pages, {
  // ──────────────────────────────────────────────────────────────
  // PRENATAL CARE (shared: admin-prenatal / midwife-prenatal)
  // ──────────────────────────────────────────────────────────────
  prenatalSchedulerPage(el, session, routeKey) {
    State.prenatal.activeTab = 'scheduler';
    this.prenatalPage(el, session, routeKey);
  },

  prenatalPage(el, session, routeKey) {
    const tab = State.prenatal.activeTab || 'patients';
    if (tab === 'scheduler') {
      this._prenatalScheduler(el, session, routeKey);
    } else if (tab === 'config') {
      this._prenatalConfig(el, session, routeKey);
    } else if (tab === 'archives') {
      this._prenatalArchives(el, session, routeKey);
    } else {
      this._prenatalList(el, session, routeKey, State.prenatal.page || 1);
    }
  },

  switchPrenatalTab(tab, routeKey) {
    State.prenatal.activeTab = tab;
    const el = document.getElementById('main-content');
    const session = Auth.getSession();
    this.prenatalPage(el, session, routeKey);
  },

  _prenatalTabHeaderHtml(activeTab, routeKey) {
    return `
      <div class="prenatal-tabs-nav">
        <button type="button" class="prenatal-tab-item ${activeTab === 'patients' ? 'active' : ''}" onclick="Pages.switchPrenatalTab('patients','${routeKey}')" title="Maternal Care Patient Registry">
          <i class="ph-bold ph-heartbeat"></i>
          <span>Maternal Patients Registry</span>
        </button>
        <button type="button" class="prenatal-tab-item ${activeTab === 'scheduler' ? 'active' : ''}" onclick="Pages.switchPrenatalTab('scheduler','${routeKey}')" title="Trimester Checkups &amp; Upcoming Visits">
          <i class="ph-bold ph-calendar-check"></i>
          <span>Checkup Scheduler &amp; Monitoring</span>
        </button>
        <button type="button" class="prenatal-tab-item ${activeTab === 'archives' ? 'active' : ''}" onclick="Pages.switchPrenatalTab('archives','${routeKey}')" title="Completed Deliveries &amp; Archived Records">
          <i class="ph-bold ph-archive"></i>
          <span>Archived Maternal Records</span>
        </button>
        <button type="button" class="prenatal-tab-item ${activeTab === 'config' ? 'active' : ''}" onclick="Pages.switchPrenatalTab('config','${routeKey}')" title="Clinical Schedule Rules &amp; DOH Intervals">
          <i class="ph-bold ph-sliders-horizontal"></i>
          <span>Schedule Configuration</span>
        </button>
      </div>
    `;
  },

  getPrenatalScheduleConfig() {
    try {
      const stored = localStorage.getItem('bhis_prenatal_schedule_config');
      if (stored) return JSON.parse(stored);
    } catch (e) {}
    return {
      tri1IntervalWeeks: 4,
      tri2IntervalWeeks: 4,
      tri3IntervalWeeks: 2,
      termIntervalWeeks: 1,
      highRiskIntervalWeeks: 1,
      overdueThresholdDays: 28,
      clinicDays: ['Tuesday', 'Thursday'],
      autoScheduleNext: true,
      protocolVersion: 'Philippine DOH CPG / AO 2008-0029'
    };
  },

  savePrenatalScheduleConfig(e, routeKey) {
    if (e && e.preventDefault) e.preventDefault();
    const clinicDays = [];
    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].forEach(day => {
      const chk = document.getElementById(`psc-day-${day}`);
      if (chk && chk.checked) clinicDays.push(day);
    });

    if (!clinicDays.length) {
      UI.toast('Please select at least one prenatal consultation day.', 'error');
      return;
    }

    const tri1 = parseInt(document.getElementById('psc-tri1')?.value, 10);
    const tri2 = parseInt(document.getElementById('psc-tri2')?.value, 10);
    const tri3 = parseInt(document.getElementById('psc-tri3')?.value, 10);
    const term = parseInt(document.getElementById('psc-term')?.value, 10);
    const hr = parseInt(document.getElementById('psc-hr')?.value, 10);
    const overdue = parseInt(document.getElementById('psc-overdue')?.value, 10);

    if (isNaN(tri1) || tri1 < 1 || tri1 > 12 || isNaN(tri2) || tri2 < 1 || tri2 > 12) {
      UI.toast('1st and 2nd Trimester intervals must be between 1 and 12 weeks.', 'error');
      return;
    }
    if (isNaN(tri3) || tri3 < 1 || tri3 > 8 || isNaN(term) || term < 1 || term > 4 || isNaN(hr) || hr < 1 || hr > 4) {
      UI.toast('3rd Trimester (1–8 wks), Late Term (1–4 wks), and High-Risk (1–4 wks) intervals must be within valid ranges.', 'error');
      return;
    }
    if (isNaN(overdue) || overdue < 7 || overdue > 60) {
      UI.toast('Overdue inactivity threshold must be between 7 and 60 days.', 'error');
      return;
    }

    const cfg = {
      tri1IntervalWeeks: tri1,
      tri2IntervalWeeks: tri2,
      tri3IntervalWeeks: tri3,
      termIntervalWeeks: term,
      highRiskIntervalWeeks: hr,
      overdueThresholdDays: overdue,
      clinicDays,
      autoScheduleNext: !!document.getElementById('psc-auto')?.checked,
      protocolVersion: 'Philippine DOH CPG / AO 2008-0029',
      updatedAt: new Date().toISOString()
    };

    UI.confirm('Save Prenatal Configuration', 'Save these prenatal consultation days and checkup intervals?', () => {
      localStorage.setItem('bhis_prenatal_schedule_config', JSON.stringify(cfg));
      window._prenatalCfgJustSaved = new Date().toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });
      UI.toast('Prenatal schedule configuration saved successfully!', 'success');
      const el = document.getElementById('main-content');
      const session = Auth.getSession();
      Pages._prenatalConfig(el, session, routeKey);
    });
  },

  resetPrenatalScheduleConfig(routeKey) {
    UI.confirm('Reset Prenatal Schedule Rules', 'Revert all maternal checkup intervals and schedule configuration back to official Philippine DOH clinical guidelines?', () => {
      localStorage.removeItem('bhis_prenatal_schedule_config');
      window._prenatalCfgJustSaved = null;
      UI.toast('Reset to official DOH Prenatal Protocol!', 'success');
      const el = document.getElementById('main-content');
      const session = Auth.getSession();
      Pages._prenatalConfig(el, session, routeKey);
    });
  },

  onSchedulePatientChange(patientId) {
    const patients = State.cache.allPrenatal || State.cache.prenatal || [];
    const p = patients.find(x => x.id === patientId);
    const infoBox = document.getElementById('spv-patient-info');
    if (!p || !infoBox) return;

    const hasLmp = !!p.lmp;
    const aog = hasLmp ? calcAOG(p.lmp) : 0;
    const edc = p.edc || calcEDD(p.lmp);
    const visits = (p.visits || []).filter(v => v && v.date).sort((a, b) => new Date(b.date) - new Date(a.date));
    const lastVisit = visits[0];

    const cfg = Pages.getPrenatalScheduleConfig();
    let recWeeks = 4;
    let recLabel = 'Visit 1 (<14 wks Baseline)';
    if (aog >= 36) { recWeeks = cfg.termIntervalWeeks || 1; recLabel = 'Visit 4+ (36+ wks Pre-delivery)'; }
    else if (aog >= 28) { recWeeks = cfg.tri3IntervalWeeks || 2; recLabel = 'Visit 3 (28–36 wks Monitoring)'; }
    else if (aog >= 14) { recWeeks = cfg.tri2IntervalWeeks || 4; recLabel = 'Visit 2 (14–27 wks Anatomy)'; }

    if (p.highRisk) recWeeks = Math.min(recWeeks, cfg.highRiskIntervalWeeks || 1);

    const base = lastVisit ? new Date(lastVisit.date + 'T00:00:00') : (hasLmp ? new Date(p.lmp + 'T00:00:00') : new Date());
    const recDt = new Date((isNaN(base.getTime()) ? Date.now() : base.getTime()) + recWeeks * 7 * 86400000);
    const recDate = `${recDt.getFullYear()}-${String(recDt.getMonth() + 1).padStart(2, '0')}-${String(recDt.getDate()).padStart(2, '0')}`;

    infoBox.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:8px;">
        <div><span class="text-muted">Current AOG:</span> <strong>${hasLmp ? aog + ' weeks' : 'Pending'}</strong></div>
        <div><span class="text-muted">Target EDC:</span> <strong>${fmtMDY(edc) || '—'}</strong></div>
        <div><span class="text-muted">Last Checkup:</span> <strong>${lastVisit ? fmtMDY(lastVisit.date) : 'None'}</strong></div>
        <div><span class="text-muted">Recommended:</span> <strong style="color:#0f766e;">+${recWeeks} wks (${fmtMDY(recDate)})</strong></div>
      </div>
      ${p.highRisk ? `<div style="margin-top:6px;color:#dc2626;font-weight:600;">⚠️ High-Risk Case: ${esc(p.highRiskNote || 'Needs close surveillance')}</div>` : ''}
    `;

    const lblSelect = document.getElementById('spv-label');
    if (lblSelect) lblSelect.value = p.targetVisitLabel || recLabel;

    const dateInput = document.getElementById('spv-date');
    if (dateInput) {
      const todayIso = todayStr();
      const existingNext = p.nextVisitDate ? toDateInputValue(p.nextVisitDate) : '';
      let targetDate = todayIso;
      if (existingNext && existingNext >= todayIso) {
        targetDate = existingNext;
      } else if (recDate && recDate >= todayIso) {
        targetDate = recDate;
      }
      dateInput.value = targetDate;
    }

    const notesEl = document.getElementById('spv-notes');
    if (notesEl) notesEl.value = p.scheduledVisitNotes || '';
    if (window.Concurrency) Concurrency.acquire('prenatal', p.id || p._id, p.writeTS || p.updatedAt || null);
  },

  setSchedulePresetDays(days) {
    const dateInput = document.getElementById('spv-date');
    if (!dateInput) return;
    const target = new Date(Date.now() + days * 86400000);
    dateInput.value = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
  },

  async addToGoogleCalendarPrenatal(patientId, existingSyncResult = null) {
    const patients = State.cache.allPrenatal || State.cache.prenatal || [];
    const p = patients.find(x => x.id === patientId || String(x._id) === patientId);
    if (!p) {
      UI.toast('Patient record not found.', 'error');
      return;
    }

    const nextDate = p.nextVisitDate;
    if (!nextDate) {
      UI.confirm(
        'Schedule Required',
        `No check-up date is currently scheduled for ${p.name || 'this patient'}. Would you like to schedule one now?`,
        () => {
          Pages.showSchedulePrenatalVisitModal(patientId, Router.currentRoute || 'admin-prenatal');
        }
      );
      return;
    }

    const patientName = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Prenatal Patient';
    const milestone = p.targetVisitLabel || 'Prenatal Consultation & Assessment';
    const title = `Prenatal Checkup: ${patientName} (${milestone})`;
    const location = 'Kibalabag Barangay Health Center — Maternal & Prenatal Care Clinic, Purok 1';

    const aogStr = p.lmp ? `${calcAOG(p.lmp)} weeks` : 'Pending';
    const edcStr = p.edc || p.edd ? fmtMDY(p.edc || p.edd) : 'Pending';
    const directives = p.scheduledVisitNotes || 'Bring maternal health booklet, laboratory results, and latest ultrasound result.';

    const description = [
      `Kibalabag Barangay Health Center — Maternal Healthcare Service`,
      `--------------------------------------------------`,
      `Patient Name: ${patientName}`,
      `Age / Category: ${p.ageCategory || (p.age ? p.age + ' y/o' : '—')}`,
      `Family Serial No: ${p.familySerialNo || '—'}`,
      `Address / Purok: ${p.address || '—'}`,
      `Current AOG: ${aogStr}`,
      `Target EDC / Delivery: ${edcStr}`,
      `Milestone Objective: ${milestone}`,
      `Clinical Directives / Notes: ${directives}`,
      `Facility: ${location}`,
      `--------------------------------------------------`,
      `* Google Calendar notification reminder set for patient maternal check-up.`
    ].join('\n');

    const opts = {
      title,
      startDate: nextDate,
      endDate: nextDate,
      allDay: false,
      location,
      description
    };

    const gCalUrl = GoogleCalendar.createUrl(opts);

    const syncResult = await GoogleCalendar.autoSyncSchedule({
      title,
      description,
      location,
      date: nextDate,
      startHour: 8,
      durationMinutes: 180,
      existingSyncResult
    });

    GoogleCalendar.showNotificationModal({
      title,
      dateFormatted: fmtMDY(nextDate),
      timeFormatted: 'Morning Session (8:30 AM – 11:30 AM)',
      location,
      gCalUrl,
      icsOpts: opts,
      patientName,
      syncResult
    });
  },

  showSchedulePrenatalVisitModal(patientId, routeKey) {
    const patients = (State.cache.allPrenatal || State.cache.prenatal || []).filter(p => !p.archived && p.status !== 'Delivered');
    if (!patients.length) {
      UI.toast('No active prenatal patients available to schedule.', 'warning');
      return;
    }

    const selectedPatient = patientId ? patients.find(p => p.id === patientId) : patients[0];
    const parsedNext = selectedPatient && selectedPatient.nextVisitDate ? toDateInputValue(selectedPatient.nextVisitDate) : '';
    const defaultDate = (parsedNext && parsedNext >= todayStr()) ? parsedNext : todayStr();

    UI.showModal(`
      <div class="maternal-modal-header">
        <div class="maternal-modal-header-left">
          <div class="maternal-modal-pill">
            <i class="ph-bold ph-calendar-plus"></i> CLINICAL SCHEDULING DESK
          </div>
          <h3 class="maternal-modal-title">Schedule Prenatal Check-up Visit</h3>
          <p class="maternal-modal-sub">Book upcoming consultation appointment, AOG tracking &amp; Google Calendar sync</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <form onsubmit="Pages.saveScheduledPrenatalVisit(event, '${routeKey}')" novalidate>
        <!-- Patient Selector Card -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-user-circle"></i> Expecting Mother
            </div>
            <span class="maternal-card-badge">Patient Selection</span>
          </div>
          <div class="form-group" style="margin-bottom:12px;">
            <label class="maternal-label">Select Prenatal Patient <span class="req">*</span></label>
            <select class="maternal-select" id="spv-patient" required onchange="Pages.onSchedulePatientChange(this.value)">
              ${patients.map(p => {
                const name = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim();
                const aog = p.lmp ? calcAOG(p.lmp) + ' wks' : 'Pending Info';
                return `<option value="${p.id}" ${selectedPatient && selectedPatient.id === p.id ? 'selected' : ''}>${esc(name)} (AOG: ${aog} · FSN: ${esc(p.familySerialNo || '—')})</option>`;
              }).join('')}
            </select>
          </div>
          <div id="spv-patient-info" style="background:#f8fafc;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;font-size:0.83rem;line-height:1.45;">
            <!-- dynamically populated -->
          </div>
        </div>

        <!-- Date & Milestone Card -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-calendar-check"></i> Appointment Timeline &amp; Milestone
            </div>
            <span class="maternal-card-badge">Consultation Target</span>
          </div>
          <div class="form-row" style="margin-bottom:12px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Next Scheduled Check-up Date <span class="req">*</span></label>
              <input type="date" class="maternal-input" id="spv-date" required value="${defaultDate}" min="${todayStr()}">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Target Visit Milestone <span class="req">*</span></label>
              <select class="maternal-select" id="spv-label" required>
                <option value="Visit 1 (<14 wks Baseline)">Visit 1 (&lt;14 weeks Baseline &amp; Labs)</option>
                <option value="Visit 2 (14–27 wks Anatomy)">Visit 2 (14–27 weeks Growth &amp; Anatomy)</option>
                <option value="Visit 3 (28–36 wks Monitoring)">Visit 3 (28–36 weeks Late Monitoring)</option>
                <option value="Visit 4+ (36+ wks Pre-delivery)">Visit 4+ (36+ weeks Pre-Delivery Readiness)</option>
                <option value="High-Risk Urgent Follow-up">High-Risk Urgent Follow-up</option>
                <option value="Routine Follow-up">Routine Follow-up</option>
              </select>
            </div>
          </div>

          <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap;">
            <span style="font-size:0.75rem;font-weight:700;color:#64748b;text-transform:uppercase;">Quick Presets:</span>
            <button type="button" class="btn btn-outline btn-sm" style="font-size:0.76rem;font-weight:600;padding:4px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#ffffff;color:#0e382c;" onclick="Pages.setSchedulePresetDays(7)">+1 Week</button>
            <button type="button" class="btn btn-outline btn-sm" style="font-size:0.76rem;font-weight:600;padding:4px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#ffffff;color:#0e382c;" onclick="Pages.setSchedulePresetDays(14)">+2 Weeks</button>
            <button type="button" class="btn btn-outline btn-sm" style="font-size:0.76rem;font-weight:600;padding:4px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#ffffff;color:#0e382c;" onclick="Pages.setSchedulePresetDays(28)">+4 Weeks (1 Month)</button>
          </div>
        </div>

        <!-- Directives & Google Calendar Card -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-bell-ringing"></i> Directives &amp; Automated Push Reminders
            </div>
            <span class="maternal-card-badge">Sync</span>
          </div>
          <div class="form-group" style="margin-bottom:14px;">
            <label class="maternal-label">Clinical Directives / Notes for Mother</label>
            <textarea class="maternal-textarea" id="spv-notes" rows="2" placeholder="e.g., Bring urinalysis result, fasting blood sugar, ultrasound evaluation…">${selectedPatient ? esc(selectedPatient.scheduledVisitNotes || '') : ''}</textarea>
          </div>

          <div style="background:${GoogleCalendar.isEnabled() ? '#ecfdf5' : '#f8fafc'};padding:12px 14px;border-radius:10px;border:1px solid ${GoogleCalendar.isEnabled() ? '#a7f3d0' : '#e2e8f0'};display:flex;align-items:center;gap:10px;">
            <input type="checkbox" id="spv-open-gcal" ${GoogleCalendar.isEnabled() ? 'checked' : 'disabled'} style="width:16px;height:16px;accent-color:#0e382c;cursor:pointer;">
            <label for="spv-open-gcal" style="font-size:0.83rem;font-weight:600;color:${GoogleCalendar.isEnabled() ? '#065f46' : '#64748b'};margin:0;cursor:pointer;">
              ${GoogleCalendar.isEnabled()
                ? 'Automatically add to Google Calendar &amp; Tasks (Sets phone push alert &amp; calendar notification)'
                : 'Google Calendar &amp; Tasks API is currently turned OFF in Settings → API &amp; Cloud Integrations'}
            </label>
          </div>
        </div>

        <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:16px;border-top:1px solid #f1f5f9;">
          <button type="button" class="btn-maternal-cancel" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i> Cancel</button>
          <button type="submit" class="btn-maternal-primary"><i class="ph-bold ph-calendar-check"></i> Confirm &amp; Save Schedule</button>
        </div>
      </form>
    `, { size: 'lg' });
    Pages.onSchedulePatientChange(selectedPatient ? selectedPatient.id : patients[0].id);
    if (window.lucide) lucide.createIcons();
  },

  async saveScheduledPrenatalVisit(e, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }

    const patientId = document.getElementById('spv-patient').value;
    const nextVisitDate = document.getElementById('spv-date').value;
    const targetVisitLabel = document.getElementById('spv-label').value;
    const scheduledVisitNotes = document.getElementById('spv-notes').value.trim();
    const openGcal = !!document.getElementById('spv-open-gcal')?.checked;

    try {
      const expectedWriteTS = window.Concurrency ? Concurrency.getExpectedWriteTS() : undefined;
      const res = await API.put('/prenatal/' + patientId, {
        nextVisitDate,
        targetVisitLabel,
        scheduledVisitNotes,
        ...(expectedWriteTS ? { expectedWriteTS } : {})
      });
      UI.closeModal();
      const synced = !!(res && res.calendarSync && res.calendarSync.synced);
      UI.toast(
        synced
          ? `Prenatal check-up scheduled for ${fmtMDY(nextVisitDate)} & automatically added to Google Calendar & Tasks!`
          : `Prenatal check-up scheduled for ${fmtMDY(nextVisitDate)}!`,
        'success'
      );
      const el = document.getElementById('main-content');
      const session = Auth.getSession();
      await Pages.prenatalPage(el, session, routeKey);
      if (openGcal) {
        setTimeout(() => Pages.addToGoogleCalendarPrenatal(patientId, res?.calendarSync || null), 250);
      }
    } catch (err) {
      UI.toast('Error saving schedule: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.innerHTML = '<i data-lucide="calendar-check"></i> Confirm &amp; Save Schedule'; }
    }
  },

  async _prenatalScheduler(el, session, routeKey) {
    const tabHeader = this._prenatalTabHeaderHtml('scheduler', routeKey);
    el.innerHTML = `
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge"><i class="ph-bold ph-calendar-check"></i> Trimester Schedule &amp; Surveillance</div>
          <h1 class="prenatal-title">Prenatal Checkup Scheduler &amp; Monitoring</h1>
          <p class="prenatal-subtitle">Schedule upcoming prenatal check-up visits, monitor overdue follow-ups, and track maternal care appointments.</p>
        </div>
        <div class="prenatal-header-actions">
          <button class="btn-prenatal-primary" onclick="Pages.showSchedulePrenatalVisitModal(null, '${routeKey}')" title="Schedule Upcoming Consultation">
            <i class="ph-bold ph-calendar-plus"></i> Schedule Check-up
          </button>
        </div>
      </div>
      <div class="page-content">
        ${tabHeader}
        <div style="text-align:center;padding:40px;color:var(--text-secondary);"><i data-lucide="loader"></i> Loading prenatal schedule records…</div>
      </div>
    `;
    if (window.lucide) lucide.createIcons();

    let allPatients = [];
    try {
      const data = await API.get('/prenatal?limit=1000');
      allPatients = (data.records || []).map(r => ({ ...r, id: String(r._id) }));
      State.cache.allPrenatal = allPatients;
      State.cache.prenatal = allPatients;
    } catch (e) {
      allPatients = State.cache.allPrenatal || State.cache.prenatal || [];
    }

    const cfg = this.getPrenatalScheduleConfig();
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const activePatients = allPatients.filter(p => !p.archived && p.status !== 'Delivered');

    const scheduleRows = activePatients.map(p => {
      const hasLmp = !!p.lmp;
      const aog = hasLmp ? calcAOG(p.lmp) : 0;
      let trimester = '1st';
      let targetMilestone = 'Visit 1 (<14 wks Baseline)';
      let targetIntervalWeeks = cfg.tri1IntervalWeeks || 4;

      if (aog >= 36) {
        trimester = '3rd (Term)';
        targetMilestone = 'Visit 4+ (36+ wks Pre-Delivery)';
        targetIntervalWeeks = cfg.termIntervalWeeks || 1;
      } else if (aog >= 28) {
        trimester = '3rd';
        targetMilestone = 'Visit 3 (28-36 wks Growth)';
        targetIntervalWeeks = cfg.tri3IntervalWeeks || 2;
      } else if (aog >= 14) {
        trimester = '2nd';
        targetMilestone = 'Visit 2 (14-27 wks Anatomy)';
        targetIntervalWeeks = cfg.tri2IntervalWeeks || 4;
      }

      if (p.highRisk) {
        targetIntervalWeeks = Math.min(targetIntervalWeeks, cfg.highRiskIntervalWeeks || 1);
      }

      const visits = (p.visits || []).filter(v => v && v.date).sort((a, b) => new Date(b.date) - new Date(a.date));
      const lastVisit = visits[0] || null;

      let nextDate = p.nextVisitDate || '';
      let isManualScheduled = !!p.nextVisitDate;

      if (!nextDate && hasLmp) {
        const baseDate = lastVisit ? new Date(lastVisit.date) : new Date(p.lmp);
        if (!isNaN(baseDate.getTime())) {
          const calcNext = new Date(baseDate.getTime() + targetIntervalWeeks * 7 * 86400000);
          nextDate = calcNext.toISOString().split('T')[0];
        }
      }

      let daysUntil = null;
      let status = 'upcoming';

      if (nextDate) {
        const nd = new Date(nextDate);
        nd.setHours(0, 0, 0, 0);
        daysUntil = Math.round((nd - now) / 86400000);

        if (daysUntil < 0) {
          status = 'overdue';
        } else if (isManualScheduled) {
          status = 'scheduled';
        } else if (daysUntil <= 14) {
          status = 'due';
        }
      }

      if (isPrenatalOverdue(p)) {
        status = 'overdue';
      }

      if (p.highRisk && status !== 'overdue') {
        status = 'high-risk';
      }

      const displayName = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Unnamed';

      return {
        id: p.id,
        name: displayName,
        age: p.age,
        ageCategory: p.ageCategory,
        purok: p.address || '—',
        familySerialNo: p.familySerialNo || '—',
        lmp: p.lmp,
        edc: p.edc || p.edd,
        aog,
        trimester,
        targetMilestone: p.targetVisitLabel || targetMilestone,
        lastVisitDate: lastVisit ? lastVisit.date : '',
        totalVisits: visits.length,
        nextDate,
        isManualScheduled,
        daysUntil,
        status,
        highRisk: p.highRisk,
        highRiskNote: p.highRiskNote,
        notes: p.scheduledVisitNotes || '',
        contact: p.contact || ''
      };
    });

    // KPI Metrics
    const totalCount = scheduleRows.length;
    const scheduledCount = scheduleRows.filter(r => r.status === 'scheduled').length;
    const dueCount = scheduleRows.filter(r => r.status === 'due').length;
    const overdueCount = scheduleRows.filter(r => r.status === 'overdue').length;
    const highRiskCount = scheduleRows.filter(r => r.highRisk).length;

    // Filter controls
    const searchTerm = (State.prenatal.schedulerSearch || '').toLowerCase().trim();
    const filterStatus = State.prenatal.schedulerFilter || 'all';
    const filterTrimester = State.prenatal.schedulerTrimester || 'all';
    const filterPeriod = State.prenatal.schedulerPeriod || 'all';

    let filtered = scheduleRows.filter(r => {
      if (searchTerm) {
        const match = r.name.toLowerCase().includes(searchTerm) ||
          r.familySerialNo.toLowerCase().includes(searchTerm) ||
          r.purok.toLowerCase().includes(searchTerm) ||
          r.notes.toLowerCase().includes(searchTerm);
        if (!match) return false;
      }
      if (filterStatus === 'scheduled' && r.status !== 'scheduled') return false;
      if (filterStatus === 'due' && r.status !== 'due') return false;
      if (filterStatus === 'overdue' && r.status !== 'overdue') return false;
      if (filterStatus === 'high-risk' && !r.highRisk) return false;

      if (filterTrimester === '1st' && !r.trimester.includes('1st')) return false;
      if (filterTrimester === '2nd' && !r.trimester.includes('2nd')) return false;
      if (filterTrimester === '3rd' && !r.trimester.includes('3rd')) return false;

      if (filterPeriod === 'today') {
        if (r.nextDate !== todayStr()) return false;
      } else if (filterPeriod === 'this-week') {
        if (r.daysUntil === null || r.daysUntil < 0 || r.daysUntil > 7) return false;
      } else if (filterPeriod === 'next-30') {
        if (r.daysUntil === null || r.daysUntil < 0 || r.daysUntil > 30) return false;
      } else if (filterPeriod === 'overdue') {
        if (r.status !== 'overdue') return false;
      }

      return true;
    });

    const curPage = State.prenatal.schedulerPage || 1;
    const limit = 15;
    const totalPages = Math.ceil(filtered.length / limit) || 1;
    const paginated = filtered.slice((curPage - 1) * limit, curPage * limit);

    const rowsHtml = paginated.length ? paginated.map(r => {
      let badge = '';
      if (r.status === 'overdue') {
        badge = `<span class="badge badge-overdue"><i class="ph-bold ph-warning-circle"></i> Overdue</span>`;
      } else if (r.status === 'scheduled') {
        badge = `<span class="badge badge-scheduled"><i class="ph-bold ph-calendar-check"></i> Scheduled</span>`;
      } else if (r.status === 'due') {
        badge = `<span class="badge badge-due"><i class="ph-bold ph-lightning"></i> Due Soon (${r.daysUntil}d)</span>`;
      } else if (r.status === 'high-risk') {
        badge = `<span class="badge badge-high-risk"><i class="ph-bold ph-warning"></i> High-Risk</span>`;
      } else {
        badge = `<span class="badge" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;font-weight:700;font-size:0.76rem;"><i class="ph-bold ph-clock"></i> Routine</span>`;
      }

      let dateDisplay = '—';
      if (r.nextDate) {
        const dStr = fmtMDY(r.nextDate);
        if (r.daysUntil !== null) {
          if (r.daysUntil === 0) dateDisplay = `<div style="color:#059669;font-weight:700;font-size:0.88rem;">Today (${dStr})</div>`;
          else if (r.daysUntil > 0) dateDisplay = `<div style="font-weight:700;color:#1e293b;font-size:0.88rem;">${dStr}</div><div style="font-size:0.78rem;color:#64748b;margin-top:2px;">(in ${r.daysUntil}d)</div>`;
          else dateDisplay = `<div style="color:#991b1b;font-weight:700;font-size:0.88rem;">${dStr}</div><div style="font-size:0.78rem;color:#dc2626;margin-top:2px;font-weight:600;">(${Math.abs(r.daysUntil)}d ago)</div>`;
        } else {
          dateDisplay = `<div style="font-weight:700;color:#1e293b;font-size:0.88rem;">${dStr}</div>`;
        }
      }

      return `
        <tr class="${r.status === 'overdue' ? 'row-overdue' : (r.highRisk ? 'row-highrisk' : '')}">
          <td>
            <div style="font-weight:700;font-size:0.92rem;color:#0f172a;">${esc(r.name)}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:3px;">
              ${r.age ? `<span style="font-size:0.80rem;color:#475569;font-weight:600;">${r.age} y/o</span>` : ''}
              ${r.highRisk ? `<span class="badge badge-high-risk" style="font-size:0.70rem;padding:2px 8px;">High-Risk</span>` : ''}
              ${r.isManualScheduled ? `<span class="badge badge-scheduled" style="font-size:0.70rem;padding:2px 8px;">Booked</span>` : ''}
            </div>
          </td>
          <td>
            <div style="font-weight:700;color:#0f172a;font-size:0.88rem;">${r.aog} wks <span style="font-weight:500;color:#475569;">(${r.trimester})</span></div>
            <div style="font-size:0.80rem;color:#475569;margin-top:2px;font-weight:500;">EDC: ${fmtMDY(r.edc)}</div>
          </td>
          <td>
            <div style="font-weight:600;color:#1e293b;font-size:0.88rem;">${esc(r.purok)}</div>
            <div style="font-size:0.80rem;color:#475569;margin-top:2px;font-family:monospace;font-weight:600;">FSN: ${esc(r.familySerialNo)}</div>
          </td>
          <td>
            <span class="badge" style="background:#f8fafc;color:#1e293b;border:1px solid #cbd5e1;font-weight:700;font-size:0.78rem;">${esc(r.targetMilestone)}</span>
          </td>
          <td>
            <div style="font-weight:700;color:#1e293b;font-size:0.88rem;">${r.lastVisitDate ? fmtMDY(r.lastVisitDate) : '<span style="color:#64748b;font-weight:500;">No visits logged</span>'}</div>
            <div style="font-size:0.80rem;color:#475569;margin-top:2px;font-weight:500;">${r.totalVisits} visit(s) on file</div>
          </td>
          <td>
            ${dateDisplay}
          </td>
          <td>
            ${badge}
          </td>
          <td>
            <span style="font-size:0.82rem;color:#334155;font-weight:500;">${esc(r.notes || '—')}</span>
          </td>
          <td>
            <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
              <button type="button" class="btn-prenatal-action" onclick="Pages.showSchedulePrenatalVisitModal('${r.id}','${routeKey}')" title="Schedule or reschedule next checkup visit">
                <i class="ph-bold ph-calendar-plus"></i> Schedule
              </button>
              ${r.nextDate ? `
                <button type="button" class="btn-prenatal-action" onclick="Pages.addToGoogleCalendarPrenatal('${r.id}')" title="Add to Google Calendar & set reminder" style="color:#0284c7;border-color:#bae6fd;">
                  <i class="ph-bold ph-calendar-blank"></i> G-Cal
                </button>
              ` : ''}
              <button type="button" class="btn-prenatal-action" onclick="Pages.showLogVisitModal('${r.id}','${routeKey}')" title="Log clinical checkup visit">
                <i class="ph-bold ph-plus-circle"></i> Visit
              </button>
              <button type="button" class="btn-prenatal-view" onclick="Pages.showPrenatalDetail('${r.id}','${routeKey}')" title="View complete patient record">
                <i class="ph-bold ph-eye"></i> View
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="9"><div class="empty-state"><div class="empty-state-icon">📅</div><p>No prenatal schedule records matching criteria.</p></div></td></tr>`;

    el.innerHTML = `
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge"><i class="ph-bold ph-calendar-check"></i> Trimester Schedule &amp; Surveillance</div>
          <h1 class="prenatal-title">Prenatal Checkup Scheduler &amp; Monitoring</h1>
          <p class="prenatal-subtitle">Schedule upcoming prenatal check-up visits, monitor overdue follow-ups, and track maternal care appointments.</p>
        </div>
        <div class="prenatal-header-actions">
          <button class="btn-prenatal-primary" onclick="Pages.showSchedulePrenatalVisitModal(null, '${routeKey}')" title="Schedule Upcoming Consultation">
            <i class="ph-bold ph-calendar-plus"></i> Schedule Check-up
          </button>
        </div>
      </div>
      <div class="page-content">
        ${tabHeader}

        <!-- Metric Cards -->
        <div class="metrics-grid" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:14px;margin-bottom:18px;">
          <div class="metric-card" style="background:#ffffff;border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:14px;">
            <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Active Pregnancies</div>
            <div style="font-size:1.6rem;font-weight:800;color:#1e293b;margin-top:4px;">${totalCount}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Currently under maternal care</div>
          </div>
          <div class="metric-card" style="background:#ffffff;border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:14px;cursor:pointer;" onclick="State.prenatal.schedulerFilter='scheduled';State.prenatal.schedulerPage=1;Pages._prenatalScheduler(document.getElementById('main-content'),Auth.getSession(),'${routeKey}')" title="Filter by scheduled appointments">
            <div style="font-size:0.75rem;color:#059669;font-weight:600;text-transform:uppercase;">Booked Appointments</div>
            <div style="font-size:1.6rem;font-weight:800;color:#059669;margin-top:4px;">${scheduledCount}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">With confirmed visit dates</div>
          </div>
          <div class="metric-card" style="background:#ffffff;border:1px solid #fecaca;border-left:4px solid #dc2626;border-radius:8px;padding:14px;cursor:pointer;" onclick="State.prenatal.schedulerFilter='overdue';State.prenatal.schedulerPage=1;Pages._prenatalScheduler(document.getElementById('main-content'),Auth.getSession(),'${routeKey}')" title="Filter by overdue follow-ups">
            <div style="font-size:0.75rem;color:#b91c1c;font-weight:700;text-transform:uppercase;">Overdue Follow-ups</div>
            <div style="font-size:1.6rem;font-weight:800;color:#dc2626;margin-top:4px;">${overdueCount}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Past due check-up target</div>
          </div>
          <div class="metric-card" style="background:#ffffff;border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:14px;cursor:pointer;" onclick="State.prenatal.schedulerFilter='due';State.prenatal.schedulerPage=1;Pages._prenatalScheduler(document.getElementById('main-content'),Auth.getSession(),'${routeKey}')" title="Filter by checkups due in next 14 days">
            <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Due in Next 14 Days</div>
            <div style="font-size:1.6rem;font-weight:800;color:#d97706;margin-top:4px;">${dueCount}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Target for upcoming visits</div>
          </div>
          <div class="metric-card" style="background:#ffffff;border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:14px;cursor:pointer;" onclick="State.prenatal.schedulerFilter='high-risk';State.prenatal.schedulerPage=1;Pages._prenatalScheduler(document.getElementById('main-content'),Auth.getSession(),'${routeKey}')" title="Filter by high risk mothers">
            <div style="font-size:0.75rem;color:#e11d48;font-weight:600;text-transform:uppercase;">High-Risk Pregnancies</div>
            <div style="font-size:1.6rem;font-weight:800;color:#e11d48;margin-top:4px;">${highRiskCount}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Close clinical surveillance</div>
          </div>
        </div>

        <!-- Filter Controls & Toolbar -->
        <div class="prenatal-filter-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 18px;background:#ffffff;border-radius:14px;border:1px solid #e2e8f0;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;flex:1;min-width:280px;">
            <div class="prenatal-search-input-wrap" style="min-width:240px;flex:1;max-width:320px;">
              <span class="search-icon"><i class="ph-bold ph-magnifying-glass"></i></span>
              <input type="text" class="prenatal-search-input" placeholder="Search patient name, FSN, address, or directives…" value="${esc(State.prenatal.schedulerSearch || '')}"
                oninput="State.prenatal.schedulerSearch=this.value; clearTimeout(window._preSchTmr); window._preSchTmr=setTimeout(()=>Pages._prenatalScheduler(document.getElementById('main-content'),Auth.getSession(),'${routeKey}'), 300);">
            </div>

            <select class="prenatal-filter-select" onchange="State.prenatal.schedulerFilter=this.value;State.prenatal.schedulerPage=1;Pages._prenatalScheduler(document.getElementById('main-content'),Auth.getSession(),'${routeKey}')">
              <option value="all" ${filterStatus === 'all' ? 'selected' : ''}>All Statuses</option>
              <option value="scheduled" ${filterStatus === 'scheduled' ? 'selected' : ''}>📅 Booked (${scheduledCount})</option>
              <option value="overdue" ${filterStatus === 'overdue' ? 'selected' : ''}>⚠️ Overdue Only (${overdueCount})</option>
              <option value="due" ${filterStatus === 'due' ? 'selected' : ''}>⚡ Due Soon (14d) (${dueCount})</option>
              <option value="high-risk" ${filterStatus === 'high-risk' ? 'selected' : ''}>🚨 High-Risk Cases (${highRiskCount})</option>
            </select>

            <select class="prenatal-filter-select" onchange="State.prenatal.schedulerTrimester=this.value;State.prenatal.schedulerPage=1;Pages._prenatalScheduler(document.getElementById('main-content'),Auth.getSession(),'${routeKey}')">
              <option value="all" ${filterTrimester === 'all' ? 'selected' : ''}>All Trimesters</option>
              <option value="1st" ${filterTrimester === '1st' ? 'selected' : ''}>1st Trimester (&lt;14 wks)</option>
              <option value="2nd" ${filterTrimester === '2nd' ? 'selected' : ''}>2nd Trimester (14–27 wks)</option>
              <option value="3rd" ${filterTrimester === '3rd' ? 'selected' : ''}>3rd Trimester (28+ wks)</option>
            </select>

            <select class="prenatal-filter-select" onchange="State.prenatal.schedulerPeriod=this.value;State.prenatal.schedulerPage=1;Pages._prenatalScheduler(document.getElementById('main-content'),Auth.getSession(),'${routeKey}')">
              <option value="all" ${filterPeriod === 'all' ? 'selected' : ''}>All Periods</option>
              <option value="today" ${filterPeriod === 'today' ? 'selected' : ''}>Due / Scheduled Today</option>
              <option value="this-week" ${filterPeriod === 'this-week' ? 'selected' : ''}>This Week (7 Days)</option>
              <option value="next-30" ${filterPeriod === 'next-30' ? 'selected' : ''}>Next 30 Days</option>
              <option value="overdue" ${filterPeriod === 'overdue' ? 'selected' : ''}>Overdue Follow-ups</option>
            </select>

            ${(searchTerm || filterStatus !== 'all' || filterTrimester !== 'all' || filterPeriod !== 'all') ? `
              <button type="button" class="btn-prenatal-action" onclick="State.prenatal.schedulerSearch='';State.prenatal.schedulerFilter='all';State.prenatal.schedulerTrimester='all';State.prenatal.schedulerPeriod='all';State.prenatal.schedulerPage=1;Pages._prenatalScheduler(document.getElementById('main-content'),Auth.getSession(),'${routeKey}')" title="Reset Filters">
                <i class="ph-bold ph-arrow-counter-clockwise"></i> Reset
              </button>
            ` : ''}
          </div>

          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn-prenatal-primary" onclick="Pages.showSchedulePrenatalVisitModal(null, '${routeKey}')">
              <i class="ph-bold ph-calendar-plus"></i> + Schedule Check-up
            </button>
          </div>
        </div>

        <div class="prenatal-table-card">
          <div style="overflow-x:auto;width:100%;">
            <table class="prenatal-table">
              <thead>
                <tr>
                  <th><i class="ph-bold ph-user"></i> Mother Name &amp; Age</th>
                  <th><i class="ph-bold ph-hourglass-medium"></i> AOG &amp; Trimester</th>
                  <th><i class="ph-bold ph-identification-card"></i> Family Serial / Purok</th>
                  <th><i class="ph-bold ph-target"></i> Target DOH Milestone</th>
                  <th><i class="ph-bold ph-calendar"></i> Last Recorded Checkup</th>
                  <th><i class="ph-bold ph-calendar-check"></i> Scheduled / Target Date</th>
                  <th><i class="ph-bold ph-tag"></i> Schedule Status</th>
                  <th><i class="ph-bold ph-chat-text"></i> Directives / Notes</th>
                  <th style="text-align:right;"><i class="ph-bold ph-dots-three-outline-vertical"></i> Actions</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
          <div class="table-footer" style="padding:14px 20px;border-top:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <span class="table-info" style="font-weight:600;color:#475569;">Showing ${paginated.length} of ${filtered.length} maternal schedule records (Total: ${scheduleRows.length})</span>
            ${UI.paginationHtml(curPage, totalPages, '_PreSchPg')}
          </div>
        </div>
      </div>
    `;

    window._PreSchPg = p => {
      State.prenatal.schedulerPage = p;
      Pages._prenatalScheduler(el, session, routeKey);
    };

    if (window.lucide) lucide.createIcons();
  },

  _prenatalConfig(el, session, routeKey) {
    const tabHeader = this._prenatalTabHeaderHtml('config', routeKey);
    const cfg = this.getPrenatalScheduleConfig();
    const daysList = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    const sampleLmp = State.prenatal.verifierLmp || new Date(Date.now() - 56 * 86400000).toISOString().split('T')[0];
    const lmpDate = new Date(sampleLmp);

    // Calculate milestone schedule for sample LMP
    const v1Start = new Date(lmpDate.getTime() + 8 * 7 * 86400000);
    const v1End = new Date(lmpDate.getTime() + 12 * 7 * 86400000);
    const v2Start = new Date(lmpDate.getTime() + 20 * 7 * 86400000);
    const v2End = new Date(lmpDate.getTime() + 24 * 7 * 86400000);
    const v3Start = new Date(lmpDate.getTime() + 28 * 7 * 86400000);
    const v3End = new Date(lmpDate.getTime() + 32 * 7 * 86400000);
    const v4Start = new Date(lmpDate.getTime() + 36 * 7 * 86400000);
    const v4End = new Date(lmpDate.getTime() + 38 * 7 * 86400000);
    const edcDate = new Date(lmpDate.getTime() + 280 * 86400000);

    el.innerHTML = `
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge"><i class="ph-bold ph-sliders-horizontal"></i> Clinical Schedule Rules &amp; Protocols</div>
          <h1 class="prenatal-title">Schedule Configuration</h1>
          <p class="prenatal-subtitle">Configure trimester check-up intervals, health center consultation days, overdue thresholds, and verify Philippine DOH maternal care protocol rules.</p>
        </div>
        <div class="prenatal-header-actions">
          <button class="btn-prenatal-action" onclick="Pages.showSchedulePrenatalVisitModal(null, '${routeKey}')" title="Schedule Maternal Checkup Visit">
            <i class="ph-bold ph-calendar-plus"></i> Schedule Checkup
          </button>
          <button class="btn-prenatal-primary" onclick="document.getElementById('prenatal-config-form').requestSubmit()" title="Save Prenatal Settings">
            <i class="ph-bold ph-floppy-disk"></i> Save Settings
          </button>
        </div>
      </div>
      <div class="page-content">
        ${tabHeader}

        <!-- Card 1: Health Center Prenatal Consultation Settings -->
        <div class="config-card">
          <div class="config-card-header">
            <div class="config-header-left">
              <div class="config-icon-box">
                <i class="ph-bold ph-sliders-horizontal"></i>
              </div>
              <div class="config-title-group">
                <h3>Barangay Health Center Prenatal Consultation Settings</h3>
                <p>Clinical parameters for visit intervals, consultation clinic days, and overdue follow-up alerts according to DOH standards.</p>
              </div>
            </div>
            <div>
              <span class="badge badge-scheduled" style="font-weight:700;"><i class="ph-bold ph-shield-check"></i> ${esc(cfg.protocolVersion || 'Philippine DOH CPG / AO 2008-0029')}</span>
            </div>
          </div>

          <form id="prenatal-config-form" onsubmit="Pages.savePrenatalScheduleConfig(event, '${routeKey}')" novalidate>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:20px;margin-bottom:22px;">
              <!-- Consultation Days -->
              <div style="grid-column: 1 / -1;">
                <label style="font-weight:700;font-size:0.86rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                  <i class="ph-bold ph-calendar" style="color:#0e382c;"></i> Health Center Prenatal Consultation Days *
                </label>
                <div class="clinic-day-grid" style="margin-top:8px;">
                  ${daysList.map(d => {
                    const isChecked = (cfg.clinicDays || ['Tuesday', 'Thursday']).includes(d);
                    return `
                      <label class="clinic-day-chip ${isChecked ? 'active' : ''}">
                        <input type="checkbox" id="psc-day-${d}" ${isChecked ? 'checked' : ''} style="display:none;" onchange="this.parentElement.classList.toggle('active', this.checked); const i = this.parentElement.querySelector('i'); if (i) i.className = this.checked ? 'ph-bold ph-check-circle' : 'ph-bold ph-circle';">
                        <i class="ph-bold ph-${isChecked ? 'check-circle' : 'circle'}"></i>
                        <span>${d}</span>
                      </label>
                    `;
                  }).join('')}
                </div>
                <small style="display:block;margin-top:6px;font-size:0.78rem;color:#64748b;">Scheduled days when Midwife conducts routine maternal checkups.</small>
              </div>

              <!-- 1st Trimester Interval -->
              <div>
                <label style="font-weight:700;font-size:0.86rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                  <i class="ph-bold ph-clock" style="color:#0e382c;"></i> 1st Trimester (&lt;14 wks) Interval *
                </label>
                <div class="config-input-group" style="margin-top:8px;">
                  <input type="number" class="config-input-number" id="psc-tri1" value="${cfg.tri1IntervalWeeks || 4}" min="1" max="12" required>
                  <span class="config-input-unit">weeks</span>
                </div>
                <small style="display:block;margin-top:6px;font-size:0.78rem;color:#64748b;">Target visit cadence during first trimester (DOH: at least 1 visit).</small>
              </div>

              <!-- 2nd Trimester Interval -->
              <div>
                <label style="font-weight:700;font-size:0.86rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                  <i class="ph-bold ph-clock" style="color:#0e382c;"></i> 2nd Trimester (14–27 wks) Interval *
                </label>
                <div class="config-input-group" style="margin-top:8px;">
                  <input type="number" class="config-input-number" id="psc-tri2" value="${cfg.tri2IntervalWeeks || 4}" min="1" max="12" required>
                  <span class="config-input-unit">weeks</span>
                </div>
                <small style="display:block;margin-top:6px;font-size:0.78rem;color:#64748b;">Target visit cadence during second trimester (DOH: at least 1 visit).</small>
              </div>

              <!-- 3rd Trimester Interval -->
              <div>
                <label style="font-weight:700;font-size:0.86rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                  <i class="ph-bold ph-clock" style="color:#0e382c;"></i> 3rd Trimester (28–36 wks) Interval *
                </label>
                <div class="config-input-group" style="margin-top:8px;">
                  <input type="number" class="config-input-number" id="psc-tri3" value="${cfg.tri3IntervalWeeks || 2}" min="1" max="8" required>
                  <span class="config-input-unit">weeks</span>
                </div>
                <small style="display:block;margin-top:6px;font-size:0.78rem;color:#64748b;">Bi-weekly cadence recommended during third trimester growth monitoring.</small>
              </div>

              <!-- Late 3rd Trimester / Term -->
              <div>
                <label style="font-weight:700;font-size:0.86rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                  <i class="ph-bold ph-hourglass-high" style="color:#0e382c;"></i> Late Term (&gt;36 wks) Interval *
                </label>
                <div class="config-input-group" style="margin-top:8px;">
                  <input type="number" class="config-input-number" id="psc-term" value="${cfg.termIntervalWeeks || 1}" min="1" max="4" required>
                  <span class="config-input-unit">weeks</span>
                </div>
                <small style="display:block;margin-top:6px;font-size:0.78rem;color:#64748b;">Weekly checkup cadence for delivery readiness and birth planning.</small>
              </div>

              <!-- High-Risk Surveillance -->
              <div>
                <label style="font-weight:700;font-size:0.86rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                  <i class="ph-bold ph-warning-circle" style="color:#b91c1c;"></i> High-Risk Surveillance Interval *
                </label>
                <div class="config-input-group" style="margin-top:8px;">
                  <input type="number" class="config-input-number" id="psc-hr" value="${cfg.highRiskIntervalWeeks || 1}" min="1" max="4" required>
                  <span class="config-input-unit">weeks</span>
                </div>
                <small style="display:block;margin-top:6px;font-size:0.78rem;color:#64748b;">Maximum interval for flagged high-risk maternal cases.</small>
              </div>

              <!-- Overdue Inactivity Threshold -->
              <div>
                <label style="font-weight:700;font-size:0.86rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                  <i class="ph-bold ph-bell" style="color:#0e382c;"></i> Overdue Inactivity Threshold *
                </label>
                <div class="config-input-group" style="margin-top:8px;">
                  <input type="number" class="config-input-number" id="psc-overdue" value="${cfg.overdueThresholdDays || 28}" min="7" max="60" required>
                  <span class="config-input-unit">days</span>
                </div>
                <small style="display:block;margin-top:6px;font-size:0.78rem;color:#64748b;">Days without checkup before system automatically triggers Overdue alert.</small>
              </div>
            </div>

            ${window._prenatalCfgJustSaved ? `
              <div style="background:#f0fdf4;border:1px solid #bbf7d0;color:#15803d;padding:10px 14px;border-radius:10px;font-size:0.83rem;font-weight:600;margin-bottom:14px;display:flex;align-items:center;gap:8px;">
                <i class="ph-bold ph-check-circle" style="font-size:1.1rem;"></i>
                <span>Prenatal schedule configuration saved at ${esc(window._prenatalCfgJustSaved)}.</span>
              </div>
            ` : ''}

            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;padding-top:16px;border-top:1px solid #f1f5f9;">
              <label style="display:inline-flex;align-items:center;gap:8px;font-size:0.86rem;cursor:pointer;font-weight:600;color:#1e293b;">
                <input type="checkbox" id="psc-auto" ${cfg.autoScheduleNext ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0e382c;cursor:pointer;">
                <span>Automatically calculate and suggest next visit date when logging a prenatal checkup</span>
              </label>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" class="btn-prenatal-action" onclick="Pages.resetPrenatalScheduleConfig('${routeKey}')">
                  <i class="ph-bold ph-arrow-counter-clockwise"></i> Reset to DOH Protocol
                </button>
                <button type="submit" class="btn-prenatal-primary">
                  <i class="ph-bold ph-floppy-disk"></i> Save Prenatal Configuration
                </button>
              </div>
            </div>
          </form>
        </div>

        <!-- Card 2: Interactive Prenatal Milestone & Schedule Calculator -->
        <div class="config-card">
          <div class="config-card-header">
            <div class="config-header-left">
              <div class="config-icon-box" style="background:#eff6ff;color:#1d4ed8;">
                <i class="ph-bold ph-calculator"></i>
              </div>
              <div class="config-title-group">
                <div style="display:flex;align-items:center;gap:8px;">
                  <h3>Interactive Prenatal Milestone &amp; Due Date Calculator</h3>
                  <span class="badge badge-scheduled" style="font-size:0.72rem;"><i class="ph-bold ph-check-circle"></i> DOH PROTOCOL VERIFIED</span>
                </div>
                <p>Philippine DOH Maternal Practice Guidelines: <code>EDC = LMP + 280 days (Naegele's rule)</code> &middot; Minimum 4 visits</p>
              </div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <button type="button" class="btn-prenatal-action" onclick="Pages.showSchedulePrenatalVisitModal(null, '${routeKey}')">
                <i class="ph-bold ph-calendar-plus"></i> Open Scheduler Modal
              </button>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;background:#f8fafc;padding:14px 18px;border-radius:12px;border:1px solid #e2e8f0;margin-bottom:18px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <label style="font-weight:700;font-size:0.85rem;color:#0f172a;margin:0;white-space:nowrap;">
                <i class="ph-bold ph-heartbeat" style="color:#0e382c;"></i> Sample Mother's LMP:
              </label>
              <input type="date" class="prenatal-filter-select" style="height:36px;padding:0 12px;" value="${sampleLmp}"
                onchange="Pages.updatePrenatalVerifierLmp(this.value,'${routeKey}')">
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <span style="font-size:0.78rem;color:#64748b;font-weight:600;margin-right:2px;">Quick Presets:</span>
              <button type="button" class="calc-preset-chip" onclick="Pages.updatePrenatalVerifierLmp('${new Date(Date.now() - 28 * 86400000).toISOString().split('T')[0]}','${routeKey}')">4 Weeks Ago</button>
              <button type="button" class="calc-preset-chip" onclick="Pages.updatePrenatalVerifierLmp('${new Date(Date.now() - 56 * 86400000).toISOString().split('T')[0]}','${routeKey}')">8 Weeks Ago</button>
              <button type="button" class="calc-preset-chip" onclick="Pages.updatePrenatalVerifierLmp('${new Date(Date.now() - 140 * 86400000).toISOString().split('T')[0]}','${routeKey}')">20 Weeks Ago</button>
              <button type="button" class="calc-preset-chip" onclick="Pages.updatePrenatalVerifierLmp('${new Date(Date.now() - 224 * 86400000).toISOString().split('T')[0]}','${routeKey}')">32 Weeks Ago</button>
            </div>
          </div>

          <!-- Card 3: Calculated Prenatal Schedule Matrix Table -->
          <div class="prenatal-table-card">
            <div style="padding:16px 20px;border-bottom:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
              <div>
                <strong style="font-size:0.95rem;color:#0f172a;font-weight:700;">Calculated Prenatal Schedule Matrix</strong>
                <div style="font-size:0.80rem;color:#64748b;margin-top:2px;">Target visit milestones calculated for LMP: <strong style="color:#0f172a;">${fmtMDY(sampleLmp)}</strong> (${sampleLmp})</div>
              </div>
              <span class="badge badge-administered" style="font-weight:700;"><i class="ph-bold ph-check-circle"></i> Active Protocol Engine</span>
            </div>

            <div style="overflow-x:auto;width:100%;">
              <table class="prenatal-table">
                <thead>
                  <tr>
                    <th><i class="ph-bold ph-calendar-check"></i> Clinical Visit</th>
                    <th><i class="ph-bold ph-clock"></i> Gestation Period</th>
                    <th><i class="ph-bold ph-calendar"></i> Target Date Window</th>
                    <th><i class="ph-bold ph-first-aid"></i> DOH Clinical Objectives &amp; Supplementation</th>
                    <th style="text-align:right;"><i class="ph-bold ph-tag"></i> Cadence</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <div style="font-weight:700;font-size:0.90rem;color:#0f172a;">Visit 1 (Baseline)</div>
                      <span style="font-size:0.75rem;color:#64748b;">Registration &amp; Profiling</span>
                    </td>
                    <td>
                      <code style="font-size:0.82rem;background:#f1f5f9;color:#0f172a;padding:3px 8px;border-radius:6px;border:1px solid #e2e8f0;font-weight:700;">&lt; 14 Weeks</code>
                      <div style="font-size:0.75rem;color:#64748b;margin-top:2px;">1st Trimester</div>
                    </td>
                    <td>
                      <strong style="color:#0e382c;font-size:0.88rem;">${fmtMDY(v1Start.toISOString())} – ${fmtMDY(v1End.toISOString())}</strong>
                    </td>
                    <td style="font-size:0.82rem;color:#334155;line-height:1.45;">
                      Initial maternal risk assessment, BMI, CBC, Blood typing, Syphilis/HepB/HIV screening, Iron+Folic Acid, Td1
                    </td>
                    <td style="text-align:right;">
                      <span class="badge badge-scheduled" style="font-weight:700;">1st Tri Target</span>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <div style="font-weight:700;font-size:0.90rem;color:#0f172a;">Visit 2 (Growth &amp; Anatomy)</div>
                      <span style="font-size:0.75rem;color:#64748b;">Mid-gestation check</span>
                    </td>
                    <td>
                      <code style="font-size:0.82rem;background:#f1f5f9;color:#0f172a;padding:3px 8px;border-radius:6px;border:1px solid #e2e8f0;font-weight:700;">14 – 27 Weeks</code>
                      <div style="font-size:0.75rem;color:#64748b;margin-top:2px;">2nd Trimester</div>
                    </td>
                    <td>
                      <strong style="color:#0e382c;font-size:0.88rem;">${fmtMDY(v2Start.toISOString())} – ${fmtMDY(v2End.toISOString())}</strong>
                    </td>
                    <td style="font-size:0.82rem;color:#334155;line-height:1.45;">
                      Fundal height, Fetal heart tone, Calcium carbonate, Deworming tablet (if &gt;20 wks), Gestational diabetes screen, Td2
                    </td>
                    <td style="text-align:right;">
                      <span class="badge badge-due" style="font-weight:700;">2nd Tri Target</span>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <div style="font-weight:700;font-size:0.90rem;color:#0f172a;">Visit 3 (Late Monitoring)</div>
                      <span style="font-size:0.75rem;color:#64748b;">Growth surveillance</span>
                    </td>
                    <td>
                      <code style="font-size:0.82rem;background:#f1f5f9;color:#0f172a;padding:3px 8px;border-radius:6px;border:1px solid #e2e8f0;font-weight:700;">28 – 36 Weeks</code>
                      <div style="font-size:0.75rem;color:#64748b;margin-top:2px;">3rd Trimester</div>
                    </td>
                    <td>
                      <strong style="color:#0e382c;font-size:0.88rem;">${fmtMDY(v3Start.toISOString())} – ${fmtMDY(v3End.toISOString())}</strong>
                    </td>
                    <td style="font-size:0.82rem;color:#334155;line-height:1.45;">
                      Fetal growth check, maternal BP monitoring, pre-eclampsia screening, continuation of Calcium + Iron, birth plan
                    </td>
                    <td style="text-align:right;">
                      <span class="badge badge-scheduled" style="font-weight:700;">Bi-weekly Cadence</span>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <div style="font-weight:700;font-size:0.90rem;color:#0f172a;">Visit 4+ (Delivery Readiness)</div>
                      <span style="font-size:0.75rem;color:#64748b;">Final preparation</span>
                    </td>
                    <td>
                      <code style="font-size:0.82rem;background:#f1f5f9;color:#0f172a;padding:3px 8px;border-radius:6px;border:1px solid #e2e8f0;font-weight:700;">&gt; 36 Weeks</code>
                      <div style="font-size:0.75rem;color:#64748b;margin-top:2px;">Pre-delivery</div>
                    </td>
                    <td>
                      <strong style="color:#0e382c;font-size:0.88rem;">${fmtMDY(v4Start.toISOString())} – ${fmtMDY(v4End.toISOString())}</strong>
                    </td>
                    <td style="font-size:0.82rem;color:#334155;line-height:1.45;">
                      Fetal presentation/lie, delivery emergency preparedness, PhilHealth/BHW coordination, referral hospital designation
                    </td>
                    <td style="text-align:right;">
                      <span class="badge badge-overdue" style="font-weight:700;">Weekly Cadence</span>
                    </td>
                  </tr>
                  <tr style="background:#f8fafc;font-weight:700;">
                    <td>
                      <div style="color:#0e382c;font-size:0.95rem;font-weight:800;display:flex;align-items:center;gap:6px;">
                        <i class="ph-bold ph-target"></i> Target EDC / Delivery
                      </div>
                    </td>
                    <td>
                      <code style="font-size:0.85rem;background:#dcfce7;color:#14532d;padding:3px 8px;border-radius:6px;border:1px solid #bbf7d0;font-weight:800;">40 Weeks (Full Term)</code>
                    </td>
                    <td colspan="3">
                      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                        <strong style="color:#0e382c;font-size:1.05rem;font-weight:800;">${fmtMDY(edcDate.toISOString())}</strong>
                        <span style="font-size:0.80rem;color:#64748b;font-weight:500;">Naegele's Rule (LMP + 280 days / 40 completed weeks)</span>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  updatePrenatalVerifierLmp(val, routeKey) {
    State.prenatal.verifierLmp = val;
    const el = document.getElementById('main-content');
    const session = Auth.getSession();
    this._prenatalConfig(el, session, routeKey);
  },

  async _prenatalArchives(el, session, routeKey) {
    const tabHeader = this._prenatalTabHeaderHtml('archives', routeKey);
    el.innerHTML = `
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge"><i class="ph-bold ph-archive"></i> Historical Maternal Registries</div>
          <h1 class="prenatal-title">Archived Maternal Records</h1>
          <p class="prenatal-subtitle">Review archived prenatal cases, inspect past clinical histories, restore records to active care, or delete permanently.</p>
        </div>
        <div class="prenatal-header-actions">
          <button class="btn-prenatal-action" onclick="Pages._prenatalArchives(document.getElementById('main-content'), Auth.getSession(), '${routeKey}')" title="Reload Archives">
            <i class="ph-bold ph-arrows-clockwise"></i> Refresh Archives
          </button>
        </div>
      </div>
      <div class="page-content">
        ${tabHeader}

        <div class="prenatal-filter-card" style="margin-bottom:18px;">
          <div class="prenatal-search-input-wrap" style="min-width:280px;flex:1;max-width:480px;">
            <span class="search-icon"><i class="ph-bold ph-magnifying-glass"></i></span>
            <input type="text" class="prenatal-search-input" id="prenatal-archive-search" placeholder="Search archived patient name, serial no, purok, or address…"
              value="${esc(State.prenatal.archiveSearch || '')}"
              oninput="State.prenatal.archiveSearch=this.value; Pages._renderPrenatalArchivesTable('${routeKey}')">
          </div>
          <div class="prenatal-filter-actions">
            <span style="font-size:0.84rem;color:#64748b;font-weight:600;" id="prenatal-archive-count">Loading records...</span>
            <button class="btn-prenatal-action" onclick="Pages._prenatalArchives(document.getElementById('main-content'), Auth.getSession(), '${routeKey}')" title="Refresh Archives">
              <i class="ph-bold ph-arrows-clockwise"></i> Refresh
            </button>
          </div>
        </div>
        <div id="prenatal-archives-table-container">
          <div style="text-align:center;padding:50px;color:var(--text-secondary);">
            <i data-lucide="loader"></i> Loading archived maternal records…
          </div>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons();

    try {
      const data = await API.get('/prenatal?limit=1000&archived=true');
      State.cache.archivedPrenatal = (data.records || []).map(r => ({ ...r, id: String(r._id) }));
      this._renderPrenatalArchivesTable(routeKey);
    } catch (err) {
      const container = document.getElementById('prenatal-archives-table-container');
      if (container) {
        container.innerHTML = `<div class="alert alert-danger" style="margin:20px;">Failed to load archived maternal records: ${esc(err.message)}</div>`;
      }
    }
  },

  _renderPrenatalArchivesTable(routeKey) {
    const container = document.getElementById('prenatal-archives-table-container');
    const countEl = document.getElementById('prenatal-archive-count');
    if (!container) return;

    const all = State.cache.archivedPrenatal || [];
    const query = (State.prenatal.archiveSearch || '').trim().toLowerCase();
    const filtered = all.filter(p => {
      if (!query) return true;
      const name = (p.name || `${p.firstName || ''} ${p.lastName || ''}`).toLowerCase();
      const fsn = (p.familySerialNo || '').toLowerCase();
      const addr = (p.address || '').toLowerCase();
      const purok = (p.purok || '').toLowerCase();
      const philhealth = (p.philhealthNo || '').toLowerCase();
      return name.includes(query) || fsn.includes(query) || addr.includes(query) || purok.includes(query) || philhealth.includes(query);
    });

    if (countEl) {
      countEl.innerHTML = `Showing <strong>${filtered.length}</strong> of ${all.length} archived records`;
    }

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding:48px 20px;text-align:center;">
          <div class="empty-state-icon" style="font-size:2.5rem;margin-bottom:8px;">📦</div>
          <h3 style="font-size:1.1rem;margin-bottom:4px;color:var(--text-primary);">${all.length === 0 ? 'No Archived Maternal Records' : 'No Matching Archived Patients'}</h3>
          <p class="text-muted" style="font-size:0.85rem;max-width:420px;margin:0 auto;">
            ${all.length === 0 ? 'Patients archived from the Maternal Patients List will appear here.' : 'Try adjusting your search criteria.'}
          </p>
        </div>
      `;
      if (window.lucide) lucide.createIcons();
      return;
    }

    const session = Auth.getSession();
    const canRestore = window.Permissions ? Permissions.has('canWriteMedical', session) : (session && (session.role === 'Admin' || session.role === 'Midwife'));
    const canDelete = window.Permissions ? Permissions.has('canDeleteMedical', session) : false;

    container.innerHTML = `
      <div class="prenatal-table-card">
        <div style="overflow-x:auto;width:100%;">
          <table class="prenatal-table">
          <thead>
            <tr>
              <th><i class="ph-bold ph-user"></i> Patient Name</th>
              <th><i class="ph-bold ph-baby"></i> Obstetric Summary</th>
              <th><i class="ph-bold ph-map-pin"></i> Purok / Address</th>
              <th><i class="ph-bold ph-clock"></i> Archived On</th>
              <th><i class="ph-bold ph-tag"></i> Status / Outcome</th>
              <th style="text-align:right;"><i class="ph-bold ph-dots-three-outline-vertical"></i> Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map(p => {
              const displayName = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Unnamed';
              const fsn = p.familySerialNo || '—';
              const ageStr = p.age ? `${p.age} yrs` : '—';
              const obstStr = `G${p.gravida || 0} P${p.para || 0}`;
              const eddStr = p.edc || p.edd ? fmtMDY(p.edc || p.edd) : '—';
              const archivedDate = p.updatedAt ? fmtDate(p.updatedAt) : '—';
              const statusBadge = p.status === 'Delivered' 
                ? `<span class="badge badge-success">Delivered</span>` 
                : `<span class="badge badge-archived">Archived</span>`;

              return `
                <tr>
                  <td>
                    <div style="font-weight:600;color:var(--text-primary);">${esc(displayName)}</div>
                    <div class="text-muted" style="font-size:0.75rem;">FSN: ${esc(fsn)} &middot; ${ageStr}</div>
                  </td>
                  <td>
                    <div><strong>${obstStr}</strong></div>
                    <div class="text-muted" style="font-size:0.75rem;">EDD: ${eddStr}</div>
                  </td>
                  <td>
                    <div>${esc(p.purok || '—')}</div>
                    <div class="text-muted" style="font-size:0.75rem;">${esc(p.address || '')}</div>
                  </td>
                  <td>
                    <div style="font-size:0.85rem;">${archivedDate}</div>
                  </td>
                  <td>
                    ${statusBadge}
                  </td>
                  <td style="text-align:right;">
                    <div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;">
                      <button type="button" class="btn-prenatal-view" onclick="Pages.showPrenatalDetail('${p.id}','${routeKey}')" title="View Full Record">
                        <i class="ph-bold ph-eye"></i> View
                      </button>
                      ${canRestore ? `
                        <button type="button" class="btn-prenatal-action" onclick="Pages.restorePrenatal('${p.id}','${routeKey}')" title="Restore back to active maternal care list" style="color:#059669;border-color:#a7f3d0;">
                          <i class="ph-bold ph-arrow-counter-clockwise"></i> Restore
                        </button>
                      ` : ''}
                      ${canDelete ? `
                        <button type="button" class="btn-prenatal-action" onclick="Pages.deletePrenatal('${p.id}','${routeKey}')" title="Delete record permanently" style="color:#dc2626;border-color:#fecaca;">
                          <i class="ph-bold ph-trash"></i> Delete
                        </button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
          </table>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
  },

  restorePrenatal(patientId, routeKey) {
    const all = State.cache.archivedPrenatal || [];
    const p = all.find(x => x.id === patientId || String(x._id) === patientId);
    const pName = p ? (p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim()) : 'this patient';

    UI.confirm(
      'Restore Maternal Patient',
      `Restore "${pName}" back to the active maternal care list?`,
      async () => {
        try {
          await API.put('/prenatal/' + patientId, { archived: false, status: 'Active' });
          UI.toast(`Patient "${pName}" restored successfully to active maternal care.`, 'success');
          // Reload archives list
          const el = document.getElementById('main-content');
          Pages._prenatalArchives(el, Auth.getSession(), routeKey);
        } catch (err) {
          UI.toast('Failed to restore patient: ' + err.message, 'error');
        }
      }
    );
  },

  deletePrenatal(patientId, routeKey) {
    const all = State.cache.archivedPrenatal || [];
    const p = all.find(x => x.id === patientId || String(x._id) === patientId);
    const pName = p ? (p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim()) : 'this record';

    UI.confirm(
      'Delete Maternal Record Permanently',
      `Permanently delete "${pName}"? This will permanently remove all maternal clinical histories and visits. This action CANNOT be undone.`,
      async () => {
        try {
          await API.delete('/prenatal/' + patientId);
          UI.toast(`Record for "${pName}" permanently deleted.`, 'success');
          const el = document.getElementById('main-content');
          Pages._prenatalArchives(el, Auth.getSession(), routeKey);
        } catch (err) {
          UI.toast('Failed to delete record: ' + err.message, 'error');
        }
      },
      'danger'
    );
  },

  async _prenatalList(el, session, routeKey, page) {
    State.prenatal.page = page;
    const params = new URLSearchParams({ page, limit: 20 });
    if (State.prenatal.search) params.set('search', State.prenatal.search);
    if (State.prenatal.filter !== 'all') params.set('status', State.prenatal.filter);

    const tbody = el.querySelector('#prenatal-tbody');
    const footer = el.querySelector('#prenatal-footer');
    const isRefresh = !!(tbody && footer);

    if (!isRefresh) {
      el.innerHTML = `
        <div class="prenatal-header-wrap">
          <div class="prenatal-header-left">
            <div class="prenatal-hero-badge"><i class="ph-bold ph-heartbeat"></i> Maternal Healthcare Services</div>
            <h1 class="prenatal-title">Prenatal Care</h1>
            <p class="prenatal-subtitle">Register and track prenatal patients, log check-up visits, and record deliveries.</p>
          </div>
          <div class="prenatal-header-actions">
            <button class="btn-prenatal-action" onclick="Pages.showSchedulePrenatalVisitModal(null, '${routeKey}')" title="Schedule Upcoming Consultation">
              <i class="ph-bold ph-calendar-plus"></i> Schedule Check-up
            </button>
            <button class="btn-prenatal-action" onclick="Pages.showMaternalReportModal('${routeKey}')" title="Generate Maternal Health Report">
              <i class="ph-bold ph-file-pdf"></i> Generate Report
            </button>
            <button class="btn-prenatal-primary" onclick="Pages.showAddPrenatalModal('${routeKey}')" title="Register New Expecting Mother">
              <i class="ph-bold ph-user-plus"></i> Register Patient
            </button>
          </div>
        </div>
        <div class="page-content">
          ${this._prenatalTabHeaderHtml('patients', routeKey)}
          <div style="text-align:center;padding:50px 20px;color:var(--text-secondary);">
            <i class="ph-bold ph-spinner spin" style="font-size:2rem;display:block;margin-bottom:10px;color:var(--med-forest);"></i>
            Loading maternal care registry…
          </div>
        </div>
      `;
      if (window.lucide) lucide.createIcons();
    }

    State.prenatal._seq = (State.prenatal._seq || 0) + 1;
    const currentSeq = State.prenatal._seq;

    let items = [], total = 0, pg = page, totalPages = 1;
    try {
      const data = await API.get('/prenatal?' + params);
      if (currentSeq !== State.prenatal._seq) return;
      items = (data.records || []).map(r => ({ ...r, id: String(r._id) }));
      if (State.prenatal.filter === 'Active') {
        items = items.filter(r => r.status === 'Active' && !!r.lmp);
      } else if (State.prenatal.filter === 'Pending') {
        items = items.filter(r => r.status !== 'Delivered' && !r.lmp);
      }
      total = data.total || 0;
      pg = data.page || page;
      totalPages = data.pages || 1;
      State.cache.prenatal = items;
    } catch (err) {
      if (currentSeq !== State.prenatal._seq) return;
      el.innerHTML = `<div class="page-header"><h1>Prenatal Care</h1></div><div class="page-content"><div class="alert alert-danger">⚠️ Failed to load records: ${esc(err.message)}</div></div>`;
      return;
    }

    State.prenatal.selected = State.prenatal.selected || new Set();
    const rowsHtml = items.length ? items.map(p => {
      const hasMaternalInfo = !!p.lmp;
      const overdue = isPrenatalOverdue(p);
      const isSelected = State.prenatal.selected.has(p.id);
      const lastV = p.visits && p.visits.length ? [...p.visits].sort((a, b) => new Date(b.date) - new Date(a.date))[0] : null;
      let statusBadge = overdue
        ? `<span class="badge badge-overdue"><i class="ph-bold ph-clock"></i> Overdue</span>`
        : p.status === 'Active'
          ? `<span class="badge badge-active"><i class="ph-bold ph-check"></i> Active</span>`
          : p.status === 'Delivered'
            ? `<span class="badge badge-delivered"><i class="ph-bold ph-baby"></i> Delivered</span>`
            : `<span class="badge badge-high-risk"><i class="ph-bold ph-warning"></i> ${esc(p.status || 'High-Risk')}</span>`;
      if (!hasMaternalInfo && p.status !== 'Delivered') {
        statusBadge = `<span class="badge badge-warning" title="Client information registered; maternal record pending"><i class="ph-bold ph-hourglass-medium"></i> Pending Info</span>`;
      }
      const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? (p.middleInitial.trim().length === 1 ? ' ' + p.middleInitial.trim() + '.' : ' ' + p.middleInitial.trim()) : ''} ${p.lastName || ''}`.trim() || 'Unnamed';
      return `<tr class="${overdue ? 'row-overdue' : p.highRisk ? 'row-highrisk' : ''}">
                    <td style="width:36px;text-align:center;">
                      <input type="checkbox" class="prenatal-row-cb" value="${p.id}" ${isSelected ? 'checked' : ''} onchange="Pages.togglePrenatalSelect('${p.id}', this.checked)">
                    </td>
                    <td>
                      <div style="font-weight:700;font-size:0.92rem;color:#1e293b;">${esc(displayName)}</div>
                      <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">
                        ${p.socioEconomicStatus ? `<span class="badge badge-info" style="font-size:0.65rem;"><i class="ph-bold ph-identification-badge"></i> ${esc(p.socioEconomicStatus)}</span>` : ''}
                        ${!hasMaternalInfo ? `<span class="badge badge-warning" style="font-size:0.65rem;"><i class="ph-bold ph-hourglass-medium"></i> Pending Info</span>` : ''}
                        ${p.highRisk ? `<span class="badge badge-high-risk" style="font-size:0.65rem;"><i class="ph-bold ph-warning"></i> High-Risk</span>` : ''}
                        ${p.fimStatus === 'Check' ? `<span class="badge badge-active" style="font-size:0.65rem;" title="Fully Immunized Mother"><i class="ph-bold ph-shield-check"></i> FIM</span>` : ''}
                      </div>
                    </td>
                    <td><span style="font-family:monospace;font-size:0.84rem;font-weight:600;color:#475569;background:#f1f5f9;padding:3px 7px;border-radius:6px;border:1px solid #e2e8f0;">${esc(p.familySerialNo || '—')}</span></td>
                    <td>
                      <div style="font-weight:600;">${p.ageCategory ? esc(p.ageCategory) : (p.age ? p.age + ' y/o' : '—')}</div>
                      ${p.ageCategory && p.age ? `<div class="text-muted" style="font-size:0.75rem;">${p.age} years old</div>` : ''}
                    </td>
                    <td><span style="font-weight:500;">${fmtMDY(p.lmp)}</span></td>
                    <td><span style="font-weight:700;color:var(--med-forest);">${fmtMDY(p.edc || p.edd)}</span></td>
                    <td><span class="badge" style="background:#f1f5f9;color:#334155;font-weight:700;font-size:0.75rem;">${hasMaternalInfo ? `G${p.gravida || 1}P${p.para || 0}` : '—'}</span></td>
                    <td>${statusBadge}</td>
                    <td class="text-muted" style="font-size:0.82rem;">${lastV ? fmtMDY(lastV.date) : 'None'}</td>
                    <td style="white-space:nowrap;text-align:right;">
                      <div style="display:flex;gap:6px;justify-content:flex-end;">
                        ${p.status !== 'Delivered' ? `
                          <button class="btn-prenatal-action" onclick="Pages.showLogVisitModal('${p.id}','${routeKey}')" title="Log Clinical Check-up Visit" style="color:#0e382c;border-color:#bbf7d0;background:#f0fdf4;">
                            <i class="ph-bold ph-plus-circle"></i> Visit
                          </button>
                        ` : ''}
                        <button class="btn-prenatal-view" onclick="Pages.showPrenatalDetail('${p.id}','${routeKey}')" title="View Complete Maternal Record">
                          <i class="ph-bold ph-eye"></i> View
                        </button>
                      </div>
                    </td>
                  </tr>`;
    }).join('') : `<tr><td colspan="10"><div class="empty-state" style="padding:40px;text-align:center;"><div class="empty-state-icon" style="font-size:2.2rem;margin-bottom:8px;"><i class="ph-bold ph-heartbeat" style="color:var(--med-forest);"></i></div><p style="font-weight:600;color:#64748b;margin:0;">No maternal care records found</p><span style="font-size:0.8rem;color:#94a3b8;">Try clearing search filters or register a new patient.</span></div></td></tr>`;

    const footerHtml = `
      <span class="table-info">Showing ${items.length} of ${total} patients</span>
      ${UI.paginationHtml(pg, totalPages, '_PPg')}
    `;

    const curTbody = el.querySelector('#prenatal-tbody');
    const curFooter = el.querySelector('#prenatal-footer');
    if (isRefresh && curTbody && curFooter) {
      curTbody.innerHTML = rowsHtml;
      curFooter.innerHTML = footerHtml;
      window._PPg = p => Pages._prenatalList(el, session, routeKey, p);
      this._updatePrenatalBatchBanner();
      if (window.lucide) lucide.createIcons();
      return;
    }

    const activeEl = document.activeElement;
    const wasSearchFocused = activeEl && activeEl.classList.contains('prenatal-search-input');
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    el.innerHTML = `
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge"><i class="ph-bold ph-heartbeat"></i> Maternal Healthcare Services</div>
          <h1 class="prenatal-title">Prenatal Care</h1>
          <p class="prenatal-subtitle">Register and track prenatal patients, log check-up visits, and record deliveries.</p>
        </div>
        <div class="prenatal-header-actions">
          <button class="btn-prenatal-action" onclick="Pages.showSchedulePrenatalVisitModal(null, '${routeKey}')" title="Schedule Upcoming Consultation">
            <i class="ph-bold ph-calendar-plus"></i> Schedule Check-up
          </button>
          <button class="btn-prenatal-action" onclick="Pages.showMaternalReportModal('${routeKey}')" title="Generate Maternal Health Report">
            <i class="ph-bold ph-file-pdf"></i> Generate Report
          </button>
          <button class="btn-prenatal-primary" onclick="Pages.showAddPrenatalModal('${routeKey}')" title="Register New Expecting Mother">
            <i class="ph-bold ph-user-plus"></i> Register Patient
          </button>
        </div>
      </div>

      <div class="page-content">
        ${this._prenatalTabHeaderHtml('patients', routeKey)}

        <div class="prenatal-filter-card">
          <div class="prenatal-filter-left">
            <div class="prenatal-search-input-wrap">
              <span class="search-icon"><i class="ph-bold ph-magnifying-glass"></i></span>
              <input type="text" class="prenatal-search-input" placeholder="Search by name, serial no, or address…" value="${esc(State.prenatal.search)}"
                oninput="State.prenatal.search=this.value; clearTimeout(window._prenatalTmr); window._prenatalTmr=setTimeout(()=>Pages._prenatalList(document.getElementById('main-content'),Auth.getSession(),'${routeKey}',1), 300);"
                onkeydown="if(event.key==='Enter'){clearTimeout(window._prenatalTmr);Pages._prenatalList(document.getElementById('main-content'),Auth.getSession(),'${routeKey}',1);}">
            </div>

            <div class="prenatal-status-pills" onchange="State.prenatal.filter=event.target.value;Pages._prenatalList(document.getElementById('main-content'),Auth.getSession(),'${routeKey}',1)">
              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="pf-filter" id="pf-all" value="all" ${State.prenatal.filter === 'all' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="pf-all"><i class="ph-bold ph-list-bullets"></i> All</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="pf-filter" id="pf-active" value="Active" ${State.prenatal.filter === 'Active' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="pf-active"><i class="ph-bold ph-check-circle" style="color:#16a34a;"></i> Active</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="pf-filter" id="pf-pending" value="Pending" ${State.prenatal.filter === 'Pending' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="pf-pending"><i class="ph-bold ph-hourglass-medium" style="color:#d97706;"></i> Pending Info</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="pf-filter" id="pf-hr" value="High-Risk" ${State.prenatal.filter === 'High-Risk' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="pf-hr"><i class="ph-bold ph-warning" style="color:#dc2626;"></i> High-Risk</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="pf-filter" id="pf-del" value="Delivered" ${State.prenatal.filter === 'Delivered' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="pf-del"><i class="ph-bold ph-baby" style="color:#0284c7;"></i> Delivered</label>
            </div>
          </div>

          <div class="prenatal-export-group">
            <span class="prenatal-export-label">Export:</span>
            <button class="btn-prenatal-export" onclick="Pages.exportCurrentMaternal('excel')" title="Export filtered or selected patients to Excel (.xlsx)">
              <i class="ph-bold ph-file-xls" style="color:#16a34a;"></i> Excel
            </button>
            <button class="btn-prenatal-export" onclick="Pages.exportCurrentMaternal('csv')" title="Export filtered or selected patients to CSV (.csv)">
              <i class="ph-bold ph-file-csv" style="color:#0284c7;"></i> CSV
            </button>
            <button class="btn-prenatal-export" onclick="Pages.exportCurrentMaternal('pdf')" title="Export filtered or selected patients to PDF (.pdf)">
              <i class="ph-bold ph-file-pdf" style="color:#dc2626;"></i> PDF
            </button>
          </div>
        </div>

        <div id="prenatal-batch-banner-wrap">${this._renderPrenatalBatchBannerHtml()}</div>

        <div class="prenatal-table-card">
          <div style="overflow-x:auto;">
            <table class="prenatal-table">
              <thead>
                <tr>
                  <th style="width:36px;text-align:center;">
                    <input type="checkbox" id="prenatal-select-all" ${items.length > 0 && items.every(p => State.prenatal.selected.has(p.id)) ? 'checked' : ''} onchange="Pages.toggleSelectAllPrenatal(this.checked)" title="Select all on this page">
                  </th>
                  <th><i class="ph-bold ph-user"></i> Patient Name</th>
                  <th><i class="ph-bold ph-identification-card"></i> Family Serial No.</th>
                  <th><i class="ph-bold ph-hourglass"></i> Age / Category</th>
                  <th><i class="ph-bold ph-calendar-blank"></i> LMP (mm/dd/yy)</th>
                  <th><i class="ph-bold ph-baby"></i> EDC (mm/dd/yy)</th>
                  <th><i class="ph-bold ph-heartbeat"></i> G/P</th>
                  <th><i class="ph-bold ph-tag"></i> Status</th>
                  <th><i class="ph-bold ph-clock"></i> Last Visit</th>
                  <th style="text-align:right;white-space:nowrap;"><i class="ph-bold ph-dots-three-outline"></i> Actions</th>
                </tr>
              </thead>
              <tbody id="prenatal-tbody">
                ${rowsHtml}
              </tbody>
            </table>
          </div>
          <div class="table-footer" id="prenatal-footer">
            ${footerHtml}
          </div>
        </div>
      </div>`;
    window._PPg = p => Pages._prenatalList(el, session, routeKey, p);
    this._updatePrenatalBatchBanner();
    if (window.lucide) lucide.createIcons();

    if (wasSearchFocused) {
      const newSearch = el.querySelector('.prenatal-search-input');
      if (newSearch) {
        newSearch.focus();
        try { newSearch.setSelectionRange(selStart, selEnd); } catch (e) { }
      }
    }
  },

    // ──────────────────────────────────────────────────────────────
  // MATERNAL CARE TAB NAVIGATION HELPERS
  // ──────────────────────────────────────────────────────────────
  switchMaternalTab(idx, btn, prefix = 'ap') {
    const modal = btn ? btn.closest('.modal') : document.querySelector('.modal');
    if (!modal) return;
    modal.querySelectorAll(`.${prefix}-tab-btn`).forEach(b => b.classList.remove('active'));
    let activeBtn = btn;
    if (btn) {
      btn.classList.add('active');
    } else {
      const targetBtn = modal.querySelector(`.${prefix}-tab-btn[data-tab="${idx}"]`);
      if (targetBtn) {
        targetBtn.classList.add('active');
        activeBtn = targetBtn;
      }
    }
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }

    modal.querySelectorAll(`.${prefix}-tab-pane`).forEach(p => p.style.display = 'none');
    const targetPane = modal.querySelector(`#${prefix}-tab-${idx}`);
    if (targetPane) targetPane.style.display = 'block';

    const prevBtn = modal.querySelector(`#${prefix}-prev-btn`);
    const nextBtn = modal.querySelector(`#${prefix}-next-btn`);
    if (prevBtn) prevBtn.style.display = idx > 1 ? 'inline-flex' : 'none';
    if (nextBtn) nextBtn.style.display = idx < 7 ? 'inline-flex' : 'none';

    window._maternalActiveTab = window._maternalActiveTab || {};
    window._maternalActiveTab[prefix] = idx;
    if (window.lucide) lucide.createIcons();
  },

  nextMaternalTab(prefix = 'ap') {
    window._maternalActiveTab = window._maternalActiveTab || {};
    const cur = window._maternalActiveTab[prefix] || 1;
    if (cur < 7) {
      Pages.switchMaternalTab(cur + 1, null, prefix);
    }
  },

  prevMaternalTab(prefix = 'ap') {
    window._maternalActiveTab = window._maternalActiveTab || {};
    const cur = window._maternalActiveTab[prefix] || 1;
    if (cur > 1) {
      Pages.switchMaternalTab(cur - 1, null, prefix);
    }
  },

  toggleMiddleInitialNA(cb, inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;
    if (cb.checked) {
      input.dataset.prevVal = input.value;
      input.value = 'N/A';
      input.disabled = true;
      input.style.opacity = '0.6';
      input.style.backgroundColor = '#f1f5f9';
    } else {
      input.disabled = false;
      input.style.opacity = '1';
      input.style.backgroundColor = '';
      input.value = input.dataset.prevVal && input.dataset.prevVal !== 'N/A' ? input.dataset.prevVal : '';
      input.focus();
    }
  },

  _autoEDD(prefix = 'ap') {
    const lmp = document.getElementById(`${prefix}-lmp`);
    const edc = document.getElementById(`${prefix}-edc`);
    if (lmp && edc && lmp.value) {
      edc.value = calcEDD(lmp.value);
    }
  },

  // ──────────────────────────────────────────────────────────────
  // AGE AUTO-CATEGORIZATION & DOH COHORT CLASSIFIER
  // ──────────────────────────────────────────────────────────────
  calcAgeCategory(age) {
    const a = parseInt(age, 10);
    if (!a || isNaN(a) || a < 10 || a > 60) {
      return { category: '' };
    }
    if (a < 15) return { category: '10-14 y/o' };
    if (a <= 19) return { category: '15-19 y/o' };
    if (a <= 49) return { category: '20-49 y/o' };
    return { category: '50+ y/o' };
  },

  handleAgeInput(val, pfx) {
    const res = Pages.calcAgeCategory(val);
    const catInput = document.getElementById(`${pfx}-age-cat`);
    if (catInput) {
      catInput.value = res.category || '';
    }
  },

  // ──────────────────────────────────────────────────────────────
  // REGISTER PRENATAL PATIENT / MATERNAL CARE
  // ──────────────────────────────────────────────────────────────
  showAddPrenatalModal(routeKey) {
    UI.showModal(`
      <div class="maternal-modal-header">
        <div class="maternal-modal-header-left">
          <div class="maternal-modal-pill">
            <i class="ph-bold ph-heartbeat"></i> MATERNAL HEALTH REGISTRY &middot; STEP 1
          </div>
          <h3 class="maternal-modal-title">Register Patient &mdash; Client Information</h3>
          <p class="maternal-modal-sub">Enroll expecting mother into DOH FHSIS Registry &middot; Detailed obstetric records can be entered immediately after</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <form onsubmit="Pages.addPrenatal(event,'${routeKey}')" novalidate>
        
        <!-- SECTION 1A: Registration Details -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-identification-card"></i> Section 1A &middot; Registration Details
            </div>
            <span class="maternal-card-badge">Record Header</span>
          </div>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Date of Registration (Format: mm/dd/yy) <span class="req">*</span></label>
              <input type="date" class="maternal-input" id="ap-reg-date" value="${todayStr()}" max="${todayStr()}" required>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Family Serial No. (FSN)</label>
              <input type="text" class="maternal-input" id="ap-family-no" maxlength="30" placeholder="e.g., FSN-2026-001">
            </div>
          </div>
        </div>

        <!-- SECTION 1B: Patient Identity & Residence -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-user-circle"></i> Section 1B &middot; Patient Identity &amp; Residence
            </div>
            <span class="maternal-card-badge">Demographics</span>
          </div>
          <div class="maternal-name-row">
            <div class="form-group" style="margin-bottom:0;">
              <div class="maternal-label-wrapper">
                <label class="maternal-label" style="margin:0;">First Name <span class="req">*</span></label>
              </div>
              <input type="text" class="maternal-input" id="ap-fname" maxlength="50" required placeholder="e.g., Maria" oninput="this.value=this.value.replace(/[0-9]/g,'')">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <div class="maternal-label-wrapper" style="justify-content:space-between;">
                <label class="maternal-label" style="margin:0;white-space:nowrap;">Middle Name</label>
                <label class="maternal-na-pill" style="margin:0;">
                  <input type="checkbox" id="ap-mi-na" onchange="Pages.toggleMiddleInitialNA(this, 'ap-mi')"> N/A
                </label>
              </div>
              <input type="text" class="maternal-input" id="ap-mi" maxlength="50" placeholder="e.g., Santos" oninput="this.value=this.value.replace(/[0-9]/g,'')">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <div class="maternal-label-wrapper">
                <label class="maternal-label" style="margin:0;">Last Name <span class="req">*</span></label>
              </div>
              <input type="text" class="maternal-input" id="ap-lname" maxlength="50" required placeholder="e.g., Dela Cruz" oninput="this.value=this.value.replace(/[0-9]/g,'')">
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label class="maternal-label">Address / Purok <span class="req">*</span></label>
            <input type="text" class="maternal-input" id="ap-address" maxlength="120" required placeholder="e.g., Purok 1, Purok 2, Sitio Proper">
          </div>
        </div>

        <!-- SECTION 1C: Age & Classification -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-calendar"></i> Section 1C &middot; Age &amp; Classification
            </div>
            <span class="maternal-card-badge">Demographics</span>
          </div>

          <div class="form-row-3" style="align-items:flex-start;">
            <!-- AGE INPUT FIRST (NUMERIC TEXT, NO SPINNER/DROPDOWN ARROWS) -->
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Age (years) <span class="req">*</span></label>
              <input type="text" inputmode="numeric" pattern="[0-9]*" class="maternal-input" id="ap-age" maxlength="2" placeholder="10–60" required oninput="this.value=this.value.replace(/[^0-9]/g,'');if(parseInt(this.value,10)>60)this.value='60';Pages.handleAgeInput(this.value, 'ap')">
            </div>

            <!-- AGE CATEGORY (AUTO-SORTED & LOCKED) -->
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Age Category (DOH) <span class="req">*</span></label>
              <input type="text" class="maternal-input" id="ap-age-cat" readonly tabindex="-1" placeholder="Determined by age" style="background:#f8fafc;cursor:not-allowed;font-weight:600;color:#0f172a;" title="Determined automatically by age">
            </div>

            <!-- SOCIO-ECONOMIC STATUS -->
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Socio-Economic Status</label>
              <select class="maternal-select" id="ap-ses">
                <option value="">Select Socio-Economic Status…</option>
                <option value="NHTS">NHTS</option>
                <option value="Non-NHTS">Non-NHTS</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:16px;border-top:1px solid #f1f5f9;">
          <button type="button" class="btn-maternal-cancel" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i> Cancel</button>
          <button type="submit" class="btn-maternal-primary"><i class="ph-bold ph-user-plus"></i> Register Patient &amp; Continue</button>
        </div>
      </form>`, { size: 'lg' });
  },

  // ──────────────────────────────────────────────────────────────
  // SAVE / REGISTER CLIENT INFORMATION
  // ──────────────────────────────────────────────────────────────
  async addPrenatal(e, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Registering…'; }

    const miNA = document.getElementById('ap-mi-na');
    let mi = (document.getElementById('ap-mi')?.value || '').trim();
    if (miNA && miNA.checked) {
      mi = 'N/A';
    } else if (!mi) {
      mi = 'N/A';
    }

    const firstName = (document.getElementById('ap-fname')?.value || '').replace(/[0-9]/g, '').trim();
    const lastName = (document.getElementById('ap-lname')?.value || '').replace(/[0-9]/g, '').trim();
    if (mi !== 'N/A') mi = mi.replace(/[0-9]/g, '').trim() || 'N/A';
    const address = document.getElementById('ap-address')?.value.trim() || '';
    const midText = mi && mi !== 'N/A' ? (mi.length === 1 ? ` ${mi}.` : ` ${mi}`) : '';
    const fullName = `${firstName}${midText} ${lastName}`.trim();

    if (!firstName || !lastName) {
      UI.toast('Please provide First Name and Last Name.', 'error');
      if (!firstName) document.getElementById('ap-fname')?.focus();
      else document.getElementById('ap-lname')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Register Patient'; }
      return;
    }
    if (!address) {
      UI.toast('Please provide Address / Purok.', 'error');
      document.getElementById('ap-address')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Register Patient'; }
      return;
    }

    let age = parseInt(document.getElementById('ap-age')?.value, 10) || 0;
    if (age < 10 || age > 60) {
      UI.toast('Maternal age must be between 10 and 60 years.', 'error');
      document.getElementById('ap-age')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Register Patient & Continue'; }
      return;
    }
    let ageCat = document.getElementById('ap-age-cat')?.value || '';
    if (age && !ageCat) {
      ageCat = Pages.calcAgeCategory(age).category;
    } else if (!age && ageCat) {
      if (ageCat === '10-14 y/o') age = 14;
      else if (ageCat === '15-19 y/o') age = 18;
      else if (ageCat === '20-49 y/o') age = 28;
    }

    const regDate = document.getElementById('ap-reg-date')?.value || todayStr();
    if (regDate > todayStr()) {
      UI.toast('Date of registration cannot be tomorrow or in the future.', 'error');
      document.getElementById('ap-reg-date')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Register Patient & Continue'; }
      return;
    }

    const data = {
      dateOfRegistration: regDate,
      familySerialNo: document.getElementById('ap-family-no')?.value.trim() || '',
      firstName,
      middleInitial: mi,
      lastName,
      name: fullName,
      address,
      socioEconomicStatus: document.getElementById('ap-ses')?.value || '',
      ageCategory: ageCat,
      age,
      status: 'Active',
    };

    try {
      const res = await API.post('/prenatal', data);
      UI.closeModal();
      UI.toast(`"${fullName}" registered successfully!`, 'success');
      await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, 1);

      const newId = res?.record?._id || res?.record?.id || res?.patient?._id || res?.patient?.id;
      if (newId) {
        Pages.showPostRegistrationPrompt(String(newId), fullName, routeKey);
      }
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Register Patient'; }
    }
  },

  // ──────────────────────────────────────────────────────────────
  // POST-REGISTRATION PROMPT (Option for Maternal Record)
  // ──────────────────────────────────────────────────────────────
  showPostRegistrationPrompt(patientId, patientName, routeKey) {
    UI.showModal(`
      <div class="maternal-modal-header">
        <div class="maternal-modal-header-left">
          <div class="maternal-modal-pill">
            <i class="ph-bold ph-check-circle"></i> REGISTRATION COMPLETED
          </div>
          <h3 class="maternal-modal-title">Patient Successfully Enrolled</h3>
          <p class="maternal-modal-sub">Client demographic profile has been recorded in the barangay registry</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <div style="padding:4px 0 10px;">
        <div class="maternal-form-card" style="margin-bottom:14px;border-left:4px solid #10b981;background:#f0fdf4;">
          <div style="font-weight:700;font-size:0.95rem;color:#065f46;margin-bottom:4px;display:flex;align-items:center;gap:8px;">
            <i class="ph-bold ph-user-check" style="font-size:1.2rem;"></i>
            <span>${esc(patientName)}</span>
          </div>
          <p style="font-size:0.83rem;color:#047857;margin:0;">
            Patient is now active in the system with an assigned Family Serial Number and demographic profile.
          </p>
        </div>

        <div class="maternal-form-card" style="margin-bottom:14px;">
          <div class="maternal-card-head" style="margin-bottom:10px;padding-bottom:8px;">
            <div class="maternal-card-title">
              <i class="ph-bold ph-baby"></i> Step 2: Maternal Clinical Record
            </div>
            <span class="maternal-card-badge" style="background:#e0f2fe;color:#0369a1;border-color:#bae6fd;">Recommended Next Step</span>
          </div>
          <p style="font-size:0.84rem;color:#475569;margin:0 0 10px 0;line-height:1.5;">
            Would you like to complete the maternal clinical details now? You can log <strong>Obstetric History</strong> (LMP, EDC, Gravida/Para), <strong>Prenatal Visits</strong>, <strong>Micronutrient Supplements</strong>, <strong>Immunizations</strong>, and <strong>Laboratory Screenings</strong>.
          </p>
          <div style="font-size:0.78rem;color:#64748b;display:flex;align-items:center;gap:6px;">
            <i class="ph-bold ph-info"></i> You can also update these records at any time from the patient registry table.
          </div>
        </div>
      </div>

      <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding-top:16px;border-top:1px solid #f1f5f9;">
        <button type="button" class="btn-maternal-cancel" onclick="UI.closeModal()">
          <i class="ph-bold ph-arrow-left"></i> Return to List
        </button>
        <button type="button" class="btn-maternal-primary" onclick="UI.closeModal(); setTimeout(()=>Pages.showEditPrenatalModal('${patientId}','${routeKey}', 2), 150);">
          <i class="ph-bold ph-file-plus"></i> Complete Maternal Record Now &rarr;
        </button>
      </div>
    `, { size: 'md' });
    if (window.lucide) lucide.createIcons();
  },

  // ──────────────────────────────────────────────────────────────
  // EXTRACT MATERNAL FORM DATA HELPER
  // ──────────────────────────────────────────────────────────────
  _extractMaternalFormData(pfx) {
    const miNA = document.getElementById(`${pfx}-mi-na`);
    let mi = (document.getElementById(`${pfx}-mi`)?.value || '').trim();
    if (miNA && miNA.checked) {
      mi = 'N/A';
    } else if (!mi) {
      mi = 'N/A';
    }

    const firstName = (document.getElementById(`${pfx}-fname`)?.value || '').replace(/[0-9]/g, '').trim();
    const lastName = (document.getElementById(`${pfx}-lname`)?.value || '').replace(/[0-9]/g, '').trim();
    if (mi !== 'N/A') mi = mi.replace(/[0-9]/g, '').trim() || 'N/A';
    const midText = mi && mi !== 'N/A' ? (mi.length === 1 ? ` ${mi}.` : ` ${mi}`) : '';
    const fullName = `${firstName}${midText} ${lastName}`.trim();

    let age = parseInt(document.getElementById(`${pfx}-age`)?.value) || 0;
    let ageCat = document.getElementById(`${pfx}-age-cat`)?.value || '';
    if (age && !ageCat) {
      ageCat = Pages.calcAgeCategory(age).category;
    } else if (!age && ageCat) {
      if (ageCat === '10-14 y/o') age = 14;
      else if (ageCat === '15-19 y/o') age = 18;
      else if (ageCat === '20-49 y/o') age = 28;
    }

    // Section 3: Iron + Folic visits 1-4
    const ironFolicAcid = [];
    for (let i = 1; i <= 4; i++) {
      const d = document.getElementById(`${pfx}-iron-d${i}`)?.value || '';
      const t = parseInt(document.getElementById(`${pfx}-iron-t${i}`)?.value) || 0;
      if (d || t) {
        ironFolicAcid.push({ visitLabel: `${i}${i===1?'st':i===2?'nd':i===3?'rd':'th'}`, date: d, tabletsGiven: t });
      }
    }

    // Section 3: Calcium Carbonate visits 2-4
    const calciumCarbonate = [];
    for (let i = 2; i <= 4; i++) {
      const d = document.getElementById(`${pfx}-calc-d${i}`)?.value || '';
      const t = parseInt(document.getElementById(`${pfx}-calc-t${i}`)?.value) || 0;
      if (d || t) {
        calciumCarbonate.push({ visitLabel: `${i}${i===2?'nd':i===3?'rd':'th'}`, date: d, tabletsGiven: t });
      }
    }

    // Section 4: Immunizations Td1-Td5
    const immunizations = [];
    for (let i = 1; i <= 5; i++) {
      const d = document.getElementById(`${pfx}-imm-td${i}`)?.value || '';
      if (d) {
        immunizations.push({ doseLabel: `Td${i}/TT${i}`, dateGiven: d });
      }
    }

    // Section 6: Delivery
    const delTermDate = document.getElementById(`${pfx}-del-term-d`)?.value || '';
    const delOutcome = document.getElementById(`${pfx}-del-outcome`)?.value || '';
    const delSex = document.getElementById(`${pfx}-del-sex`)?.value || '';
    const delType = document.getElementById(`${pfx}-del-type`)?.value || '';
    const delBw = document.getElementById(`${pfx}-del-bw`)?.value || '';
    const delDate = document.getElementById(`${pfx}-del-date`)?.value || '';
    const delTime = document.getElementById(`${pfx}-del-time`)?.value || '';
    let delivery = null;
    if (delTermDate || delOutcome || delSex || delType || delBw || delDate || delTime) {
      delivery = {
        dateTerminated: delTermDate,
        outcome: delOutcome,
        sex: delSex,
        deliveryType: delType,
        birthWeight: delBw,
        deliveryDate: delDate,
        deliveryTime: delTime,
        date: delDate || delTermDate,
        type: delType,
      };
    }

    // Section 7: Postpartum
    const ppCheckups = [];
    const pp24 = document.getElementById(`${pfx}-pp-check-24h`)?.value || '';
    if (pp24) ppCheckups.push({ label: 'Within 24 hours', date: pp24 });
    const pp7d = document.getElementById(`${pfx}-pp-check-7d`)?.value || '';
    if (pp7d) ppCheckups.push({ label: 'Within 7 days', date: pp7d });

    const postpartumIronFolicAcid = [];
    for (let i = 1; i <= 3; i++) {
      const d = document.getElementById(`${pfx}-pp-iron-d${i}`)?.value || '';
      const t = parseInt(document.getElementById(`${pfx}-pp-iron-t${i}`)?.value) || 0;
      if (d || t) {
        postpartumIronFolicAcid.push({ monthLabel: `${i}${i===1?'st':i===2?'nd':'rd'}`, date: d, tabletsGiven: t });
      }
    }

    const lmp = document.getElementById(`${pfx}-lmp`)?.value || '';
    const edc = document.getElementById(`${pfx}-edc`)?.value || calcEDD(lmp);

    return {
      // 1. Client Information & Registration
      dateOfRegistration: document.getElementById(`${pfx}-reg-date`)?.value || todayStr(),
      familySerialNo: document.getElementById(`${pfx}-family-no`)?.value.trim() || '',
      firstName,
      middleInitial: mi,
      lastName,
      name: fullName,
      address: document.getElementById(`${pfx}-address`)?.value.trim() || '',
      socioEconomicStatus: document.getElementById(`${pfx}-ses`)?.value || '',
      ageCategory: ageCat,
      age,

      // 2. Obstetric History
      lmp,
      edc,
      edd: edc,
      gravida: parseInt(document.getElementById(`${pfx}-gravida`)?.value) || 1,
      para: parseInt(document.getElementById(`${pfx}-para`)?.value) || 0,

      // 3. Prenatal Care & Supplementation
      nutritionalAssessmentBMI: document.getElementById(`${pfx}-bmi`)?.value || '',
      ironFolicAcid,
      calciumCarbonate,
      iodineCapsuleDate: document.getElementById(`${pfx}-iodine-date`)?.value || '',
      dewormingTabletDate: document.getElementById(`${pfx}-deworming-date`)?.value || '',

      // 4. Immunization & Infectious Disease Surveillance
      immunizations,
      fimStatus: document.getElementById(`${pfx}-fim`)?.value || '',
      syphilisScreeningDate: document.getElementById(`${pfx}-syph-d`)?.value || '',
      syphilisResult: document.getElementById(`${pfx}-syph-r`)?.value || '',
      hepatitisBScreeningDate: document.getElementById(`${pfx}-hepb-d`)?.value || '',
      hepatitisBResult: document.getElementById(`${pfx}-hepb-r`)?.value || '',
      hivScreeningDate: document.getElementById(`${pfx}-hiv-d`)?.value || '',

      // 5. Laboratory Screening
      gestationalDiabetesDate: document.getElementById(`${pfx}-gdm-d`)?.value || '',
      gestationalDiabetesResult: document.getElementById(`${pfx}-gdm-r`)?.value || '',
      cbcHgbHctDate: document.getElementById(`${pfx}-cbc-d`)?.value || '',
      cbcHgbHctResult: document.getElementById(`${pfx}-cbc-r`)?.value || '',
      givenIron: document.getElementById(`${pfx}-cbc-iron`)?.value.trim() || '',

      // 6. Delivery & Pregnancy Outcome
      delivery,
      ...(delivery && delOutcome ? { status: 'Delivered' } : {}),

      // 7. Postpartum Care
      postpartumCheckups: ppCheckups,
      postpartumIronFolicAcid,
      vitaminADate: document.getElementById(`${pfx}-pp-vita-d`)?.value || '',
      remarks: document.getElementById(`${pfx}-remarks`)?.value.trim() || '',
    };
  },

  // ──────────────────────────────────────────────────────────────
  // VIEW COMPLETE 7-SECTION MATERNAL CARE RECORD
  // ──────────────────────────────────────────────────────────────
  async showPrenatalDetail(patientId, routeKey) {
    let p = (State.cache.prenatal || []).find(x => x.id === patientId || String(x._id) === patientId)
      || (State.cache.archivedPrenatal || []).find(x => x.id === patientId || String(x._id) === patientId)
      || (State.cache.allPrenatal || []).find(x => x.id === patientId || String(x._id) === patientId);
    if (!p) {
      try {
        const res = await API.get('/prenatal/' + patientId);
        p = res.record || res.patient || res;
        if (p) p.id = p.id || String(p._id);
      } catch (err) {
        UI.toast('Patient not found.', 'error');
        return;
      }
    }
    if (!p) { UI.toast('Patient not found.', 'error'); return; }
    const visits = p.visits && p.visits.length ? [...p.visits].sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
    const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? (p.middleInitial.trim().length === 1 ? ' ' + p.middleInitial.trim() + '.' : ' ' + p.middleInitial.trim()) : ''} ${p.lastName || ''}`.trim() || 'Patient Record';

    // Helper to find iron visit
    const getIron = (lbl) => (p.ironFolicAcid || []).find(x => x.visitLabel === lbl) || {};
    const getCalc = (lbl) => (p.calciumCarbonate || []).find(x => x.visitLabel === lbl) || {};
    const getImm = (lbl) => (p.immunizations || []).find(x => x.doseLabel === lbl) || {};
    const getPpIron = (lbl) => (p.postpartumIronFolicAcid || []).find(x => x.monthLabel === lbl) || {};
    const getPpChk = (lbl) => (p.postpartumCheckups || []).find(x => x.label === lbl) || {};

    UI.showModal(`
      <div id="prenatal-detail-modal-root" data-prenatal-detail-id="${p.id || p._id}">
      <div class="modal-header">
        <div>
          <h3>${esc(displayName)}</h3>
          <div style="display:flex;gap:6px;align-items:center;margin-top:4px;flex-wrap:wrap;">
            <span class="badge badge-info">${esc(p.familySerialNo ? 'FSN: ' + p.familySerialNo : 'No FSN')}</span>
            <span class="badge badge-${p.status === 'Active' ? 'active' : p.status === 'Delivered' ? 'delivered' : 'high-risk'}">${p.status}</span>
            ${p.socioEconomicStatus ? `<span class="badge badge-outline">${esc(p.socioEconomicStatus)}</span>` : ''}
            ${p.ageCategory ? `<span class="badge badge-outline">${esc(p.ageCategory)}</span>` : ''}
            ${p.fimStatus === 'Check' ? `<span class="badge badge-active">✓ Fully Immunized Mother</span>` : p.fimStatus === 'Cross' ? `<span class="badge badge-warning">✗ Not FIM</span>` : ''}
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      ${p.highRisk ? `<div class="alert alert-danger" style="margin-bottom:14px;">⚠ <strong>High-Risk Case:</strong> ${esc(p.highRiskNote || 'Marked as high risk')}</div>` : ''}
      ${isPrenatalOverdue(p) && p.status !== 'Delivered' ? `<div class="alert alert-warning" style="margin-bottom:14px;">⏰ This patient is <strong>overdue</strong> for a prenatal check-up visit.</div>` : ''}

      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:16px;padding:10px 14px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;">
        <button class="btn btn-dark btn-sm" onclick="Pages.exportPatientMaternalPDF('${p.id}')" title="Download Official Patient Maternal Health Card (PDF)" style="background:#0f766e;color:#fff;border-color:#0f766e;font-weight:600;">
          <i class="ph-bold ph-printer"></i> Print / Download Card (PDF)
        </button>
        <button class="btn btn-outline btn-sm" onclick="Pages.exportPatientMaternalExcel('${p.id}')" title="Download Patient Record (.xlsx)" style="font-weight:600;">
          <i class="ph-bold ph-file-xls" style="color:#16a34a;"></i> Download Excel
        </button>
        <button class="btn btn-outline btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showEditPrenatalModal('${p.id}','${routeKey}', 1),150)" title="Edit Patient &amp; Maternal Record" style="font-weight:600;">
          <i data-lucide="edit-3"></i> Edit Record
        </button>
        ${!p.lmp ? `
          <button class="btn btn-dark btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showEditPrenatalModal('${p.id}','${routeKey}', 2),150)" title="Complete maternal &amp; obstetric info">
            <i data-lucide="file-plus"></i> Complete Maternal Info
          </button>
        ` : ''}
        ${p.status !== 'Delivered' ? `
          <button class="btn btn-outline btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showLogVisitModal('${p.id}','${routeKey}'),150)" title="Log prenatal check-up visit">
            <i data-lucide="clipboard-check"></i> Log Visit
          </button>
        ` : ''}
        ${p.status !== 'Delivered' ? `
          <button class="btn btn-outline btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showSchedulePrenatalVisitModal('${p.id}','${routeKey}'),150)" title="Schedule check-up appointment">
            <i data-lucide="calendar"></i> Schedule
          </button>
        ` : ''}
        ${p.nextVisitDate ? `
          <button class="btn btn-outline btn-sm" onclick="Pages.addToGoogleCalendarPrenatal('${p.id}')" style="color:#0284c7;border-color:#bae6fd;" title="Add to Google Calendar &amp; set reminder">
            <i data-lucide="bell-ring"></i> G-Calendar
          </button>
        ` : ''}
        ${p.lmp && p.status !== 'Delivered' ? `
          <button class="btn btn-outline btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showDeliveryModal('${p.id}','${routeKey}'),150)" title="Record delivery outcome">
            <i data-lucide="baby"></i> Delivery
          </button>
        ` : ''}
        <button class="btn btn-${p.highRisk ? 'danger' : 'outline'} btn-sm" onclick="Pages.handleHighRisk('${p.id}','${routeKey}')" title="Toggle high-risk classification">
          ${p.highRisk ? '✓ High-Risk' : 'Mark High-Risk'}
        </button>
        <button class="btn btn-outline btn-sm" style="color:#ef4444;border-color:#fca5a5;margin-left:auto;" onclick="UI.closeModal();Pages.archivePrenatal('${p.id}','${routeKey}')" title="Archive Patient">
          <i data-lucide="archive"></i> Archive
        </button>
      </div>

      <div style="max-height:65vh;overflow-y:auto;padding-right:4px;">

        <!-- Upcoming Appointment & Schedule Card -->
        <div class="form-section-card" style="border-left:4px solid #0f766e;background:#f0fdfa;margin-bottom:12px;">
          <div class="form-section-header" style="display:flex;justify-content:space-between;align-items:center;background:transparent;border-bottom:1px solid #ccfbf1;padding-bottom:6px;">
            <div style="color:#0f766e;font-weight:700;"><i data-lucide="calendar" style="width:16px;height:16px;display:inline-block;vertical-align:middle;"></i> Upcoming Check-up Appointment Schedule</div>
            <div style="display:flex;gap:6px;align-items:center;">
              ${p.nextVisitDate ? `<button type="button" class="btn btn-outline btn-sm" style="color:#0284c7;border-color:#bae6fd;padding:2px 8px;font-size:0.75rem;" onclick="Pages.addToGoogleCalendarPrenatal('${p.id}')"><i data-lucide="bell-ring"></i> G-Calendar Reminder</button>` : ''}
              ${p.status !== 'Delivered' ? `<button class="btn btn-dark btn-sm" style="background:#0f766e;color:#fff;padding:2px 8px;font-size:0.75rem;" onclick="UI.closeModal();setTimeout(()=>Pages.showSchedulePrenatalVisitModal('${p.id}','${routeKey}'),150)">Manage Schedule</button>` : ''}
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;font-size:0.83rem;margin-top:8px;">
            <div><span class="text-muted">Target / Booked Date:</span> <strong style="color:#0f766e;">${p.nextVisitDate ? fmtMDY(p.nextVisitDate) : '<span class="text-muted">Not explicitly scheduled</span>'}</strong></div>
            <div><span class="text-muted">Milestone Target:</span> <strong>${esc(p.targetVisitLabel || 'Routine Clinical Follow-up')}</strong></div>
            <div style="grid-column:1/-1;"><span class="text-muted">Directives / Reminders:</span> <strong>${esc(p.scheduledVisitNotes || 'None recorded')}</strong></div>
          </div>
        </div>
        
        <!-- 1. Client Information -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">1</span> Client Information &amp; Registration</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;font-size:0.83rem;">
            <div><span class="text-muted">Registration Date:</span> <strong>${fmtMDY(p.dateOfRegistration || p.createdAt)}</strong></div>
            <div><span class="text-muted">Family Serial No.:</span> <strong>${esc(p.familySerialNo || '—')}</strong></div>
            <div><span class="text-muted">First Name:</span> <strong>${esc(p.firstName || '—')}</strong></div>
            <div><span class="text-muted">Middle Name:</span> <strong>${esc(p.middleInitial || 'N/A')}</strong></div>
            <div><span class="text-muted">Last Name:</span> <strong>${esc(p.lastName || '—')}</strong></div>
            <div><span class="text-muted">Address / Purok:</span> <strong>${esc(p.address || '—')}</strong></div>
            <div><span class="text-muted">Socio-Economic Status:</span> <strong>${esc(p.socioEconomicStatus || '—')}</strong></div>
            <div><span class="text-muted">Age Category:</span> <strong>${esc(p.ageCategory || (p.age ? p.age + ' y/o' : '—'))}</strong></div>
          </div>
        </div>

        <!-- 2. Obstetric History -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">2</span> Obstetric History</div>
          ${!p.lmp ? `
            <div style="padding:10px;background:#fff8e6;border:1px solid #ffd591;border-radius:6px;font-size:0.83rem;color:#873800;display:flex;justify-content:space-between;align-items:center;">
              <div><span>⚠ Obstetric history not yet recorded.</span></div>
              <button class="btn btn-dark btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showEditPrenatalModal('${p.id}','${routeKey}', 2),150)">+ Enter Obstetric Info</button>
            </div>
          ` : `
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;font-size:0.83rem;">
            <div><span class="text-muted">LMP:</span> <strong>${fmtMDY(p.lmp)}</strong></div>
            <div><span class="text-muted">EDC / EDD:</span> <strong>${fmtMDY(p.edc || p.edd)}</strong></div>
            <div><span class="text-muted">Current AOG:</span> <strong>${p.status !== 'Delivered' ? calcAOG(p.lmp) + ' weeks' : 'Delivered'}</strong></div>
            <div><span class="text-muted">Gravida / Para (G-P):</span> <strong>G${p.gravida || 1} P${p.para || 0}</strong></div>
          </div>
          `}
        </div>

        <!-- 3. Prenatal Care & Supplementation -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">3</span> Prenatal Care &amp; Supplementation</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:10px;font-size:0.83rem;margin-bottom:12px;">
            <div><span class="text-muted">Nutritional Assessment (BMI 1st Trim):</span> <strong>${esc(p.nutritionalAssessmentBMI || '—')}</strong></div>
            <div><span class="text-muted">Iodine Capsules (1st Visit):</span> <strong>${p.iodineCapsuleDate ? fmtMDY(p.iodineCapsuleDate) + ' (2 caps)' : '—'}</strong></div>
            <div><span class="text-muted">Deworming Tablet (2nd/3rd Trim):</span> <strong>${p.dewormingTabletDate ? fmtMDY(p.dewormingTabletDate) : '—'}</strong></div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
            <div style="background:rgba(255,255,255,0.03);padding:10px;border-radius:6px;border:1px solid var(--border);">
              <div style="font-weight:600;font-size:0.8rem;margin-bottom:6px;">Iron sulfate w/ Folic Acid</div>
              <div style="font-size:0.78rem;line-height:1.6;">
                <div>1st Visit: <strong>${getIron('1st').date ? fmtMDY(getIron('1st').date) + ' (' + (getIron('1st').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>2nd Visit: <strong>${getIron('2nd').date ? fmtMDY(getIron('2nd').date) + ' (' + (getIron('2nd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>3rd Visit: <strong>${getIron('3rd').date ? fmtMDY(getIron('3rd').date) + ' (' + (getIron('3rd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>4th Visit: <strong>${getIron('4th').date ? fmtMDY(getIron('4th').date) + ' (' + (getIron('4th').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
              </div>
            </div>
            <div style="background:rgba(255,255,255,0.03);padding:10px;border-radius:6px;border:1px solid var(--border);">
              <div style="font-weight:600;font-size:0.8rem;margin-bottom:6px;">Calcium Carbonate</div>
              <div style="font-size:0.78rem;line-height:1.6;">
                <div>2nd Visit: <strong>${getCalc('2nd').date ? fmtMDY(getCalc('2nd').date) + ' (' + (getCalc('2nd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>3rd Visit: <strong>${getCalc('3rd').date ? fmtMDY(getCalc('3rd').date) + ' (' + (getCalc('3rd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>4th Visit: <strong>${getCalc('4th').date ? fmtMDY(getCalc('4th').date) + ' (' + (getCalc('4th').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
              </div>
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
            <div style="font-weight:700;font-size:0.85rem;color:var(--text-primary);">
              Prenatal Check-up Visits &amp; Clinical Progress Log (${visits.length})
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <button type="button" class="btn btn-outline btn-sm" onclick="Pages.exportPatientMaternalPDF('${p.id}')" style="font-size:0.75rem;">
                <i class="ph-bold ph-file-pdf" style="color:#dc2626;"></i> Download Card (PDF)
              </button>
              <button type="button" class="btn btn-outline btn-sm" onclick="Pages.exportPatientMaternalExcel('${p.id}')" style="font-size:0.75rem;">
                <i class="ph-bold ph-file-xls" style="color:#16a34a;"></i> Download Excel
              </button>
            </div>
          </div>
          ${visits.length ? `
            <div style="overflow-x:auto;">
              <table style="font-size:0.78rem;width:100%;">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Date</th>
                    <th>Trimester</th>
                    <th>AOG</th>
                    <th>BP</th>
                    <th>Weight</th>
                    <th>FH</th>
                    <th>FHT</th>
                    <th>Presentation</th>
                    <th>Supplements / TT</th>
                    <th>Examiner</th>
                    <th>Findings &amp; Remarks</th>
                  </tr>
                </thead>
                <tbody>${visits.map((v, idx) => {
                  const suppList = [];
                  if (v.ironFolicTablets) suppList.push(`<span class="badge badge-info" style="font-size:0.65rem;">IFA: ${v.ironFolicTablets}t</span>`);
                  if (v.calciumTablets) suppList.push(`<span class="badge badge-info" style="font-size:0.65rem;">Ca: ${v.calciumTablets}t</span>`);
                  if (v.iodineGiven) suppList.push(`<span class="badge badge-active" style="font-size:0.65rem;">Iodine</span>`);
                  if (v.dewormingGiven) suppList.push(`<span class="badge badge-active" style="font-size:0.65rem;">Deworm</span>`);
                  if (v.tetanusDose) suppList.push(`<span class="badge badge-delivered" style="font-size:0.65rem;">${esc(v.tetanusDose)}</span>`);
                  const suppHtml = suppList.length ? suppList.join(' ') : '<span class="text-muted">—</span>';
                  const aogVal = v.aog || v.aogWeeks;
                  const wtVal = v.weight || v.weightKg;
                  const fhVal = v.fundalHeight || v.fundicHeightCm || v.fundicHeight;
                  const fhrVal = v.fhr || v.fetalHeartTone || v.fetalHeartRate;
                  const remVal = v.remarks || v.findings || '—';
                  const provVal = v.givenBy || v.attendant || 'Midwife';

                  return `<tr>
                    <td><strong>${idx + 1}</strong></td>
                    <td><strong>${fmtMDY(v.date)}</strong></td>
                    <td>${v.trimester ? v.trimester + ' Trim' : '—'}</td>
                    <td>${aogVal ? aogVal + ' wks' : '—'}</td>
                    <td><strong style="color:${v.bp && (v.bp.startsWith('14') || v.bp.startsWith('15')) ? '#dc2626' : 'inherit'};">${v.bp || '—'}</strong></td>
                    <td>${wtVal ? wtVal + ' kg' : '—'}</td>
                    <td>${fhVal ? fhVal + ' cm' : '—'}</td>
                    <td>${fhrVal ? fhrVal + ' bpm' : '—'}</td>
                    <td><span class="badge badge-outline" style="font-size:0.7rem;">${esc(v.presentation || 'Cephalic')}</span></td>
                    <td>${suppHtml}</td>
                    <td style="font-size:0.75rem;">${esc(provVal)}</td>
                    <td style="max-width:200px;">
                      <div>${esc(remVal)}</div>
                      ${v.dangerSigns && v.dangerSigns !== 'None' ? `<div style="color:#dc2626;font-size:0.72rem;font-weight:600;">⚠️ ${esc(v.dangerSigns)}</div>` : ''}
                      ${v.nextVisitDate ? `<div class="text-muted" style="font-size:0.7rem;">Next: ${fmtMDY(v.nextVisitDate)}</div>` : ''}
                    </td>
                  </tr>`;
                }).join('')}</tbody>
              </table>
            </div>` : '<p class="text-muted" style="font-size:0.8rem;">No check-up visits logged yet.</p>'}
        </div>

        <!-- 4. Immunization & Surveillance -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">4</span> Immunization &amp; Infectious Disease Surveillance</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:8px;font-size:0.8rem;margin-bottom:12px;">
            <div>Td1/TT1: <strong>${getImm('Td1/TT1').dateGiven ? fmtMDY(getImm('Td1/TT1').dateGiven) : '—'}</strong></div>
            <div>Td2/TT2: <strong>${getImm('Td2/TT2').dateGiven ? fmtMDY(getImm('Td2/TT2').dateGiven) : '—'}</strong></div>
            <div>Td3/TT3: <strong>${getImm('Td3/TT3').dateGiven ? fmtMDY(getImm('Td3/TT3').dateGiven) : '—'}</strong></div>
            <div>Td4/TT4: <strong>${getImm('Td4/TT4').dateGiven ? fmtMDY(getImm('Td4/TT4').dateGiven) : '—'}</strong></div>
            <div>Td5/TT5: <strong>${getImm('Td5/TT5').dateGiven ? fmtMDY(getImm('Td5/TT5').dateGiven) : '—'}</strong></div>
            <div>FIM Status: <strong>${p.fimStatus === 'Check' ? '✓ Check (FIM)' : p.fimStatus === 'Cross' ? '✗ Cross' : '—'}</strong></div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;">
            <div>Syphilis Screening: <strong>${p.syphilisScreeningDate ? fmtMDY(p.syphilisScreeningDate) + ' — ' + (p.syphilisResult || 'Pending') : '—'}</strong></div>
            <div>Hepatitis B (HBsAg): <strong>${p.hepatitisBScreeningDate ? fmtMDY(p.hepatitisBScreeningDate) + ' — ' + (p.hepatitisBResult || 'Pending') : '—'}</strong></div>
            <div>HIV Screening: <strong>${p.hivScreeningDate ? fmtMDY(p.hivScreeningDate) : '—'}</strong></div>
          </div>
        </div>

        <!-- 5. Laboratory Screening -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">5</span> Laboratory Screening</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;">
            <div>Gestational Diabetes: <strong>${p.gestationalDiabetesDate ? fmtMDY(p.gestationalDiabetesDate) + ' — ' + (p.gestationalDiabetesResult || 'Pending') : '—'}</strong></div>
            <div>CBC / Hgb &amp; Hct: <strong>${p.cbcHgbHctDate ? fmtMDY(p.cbcHgbHctDate) + ' — ' + (p.cbcHgbHctResult || '—') : '—'}</strong></div>
            <div>Given Iron: <strong>${esc(p.givenIron || '—')}</strong></div>
          </div>
        </div>

        <!-- 6. Delivery & Pregnancy Outcome -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">6</span> Delivery &amp; Pregnancy Outcome</div>
          ${p.delivery ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:8px;font-size:0.83rem;">
              <div>Date Concluded / Delivered: <strong>${fmtMDY(p.delivery.deliveryDate || p.delivery.dateTerminated || p.delivery.date)}</strong></div>
              <div>Outcome: <strong>${esc(p.delivery.outcome || '—')}</strong></div>
              <div>Sex: <strong>${esc(p.delivery.sex || '—')}</strong></div>
              <div>Type of Delivery: <strong>${esc(p.delivery.deliveryType || p.delivery.type || '—')}</strong></div>
              <div>Birth Weight: <strong>${esc(p.delivery.birthWeight || '—')}</strong></div>
              <div>Delivery Date &amp; Time: <strong>${fmtMDY(p.delivery.deliveryDate || p.delivery.date)} ${p.delivery.deliveryTime || ''}</strong></div>
            </div>
          ` : '<p class="text-muted" style="font-size:0.8rem;">No delivery or pregnancy conclusion recorded yet.</p>'}
        </div>

        <!-- 7. Postpartum Care -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">7</span> Postpartum Care</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;margin-bottom:10px;">
            <div>Check-up (Within 24 hours): <strong>${getPpChk('Within 24 hours').date ? fmtMDY(getPpChk('Within 24 hours').date) : '—'}</strong></div>
            <div>Check-up (Within 7 days): <strong>${getPpChk('Within 7 days').date ? fmtMDY(getPpChk('Within 7 days').date) : '—'}</strong></div>
            <div>Vitamin A: <strong>${p.vitaminADate ? fmtMDY(p.vitaminADate) : '—'}</strong></div>
          </div>
          <div style="font-size:0.8rem;line-height:1.6;margin-bottom:10px;">
            <div>Iron w/ Folic Acid 1st Month: <strong>${getPpIron('1st').date ? fmtMDY(getPpIron('1st').date) + ' (' + (getPpIron('1st').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
            <div>Iron w/ Folic Acid 2nd Month: <strong>${getPpIron('2nd').date ? fmtMDY(getPpIron('2nd').date) + ' (' + (getPpIron('2nd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
            <div>Iron w/ Folic Acid 3rd Month: <strong>${getPpIron('3rd').date ? fmtMDY(getPpIron('3rd').date) + ' (' + (getPpIron('3rd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
          </div>
          ${p.remarks ? `<div style="font-size:0.8rem;"><strong>Remarks:</strong> ${esc(p.remarks)}</div>` : ''}
        </div>

      </div>
      </div>
    `, { size: 'xl' });
  },

  // ──────────────────────────────────────────────────────────────
  // EDIT MATERNAL CARE RECORD (ALL 7 SECTIONS)
  // ──────────────────────────────────────────────────────────────
  showEditPrenatalModal(patientId, routeKey, startTab = 1) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    window._maternalActiveTab = { ep: startTab };

    const getIron = (lbl) => (p.ironFolicAcid || []).find(x => x.visitLabel === lbl) || {};
    const getCalc = (lbl) => (p.calciumCarbonate || []).find(x => x.visitLabel === lbl) || {};
    const getImm = (lbl) => (p.immunizations || []).find(x => x.doseLabel === lbl) || {};
    const getPpIron = (lbl) => (p.postpartumIronFolicAcid || []).find(x => x.monthLabel === lbl) || {};
    const getPpChk = (lbl) => (p.postpartumCheckups || []).find(x => x.label === lbl) || {};
    const del = p.delivery || {};

    const isMiNA = !p.middleInitial || p.middleInitial === 'N/A';

    UI.showModal(`
      <div class="maternal-modal-header">
        <div class="maternal-modal-header-left">
          <div class="maternal-modal-pill">
            <i class="ph-bold ph-stethoscope"></i> MATERNAL CLINICAL RECORD &middot; DOH FORM 1
          </div>
          <h3 class="maternal-modal-title">Edit Maternal Record &mdash; ${esc(p.name)}</h3>
          <p class="maternal-modal-sub">Comprehensive clinical record across all 7 stages of pregnancy, delivery, and postpartum monitoring</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <!-- Navigation Tabs -->
      <div class="maternal-tabs-bar">
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 1 ? 'active' : ''}" data-tab="1" onclick="Pages.switchMaternalTab(1, this, 'ep')"><i class="ph-bold ph-user"></i> 1. Client Info</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 2 ? 'active' : ''}" data-tab="2" onclick="Pages.switchMaternalTab(2, this, 'ep')"><i class="ph-bold ph-baby"></i> 2. Obstetric History</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 3 ? 'active' : ''}" data-tab="3" onclick="Pages.switchMaternalTab(3, this, 'ep')"><i class="ph-bold ph-pill"></i> 3. Prenatal Care</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 4 ? 'active' : ''}" data-tab="4" onclick="Pages.switchMaternalTab(4, this, 'ep')"><i class="ph-bold ph-shield-check"></i> 4. Immunization &amp; Surveillance</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 5 ? 'active' : ''}" data-tab="5" onclick="Pages.switchMaternalTab(5, this, 'ep')"><i class="ph-bold ph-flask"></i> 5. Lab Screening</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 6 ? 'active' : ''}" data-tab="6" onclick="Pages.switchMaternalTab(6, this, 'ep')"><i class="ph-bold ph-sparkle"></i> 6. Delivery Outcome</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 7 ? 'active' : ''}" data-tab="7" onclick="Pages.switchMaternalTab(7, this, 'ep')"><i class="ph-bold ph-heart"></i> 7. Postpartum Care</button>
      </div>

      <form onsubmit="Pages.updatePrenatal(event,'${p.id}','${routeKey}')" novalidate>
        
        <!-- SECTION 1 -->
        <div id="ep-tab-1" class="ep-tab-pane" style="${startTab === 1 ? '' : 'display:none;'}">
          <!-- 1A: Registration Details -->
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-identification-card"></i> Section 1A &middot; Registration Details
              </div>
              <span class="maternal-card-badge">Record Header</span>
            </div>
            <div class="form-row">
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Date of Registration (Format: mm/dd/yy)</label>
                <input type="date" class="maternal-input" id="ep-reg-date" value="${p.dateOfRegistration || (p.createdAt ? p.createdAt.split('T')[0] : '')}" max="${todayStr()}">
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Family Serial No. (FSN)</label>
                <input type="text" class="maternal-input" id="ep-family-no" maxlength="30" value="${esc(p.familySerialNo || '')}" placeholder="e.g., FSN-2026-001">
              </div>
            </div>
          </div>

          <!-- 1B: Patient Identity & Demographics -->
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-user-circle"></i> Section 1B &middot; Patient Identity &amp; Residence
              </div>
              <span class="maternal-card-badge">Demographics</span>
            </div>
            <div class="maternal-name-row">
              <div class="form-group" style="margin-bottom:0;">
                <div class="maternal-label-wrapper">
                  <label class="maternal-label" style="margin:0;">First Name <span class="req">*</span></label>
                </div>
                <input type="text" class="maternal-input" id="ep-fname" maxlength="50" value="${esc(p.firstName || p.name || '')}" required placeholder="e.g., Maria" oninput="this.value=this.value.replace(/[0-9]/g,'')">
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <div class="maternal-label-wrapper" style="justify-content:space-between;">
                  <label class="maternal-label" style="margin:0;white-space:nowrap;">Middle Name</label>
                  <label class="maternal-na-pill" style="margin:0;">
                    <input type="checkbox" id="ep-mi-na" ${isMiNA ? 'checked' : ''} onchange="Pages.toggleMiddleInitialNA(this, 'ep-mi')"> N/A
                  </label>
                </div>
                <input type="text" class="maternal-input" id="ep-mi" maxlength="50" value="${esc(isMiNA ? 'N/A' : p.middleInitial || '')}" ${isMiNA ? 'disabled style="opacity:0.6;background-color:#f1f5f9;"' : ''} placeholder="e.g., Santos" oninput="this.value=this.value.replace(/[0-9]/g,'')">
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <div class="maternal-label-wrapper">
                  <label class="maternal-label" style="margin:0;">Last Name <span class="req">*</span></label>
                </div>
                <input type="text" class="maternal-input" id="ep-lname" maxlength="50" value="${esc(p.lastName || '')}" required placeholder="e.g., Dela Cruz" oninput="this.value=this.value.replace(/[0-9]/g,'')">
              </div>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Address / Purok <span class="req">*</span></label>
              <input type="text" class="maternal-input" id="ep-address" maxlength="120" value="${esc(p.address || '')}" required placeholder="e.g., Purok 1, Purok 2">
            </div>
          </div>

          <!-- 1C: Age & Classification -->
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-calendar"></i> Section 1C &middot; Age &amp; Classification
              </div>
              <span class="maternal-card-badge">Demographics</span>
            </div>

            <div class="form-row-3" style="align-items:flex-start;margin-bottom:14px;">
              <!-- AGE INPUT FIRST (NUMERIC TEXT, NO SPINNER/DROPDOWN ARROWS) -->
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Age (years) <span class="req">*</span></label>
                <input type="text" inputmode="numeric" pattern="[0-9]*" class="maternal-input" id="ep-age" maxlength="2" value="${p.age || ''}" placeholder="10–60" oninput="this.value=this.value.replace(/[^0-9]/g,'');if(parseInt(this.value,10)>60)this.value='60';Pages.handleAgeInput(this.value, 'ep')">
              </div>

              <!-- AGE CATEGORY (AUTO-SORTED & LOCKED) -->
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Age Category (DOH) <span class="req">*</span></label>
                <input type="text" class="maternal-input" id="ep-age-cat" readonly tabindex="-1" value="${esc(p.ageCategory || (p.age ? Pages.calcAgeCategory(p.age).category : ''))}" placeholder="Determined by age" style="background:#f8fafc;cursor:not-allowed;font-weight:600;color:#0f172a;" title="Determined automatically by age">
              </div>

              <!-- SOCIO-ECONOMIC STATUS -->
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Socio-Economic Status</label>
                <select class="maternal-select" id="ep-ses">
                  <option value="">Select Socio-Economic Status…</option>
                  <option value="NHTS" ${p.socioEconomicStatus === 'NHTS' ? 'selected' : ''}>NHTS</option>
                  <option value="Non-NHTS" ${p.socioEconomicStatus === 'Non-NHTS' ? 'selected' : ''}>Non-NHTS</option>
                </select>
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Patient Clinical Status</label>
              <select class="maternal-select" id="ep-status">
                <option value="Active"    ${p.status === 'Active' ? 'selected' : ''}>Active (Ongoing Pregnancy)</option>
                <option value="High-Risk" ${p.status === 'High-Risk' ? 'selected' : ''}>High-Risk (Requires Close Monitoring)</option>
                <option value="Delivered" ${p.status === 'Delivered' ? 'selected' : ''}>Delivered (Postpartum Follow-up)</option>
              </select>
            </div>
          </div>
        </div>

        <!-- SECTION 2 -->
        <div id="ep-tab-2" class="ep-tab-pane" style="${startTab === 2 ? '' : 'display:none;'}">
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-baby"></i> Section 2 &middot; Obstetric History
              </div>
              <span class="maternal-card-badge">Gestational Parameters</span>
            </div>
            <div class="form-row" style="margin-bottom:14px;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">LMP (Last Menstrual Period)</label>
                <input type="date" class="maternal-input" id="ep-lmp" value="${p.lmp || ''}" max="${todayStr()}" onchange="Pages._autoEDD('ep')">
                <span style="font-size:0.72rem;color:#64748b;margin-top:4px;display:block;">Auto-calculates EDC (+280 days)</span>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">EDC (Estimated Date of Confinement)</label>
                <input type="date" class="maternal-input" id="ep-edc" value="${p.edc || p.edd || ''}" title="Auto-calculated from LMP (+280 days), can be manually adjusted">
                <span style="font-size:0.72rem;color:#64748b;margin-top:4px;display:block;">Can be fine-tuned based on ultrasound</span>
              </div>
            </div>
            <div class="form-row" style="margin-bottom:0;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Gravida (G) &mdash; Total Pregnancies <span class="req">*</span></label>
                <input type="number" class="maternal-input" id="ep-gravida" value="${p.gravida || 1}" required min="1" max="25">
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Para (P) &mdash; Viable Births <span class="req">*</span></label>
                <input type="number" class="maternal-input" id="ep-para" value="${p.para || 0}" required min="0" max="25">
              </div>
            </div>
          </div>
        </div>

        <!-- SECTION 3 -->
        <div id="ep-tab-3" class="ep-tab-pane" style="display:none;">
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-pill"></i> Section 3A &middot; Nutritional Assessment &amp; Directives
              </div>
              <span class="maternal-card-badge">Maternal Health</span>
            </div>
            <div class="form-row-3" style="margin-bottom:0;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Nutritional Assessment (BMI 1st Trim)</label>
                <select class="maternal-select" id="ep-bmi">
                  <option value="">Select BMI Category…</option>
                  <option value="Low <18.5" ${p.nutritionalAssessmentBMI === 'Low <18.5' ? 'selected' : ''}>Low &lt;18.5</option>
                  <option value="Normal 18.5-22.9" ${p.nutritionalAssessmentBMI === 'Normal 18.5-22.9' ? 'selected' : ''}>Normal 18.5-22.9</option>
                  <option value="High ≥23.0" ${p.nutritionalAssessmentBMI === 'High ≥23.0' ? 'selected' : ''}>High &ge;23.0</option>
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Iodine Capsules (1st Visit Date)</label>
                <input type="date" class="maternal-input" id="ep-iodine-date" value="${p.iodineCapsuleDate || ''}" max="${todayStr()}">
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Deworming Tablet Date</label>
                <input type="date" class="maternal-input" id="ep-deworming-date" value="${p.dewormingTabletDate || ''}" max="${todayStr()}">
              </div>
            </div>
          </div>

          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-first-aid"></i> Section 3B &middot; Iron Sulfate with Folic Acid (Visits 1&ndash;4)
              </div>
              <span class="maternal-card-badge">Supplementation</span>
            </div>
            <div style="overflow-x:auto;">
              <table class="table-custom" style="width:100%;font-size:0.83rem;border-collapse:collapse;">
                <thead>
                  <tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;">
                    <th style="padding:8px 12px;font-weight:700;color:#475569;">Visit Milestone</th>
                    <th style="padding:8px 12px;font-weight:700;color:#475569;">Date Given</th>
                    <th style="padding:8px 12px;font-weight:700;color:#475569;">Tablets Dispensed</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Visit 1</span> 1st Visit</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-iron-d1" value="${getIron('1st').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-iron-t1" value="${getIron('1st').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                  <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Visit 2</span> 2nd Visit</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-iron-d2" value="${getIron('2nd').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-iron-t2" value="${getIron('2nd').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                  <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Visit 3</span> 3rd Visit</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-iron-d3" value="${getIron('3rd').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-iron-t3" value="${getIron('3rd').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                  <tr>
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Visit 4</span> 4th Visit</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-iron-d4" value="${getIron('4th').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-iron-t4" value="${getIron('4th').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-shield-plus"></i> Section 3C &middot; Calcium Carbonate (Visits 2&ndash;4)
              </div>
              <span class="maternal-card-badge">Bone Health</span>
            </div>
            <div style="overflow-x:auto;">
              <table class="table-custom" style="width:100%;font-size:0.83rem;border-collapse:collapse;">
                <thead>
                  <tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;">
                    <th style="padding:8px 12px;font-weight:700;color:#475569;">Visit Milestone</th>
                    <th style="padding:8px 12px;font-weight:700;color:#475569;">Date Given</th>
                    <th style="padding:8px 12px;font-weight:700;color:#475569;">Tablets Dispensed</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Visit 2</span> 2nd Visit</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-calc-d2" value="${getCalc('2nd').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-calc-t2" value="${getCalc('2nd').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                  <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Visit 3</span> 3rd Visit</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-calc-d3" value="${getCalc('3rd').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-calc-t3" value="${getCalc('3rd').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                  <tr>
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Visit 4</span> 4th Visit</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-calc-d4" value="${getCalc('4th').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-calc-t4" value="${getCalc('4th').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- SECTION 4 -->
        <div id="ep-tab-4" class="ep-tab-pane" style="display:none;">
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-syringe"></i> Section 4A &middot; Tetanus Toxoid / Td Immunization Doses
              </div>
              <span class="maternal-card-badge">EPI Vaccine Schedule</span>
            </div>
            <div class="form-row-3" style="margin-bottom:12px;">
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Td1 / TT1 Date</label><input type="date" class="maternal-input" id="ep-imm-td1" value="${getImm('Td1/TT1').dateGiven || ''}" max="${todayStr()}"></div>
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Td2 / TT2 Date</label><input type="date" class="maternal-input" id="ep-imm-td2" value="${getImm('Td2/TT2').dateGiven || ''}" max="${todayStr()}"></div>
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Td3 / TT3 Date</label><input type="date" class="maternal-input" id="ep-imm-td3" value="${getImm('Td3/TT3').dateGiven || ''}" max="${todayStr()}"></div>
            </div>
            <div class="form-row-3" style="margin-bottom:0;">
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Td4 / TT4 Date</label><input type="date" class="maternal-input" id="ep-imm-td4" value="${getImm('Td4/TT4').dateGiven || ''}" max="${todayStr()}"></div>
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Td5 / TT5 Date</label><input type="date" class="maternal-input" id="ep-imm-td5" value="${getImm('Td5/TT5').dateGiven || ''}" max="${todayStr()}"></div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">FIM Status (Fully Immunized Mother)</label>
                <select class="maternal-select" id="ep-fim">
                  <option value="">Select FIM Status…</option>
                  <option value="Check" ${p.fimStatus === 'Check' ? 'selected' : ''}>Check (✓ Fully Immunized)</option>
                  <option value="Cross" ${p.fimStatus === 'Cross' ? 'selected' : ''}>Cross (✗ Not Fully Immunized)</option>
                </select>
              </div>
            </div>
          </div>

          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-shield-warning"></i> Section 4B &middot; Infectious Disease Surveillance
              </div>
              <span class="maternal-card-badge">STI &amp; Viral Panel</span>
            </div>
            <div class="form-row" style="margin-bottom:12px;">
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Syphilis Screening Date</label><input type="date" class="maternal-input" id="ep-syph-d" value="${p.syphilisScreeningDate || ''}" max="${todayStr()}"></div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Syphilis Result</label>
                <select class="maternal-select" id="ep-syph-r">
                  <option value="">Select Result…</option>
                  <option value="Positive" ${p.syphilisResult === 'Positive' ? 'selected' : ''}>Positive</option>
                  <option value="Negative" ${p.syphilisResult === 'Negative' ? 'selected' : ''}>Negative</option>
                </select>
              </div>
            </div>
            <div class="form-row" style="margin-bottom:12px;">
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Hepatitis B Screening Date</label><input type="date" class="maternal-input" id="ep-hepb-d" value="${p.hepatitisBScreeningDate || ''}" max="${todayStr()}"></div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Hepatitis B (HBsAg Test) Result</label>
                <select class="maternal-select" id="ep-hepb-r">
                  <option value="">Select Result…</option>
                  <option value="Positive" ${p.hepatitisBResult === 'Positive' ? 'selected' : ''}>Positive</option>
                  <option value="Negative" ${p.hepatitisBResult === 'Negative' ? 'selected' : ''}>Negative</option>
                </select>
              </div>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">HIV Screening Date</label>
              <input type="date" class="maternal-input" id="ep-hiv-d" value="${p.hivScreeningDate || ''}" max="${todayStr()}">
            </div>
          </div>
        </div>

        <!-- SECTION 5 -->
        <div id="ep-tab-5" class="ep-tab-pane" style="display:none;">
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-drop"></i> Section 5A &middot; Gestational Diabetes Mellitus (GDM)
              </div>
              <span class="maternal-card-badge">Endocrine Diagnostic</span>
            </div>
            <div class="form-row" style="margin-bottom:0;">
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Date Screened</label><input type="date" class="maternal-input" id="ep-gdm-d" value="${p.gestationalDiabetesDate || ''}" max="${todayStr()}"></div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Result</label>
                <select class="maternal-select" id="ep-gdm-r">
                  <option value="">Select Result…</option>
                  <option value="Positive" ${p.gestationalDiabetesResult === 'Positive' ? 'selected' : ''}>Positive</option>
                  <option value="Negative" ${p.gestationalDiabetesResult === 'Negative' ? 'selected' : ''}>Negative</option>
                </select>
              </div>
            </div>
          </div>

          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-test-tube"></i> Section 5B &middot; CBC / Hemoglobin &amp; Hematocrit Count
              </div>
              <span class="maternal-card-badge">Hematology Panel</span>
            </div>
            <div class="form-row-3" style="margin-bottom:0;">
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Date Screened</label><input type="date" class="maternal-input" id="ep-cbc-d" value="${p.cbcHgbHctDate || ''}" max="${todayStr()}"></div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Result</label>
                <select class="maternal-select" id="ep-cbc-r">
                  <option value="">Select Result…</option>
                  <option value="w/ anemia" ${p.cbcHgbHctResult === 'w/ anemia' ? 'selected' : ''}>With Anemia</option>
                  <option value="w/o anemia" ${p.cbcHgbHctResult === 'w/o anemia' ? 'selected' : ''}>Without Anemia</option>
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Given Iron</label><input type="text" class="maternal-input" id="ep-cbc-iron" value="${esc(p.givenIron || '')}" placeholder="e.g., Yes, 60 tabs"></div>
            </div>
          </div>
        </div>

        <!-- SECTION 6 -->
        <div id="ep-tab-6" class="ep-tab-pane" style="display:none;">
          <!-- 6A: Childbirth & Delivery Record -->
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-baby"></i> Section 6A &middot; Delivery &amp; Childbirth Record
              </div>
              <span class="maternal-card-badge">Childbirth Registry</span>
            </div>
            <div class="form-row" style="margin-bottom:14px;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Date of Delivery</label>
                <input type="date" class="maternal-input" id="ep-del-date" value="${del.deliveryDate || del.date || ''}" max="${todayStr()}">
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Time of Delivery</label>
                <input type="time" class="maternal-input" id="ep-del-time" value="${del.deliveryTime || ''}">
              </div>
            </div>
            <div class="form-row-3" style="margin-bottom:0;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Type of Delivery</label>
                <select class="maternal-select" id="ep-del-type">
                  <option value="">Select Type…</option>
                  <option value="Vaginal Delivery" ${del.deliveryType === 'Vaginal Delivery' || del.type === 'Vaginal Delivery' || del.type === 'Normal Spontaneous Delivery' ? 'selected' : ''}>Vaginal Delivery</option>
                  <option value="Caesarian Section" ${del.deliveryType === 'Caesarian Section' || del.type === 'Cesarean Section' ? 'selected' : ''}>Caesarian Section</option>
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Infant Sex</label>
                <select class="maternal-select" id="ep-del-sex">
                  <option value="">Select Sex…</option>
                  <option value="Male" ${del.sex === 'Male' ? 'selected' : ''}>Male</option>
                  <option value="Female" ${del.sex === 'Female' ? 'selected' : ''}>Female</option>
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Birth Weight</label>
                <select class="maternal-select" id="ep-del-bw">
                  <option value="">Select Weight Category…</option>
                  <option value="Low <2,500g" ${del.birthWeight === 'Low <2,500g' ? 'selected' : ''}>Low &lt;2,500g</option>
                  <option value="Normal ≥2,500g" ${del.birthWeight === 'Normal ≥2,500g' ? 'selected' : ''}>Normal &ge;2,500g</option>
                  <option value="Unknown" ${del.birthWeight === 'Unknown' ? 'selected' : ''}>Unknown</option>
                </select>
              </div>
            </div>
          </div>

          <!-- 6B: Pregnancy Outcome & Conclusion -->
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-calendar-check"></i> Section 6B &middot; Pregnancy Outcome &amp; Conclusion
              </div>
              <span class="maternal-card-badge">Gestational Outcome</span>
            </div>
            <div class="form-row" style="margin-bottom:0;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Pregnancy Outcome</label>
                <select class="maternal-select" id="ep-del-outcome">
                  <option value="">Select Outcome…</option>
                  <option value="Full Term" ${del.outcome === 'Full Term' ? 'selected' : ''}>Full Term</option>
                  <option value="Pre-term" ${del.outcome === 'Pre-term' ? 'selected' : ''}>Pre-term</option>
                  <option value="Fetal Death" ${del.outcome === 'Fetal Death' ? 'selected' : ''}>Fetal Death</option>
                  <option value="Miscarriage" ${del.outcome === 'Miscarriage' || del.outcome === 'Abortion/Miscarriage' ? 'selected' : ''}>Miscarriage</option>
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="maternal-label">Date Pregnancy Concluded (Format: mm/dd/yy)</label>
                <input type="date" class="maternal-input" id="ep-del-term-d" value="${del.dateTerminated || ''}" max="${todayStr()}" title="Date pregnancy concluded or ended (e.g., miscarriage or completed delivery)">
              </div>
            </div>
          </div>
        </div>

        <!-- SECTION 7 -->
        <div id="ep-tab-7" class="ep-tab-pane" style="display:none;">
          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-heart-straight"></i> Section 7A &middot; Postpartum Clinical Check-ups
              </div>
              <span class="maternal-card-badge">DOH Postnatal Milestones</span>
            </div>
            <div class="form-row" style="margin-bottom:0;">
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Within 24 hours after delivery (Date)</label><input type="date" class="maternal-input" id="ep-pp-check-24h" value="${getPpChk('Within 24 hours').date || ''}" max="${todayStr()}"></div>
              <div class="form-group" style="margin-bottom:0;"><label class="maternal-label">Within 7 days after delivery (Date)</label><input type="date" class="maternal-input" id="ep-pp-check-7d" value="${getPpChk('Within 7 days').date || ''}" max="${todayStr()}"></div>
            </div>
          </div>

          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-pill"></i> Section 7B &middot; Postpartum Micronutrient Supplementation
              </div>
              <span class="maternal-card-badge">Lactation Nutrition</span>
            </div>
            <div style="overflow-x:auto;margin-bottom:14px;">
              <table class="table-custom" style="width:100%;font-size:0.83rem;border-collapse:collapse;">
                <thead>
                  <tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;">
                    <th style="padding:8px 12px;font-weight:700;color:#475569;">Postpartum Milestone</th>
                    <th style="padding:8px 12px;font-weight:700;color:#475569;">Date Given</th>
                    <th style="padding:8px 12px;font-weight:700;color:#475569;">Tablets Dispensed</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Month 1</span> 1st Month Postpartum</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-pp-iron-d1" value="${getPpIron('1st').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-pp-iron-t1" value="${getPpIron('1st').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                  <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Month 2</span> 2nd Month Postpartum</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-pp-iron-d2" value="${getPpIron('2nd').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-pp-iron-t2" value="${getPpIron('2nd').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                  <tr>
                    <td style="padding:8px 12px;font-weight:600;color:#0e382c;"><span class="badge badge-admin" style="font-size:0.7rem;">Month 3</span> 3rd Month Postpartum</td>
                    <td style="padding:8px 12px;"><input type="date" class="maternal-input" style="height:36px;" id="ep-pp-iron-d3" value="${getPpIron('3rd').date || ''}" max="${todayStr()}"></td>
                    <td style="padding:8px 12px;"><input type="number" class="maternal-input" style="height:36px;" id="ep-pp-iron-t3" value="${getPpIron('3rd').tabletsGiven || ''}" min="0" placeholder="Number of Tablets"></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Vitamin A (Date Given)</label>
              <input type="date" class="maternal-input" id="ep-pp-vita-d" value="${p.vitaminADate || ''}" max="${todayStr()}">
            </div>
          </div>

          <div class="maternal-form-card">
            <div class="maternal-card-head">
              <div class="maternal-card-title">
                <i class="ph-bold ph-note-pencil"></i> Section 7C &middot; Remarks &amp; Clinical Observations
              </div>
              <span class="maternal-card-badge">Notes</span>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <textarea class="maternal-textarea" id="ep-remarks" rows="3" placeholder="Additional observations, clinical concerns, or postpartum follow-up instructions…">${esc(p.remarks || '')}</textarea>
            </div>
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:16px;border-top:1px solid #f1f5f9;">
          <button type="button" class="btn-maternal-cancel" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i> Cancel</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-outline" id="ep-prev-btn" style="${startTab > 1 ? 'inline-flex' : 'none'};align-items:center;gap:6px;border-radius:10px;font-weight:600;" onclick="Pages.prevMaternalTab('ep')"><i class="ph-bold ph-arrow-left"></i> Previous</button>
            <button type="button" class="btn btn-outline" id="ep-next-btn" style="${startTab < 7 ? 'inline-flex' : 'none'};align-items:center;gap:6px;border-radius:10px;font-weight:600;" onclick="Pages.nextMaternalTab('ep')">Next Section <i class="ph-bold ph-arrow-right"></i></button>
            <button type="submit" class="btn-maternal-primary"><i class="ph-bold ph-check"></i> Save Changes</button>
          </div>
        </div>
      </form>`, { size: 'xl' });

    // Initialize auto-sort feedback pill with current patient age
    setTimeout(() => {
      Pages.handleAgeInput(p.age || '', 'ep');
    }, 50);

    if (startTab !== 1) {
      setTimeout(() => {
        const modal = document.querySelector('.modal');
        const activeBtn = modal?.querySelector(`.ep-tab-btn[data-tab="${startTab}"]`);
        if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
          activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
      }, 50);
    }
    if (window.Concurrency) Concurrency.acquire('prenatal', patientId, p.writeTS || p.updatedAt || null);
  },

  // ──────────────────────────────────────────────────────────────
  // UPDATE MATERNAL RECORD
  // ──────────────────────────────────────────────────────────────
  async updatePrenatal(e, patientId, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }

    const data = Pages._extractMaternalFormData('ep');
    if (window.Concurrency && Concurrency.getExpectedWriteTS()) {
      data.expectedWriteTS = Concurrency.getExpectedWriteTS();
    }
    const customStatus = document.getElementById('ep-status')?.value;
    if (customStatus) data.status = customStatus;

    if (!data.firstName || !data.lastName) {
      UI.toast('Please provide First Name and Last Name.', 'error');
      Pages.switchMaternalTab(1, null, 'ep');
      if (!data.firstName) document.getElementById('ep-fname')?.focus();
      else document.getElementById('ep-lname')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }
    if (!data.address) {
      UI.toast('Please provide Address / Purok.', 'error');
      Pages.switchMaternalTab(1, null, 'ep');
      document.getElementById('ep-address')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }
    if (data.age != null && data.age !== '' && (data.age < 10 || data.age > 60)) {
      UI.toast('Maternal age must be between 10 and 60 years.', 'error');
      Pages.switchMaternalTab(1, null, 'ep');
      document.getElementById('ep-age')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }
    if (!data.age && !data.ageCategory) {
      UI.toast('Please provide maternal age or age category.', 'error');
      Pages.switchMaternalTab(1, null, 'ep');
      document.getElementById('ep-age')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }

    if (data.dateOfRegistration && data.dateOfRegistration > todayStr()) {
      UI.toast('Date of registration cannot be tomorrow or in the future.', 'error');
      Pages.switchMaternalTab(1, null, 'ep');
      document.getElementById('ep-reg-date')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }
    if (data.lmp && data.lmp > todayStr()) {
      UI.toast('Last Menstrual Period (LMP) cannot be in the future.', 'error');
      Pages.switchMaternalTab(2, null, 'ep');
      document.getElementById('ep-lmp')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }
    if (data.lmp && data.status !== 'Delivered' && !data.delivery?.deliveryDate && daysDiff(data.lmp, new Date()) > 308) {
      UI.toast('LMP date cannot be more than 44 weeks ago for active pregnancy.', 'error');
      Pages.switchMaternalTab(2, null, 'ep');
      document.getElementById('ep-lmp')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }
    if (data.gravida != null && data.para != null && Number(data.para) > Number(data.gravida)) {
      UI.toast('Para (viable births) cannot exceed Gravida (total pregnancies).', 'error');
      Pages.switchMaternalTab(2, null, 'ep');
      document.getElementById('ep-para')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }
    if (data.delivery?.deliveryDate && data.delivery.deliveryDate > todayStr()) {
      UI.toast('Date of delivery cannot be tomorrow or in the future.', 'error');
      Pages.switchMaternalTab(6, null, 'ep');
      document.getElementById('ep-del-date')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }
    if (data.delivery?.dateTerminated && data.delivery.dateTerminated > todayStr()) {
      UI.toast('Date pregnancy concluded cannot be tomorrow or in the future.', 'error');
      Pages.switchMaternalTab(6, null, 'ep');
      document.getElementById('ep-del-term-d')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }

    try {
      await API.put('/prenatal/' + patientId, data);
      UI.closeModal();
      UI.toast('Maternal record updated successfully!', 'success');
      await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
    }
  },

  archivePrenatal(patientId, routeKey) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    UI.confirm('Archive Patient', `Archive "${p.name}"? This will remove them from the active list.`, async () => {
      try {
        await API.put('/prenatal/' + patientId + '/archive');
        UI.toast(`"${p.name}" archived.`, 'success');
        await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      }
    });
  },

  // ──────────────────────────────────────────────────────────────
  // LOG PRENATAL CHECK-UP VISIT
  // ──────────────────────────────────────────────────────────────
  async showLogVisitModal(patientId, routeKey) {
    let p = (State.cache.prenatal || []).find(x => x.id === patientId || String(x._id) === patientId)
      || (State.cache.archivedPrenatal || []).find(x => x.id === patientId || String(x._id) === patientId)
      || (State.cache.allPrenatal || []).find(x => x.id === patientId || String(x._id) === patientId);
    if (!p) {
      try {
        const res = await API.get('/prenatal/' + patientId);
        p = res.record || res.patient || res;
        if (p) p.id = p.id || String(p._id);
      } catch (err) {
        UI.toast('Patient not found.', 'error');
        return;
      }
    }
    if (!p) return;

    const session = Auth.getSession() || {};
    const defaultExaminer = session.name || session.username || 'Rural Health Midwife';
    const cfg = Pages.getPrenatalScheduleConfig();
    const curAog = p.lmp ? calcAOG(p.lmp) : 0;
    let nextWeeks = cfg.tri1IntervalWeeks || 4;
    let targetMilestone = 'Visit 2 (14–27 wks Anatomy)';
    if (curAog >= 36) { nextWeeks = cfg.termIntervalWeeks || 1; targetMilestone = 'Visit 4+ (36+ wks Pre-delivery)'; }
    else if (curAog >= 28) { nextWeeks = cfg.tri3IntervalWeeks || 2; targetMilestone = 'Visit 3 (28–36 wks Monitoring)'; }
    else if (curAog >= 14) { nextWeeks = cfg.tri2IntervalWeeks || 4; targetMilestone = 'Visit 2 (14–27 wks Anatomy)'; }
    if (p.highRisk) nextWeeks = Math.min(nextWeeks, cfg.highRiskIntervalWeeks || 1);
    const suggestedNextDate = new Date(Date.now() + nextWeeks * 7 * 86400000).toISOString().split('T')[0];

    UI.showModal(`
      <div class="maternal-modal-header">
        <div class="maternal-modal-header-left">
          <div class="maternal-modal-pill">
            <i class="ph-bold ph-clipboard-text"></i> CLINICAL CONSULTATION ENCOUNTER
          </div>
          <h3 class="maternal-modal-title">Log Prenatal Check-up Visit &mdash; ${esc(p.name)}</h3>
          <p class="maternal-modal-sub">FSN: <strong>${esc(p.familySerialNo || '—')}</strong> &middot; Current AOG: <strong>${curAog ? curAog + ' wks' : '—'}</strong> &middot; Gravida: <strong>${p.gravida || 1}</strong> &middot; Para: <strong>${p.para || 0}</strong></p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <form onsubmit="Pages.addVisit(event,'${p.id || p._id}','${routeKey}')" novalidate style="max-height:75vh;overflow-y:auto;padding-right:4px;">
        
        <!-- SECTION 1: VISIT & MATERNAL VITALS -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-activity"></i> 1. Visit Date, Trimester &amp; Maternal Vitals
            </div>
            <span class="maternal-card-badge">Vitals</span>
          </div>
          <div class="form-row-3" style="margin-bottom:12px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Visit Date <span class="req">*</span></label>
              <input type="date" class="maternal-input" id="lv-date" value="${todayStr()}" required max="${todayStr()}">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Trimester <span class="req">*</span></label>
              <select class="maternal-select" id="lv-trimester" required>
                <option value="1st" ${curAog < 14 ? 'selected' : ''}>1st Trimester (&lt; 14 wks)</option>
                <option value="2nd" ${curAog >= 14 && curAog < 28 ? 'selected' : ''}>2nd Trimester (14–27 wks)</option>
                <option value="3rd" ${curAog >= 28 ? 'selected' : ''}>3rd Trimester (≥ 28 wks)</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">AOG (weeks) <span class="req">*</span></label>
              <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" class="maternal-input" id="lv-aog" value="${curAog}" required placeholder="0–45" oninput="this.value=this.value.replace(/[^0-9]/g,'');if(parseInt(this.value,10)>45)this.value='45';">
            </div>
          </div>
          <div class="form-row" style="margin-bottom:0;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Blood Pressure (mmHg) <span class="req">*</span></label>
              <input type="text" inputmode="numeric" maxlength="7" class="maternal-input" id="lv-bp" required placeholder="120/80" oninput="let v=this.value.replace(/[^0-9/]/g,'');const p=v.split('/');if(p.length>2)v=p[0]+'/'+p.slice(1).join('');if(!v.includes('/')&&v.length>3)v=v.slice(0,3)+'/'+v.slice(3,6);this.value=v;">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Weight (kg) <span class="req">*</span></label>
              <input type="text" inputmode="decimal" maxlength="5" class="maternal-input" id="lv-weight" required placeholder="55.0" oninput="let v=this.value.replace(/[^0-9.]/g,'');const p=v.split('.');if(p.length>2)v=p[0]+'.'+p.slice(1).join('');if(parseFloat(v)>200)v='200';this.value=v;">
            </div>
          </div>
        </div>

        <!-- SECTION 2: OBSTETRIC & FETAL ASSESSMENT -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-heart"></i> 2. Obstetric &amp; Fetal Assessment
            </div>
            <span class="maternal-card-badge">Fetal Health</span>
          </div>
          <div class="form-row-3" style="margin-bottom:12px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Fundal Height (cm) <span class="req">*</span></label>
              <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" class="maternal-input" id="lv-fh" required placeholder="0–55" oninput="this.value=this.value.replace(/[^0-9]/g,'');if(parseInt(this.value,10)>55)this.value='55';">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Fetal Heart Rate (bpm) <span class="req">*</span></label>
              <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" class="maternal-input" id="lv-fhr" required placeholder="60–220" oninput="this.value=this.value.replace(/[^0-9]/g,'');if(parseInt(this.value,10)>220)this.value='220';">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Fetal Presentation</label>
              <select class="maternal-select" id="lv-presentation">
                <option value="Cephalic" selected>Cephalic / Vertex</option>
                <option value="Breech">Breech</option>
                <option value="Transverse">Transverse Lie</option>
                <option value="Floating">Floating / Not Engaged</option>
                <option value="Engaged">Engaged</option>
              </select>
            </div>
          </div>
          <div class="form-row" style="margin-bottom:0;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Danger Signs &amp; Clinical Alerts</label>
              <select class="maternal-select" id="lv-danger-signs">
                <option value="None" selected>None / Normal</option>
                <option value="Vaginal bleeding / Spotting">Vaginal bleeding / Spotting</option>
                <option value="Severe headache / Blurring of vision">Severe headache / Blurring of vision</option>
                <option value="High BP / Pre-eclampsia warning (≥140/90)">High BP / Pre-eclampsia warning (≥140/90)</option>
                <option value="Severe abdominal / epigastric pain">Severe abdominal / epigastric pain</option>
                <option value="Severe pedal or facial edema">Severe pedal or facial edema</option>
                <option value="Decreased or absent fetal movements">Decreased or absent fetal movements</option>
                <option value="Premature rupture of membranes (leaking fluid)">Premature rupture of membranes (leaking fluid)</option>
                <option value="Persistent fever / chills">Persistent fever / chills</option>
                <option value="Persistent vomiting / dehydration">Persistent vomiting / dehydration</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Attending Examiner / Health Worker <span class="req">*</span></label>
              <input type="text" class="maternal-input" id="lv-given-by" value="${esc(defaultExaminer)}" required placeholder="e.g. Maria Clara, RHM">
            </div>
          </div>
        </div>

        <!-- SECTION 3: MICRONUTRIENT SUPPLEMENTS & IMMUNIZATION DISPENSED -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-pill"></i> 3. Supplements &amp; Vaccines Dispensed
            </div>
            <span class="maternal-card-badge">Dispensing</span>
          </div>
          <div class="form-row-3" style="margin-bottom:12px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Iron Folic Acid (tablets)</label>
              <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" class="maternal-input" id="lv-ifa-tabs" value="30" placeholder="0–180" oninput="this.value=this.value.replace(/[^0-9]/g,'');if(parseInt(this.value,10)>180)this.value='180';">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Calcium Carbonate (tablets)</label>
              <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" class="maternal-input" id="lv-calc-tabs" value="30" placeholder="0–180" oninput="this.value=this.value.replace(/[^0-9]/g,'');if(parseInt(this.value,10)>180)this.value='180';">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Tetanus Toxoid / Td Dose</label>
              <select class="maternal-select" id="lv-td-dose">
                <option value="">None Given</option>
                <option value="Td1/TT1">Td1 / TT1</option>
                <option value="Td2/TT2">Td2 / TT2</option>
                <option value="Td3/TT3">Td3 / TT3</option>
                <option value="Td4/TT4">Td4 / TT4</option>
                <option value="Td5/TT5">Td5 / TT5</option>
              </select>
            </div>
          </div>
          <div style="display:flex;gap:18px;margin-top:8px;flex-wrap:wrap;font-size:0.83rem;">
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;color:#0e382c;">
              <input type="checkbox" id="lv-iodine-chk" style="width:15px;height:15px;accent-color:#0e382c;"> <span>Iodine Capsule Dispensed (1st Visit)</span>
            </label>
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;color:#0e382c;">
              <input type="checkbox" id="lv-deworm-chk" style="width:15px;height:15px;accent-color:#0e382c;"> <span>Deworming Tablet Given (2nd / 3rd Trim)</span>
            </label>
          </div>
        </div>

        <!-- SECTION 4: CLINICAL FINDINGS & REMARKS -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-note-pencil"></i> 4. Clinical Findings, Diagnosis &amp; Management Notes
            </div>
            <span class="maternal-card-badge">Notes</span>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <textarea class="maternal-textarea" id="lv-remarks" rows="2" placeholder="e.g. Normal fetal heart rate and growth. Advised on adequate hydration, balanced diet, and danger sign precautions."></textarea>
          </div>
        </div>

        <!-- SECTION 5: NEXT CHECK-UP APPOINTMENT SCHEDULING -->
        <div class="maternal-form-card" style="border-left:4px solid #10b981;background:#f0fdf4;">
          <div class="maternal-card-head" style="border-bottom-color:#bbf7d0;">
            <div class="maternal-card-title" style="color:#166534;">
              <i class="ph-bold ph-calendar-plus"></i> 5. Next Check-up Appointment Schedule (Recommended: +${nextWeeks} wks)
            </div>
            <span class="maternal-card-badge" style="background:#dcf2e6;color:#15803d;border-color:#bbf7d0;">Cadence Tracking</span>
          </div>
          <div class="form-row" style="margin-bottom:12px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Next Visit Date</label>
              <input type="date" class="maternal-input" id="lv-next-date" value="${p.nextVisitDate || suggestedNextDate}" min="${todayStr()}">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Target Milestone</label>
              <input type="text" class="maternal-input" id="lv-next-label" value="${esc(p.targetVisitLabel || targetMilestone)}">
            </div>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="maternal-label">Directives / Reminders for Next Visit</label>
            <input type="text" class="maternal-input" id="lv-next-notes" value="${esc(p.scheduledVisitNotes || '')}" placeholder="e.g. Bring laboratory urinalysis and ultrasound result">
          </div>
        </div>

        <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:16px;border-top:1px solid #f1f5f9;">
          <button type="button" class="btn-maternal-cancel" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i> Cancel</button>
          <button type="submit" class="btn-maternal-primary"><i class="ph-bold ph-calendar-check"></i> Save Visit &amp; Schedule</button>
        </div>
      </form>`);
    if (window.Concurrency) Concurrency.acquire('prenatal', p.id || p._id, p.writeTS || p.updatedAt || null);
    if (window.lucide) lucide.createIcons();
  },

  async addVisit(e, patientId, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }

    const visitDate = document.getElementById('lv-date')?.value || '';
    if (visitDate && visitDate > todayStr()) {
      UI.toast('Visit date cannot be tomorrow or in the future.', 'error');
      document.getElementById('lv-date')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Visit & Schedule'; }
      return;
    }

    const session = Auth.getSession() || {};
    const bpVal = (document.getElementById('lv-bp')?.value || '').trim();
    const bpMatch = bpVal.match(/^(\d{2,3})\/(\d{2,3})$/);
    if (!bpMatch || Number(bpMatch[1]) < 70 || Number(bpMatch[1]) > 250 || Number(bpMatch[2]) < 40 || Number(bpMatch[2]) > 150 || Number(bpMatch[1]) <= Number(bpMatch[2])) {
      UI.toast('Blood Pressure must be valid systolic/diastolic mmHg with systolic > diastolic (e.g. 120/80).', 'error');
      document.getElementById('lv-bp')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Visit & Schedule'; }
      return;
    }
    const aogVal = parseInt(document.getElementById('lv-aog').value) || 0;
    const wtVal = parseFloat(document.getElementById('lv-weight').value) || 0;
    const fhVal = parseInt(document.getElementById('lv-fh').value) || 0;
    const fhrVal = parseInt(document.getElementById('lv-fhr').value) || 0;
    if (aogVal < 1 || aogVal > 45) {
      UI.toast('AOG (weeks) must be between 1 and 45.', 'error');
      document.getElementById('lv-aog')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Visit & Schedule'; }
      return;
    }
    const expectedTrimester = aogVal <= 13 ? '1st' : (aogVal <= 27 ? '2nd' : '3rd');
    const trimEl = document.getElementById('lv-trimester');
    if (trimEl && trimEl.value && trimEl.value !== expectedTrimester) {
      trimEl.value = expectedTrimester;
    }
    if (wtVal < 30 || wtVal > 115) {
      UI.toast('Weight (kg) must be within realistic maternal bounds (30 to 115 kg).', 'error');
      document.getElementById('lv-weight')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Visit & Schedule'; }
      return;
    }
    if (fhVal < 0 || fhVal > 45) {
      UI.toast('Fundal Height (cm) must be between 0 and 45 cm.', 'error');
      document.getElementById('lv-fh')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Visit & Schedule'; }
      return;
    }
    if (fhrVal < 60 || fhrVal > 220) {
      UI.toast('Fetal Heart Rate (bpm) must be between 60 and 220.', 'error');
      document.getElementById('lv-fhr')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Visit & Schedule'; }
      return;
    }
    const ifaTabs = parseInt(document.getElementById('lv-ifa-tabs')?.value) || 0;
    const calcTabs = parseInt(document.getElementById('lv-calc-tabs')?.value) || 0;
    const iodineGiven = !!document.getElementById('lv-iodine-chk')?.checked;
    const dewormingGiven = !!document.getElementById('lv-deworm-chk')?.checked;
    const tetanusDose = document.getElementById('lv-td-dose')?.value || '';
    const presentation = document.getElementById('lv-presentation')?.value || 'Cephalic';
    const dangerSigns = document.getElementById('lv-danger-signs')?.value || 'None';
    const givenBy = document.getElementById('lv-given-by')?.value.trim() || session.name || session.username || 'Rural Health Midwife';
    const remarks = document.getElementById('lv-remarks')?.value.trim() || '';

    const nextVisitDate = document.getElementById('lv-next-date')?.value || '';
    const targetVisitLabel = document.getElementById('lv-next-label')?.value || '';
    const scheduledVisitNotes = document.getElementById('lv-next-notes')?.value || '';

    const visitData = {
      date: document.getElementById('lv-date').value,
      trimester: document.getElementById('lv-trimester').value,
      aog: aogVal,
      aogWeeks: aogVal,
      bp: document.getElementById('lv-bp').value.trim(),
      weight: wtVal,
      weightKg: wtVal,
      fundalHeight: fhVal,
      fundicHeightCm: fhVal,
      fhr: fhrVal,
      fetalHeartTone: fhrVal,
      presentation,
      dangerSigns,
      givenBy,
      ironFolicTablets: ifaTabs,
      calciumTablets: calcTabs,
      iodineGiven,
      dewormingGiven,
      tetanusDose,
      remarks,
      findings: remarks,
      nextVisitDate,
      targetVisitLabel,
      scheduledVisitNotes,
      ...(window.Concurrency && Concurrency.getExpectedWriteTS() ? { expectedWriteTS: Concurrency.getExpectedWriteTS() } : {})
    };

    try {
      const res = await API.post('/prenatal/' + patientId + '/visits', visitData);
      
      // Update local cache record if present
      const updatedPatient = res.record || res.patient;
      if (updatedPatient) {
        updatedPatient.id = updatedPatient.id || String(updatedPatient._id);
        const updateInList = (list) => {
          if (!list) return;
          const idx = list.findIndex(x => x.id === patientId || String(x._id) === String(patientId));
          if (idx !== -1) list[idx] = { ...list[idx], ...updatedPatient };
        };
        updateInList(State.cache.prenatal);
        updateInList(State.cache.archivedPrenatal);
        updateInList(State.cache.allPrenatal);
      }

      UI.closeModal();
      UI.toast('Check-up visit logged and record updated!', 'success');

      // Refresh view: if detail view was open, reload detail modal; otherwise reload list
      if (document.getElementById('prenatal-detail-modal-root') || document.querySelector('[data-prenatal-detail-id]')) {
        await Pages.showPrenatalDetail(patientId, routeKey);
      } else {
        const el = document.getElementById('main-content');
        Pages.prenatalPage(el, session, routeKey);
      }
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Save Visit & Schedule'; }
    }
  },

  // ──────────────────────────────────────────────────────────────
  // RECORD DELIVERY & PREGNANCY OUTCOME (SECTION 6)
  // ──────────────────────────────────────────────────────────────
  showDeliveryModal(patientId, routeKey) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    const del = p.delivery || {};
    UI.showModal(`
      <div class="maternal-modal-header">
        <div class="maternal-modal-header-left">
          <div class="maternal-modal-pill">
            <i class="ph-bold ph-baby"></i> DELIVERY &amp; PREGNANCY OUTCOME
          </div>
          <h3 class="maternal-modal-title">Record Delivery &amp; Outcome &mdash; ${esc(p.name)}</h3>
          <p class="maternal-modal-sub">Log childbirth event details, infant parameters, and transition mother to Postpartum Care</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <form onsubmit="Pages.recordDelivery(event,'${p.id}','${routeKey}')" novalidate>
        <!-- Card 1: Childbirth & Delivery Record -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-baby"></i> Childbirth &amp; Delivery Record
            </div>
            <span class="maternal-card-badge">Childbirth Registry</span>
          </div>
          <div class="form-row" style="margin-bottom:14px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Date of Delivery (Format: mm/dd/yy) <span class="req">*</span></label>
              <input type="date" class="maternal-input" id="dl-date" value="${del.deliveryDate || del.date || todayStr()}" max="${todayStr()}" required onchange="const tc = document.getElementById('dl-term-date'); if(tc && !tc.value) tc.value = this.value;">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Time of Delivery</label>
              <input type="time" class="maternal-input" id="dl-time" value="${del.deliveryTime || ''}">
            </div>
          </div>
          <div class="form-row-3" style="margin-bottom:0;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Type of Delivery <span class="req">*</span></label>
              <select class="maternal-select" id="dl-type" required>
                <option value="">Select Type…</option>
                <option value="Vaginal Delivery" ${del.deliveryType === 'Vaginal Delivery' || del.type === 'Vaginal Delivery' ? 'selected' : ''}>Vaginal Delivery</option>
                <option value="Caesarian Section" ${del.deliveryType === 'Caesarian Section' || del.type === 'Cesarean Section' ? 'selected' : ''}>Caesarian Section</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Infant Sex <span class="req">*</span></label>
              <select class="maternal-select" id="dl-sex" required>
                <option value="">Select Sex…</option>
                <option value="Male" ${del.sex === 'Male' ? 'selected' : ''}>Male</option>
                <option value="Female" ${del.sex === 'Female' ? 'selected' : ''}>Female</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Birth Weight <span class="req">*</span></label>
              <select class="maternal-select" id="dl-bw" required>
                <option value="">Select Birth Weight…</option>
                <option value="Low <2,500g" ${del.birthWeight === 'Low <2,500g' ? 'selected' : ''}>Low &lt;2,500g</option>
                <option value="Normal ≥2,500g" ${del.birthWeight === 'Normal ≥2,500g' ? 'selected' : ''}>Normal &ge;2,500g</option>
                <option value="Unknown" ${del.birthWeight === 'Unknown' ? 'selected' : ''}>Unknown</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Card 2: Pregnancy Outcome & Conclusion -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-calendar-check"></i> Pregnancy Outcome &amp; Conclusion
            </div>
            <span class="maternal-card-badge">Gestational Outcome</span>
          </div>
          <div class="form-row" style="margin-bottom:0;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Pregnancy Outcome <span class="req">*</span></label>
              <select class="maternal-select" id="dl-outcome" required>
                <option value="">Select Outcome…</option>
                <option value="Full Term" ${del.outcome === 'Full Term' ? 'selected' : ''}>Full Term</option>
                <option value="Pre-term" ${del.outcome === 'Pre-term' ? 'selected' : ''}>Pre-term</option>
                <option value="Fetal Death" ${del.outcome === 'Fetal Death' ? 'selected' : ''}>Fetal Death</option>
                <option value="Miscarriage" ${del.outcome === 'Miscarriage' || del.outcome === 'Abortion/Miscarriage' ? 'selected' : ''}>Miscarriage</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Date Pregnancy Concluded (Format: mm/dd/yy)</label>
              <input type="date" class="maternal-input" id="dl-term-date" value="${del.dateTerminated || ''}" max="${todayStr()}" title="Date pregnancy concluded or ended (e.g. miscarriage or completed delivery)">
            </div>
          </div>
        </div>

        <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:16px;border-top:1px solid #f1f5f9;">
          <button type="button" class="btn-maternal-cancel" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i> Cancel</button>
          <button type="submit" class="btn-maternal-primary"><i class="ph-bold ph-baby"></i> Record Delivery Outcome</button>
        </div>
      </form>`, { size: 'lg' });
  },

  async recordDelivery(e, patientId, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }

    const delDate = document.getElementById('dl-date')?.value || '';
    const termDate = document.getElementById('dl-term-date')?.value || delDate;
    const delType = document.getElementById('dl-type')?.value || '';

    if (delDate && delDate > todayStr()) {
      UI.toast('Date of delivery cannot be tomorrow or in the future.', 'error');
      document.getElementById('dl-date')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Record Delivery Outcome'; }
      return;
    }
    if (termDate && termDate > todayStr()) {
      UI.toast('Date pregnancy concluded cannot be tomorrow or in the future.', 'error');
      document.getElementById('dl-term-date')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Record Delivery Outcome'; }
      return;
    }

    const delivery = {
      dateTerminated: termDate,
      outcome: document.getElementById('dl-outcome').value,
      sex: document.getElementById('dl-sex').value,
      deliveryType: delType,
      birthWeight: document.getElementById('dl-bw').value,
      deliveryDate: delDate,
      deliveryTime: document.getElementById('dl-time').value,
      date: delDate || termDate,
      type: delType,
    };

    try {
      await API.put('/prenatal/' + patientId, { delivery, status: 'Delivered' });
      UI.closeModal();
      UI.toast('Delivery & outcome recorded!', 'success');
      await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Record Delivery'; }
    }
  },

  handleHighRisk(patientId, routeKey) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    if (p.highRisk) {
      UI.confirm('Remove High-Risk Tag', `Remove the high-risk classification from "${p.name}"?`, async () => {
        try {
          await API.put('/prenatal/' + patientId, { highRisk: false, highRiskNote: '', status: p.status === 'High-Risk' ? 'Active' : p.status });
          UI.toast('High-risk tag removed.', 'info');
          await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
        } catch (err) {
          UI.toast('Error: ' + err.message, 'error');
        }
      }, 'warning');
    } else {
      UI.showModal(`
        <div class="maternal-modal-header">
          <div class="maternal-modal-header-left">
            <div class="maternal-modal-pill" style="background:#fee2e2;color:#991b1b;border-color:#fca5a5;">
              <i class="ph-bold ph-warning-circle" style="color:#dc2626;"></i> HIGH-RISK CLINICAL TRIAGE
            </div>
            <h3 class="maternal-modal-title">Mark as High-Risk &mdash; ${esc(p.name)}</h3>
            <p class="maternal-modal-sub">Flag for prioritized follow-up, weekly check-ups, and maternal surveillance</p>
          </div>
          <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
        </div>

        <form onsubmit="Pages.saveHighRisk(event,'${p.id}','${routeKey}')" novalidate>
          <div class="maternal-form-card" style="border-left:4px solid #ef4444;background:#fff5f5;">
            <div class="maternal-card-head" style="border-bottom-color:#fecaca;">
              <div class="maternal-card-title" style="color:#991b1b;">
                <i class="ph-bold ph-warning" style="color:#dc2626;"></i> Clinical Indications &amp; Risk Criteria
              </div>
              <span class="maternal-card-badge" style="background:#fee2e2;color:#b91c1c;border-color:#fca5a5;">DOH Protocol</span>
            </div>
            <p style="font-size:0.8rem;color:#7f1d1d;margin:0 0 10px 0;line-height:1.45;">
              Common high-risk criteria: Gestational hypertension / pre-eclampsia, diabetes, adolescent pregnancy (&lt;15 y/o), advanced maternal age (35+), severe anemia, previous C-section, or multiple gestation.
            </p>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label" style="color:#991b1b;">Reason for High-Risk Classification <span class="req">*</span></label>
              <textarea class="maternal-textarea" id="hr-note" rows="3" required placeholder="e.g., Hypertension, gestational diabetes, advanced maternal age, previous C-section…"></textarea>
            </div>
          </div>

          <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:16px;border-top:1px solid #f1f5f9;">
            <button type="button" class="btn-maternal-cancel" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i> Cancel</button>
            <button type="submit" class="btn btn-danger" style="display:inline-flex;align-items:center;gap:6px;border-radius:10px;font-weight:700;padding:10px 20px;"><i class="ph-bold ph-warning-circle"></i> Confirm High-Risk Tag</button>
          </div>
        </form>`, { size: 'md' });
    }
  },

  async saveHighRisk(e, patientId, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }

    try {
      const hrNote = document.getElementById('hr-note').value.trim();
      await API.put('/prenatal/' + patientId, { highRisk: true, highRiskNote: hrNote, status: 'High-Risk' });
      UI.closeModal();
      UI.toast('Patient marked as high-risk.', 'warning');
      await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Mark High-Risk'; }
    }
  },

  // ──────────────────────────────────────────────────────────────
  // MATERNAL CARE REPORT GENERATION & EXPORT (EXCEL, CSV, PDF)
  // ──────────────────────────────────────────────────────────────
  async showMaternalReportModal(routeKey) {
    let settings = State.cache.settings;
    if (!settings) {
      try {
        const sRes = await API.get('/settings');
        settings = sRes.settings || {};
        State.cache.settings = settings;
      } catch (e) {
        settings = {};
      }
    }

    UI.showModal(`
      <div class="maternal-modal-header">
        <div class="maternal-modal-header-left">
          <div class="maternal-modal-pill">
            <i class="ph-bold ph-file-text"></i> DOH MATERNAL REGISTRY &amp; REPORTS
          </div>
          <h3 class="maternal-modal-title">Maternal Care Reports &amp; Registry Export</h3>
          <p class="maternal-modal-sub">Department of Health &middot; Export clinical cohorts to Microsoft Excel (.xlsx), CSV, or official PDF</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <div style="padding:4px 0 12px;">
        <!-- Filter Controls Card -->
        <div class="maternal-form-card">
          <div class="maternal-card-head">
            <div class="maternal-card-title">
              <i class="ph-bold ph-funnel"></i> Report Parameters &amp; Cohort Filter Scope
            </div>
            <span class="maternal-card-badge">Data Filter</span>
          </div>
          <div class="form-row-3" style="margin-bottom:8px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Status Cohort</label>
              <select class="maternal-select" id="mrpt-status" onchange="Pages.updateMaternalReportPreview()">
                <option value="all">All Patients (Full Registry)</option>
                <option value="Active">Active Pregnancies Only</option>
                <option value="High-Risk">High-Risk Cases Only</option>
                <option value="Delivered">Delivered Outcome Cases</option>
                <option value="pending">Pending Maternal Care Info Only</option>
                <option value="completed">Completed Maternal Record Only</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Reporting Period</label>
              <select class="maternal-select" id="mrpt-period" onchange="Pages.handleMaternalPeriodChange()">
                <option value="all">All Time (Complete History)</option>
                <option value="month">This Month (${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })})</option>
                <option value="last-month">Last Month</option>
                <option value="year">This Year (${new Date().getFullYear()})</option>
                <option value="custom">Custom Date Range…</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">Socio-Economic (SES)</label>
              <select class="maternal-select" id="mrpt-ses" onchange="Pages.updateMaternalReportPreview()">
                <option value="all">All Socio-Economic Status</option>
                <option value="NHTS">NHTS Only</option>
                <option value="Non-NHTS">Non-NHTS Only</option>
              </select>
            </div>
          </div>

          <div id="mrpt-custom-dates" class="form-row" style="display:none;margin-top:12px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">From Date</label>
              <input type="date" class="maternal-input" id="mrpt-date-from" onchange="Pages.updateMaternalReportPreview()">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="maternal-label">To Date</label>
              <input type="date" class="maternal-input" id="mrpt-date-to" onchange="Pages.updateMaternalReportPreview()">
            </div>
          </div>
        </div>

        <!-- Live Preview & Statistics -->
        <div id="mrpt-preview-area">
          <div style="text-align:center;padding:30px;color:var(--text-secondary);"><i class="ph-bold ph-spinner" style="font-size:1.5rem;animation:spin 1s linear infinite;"></i> Preparing report preview…</div>
        </div>
      </div>

      <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:16px;padding-top:16px;border-top:1px solid #f1f5f9;">
        <button type="button" class="btn-maternal-cancel" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i> Close</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline" style="border-radius:10px;font-weight:600;display:inline-flex;align-items:center;gap:6px;" onclick="Pages.saveMaternalReportToArchive()" title="Save official report snapshot to Reports module"><i class="ph-bold ph-archive"></i> Save to Reports</button>
          <button type="button" class="btn btn-outline" style="border-radius:10px;font-weight:600;display:inline-flex;align-items:center;gap:6px;" onclick="Pages.runMaternalExport('csv')" title="Download Comma-Separated Values file"><i class="ph-bold ph-file-csv" style="color:#0284c7;"></i> Export CSV (.csv)</button>
          <button type="button" class="btn btn-outline" style="border-radius:10px;font-weight:600;display:inline-flex;align-items:center;gap:6px;" onclick="Pages.runMaternalExport('excel')" title="Download formatted Microsoft Excel spreadsheet"><i class="ph-bold ph-file-xls" style="color:#16a34a;"></i> Export Excel (.xlsx)</button>
          <button type="button" class="btn-maternal-primary" onclick="Pages.runMaternalExport('pdf')" title="Download official formatted PDF report"><i class="ph-bold ph-file-pdf"></i> Export PDF (.pdf)</button>
        </div>
      </div>`, { size: 'xl' });

    if (window.lucide) lucide.createIcons();
    setTimeout(() => Pages.updateMaternalReportPreview(), 50);
  },

  handleMaternalPeriodChange() {
    const period = document.getElementById('mrpt-period')?.value || 'all';
    const customDiv = document.getElementById('mrpt-custom-dates');
    if (customDiv) {
      customDiv.style.display = period === 'custom' ? 'grid' : 'none';
    }
    Pages.updateMaternalReportPreview();
  },

  async _fetchMaternalReportData(filterOpts = {}) {
    try {
      const params = new URLSearchParams({ limit: 2000, archived: 'false' });
      if (filterOpts.search) params.set('search', filterOpts.search);
      if (filterOpts.status && filterOpts.status !== 'all' && filterOpts.status !== 'pending' && filterOpts.status !== 'completed') {
        params.set('status', filterOpts.status);
      }

      const res = await API.get('/prenatal?' + params);
      let records = (res.records || []).map(r => ({ ...r, id: String(r._id) }));

      // Status filter special cases
      if (filterOpts.status === 'Active') {
        records = records.filter(r => r.status === 'Active' && !!r.lmp);
      } else if (filterOpts.status === 'pending' || filterOpts.status === 'Pending') {
        records = records.filter(r => !r.lmp && r.status !== 'Delivered');
      } else if (filterOpts.status === 'completed') {
        records = records.filter(r => !!r.lmp);
      } else if (filterOpts.status === 'High-Risk') {
        records = records.filter(r => r.highRisk || r.status === 'High-Risk');
      }

      // SES filter
      if (filterOpts.ses && filterOpts.ses !== 'all') {
        records = records.filter(r => r.socioEconomicStatus === filterOpts.ses);
      }

      // Period filter
      const now = new Date();
      if (filterOpts.period === 'month') {
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const filtered = records.filter(p => {
          const regMatch = (p.dateOfRegistration || '').startsWith(ym) || String(p.createdAt || '').startsWith(ym);
          const visitMatch = (p.visits || []).some(v => v.date && v.date.startsWith(ym));
          const ifaMatch = (p.ironFolicAcid || []).some(x => x.date && x.date.startsWith(ym));
          const ttMatch = (p.immunizations || []).some(x => x.dateGiven && x.dateGiven.startsWith(ym));
          const delMatch = (p.delivery?.deliveryDate || p.delivery?.dateTerminated || '').startsWith(ym);
          const ppMatch = (p.postpartumCheckups || []).some(x => x.date && x.date.startsWith(ym));
          return regMatch || visitMatch || ifaMatch || ttMatch || delMatch || ppMatch;
        });
        if (filtered.length > 0) records = filtered;
      } else if (filterOpts.period === 'last-month') {
        const prevM = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const ym = `${prevM.getFullYear()}-${String(prevM.getMonth() + 1).padStart(2, '0')}`;
        const filtered = records.filter(p => {
          const regMatch = (p.dateOfRegistration || '').startsWith(ym) || String(p.createdAt || '').startsWith(ym);
          const visitMatch = (p.visits || []).some(v => v.date && v.date.startsWith(ym));
          const ifaMatch = (p.ironFolicAcid || []).some(x => x.date && x.date.startsWith(ym));
          const ttMatch = (p.immunizations || []).some(x => x.dateGiven && x.dateGiven.startsWith(ym));
          const delMatch = (p.delivery?.deliveryDate || p.delivery?.dateTerminated || '').startsWith(ym);
          const ppMatch = (p.postpartumCheckups || []).some(x => x.date && x.date.startsWith(ym));
          return regMatch || visitMatch || ifaMatch || ttMatch || delMatch || ppMatch;
        });
        if (filtered.length > 0) records = filtered;
      } else if (filterOpts.period === 'year') {
        const yr = String(now.getFullYear());
        const filtered = records.filter(r => (r.dateOfRegistration || r.createdAt || '').startsWith(yr));
        if (filtered.length > 0) records = filtered;
      } else if (filterOpts.period === 'custom') {
        if (filterOpts.dateFrom) {
          const fromDt = new Date(filterOpts.dateFrom);
          records = records.filter(r => new Date(r.dateOfRegistration || r.createdAt) >= fromDt);
        }
        if (filterOpts.dateTo) {
          const toDt = new Date(filterOpts.dateTo);
          toDt.setHours(23, 59, 59, 999);
          records = records.filter(r => new Date(r.dateOfRegistration || r.createdAt) <= toDt);
        }
      }

      return records;
    } catch (err) {
      console.error('Error in _fetchMaternalReportData:', err);
      return State.cache.prenatal || [];
    }
  },

  async updateMaternalReportPreview() {
    const area = document.getElementById('mrpt-preview-area');
    if (!area) return;

    const status = document.getElementById('mrpt-status')?.value || 'all';
    const period = document.getElementById('mrpt-period')?.value || 'all';
    const ses = document.getElementById('mrpt-ses')?.value || 'all';
    const dateFrom = document.getElementById('mrpt-date-from')?.value || '';
    const dateTo = document.getElementById('mrpt-date-to')?.value || '';

    const records = await Pages._fetchMaternalReportData({ status, period, ses, dateFrom, dateTo });
    window._lastMaternalReportRecords = records;

    const total = records.length;
    const active = records.filter(r => r.status === 'Active' && r.lmp).length;
    const highRisk = records.filter(r => r.highRisk || r.status === 'High-Risk').length;
    const delivered = records.filter(r => r.status === 'Delivered').length;
    const pending = records.filter(r => !r.lmp && r.status !== 'Delivered').length;
    const fim = records.filter(r => r.fimStatus === 'Check').length;

    let periodLabel = 'All Time';
    if (period === 'month') periodLabel = `This Month (${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })})`;
    else if (period === 'last-month') periodLabel = 'Last Month';
    else if (period === 'year') periodLabel = `Year ${new Date().getFullYear()}`;
    else if (period === 'custom') periodLabel = `${dateFrom || 'Start'} to ${dateTo || 'End'}`;

    window._lastMaternalReportTitle = `Maternal-Care-Report-${period}`;
    window._lastMaternalReportOpts = { filterLabel: `${status === 'all' ? 'All Status' : status} · ${periodLabel} · ${ses === 'all' ? 'All SES' : ses}` };

    const settings = await Pages.getSettings();
    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);

    area.innerHTML = `
      <!-- Statistics KPI Cards -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:10px;margin-bottom:14px;">
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Total Records</div>
          <div style="font-size:1.35rem;font-weight:700;color:var(--primary);margin-top:2px;">${total}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Active Cases</div>
          <div style="font-size:1.35rem;font-weight:700;color:#0d7377;margin-top:2px;">${active}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">High-Risk</div>
          <div style="font-size:1.35rem;font-weight:700;color:#dc2626;margin-top:2px;">${highRisk}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Delivered</div>
          <div style="font-size:1.35rem;font-weight:700;color:#2563eb;margin-top:2px;">${delivered}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Pending Info</div>
          <div style="font-size:1.35rem;font-weight:700;color:#d97706;margin-top:2px;">${pending}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">FIM Mothers</div>
          <div style="font-size:1.35rem;font-weight:700;color:#059669;margin-top:2px;">${fim}</div>
        </div>
      </div>

      <!-- Preview Table Container with all 35 columns -->
      <div class="report-preview" style="border:1px solid var(--border);border-radius:6px;background:#fff;padding:8px 12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
          <span style="font-size:0.8rem;font-weight:600;color:var(--text-primary);"><i data-lucide="table"></i> Complete Maternal Registry Preview (All ${records.length} Records · ${headers.length} Columns)</span>
          <span style="font-size:0.75rem;color:var(--text-secondary);background:var(--bg-subtle, #f1f5f9);padding:2px 8px;border-radius:4px;">Barangay: <strong>${esc(settings.barangayName || '')}</strong> · ${periodLabel}</span>
        </div>
        ${rows.length ? `
          <div style="overflow-x:auto;max-height:360px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:4px;">
            <table class="report-table" style="width:100%;font-size:0.74rem;border-collapse:collapse;white-space:nowrap;">
              <thead style="position:sticky;top:0;background:#0f172a;color:#fff;z-index:2;">
                <tr>
                  ${headers.map(h => `<th style="padding:6px 8px;text-align:left;white-space:nowrap;border-bottom:1px solid #334155;">${esc(h)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${rows.map((r, rIdx) => `
                  <tr style="background:${rIdx % 2 === 0 ? '#fff' : '#f8fafc'};border-bottom:1px solid #e2e8f0;">
                    ${r.map(c => `<td style="padding:5px 8px;white-space:nowrap;">${esc(String(c))}</td>`).join('')}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div style="text-align:center;padding:30px;color:var(--text-secondary);">
            <div style="font-size:1.8rem;margin-bottom:6px;">📋</div>
            <p style="margin:0;">No maternal records matching selected filter parameters.</p>
          </div>
        `}
      </div>
    `;

    if (window.lucide) lucide.createIcons();
  },

  async runMaternalExport(format) {
    const records = window._lastMaternalReportRecords || State.cache.prenatal || [];
    if (!records.length) {
      UI.toast('No patient records to export.', 'warning');
      return;
    }
    const formatLabel = format === 'excel' ? 'Excel (.xlsx)' : format === 'csv' ? 'CSV (.csv)' : 'PDF (.pdf)';
    UI.confirm(
      'Download Maternal Report',
      `Are you sure you want to download the maternal care report as a ${formatLabel} file?`,
      async () => {
        const title = window._lastMaternalReportTitle || 'Maternal-Care-Report';
        const opts = window._lastMaternalReportOpts || {};

        if (format === 'excel') {
          await Pages.exportMaternalExcel(records, title);
        } else if (format === 'csv') {
          await Pages.exportMaternalCSV(records, title);
        } else if (format === 'pdf') {
          await Pages.exportMaternalPDF(records, title, opts);
        }
      },
      'download'
    );
  },

  _renderPrenatalBatchBannerHtml() {
    State.prenatal.selected = State.prenatal.selected || new Set();
    const count = State.prenatal.selected.size;
    if (count === 0) return '';
    return `
      <div class="prenatal-batch-banner" style="background:#f0fdf4;border:1px solid #bbf7d0;padding:10px 16px;border-radius:12px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;box-shadow:0 2px 8px rgba(16,185,129,0.08);">
        <div style="display:flex;align-items:center;gap:8px;font-weight:700;color:#166534;font-size:0.88rem;">
          <i class="ph-bold ph-check-square-offset" style="font-size:1.2rem;color:#15803d;"></i>
          <span><strong>${count}</strong> ${count === 1 ? 'maternal patient' : 'maternal patients'} selected</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button class="btn btn-sm btn-dark" style="background:#0e382c;color:#fff;border-color:#0e382c;display:inline-flex;align-items:center;gap:5px;font-weight:600;" onclick="Pages.exportSelectedMaternal('pdf')">
            <i class="ph-bold ph-file-pdf" style="color:#f87171;"></i> Download Report (PDF)
          </button>
          <button class="btn btn-sm btn-outline" style="background:#fff;border:1px solid #cbd5e1;display:inline-flex;align-items:center;gap:5px;font-weight:600;" onclick="Pages.exportSelectedMaternal('excel')">
            <i class="ph-bold ph-file-xls" style="color:#16a34a;"></i> Download (Excel)
          </button>
          <button class="btn btn-sm btn-outline" style="background:#fff;border:1px solid #cbd5e1;display:inline-flex;align-items:center;gap:5px;font-weight:600;" onclick="Pages.exportSelectedMaternal('csv')">
            <i class="ph-bold ph-file-csv" style="color:#0284c7;"></i> CSV
          </button>
          <button class="btn btn-sm btn-outline" style="background:#fff;border:1px solid #e2e8f0;display:inline-flex;align-items:center;gap:4px;color:#64748b;font-weight:600;" onclick="Pages.clearPrenatalSelection()" title="Clear Selection">
            <i class="ph-bold ph-x"></i> Clear
          </button>
        </div>
      </div>
    `;
  },

  _updatePrenatalBatchBanner() {
    State.prenatal.selected = State.prenatal.selected || new Set();
    const bannerContainer = document.getElementById('prenatal-batch-banner-wrap');
    if (bannerContainer) {
      bannerContainer.innerHTML = this._renderPrenatalBatchBannerHtml();
    }
    const selectAllCb = document.getElementById('prenatal-select-all');
    if (selectAllCb && State.cache.prenatal && State.cache.prenatal.length) {
      const allChecked = State.cache.prenatal.every(p => State.prenatal.selected.has(p.id));
      const someChecked = State.cache.prenatal.some(p => State.prenatal.selected.has(p.id));
      selectAllCb.checked = allChecked;
      selectAllCb.indeterminate = !allChecked && someChecked;
    }
  },

  togglePrenatalSelect(patientId, checked) {
    State.prenatal.selected = State.prenatal.selected || new Set();
    if (checked) {
      State.prenatal.selected.add(patientId);
    } else {
      State.prenatal.selected.delete(patientId);
    }
    this._updatePrenatalBatchBanner();
  },

  toggleSelectAllPrenatal(checked) {
    State.prenatal.selected = State.prenatal.selected || new Set();
    const items = State.cache.prenatal || [];
    items.forEach(p => {
      if (checked) State.prenatal.selected.add(p.id);
      else State.prenatal.selected.delete(p.id);
    });
    document.querySelectorAll('.prenatal-row-cb').forEach(cb => {
      cb.checked = checked;
    });
    this._updatePrenatalBatchBanner();
  },

  clearPrenatalSelection() {
    State.prenatal.selected = new Set();
    document.querySelectorAll('.prenatal-row-cb').forEach(cb => { cb.checked = false; });
    const selectAllCb = document.getElementById('prenatal-select-all');
    if (selectAllCb) { selectAllCb.checked = false; selectAllCb.indeterminate = false; }
    this._updatePrenatalBatchBanner();
  },

  async _fetchPrenatalByIds(ids) {
    const cached = (State.cache.prenatal || []).concat(State.cache.allPrenatal || []);
    const missingIds = ids.filter(id => !cached.some(p => p.id === id || String(p._id) === id));
    let fetched = [];
    if (missingIds.length > 0) {
      try {
        const res = await API.get('/prenatal?limit=2000&archived=false');
        const all = (res.records || []).map(r => ({ ...r, id: String(r._id) }));
        State.cache.allPrenatal = all;
        fetched = all;
      } catch (e) {
        console.warn('Could not fetch all prenatal:', e);
      }
    }
    const pool = cached.concat(fetched);
    const map = new Map();
    pool.forEach(p => map.set(p.id || String(p._id), p));
    return ids.map(id => map.get(id)).filter(Boolean);
  },

  async exportSelectedMaternal(format) {
    const selectedIds = Array.from(State.prenatal.selected || []);
    if (!selectedIds.length) {
      UI.toast('No patients selected.', 'warning');
      return;
    }
    const formatLabel = format === 'excel' ? 'Excel (.xlsx)' : format === 'csv' ? 'CSV (.csv)' : 'PDF (.pdf)';
    UI.confirm(
      'Download Selected Maternal Report',
      `Download official maternal care report for the ${selectedIds.length} selected patient(s) as ${formatLabel}?`,
      async () => {
        UI.toast(`Generating ${formatLabel} for ${selectedIds.length} patients…`, 'info');
        const records = await Pages._fetchPrenatalByIds(selectedIds);
        if (!records.length) {
          UI.toast('Selected patient records could not be retrieved.', 'error');
          return;
        }
        const title = `Maternal-Care-Selected-${selectedIds.length}-Records`;
        const opts = { filterLabel: `Selected Cohort (${selectedIds.length} Patients)` };
        if (format === 'excel') await Pages.exportMaternalExcel(records, title);
        else if (format === 'csv') await Pages.exportMaternalCSV(records, title);
        else if (format === 'pdf') await Pages.exportMaternalPDF(records, title, opts);
      },
      'download'
    );
  },

  async exportCurrentMaternal(format) {
    if (State.prenatal.selected && State.prenatal.selected.size > 0) {
      return Pages.exportSelectedMaternal(format);
    }
    const status = State.prenatal.filter || 'all';
    const formatLabel = format === 'excel' ? 'Excel (.xlsx)' : format === 'csv' ? 'CSV (.csv)' : 'PDF (.pdf)';
    const statusLabel = status === 'all' ? 'All Patients' : status === 'Pending' ? 'Pending Info' : status;

    UI.confirm(
      'Download Maternal Report',
      `Are you sure you want to download the current maternal care report (${statusLabel}) as a ${formatLabel} file?`,
      async () => {
        const search = State.prenatal.search || '';
        UI.toast(`Preparing ${format.toUpperCase()} export…`, 'info');
        const records = await Pages._fetchMaternalReportData({ status, search });
        if (!records.length) {
          UI.toast('No patient records found to export.', 'warning');
          return;
        }
        const filterLabel = `Current Filter: ${status === 'all' ? 'All Status' : status}${search ? ' · Search: ' + search : ''}`;

        if (format === 'excel') {
          await Pages.exportMaternalExcel(records, `Maternal-Care-${status}`);
        } else if (format === 'csv') {
          await Pages.exportMaternalCSV(records, `Maternal-Care-${status}`);
        } else if (format === 'pdf') {
          await Pages.exportMaternalPDF(records, `Maternal-Care-${status}`, { filterLabel });
        }
      },
      'download'
    );
  },

  async saveMaternalReportToArchive() {
    const records = window._lastMaternalReportRecords || State.cache.prenatal || [];
    if (!records.length) {
      UI.toast('No records to save.', 'warning');
      return;
    }
    const settings = await Pages.getSettings();
    const now = new Date();
    const periodLabel = document.getElementById('mrpt-period')?.options[document.getElementById('mrpt-period')?.selectedIndex]?.text || 'Monthly';
    const statusLabel = document.getElementById('mrpt-status')?.options[document.getElementById('mrpt-status')?.selectedIndex]?.text || 'All';
    const reportTitle = `Maternal Care Registry (${statusLabel}) — ${now.toLocaleString('en-US', { month: 'short', year: 'numeric' })}`;

    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);
    const tableHtml = `
      <h2 style="text-align:center;font-size:1.05rem;font-weight:700;margin-bottom:2px;">${esc(settings.healthCenterName || 'Barangay Health Center')}</h2>
      <h3 style="text-align:center;font-size:0.92rem;font-weight:600;color:#0d7377;margin-bottom:4px;">${esc(reportTitle)}</h3>
      <p style="text-align:center;font-size:0.78rem;margin-bottom:12px;color:#64748b;">Barangay: <strong>${esc(settings.barangayName || '')}</strong>${settings.municipality ? ', ' + esc(settings.municipality) : ''} · Period: ${esc(periodLabel)} · Total Records: <strong>${records.length}</strong> · Generated: ${now.toLocaleString('en-PH')}</p>
      <div style="overflow-x:auto;">
        <table class="report-table" style="width:100%;font-size:0.75rem;border-collapse:collapse;">
          <thead>
            <tr style="background:#0f172a;color:#fff;">${headers.map(h => `<th style="padding:6px 8px;text-align:left;white-space:nowrap;">${esc(h)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${rows.map((r, rIdx) => `<tr style="background:${rIdx % 2 === 0 ? '#fff' : '#f8fafc'};border-bottom:1px solid #e2e8f0;">${r.map(c => `<td style="padding:5px 8px;white-space:nowrap;">${esc(String(c))}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </div>
      <p style="font-size:0.7rem;margin-top:10px;color:#94a3b8;">Generated on: ${now.toLocaleString('en-PH')} · System: ${esc(settings.barangayName || 'BHIS')} Health Information System</p>
    `;

    try {
      await API.post('/reports', {
        type: 'generated',
        title: reportTitle,
        program: 'Prenatal',
        month: now.getMonth() + 1,
        year: now.getFullYear(),
        dataSnapshot: { tableHtml }
      });
      UI.toast('Official Maternal Care report archived to system reports!', 'success');
    } catch (err) {
      UI.toast('Error saving to reports archive: ' + err.message, 'error');
    }
  },

  _buildMaternalReportRows(records, settings = null) {
    const s = settings || State.cache.settings || Store.get(STORAGE.SETTINGS) || {};
    const bgyName = s.barangayName || '';

    const headers = [
      '#',
      'Family Serial No.',
      'Patient Name',
      'Age',
      'Age Category',
      'Address / Purok',
      'Barangay',
      'Socio-Economic Status',
      'Gravida (G)',
      'Para (P)',
      'LMP (mm/dd/yy)',
      'EDC (mm/dd/yy)',
      'Current AOG (wks)',
      'Status',
      'High-Risk',
      'Nutritional Assessment (BMI)',
      'Iron Folic Acid (Doses/Tabs)',
      'Calcium Carbonate (Tabs)',
      'Iodine Capsule Date',
      'Deworming Tablet Date',
      'Tetanus Toxoid (Td/TT)',
      'FIM Status',
      'Syphilis Screening',
      'Hepatitis B Screening',
      'HIV Screening Date',
      'Gestational Diabetes',
      'CBC / Hgb / Hct',
      'Clinic Visits Count',
      'Last Visit Date',
      'Delivery Date',
      'Delivery Outcome',
      'Delivery Type',
      'Birth Weight',
      'Postpartum Checkups',
      'Date Registered'
    ];

    const rows = records.map((p, idx) => {
      const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? (p.middleInitial.trim().length === 1 ? ' ' + p.middleInitial.trim() + '.' : ' ' + p.middleInitial.trim()) : ''} ${p.lastName || ''}`.trim() || 'Unnamed';
      const visits = (p.visits || []).filter(v => v && v.date);
      const lastV = visits.length ? [...visits].sort((a, b) => new Date(b.date) - new Date(a.date))[0] : null;
      const del = p.delivery || {};
      const hasLmp = !!p.lmp;

      const ifaSummary = (p.ironFolicAcid || []).length
        ? p.ironFolicAcid.map(x => `${x.visitLabel || 'Visit'}: ${x.tabletsGiven || 0} tabs${x.date ? ' (' + fmtMDY(x.date) + ')' : ''}`).join('; ')
        : '—';

      const calciumSummary = (p.calciumCarbonate || []).length
        ? p.calciumCarbonate.map(x => `${x.visitLabel || 'Visit'}: ${x.tabletsGiven || 0} tabs${x.date ? ' (' + fmtMDY(x.date) + ')' : ''}`).join('; ')
        : '—';

      const ttSummary = (p.immunizations || []).length
        ? p.immunizations.map(x => `${x.doseLabel || 'Dose'}${x.dateGiven ? ' (' + fmtMDY(x.dateGiven) + ')' : ''}`).join('; ')
        : '—';

      const syph = p.syphilisResult ? `${p.syphilisResult}${p.syphilisScreeningDate ? ' (' + fmtMDY(p.syphilisScreeningDate) + ')' : ''}` : (p.syphilisScreeningDate ? fmtMDY(p.syphilisScreeningDate) : '—');
      const hepB = p.hepatitisBResult ? `${p.hepatitisBResult}${p.hepatitisBScreeningDate ? ' (' + fmtMDY(p.hepatitisBScreeningDate) + ')' : ''}` : (p.hepatitisBScreeningDate ? fmtMDY(p.hepatitisBScreeningDate) : '—');
      const hiv = p.hivScreeningDate ? fmtMDY(p.hivScreeningDate) : '—';
      const gd = p.gestationalDiabetesResult ? `${p.gestationalDiabetesResult}${p.gestationalDiabetesDate ? ' (' + fmtMDY(p.gestationalDiabetesDate) + ')' : ''}` : (p.gestationalDiabetesDate ? fmtMDY(p.gestationalDiabetesDate) : '—');
      const cbc = p.cbcHgbHctResult ? `${p.cbcHgbHctResult}${p.cbcHgbHctDate ? ' (' + fmtMDY(p.cbcHgbHctDate) + ')' : ''}` : (p.cbcHgbHctDate ? fmtMDY(p.cbcHgbHctDate) : '—');

      const ppSummary = (p.postpartumCheckups || []).length
        ? p.postpartumCheckups.map(x => `${x.label || 'Checkup'}${x.date ? ' (' + fmtMDY(x.date) + ')' : ''}`).join('; ')
        : '—';

      return [
        idx + 1,
        p.familySerialNo || '—',
        displayName,
        p.age || '—',
        p.ageCategory || '—',
        p.address || '—',
        bgyName,
        p.socioEconomicStatus || '—',
        hasLmp ? (p.gravida || 1) : '—',
        hasLmp ? (p.para || 0) : '—',
        hasLmp ? fmtMDY(p.lmp) : 'Pending',
        hasLmp ? fmtMDY(p.edc || p.edd) : '—',
        hasLmp && p.status !== 'Delivered' ? calcAOG(p.lmp) : (p.status === 'Delivered' ? 'Delivered' : '—'),
        !hasLmp && p.status !== 'Delivered' ? 'Pending Info' : p.status,
        p.highRisk ? 'Yes (High-Risk)' : 'No',
        p.nutritionalAssessmentBMI || '—',
        ifaSummary,
        calciumSummary,
        p.iodineCapsuleDate ? fmtMDY(p.iodineCapsuleDate) : '—',
        p.dewormingTabletDate ? fmtMDY(p.dewormingTabletDate) : '—',
        ttSummary,
        p.fimStatus === 'Check' ? 'Yes (FIM)' : (p.fimStatus === 'Cross' ? 'No' : '—'),
        syph,
        hepB,
        hiv,
        gd,
        cbc,
        visits.length,
        lastV ? fmtMDY(lastV.date) : 'None',
        del.deliveryDate || del.date || del.dateTerminated || '—',
        del.outcome || (p.status === 'Delivered' ? 'Delivered' : '—'),
        del.deliveryType || '—',
        del.birthWeight || '—',
        ppSummary,
        fmtMDY(p.dateOfRegistration || p.createdAt)
      ];
    });

    return { headers, rows };
  },

  async exportMaternalExcel(records, title = 'Maternal-Care-Registry-Report') {
    if (!window.XLSX) { UI.toast('Excel library not loaded.', 'error'); return; }
    const settings = await Pages.getSettings();
    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);

    const wb = XLSX.utils.book_new();
    const wsData = [
      [`${settings.healthCenterName || 'Barangay Health Center'} — Maternal Care Registry`],
      [`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`],
      [`Address: ${settings.address || ''}${settings.contact ? ' · Contact: ' + settings.contact : ''}`],
      [`Generated: ${new Date().toLocaleString('en-PH')} · Total Records: ${records.length}`],
      [],
      headers,
      ...rows
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, 'Maternal Care');

    const cleanTitle = (title || 'bhis-maternal-report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const fileName = `${cleanTitle}-${todayStr()}.xlsx`;
    XLSX.writeFile(wb, fileName);
    UI.toast(`Excel report exported successfully (${records.length} records)!`, 'success');
  },

  async exportMaternalCSV(records, title = 'Maternal-Care-Registry-Report') {
    if (!window.XLSX) { UI.toast('Export library not loaded.', 'error'); return; }
    const settings = await Pages.getSettings();
    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);

    const wb = XLSX.utils.book_new();
    const wsData = [
      [`${settings.healthCenterName || 'Barangay Health Center'} — Maternal Care Registry`],
      [`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`],
      [`Address: ${settings.address || ''}${settings.contact ? ' · Contact: ' + settings.contact : ''}`],
      [`Generated: ${new Date().toLocaleString('en-PH')} · Total Records: ${records.length}`],
      [],
      headers,
      ...rows
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, 'Maternal Care');

    const cleanTitle = (title || 'bhis-maternal-report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const fileName = `${cleanTitle}-${todayStr()}.csv`;
    XLSX.writeFile(wb, fileName, { bookType: 'csv' });
    UI.toast(`CSV report exported successfully (${records.length} records)!`, 'success');
  },

  async exportMaternalPDF(records, title = 'Maternal-Care-Registry-Report', opts = {}) {
    if (!window.jspdf) { UI.toast('PDF library not loaded.', 'error'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', format: 'a4' });
    
    const settings = await Pages.getSettings();
    const healthCenter = settings.healthCenterName || 'Barangay Health Center';
    const barangay = settings.barangayName || '';
    const municipality = settings.municipality || '';

    const session = Auth.getSession() || {};

    // Header Branding
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    doc.text('Republic of the Philippines · Department of Health', 14, 12);
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(healthCenter.toUpperCase(), 14, 18);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`${barangay}${municipality ? ', ' + municipality : ''}`, 14, 23);
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(13, 115, 119);
    doc.text('MATERNAL CARE & PRENATAL HEALTH REGISTRY REPORT', 14, 30);
    
    // Metadata row
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    const dateStr = new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    doc.text(`Generated on: ${dateStr} | Filter: ${opts.filterLabel || 'All Records'} | Generated by: ${session.name || session.username || 'Staff'} (${session.role || 'User'})`, 14, 35);

    // Summary Statistics
    const total = records.length;
    const active = records.filter(r => r.status === 'Active' && r.lmp).length;
    const highRisk = records.filter(r => r.highRisk || r.status === 'High-Risk').length;
    const delivered = records.filter(r => r.status === 'Delivered').length;
    const pending = records.filter(r => !r.lmp && r.status !== 'Delivered').length;
    const fim = records.filter(r => r.fimStatus === 'Check').length;

    // Mini stats bar
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 38, 269, 10, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text(`Total: ${total}   |   Active: ${active}   |   High-Risk: ${highRisk}   |   Delivered: ${delivered}   |   Pending Info: ${pending}   |   Fully Immunized (FIM): ${fim}`, 18, 44.5);

    // Complete Maternal Care Registry grouped into 4 readable clinical sections with # + Patient Name pinned on every section
    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);

    const finalY = BHISReportPDF.renderSectionedTable(doc, {
      headers,
      rows,
      startY: 51,
      headFillColor: [15, 23, 42],
      accentColor: [13, 115, 119],
      facilityLine: healthCenter.toUpperCase(),
      reportTitle: `MATERNAL CARE & PRENATAL HEALTH REGISTRY REPORT | Filter: ${opts.filterLabel || 'All Records'}`,
      footerLeft: `${barangay} Health Information System (BHIS) | Confidential Maternal Health Registry`,
    });

    // Signature section on last page
    const pageHeight = doc.internal.pageSize.getHeight();
    if (finalY + 35 > pageHeight) {
      doc.addPage();
      const totalP = doc.internal.getNumberOfPages();
      for (let i = 1; i <= totalP; i++) {
        doc.setPage(i);
        doc.setFillColor(255, 255, 255);
        doc.rect(doc.internal.pageSize.getWidth() - 35, pageHeight - 10, 30, 6, 'F');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(130);
        doc.text(`Page ${i} of ${totalP}`, doc.internal.pageSize.getWidth() - 28, pageHeight - 6);
      }
      doc.setPage(totalP);
    }
    const sigY = (finalY + 35 > pageHeight) ? 30 : Math.max(finalY + 15, pageHeight - 32);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(70);
    
    doc.text('Prepared by:', 20, sigY);
    doc.line(20, sigY + 12, 90, sigY + 12);
    doc.setFont('helvetica', 'bold');
    doc.text(`${session.name || session.username || 'Barangay Health Worker'}`, 20, sigY + 16);
    doc.setFont('helvetica', 'normal');
    doc.text(`${session.role || 'Staff'} / Record Keeper`, 20, sigY + 20);

    doc.text('Verified & Approved by:', 190, sigY);
    doc.line(190, sigY + 12, 270, sigY + 12);
    doc.setFont('helvetica', 'bold');
    doc.text('Rural Health Midwife / Nurse', 190, sigY + 16);
    doc.setFont('helvetica', 'normal');
    doc.text(healthCenter, 190, sigY + 20);

    const cleanTitle = (title || 'bhis-maternal-report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    doc.save(`${cleanTitle}-${todayStr()}.pdf`);
    UI.toast(`PDF report exported successfully (${records.length} records)!`, 'success');
  },

  async exportPatientMaternalPDF(patientId) {
    let p = (State.cache.prenatal || []).find(x => x.id === patientId || String(x._id) === patientId)
      || (State.cache.archivedPrenatal || []).find(x => x.id === patientId || String(x._id) === patientId)
      || (State.cache.allPrenatal || []).find(x => x.id === patientId || String(x._id) === patientId);
    if (!p) {
      try {
        const res = await API.get('/prenatal/' + patientId);
        p = res.record || res.patient || res;
        if (p) p.id = p.id || String(p._id);
      } catch (err) {
        UI.toast('Patient not found.', 'error');
        return;
      }
    }
    if (!p) { UI.toast('Patient not found.', 'error'); return; }
    if (!window.jspdf) { UI.toast('PDF library not loaded.', 'error'); return; }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', format: 'a4' });
    const settings = await Pages.getSettings();
    const healthCenter = settings.healthCenterName || 'Barangay Health Center';
    const barangay = settings.barangayName || '';
    const municipality = settings.municipality || '';
    const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? (p.middleInitial.trim().length === 1 ? ' ' + p.middleInitial.trim() + '.' : ' ' + p.middleInitial.trim()) : ''} ${p.lastName || ''}`.trim() || 'Patient Record';

    // Header
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    doc.text('Republic of the Philippines · Department of Health', 12, 12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(healthCenter.toUpperCase(), 12, 18);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`${barangay}${municipality ? ', ' + municipality : ''}`, 12, 23);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(13, 115, 119);
    doc.text('INDIVIDUAL MATERNAL HEALTH & CLINICAL SUMMARY RECORD', 12, 29);
    doc.setDrawColor(203, 213, 225);
    doc.line(12, 32, 198, 32);

    // Patient overview card
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(12, 35, 186, 38, 2, 2, 'F');
    doc.rect(12, 35, 186, 38, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(displayName.toUpperCase(), 16, 42);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(51, 65, 85);
    doc.text(`Family Serial No.: ${p.familySerialNo || '—'}`, 16, 48);
    doc.text(`Age: ${p.age || '—'} (${p.ageCategory || '—'})`, 16, 53);
    doc.text(`Address / Purok: ${p.address || '—'}`, 16, 58);
    doc.text(`Barangay: ${barangay || 'Local Barangay'}`, 16, 63);
    doc.text(`Registration Date: ${fmtMDY(p.dateOfRegistration || p.createdAt)}`, 16, 68);

    doc.text(`Status: ${p.status || 'Active'}`, 108, 48);
    doc.text(`High-Risk Case: ${p.highRisk ? 'YES - ' + (p.highRiskNote || 'Marked') : 'No'}`, 108, 53);
    doc.text(`LMP: ${fmtMDY(p.lmp)}`, 108, 58);
    doc.text(`EDC / EDD: ${fmtMDY(p.edc || p.edd)}`, 108, 63);
    doc.text(`AOG: ${p.status !== 'Delivered' ? (p.lmp ? calcAOG(p.lmp) + ' wks' : '—') : 'Delivered'} | Gravida: ${p.gravida || 1} | Para: ${p.para || 0}`, 108, 68);

    let curY = 77;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text('CLINICAL CARE, SUPPLEMENTATION & SCREENING', 12, curY);
    curY += 3;

    const suppData = [
      ['Nutritional BMI (1st Trim)', p.nutritionalAssessmentBMI || '—', 'Iodine Capsules (1st Visit)', p.iodineCapsuleDate ? fmtMDY(p.iodineCapsuleDate) : '—'],
      ['Deworming Tablet Date', p.dewormingTabletDate ? fmtMDY(p.dewormingTabletDate) : '—', 'Fully Immunized Mother (FIM)', p.fimStatus === 'Check' ? 'Yes (✓)' : (p.fimStatus === 'Cross' ? 'No' : '—')],
      ['Syphilis Screening', `${p.syphilisScreeningDate ? fmtMDY(p.syphilisScreeningDate) : '—'} (${p.syphilisResult || '—'})`, 'Hepatitis B Screening', `${p.hepatitisBScreeningDate ? fmtMDY(p.hepatitisBScreeningDate) : '—'} (${p.hepatitisBResult || '—'})`],
      ['Gestational Diabetes Screen', `${p.gestationalDiabetesDate ? fmtMDY(p.gestationalDiabetesDate) : '—'} (${p.gestationalDiabetesResult || '—'})`, 'CBC Hgb & Hct Result', `${p.cbcHgbHctDate ? fmtMDY(p.cbcHgbHctDate) : '—'} (${p.cbcHgbHctResult || '—'})`]
    ];

    doc.autoTable({
      startY: curY,
      body: suppData,
      theme: 'plain',
      styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [30, 41, 59] },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 47 },
        1: { cellWidth: 46 },
        2: { fontStyle: 'bold', cellWidth: 47 },
        3: { cellWidth: 46 }
      },
      margin: { left: 12, right: 12 }
    });

    curY = doc.lastAutoTable.finalY + 5;

    const del = p.delivery || {};
    if (p.status === 'Delivered' || del.outcome || del.deliveryDate) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.text('DELIVERY & POSTPARTUM OUTCOME', 12, curY);
      curY += 3;
      doc.autoTable({
        startY: curY,
        body: [
          ['Date of Delivery', del.deliveryDate || del.date || '—', 'Delivery Outcome', del.outcome || '—'],
          ['Type of Delivery', del.deliveryType || del.type || '—', 'Baby Sex & Birth Weight', `${del.sex || '—'} / ${del.birthWeight || '—'}`]
        ],
        theme: 'plain',
        styles: { fontSize: 7.5, cellPadding: 1.8 },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 47 },
          1: { cellWidth: 46 },
          2: { fontStyle: 'bold', cellWidth: 47 },
          3: { cellWidth: 46 }
        },
        margin: { left: 12, right: 12 }
      });
      curY = doc.lastAutoTable.finalY + 5;
    }

    const visits = (p.visits || []).filter(v => v && v.date).sort((a,b) => new Date(a.date) - new Date(b.date));
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.text(`PRENATAL CHECK-UP VISITS LOG (${visits.length})`, 12, curY);
    curY += 3;

    if (visits.length) {
      const vHeaders = ['#', 'Date', 'Trim / AOG', 'BP', 'Weight', 'FH / FHR', 'Presentation', 'Supplements & TT Given', 'Examiner', 'Clinical Findings, Alerts & Next Schedule'];
      const vRows = visits.map((v, i) => {
        const aogVal = v.aog || v.aogWeeks;
        const wtVal = v.weight || v.weightKg;
        const fhVal = v.fundalHeight || v.fundicHeightCm || v.fundicHeight;
        const fhrVal = v.fhr || v.fetalHeartTone || v.fetalHeartRate;
        const provVal = v.givenBy || v.attendant || 'Midwife';
        
        const supp = [];
        if (v.ironFolicTablets) supp.push(`IFA: ${v.ironFolicTablets}t`);
        if (v.calciumTablets) supp.push(`Ca: ${v.calciumTablets}t`);
        if (v.iodineGiven) supp.push(`Iodine ✓`);
        if (v.dewormingGiven) supp.push(`Deworm ✓`);
        if (v.tetanusDose) supp.push(v.tetanusDose);
        const suppText = supp.length ? supp.join('\n') : '—';

        let clinicalNotes = (v.remarks || v.findings || 'Routine check-up').trim();
        if (v.dangerSigns && v.dangerSigns !== 'None') {
          clinicalNotes += `\n⚠️ Alert: ${v.dangerSigns}`;
        }
        if (v.nextVisitDate) {
          clinicalNotes += `\nNext: ${fmtMDY(v.nextVisitDate)}${v.targetVisitLabel ? ' (' + v.targetVisitLabel + ')' : ''}`;
        }

        return [
          i + 1,
          fmtMDY(v.date),
          `${v.trimester ? v.trimester + ' Trim' : '—'}\n${aogVal ? aogVal + ' wks' : '—'}`,
          v.bp || '—',
          wtVal ? `${wtVal} kg` : '—',
          `FH: ${fhVal ? fhVal + 'cm' : '—'}\nFHR: ${fhrVal ? fhrVal + 'bpm' : '—'}`,
          v.presentation || 'Cephalic',
          suppText,
          provVal,
          clinicalNotes
        ];
      });

      doc.autoTable({
        startY: curY,
        head: [vHeaders],
        body: vRows,
        theme: 'striped',
        styles: { fontSize: 6.8, cellPadding: 2, overflow: 'linebreak', textColor: [15, 23, 42] },
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold', fontSize: 6.8 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 7, halign: 'center' },
          1: { cellWidth: 17 },
          2: { cellWidth: 17 },
          3: { cellWidth: 14 },
          4: { cellWidth: 14 },
          5: { cellWidth: 19 },
          6: { cellWidth: 17 },
          7: { cellWidth: 26 },
          8: { cellWidth: 18 },
          9: { cellWidth: 37 }
        },
        margin: { left: 12, right: 12 },
        didDrawPage: (data) => {
          const pageCount = doc.internal.getNumberOfPages();
          const curPage = data.pageNumber;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(140);
          doc.text(
            `${barangay || 'Barangay'} Health Information System · Maternal Health Record · Confidential Medical Document`,
            12,
            doc.internal.pageSize.getHeight() - 6
          );
          doc.text(
            `Page ${curPage} of ${pageCount}`,
            doc.internal.pageSize.getWidth() - 28,
            doc.internal.pageSize.getHeight() - 6
          );
        }
      });
      curY = doc.lastAutoTable.finalY + 8;
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text('No prenatal check-up visits logged yet.', 12, curY + 4);
      curY += 12;
    }

    const pageHeight = doc.internal.pageSize.getHeight();
    if (curY + 28 > pageHeight) {
      doc.addPage();
      curY = 25;
    }
    const sigY = Math.max(curY + 12, pageHeight - 32);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(80);
    doc.line(14, sigY, 78, sigY);
    doc.text('Attending Midwife / Health Worker Signature', 14, sigY + 4);

    doc.line(130, sigY, 194, sigY);
    doc.text('Patient / Mother Signature', 130, sigY + 4);

    const cleanName = (p.lastName || 'patient').toLowerCase().replace(/[^a-z0-9]/g, '');
    doc.save(`bhis-maternal-card-${cleanName}-${todayStr()}.pdf`);
    UI.toast('Patient Clinical Record exported to PDF!', 'success');
  },

  async exportPatientMaternalExcel(patientId) {
    let p = (State.cache.prenatal || []).find(x => x.id === patientId || String(x._id) === patientId)
      || (State.cache.archivedPrenatal || []).find(x => x.id === patientId || String(x._id) === patientId)
      || (State.cache.allPrenatal || []).find(x => x.id === patientId || String(x._id) === patientId);
    if (!p) {
      try {
        const res = await API.get('/prenatal/' + patientId);
        p = res.record || res.patient || res;
        if (p) p.id = p.id || String(p._id);
      } catch (e) {
        UI.toast('Patient record not found.', 'error');
        return;
      }
    }
    if (!p) { UI.toast('Patient record not found.', 'error'); return; }
    if (!window.XLSX) { UI.toast('Excel library not loaded.', 'error'); return; }

    const settings = await Pages.getSettings();
    const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? (p.middleInitial.trim().length === 1 ? ' ' + p.middleInitial.trim() + '.' : ' ' + p.middleInitial.trim()) : ''} ${p.lastName || ''}`.trim() || 'Patient Record';
    const cleanName = displayName.replace(/[^a-z0-9]/gi, '_');

    const wb = XLSX.utils.book_new();

    const overviewData = [
      [`${settings.healthCenterName || 'Barangay Health Center'} — Individual Maternal Health Record`],
      [`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`],
      [`Generated: ${new Date().toLocaleString('en-PH')}`],
      [],
      ['PATIENT DEMOGRAPHICS & CLINICAL OVERVIEW', ''],
      ['Full Name', displayName],
      ['Family Serial No. (FSN)', p.familySerialNo || '—'],
      ['Age / Category', `${p.age || '—'} (${p.ageCategory || '—'})`],
      ['Address / Purok', p.address || '—'],
      ['Socio-Economic Status', p.socioEconomicStatus || '—'],
      ['Status', p.status || 'Active'],
      ['High-Risk Status', p.highRisk ? `YES (${p.highRiskNote || 'Marked'})` : 'No'],
      ['Last Menstrual Period (LMP)', fmtMDY(p.lmp)],
      ['Expected Date of Confinement (EDC)', fmtMDY(p.edc || p.edd)],
      ['Current AOG', p.status !== 'Delivered' ? (p.lmp ? calcAOG(p.lmp) + ' weeks' : '—') : 'Delivered'],
      ['Gravida / Para', `G${p.gravida || 1} P${p.para || 0}`],
      ['Fully Immunized Mother (FIM)', p.fimStatus === 'Check' ? 'Yes' : (p.fimStatus === 'Cross' ? 'No' : '—')],
      ['Registration Date', fmtMDY(p.dateOfRegistration || p.createdAt)],
      [],
      ['NUTRITIONAL & SCREENING SUMMARY', ''],
      ['Nutritional BMI (1st Trimester)', p.nutritionalAssessmentBMI || '—'],
      ['Iodine Capsule Date', fmtMDY(p.iodineCapsuleDate)],
      ['Deworming Tablet Date', fmtMDY(p.dewormingTabletDate)],
      ['Syphilis Screening', `${p.syphilisResult || '—'} (${fmtMDY(p.syphilisScreeningDate)})`],
      ['Hepatitis B Screening', `${p.hepatitisBResult || '—'} (${fmtMDY(p.hepatitisBScreeningDate)})`],
      ['HIV Screening Date', fmtMDY(p.hivScreeningDate)],
      ['Gestational Diabetes', `${p.gestationalDiabetesResult || '—'} (${fmtMDY(p.gestationalDiabetesDate)})`],
      ['CBC Hgb / Hct', `${p.cbcHgbHctResult || '—'} (${fmtMDY(p.cbcHgbHctDate)})`]
    ];
    const wsOverview = XLSX.utils.aoa_to_sheet(overviewData);
    XLSX.utils.book_append_sheet(wb, wsOverview, 'Patient Overview');

    const visits = p.visits || [];
    const visitHeaders = ['#', 'Visit Date', 'Trimester', 'AOG (wks)', 'BP (mmHg)', 'Weight (kg)', 'Fundic Height (cm)', 'FHT (bpm)', 'Presentation', 'IFA Tablets', 'Examiner', 'Findings & Notes'];
    const visitRows = visits.map((v, i) => [
      i + 1,
      fmtMDY(v.date),
      v.trimester || '—',
      v.aog || '—',
      v.bp || '—',
      v.weight || '—',
      v.fundicHeight || '—',
      v.fht || '—',
      v.presentation || '—',
      v.ironFolicTablets || 0,
      v.examiner || '—',
      v.notes || v.findings || '—'
    ]);
    const wsVisits = XLSX.utils.aoa_to_sheet([['PRENATAL CLINIC VISITS HISTORY'], [], visitHeaders, ...visitRows]);
    XLSX.utils.book_append_sheet(wb, wsVisits, 'Visits');

    const del = p.delivery || {};
    const delData = [
      ['DELIVERY & POSTPARTUM OUTCOME', ''],
      ['Delivery Date / Concluded', fmtMDY(del.deliveryDate || del.date || del.dateTerminated)],
      ['Outcome', del.outcome || '—'],
      ['Sex of Baby', del.sex || '—'],
      ['Birth Weight', del.birthWeight || '—'],
      ['Delivery Type', del.deliveryType || '—'],
      ['Place of Delivery', del.placeOfDelivery || '—'],
      ['Attendant at Birth', del.attendant || '—'],
      ['Delivery Notes', del.notes || '—']
    ];
    const wsDelivery = XLSX.utils.aoa_to_sheet(delData);
    XLSX.utils.book_append_sheet(wb, wsDelivery, 'Delivery Outcome');

    XLSX.writeFile(wb, `Maternal-Record-${cleanName}-${todayStr()}.xlsx`);
    UI.toast(`Excel record for "${displayName}" downloaded!`, 'success');
  },

  // ──────────────────────────────────────────────────────────────
  // BHW: VIEW PRENATAL RECORDS (read-only)
  // ──────────────────────────────────────────────────────────────
  bhwPrenatal(el, session) { this._bhwPrenatalList(el, session, 1); },

  async _bhwPrenatalList(el, session, page) {
    const params = new URLSearchParams({ page, limit: 20 });
    if (State.prenatal.search) params.set('search', State.prenatal.search);

    const tbody = el.querySelector('#bhw-prenatal-tbody');
    const footer = el.querySelector('#bhw-prenatal-footer');
    const isRefresh = !!(tbody && footer);

    if (!isRefresh) {
      el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:40px;"><i data-lucide="loader"></i> Loading Prenatal Records…</div></div>';
      if (window.lucide) lucide.createIcons();
    }

    State.prenatal._bhwSeq = (State.prenatal._bhwSeq || 0) + 1;
    const currentSeq = State.prenatal._bhwSeq;

    let items = [], total = 0, pg = page, totalPages = 1;
    try {
      const data = await API.get('/prenatal?' + params);
      if (currentSeq !== State.prenatal._bhwSeq) return;
      items = (data.records || []).map(r => ({ ...r, id: String(r._id) })).filter(p => p.status !== 'Delivered');
      total = data.total || 0;
      pg = data.page || page;
      totalPages = data.pages || 1;
      State.cache.prenatal = items;
    } catch (err) {
      if (currentSeq !== State.prenatal._bhwSeq) return;
      el.innerHTML = `<div class="page-content"><div class="alert alert-danger">Error: ${esc(err.message)}</div></div>`;
      return;
    }

    const rowsHtml = items.length ? items.map(p => {
      const overdue = isPrenatalOverdue(p);
      const statusBadge = overdue
        ? `<span class="badge badge-overdue">Overdue Visit</span>`
        : `<span class="badge badge-${p.status === 'Active' ? 'active' : 'high-risk'}">${esc(p.status)}</span>`;
      const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? (p.middleInitial.trim().length === 1 ? ' ' + p.middleInitial.trim() + '.' : ' ' + p.middleInitial.trim()) : ''} ${p.lastName || ''}`.trim() || 'Unnamed';
      const initials = displayName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'PT';
      return `<tr>
                    <td>
                      <div style="display:flex;align-items:center;gap:10px;">
                        <div style="width:34px;height:34px;border-radius:10px;background:${p.highRisk ? '#fee2e2' : '#ecfdf5'};color:${p.highRisk ? '#dc2626' : '#0e382c'};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:0.78rem;flex-shrink:0;">${esc(initials)}</div>
                        <div style="min-width:0;">
                          <div style="font-weight:700;color:#0f172a;">${esc(displayName)}</div>
                          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px;">
                            ${p.socioEconomicStatus ? `<span class="badge badge-info" style="font-size:0.65rem;">${esc(p.socioEconomicStatus)}</span>` : ''}
                            ${p.highRisk ? `<span class="badge badge-high-risk" style="font-size:0.65rem;"><i class="ph-bold ph-warning"></i> High-Risk</span>` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td><span style="font-family:monospace;font-size:0.82rem;font-weight:600;color:#475569;background:#f8fafc;padding:3px 8px;border-radius:6px;border:1px solid #e2e8f0;white-space:nowrap;">${esc(p.familySerialNo || '—')}</span></td>
                    <td style="white-space:nowrap;color:#334155;font-weight:500;">${p.ageCategory ? esc(p.ageCategory) : (p.age ? p.age + ' y/o' : '—')}</td>
                    <td style="white-space:nowrap;color:#475569;">${fmtMDY(p.lmp)}</td>
                    <td style="white-space:nowrap;color:#475569;">${fmtMDY(p.edc || p.edd)}</td>
                    <td style="white-space:nowrap;font-weight:700;color:#0f172a;">G${p.gravida || 1}P${p.para || 0}</td>
                    <td style="white-space:nowrap;">${statusBadge}</td>
                    <td style="white-space:nowrap;text-align:right;">
                      <button type="button" class="btn-prenatal-action" onclick="Pages.bhwViewPrenatalDetail('${p.id}')" title="View patient record">
                        <i class="ph-bold ph-eye"></i> View
                      </button>
                    </td>
                  </tr>`;
    }).join('') : `<tr><td colspan="8"><div class="empty-state" style="padding:40px 16px;"><div class="empty-state-icon"><i class="ph-bold ph-baby" style="font-size:2rem;color:#94a3b8;"></i></div><p style="margin-top:8px;color:#64748b;font-weight:600;">No active prenatal patients found.</p></div></td></tr>`;

    const footerHtml = `
      <span class="table-info">Showing <strong>${items.length}</strong> of <strong>${total}</strong> prenatal patients</span>
      ${UI.paginationHtml(pg, totalPages, '_BPPg')}
    `;

    const curTbody = el.querySelector('#bhw-prenatal-tbody');
    const curFooter = el.querySelector('#bhw-prenatal-footer');
    if (isRefresh && curTbody && curFooter) {
      curTbody.innerHTML = rowsHtml;
      curFooter.innerHTML = footerHtml;
      window._BPPg = p => Pages._bhwPrenatalList(el, session, p);
      if (window.lucide) lucide.createIcons();
      return;
    }

    const activeEl = document.activeElement;
    const wasSearchFocused = activeEl && (activeEl.classList.contains('prenatal-search-input') || activeEl.classList.contains('search-input'));
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    el.innerHTML = `
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge"><i class="ph-bold ph-heart-straight"></i> Maternal Care Registry &middot; View Only</div>
          <h1 class="prenatal-title">Prenatal Records</h1>
          <p class="prenatal-subtitle">View active prenatal patients in the barangay for community follow-up and home visits.</p>
        </div>
      </div>

      <div class="page-content">
        <div style="display:flex;align-items:center;gap:10px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;border-radius:12px;padding:11px 16px;margin-bottom:16px;font-size:0.84rem;">
          <i class="ph-bold ph-info" style="font-size:1.1rem;flex-shrink:0;"></i>
          <span>You have <strong>read-only</strong> access to prenatal records. To register or update patients, please coordinate with the Rural Health Midwife.</span>
        </div>

        <div class="prenatal-filter-card" style="margin-bottom:16px;">
          <div class="prenatal-search-input-wrap" style="max-width:460px;flex:1;">
            <span class="search-icon"><i class="ph-bold ph-magnifying-glass"></i></span>
            <input type="text" class="prenatal-search-input" id="bhw-prenatal-search" placeholder="Search by patient name, FSN, or address…" value="${esc(State.prenatal.search || '')}"
              oninput="State.prenatal.search=this.value; clearTimeout(window._bhwPrenatalTmr); window._bhwPrenatalTmr=setTimeout(()=>Pages._bhwPrenatalList(document.getElementById('main-content'),null,1), 300);"
              onkeydown="if(event.key==='Enter'){clearTimeout(window._bhwPrenatalTmr);Pages._bhwPrenatalList(document.getElementById('main-content'),null,1);}">
          </div>
          <div style="font-size:0.8rem;color:#64748b;font-weight:600;margin-left:auto;">
            <i class="ph-bold ph-users" style="color:#0e382c;"></i> ${total} active record${total === 1 ? '' : 's'}
          </div>
        </div>

        <div class="prenatal-table-card">
          <div style="overflow-x:auto;">
            <table class="prenatal-table">
              <thead>
                <tr>
                  <th><i class="ph-bold ph-user"></i> Patient Name</th>
                  <th><i class="ph-bold ph-identification-card"></i> Family Serial No.</th>
                  <th><i class="ph-bold ph-calendar"></i> Age / Category</th>
                  <th>LMP (mm/dd/yy)</th>
                  <th>EDC (mm/dd/yy)</th>
                  <th>G/P</th>
                  <th><i class="ph-bold ph-tag"></i> Status</th>
                  <th style="text-align:right;">Action</th>
                </tr>
              </thead>
              <tbody id="bhw-prenatal-tbody">
                ${rowsHtml}
              </tbody>
            </table>
          </div>
          <div class="prenatal-table-footer" id="bhw-prenatal-footer">
            ${footerHtml}
          </div>
        </div>
      </div>`;
    window._BPPg = p => Pages._bhwPrenatalList(el, session, p);
    if (window.lucide) lucide.createIcons();

    if (wasSearchFocused) {
      const newSearch = el.querySelector('#bhw-prenatal-search');
      if (newSearch) {
        newSearch.focus();
        try { newSearch.setSelectionRange(selStart, selEnd); } catch (e) { }
      }
    }
  },

  bhwViewPrenatalDetail(patientId) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    const visits = p.visits && p.visits.length ? [...p.visits].sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
    const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? (p.middleInitial.trim().length === 1 ? ' ' + p.middleInitial.trim() + '.' : ' ' + p.middleInitial.trim()) : ''} ${p.lastName || ''}`.trim() || 'Patient Record';

    const getIron = (lbl) => (p.ironFolicAcid || []).find(x => x.visitLabel === lbl) || {};
    const getCalc = (lbl) => (p.calciumCarbonate || []).find(x => x.visitLabel === lbl) || {};
    const getImm = (lbl) => (p.immunizations || []).find(x => x.doseLabel === lbl) || {};
    const getPpIron = (lbl) => (p.postpartumIronFolicAcid || []).find(x => x.monthLabel === lbl) || {};
    const getPpChk = (lbl) => (p.postpartumCheckups || []).find(x => x.label === lbl) || {};

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>${esc(displayName)}</h3>
          <div style="display:flex;gap:6px;align-items:center;margin-top:4px;flex-wrap:wrap;">
            <span class="badge badge-info">${esc(p.familySerialNo ? 'FSN: ' + p.familySerialNo : 'No FSN')}</span>
            <span class="badge badge-${p.status === 'Active' ? 'active' : 'high-risk'}">${p.status}</span>
            ${p.socioEconomicStatus ? `<span class="badge badge-outline">${esc(p.socioEconomicStatus)}</span>` : ''}
            ${p.ageCategory ? `<span class="badge badge-outline">${esc(p.ageCategory)}</span>` : ''}
            ${p.fimStatus === 'Check' ? `<span class="badge badge-active">✓ FIM</span>` : ''}
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      ${p.highRisk ? `<div class="alert alert-danger" style="margin-bottom:14px;">⚠️ <strong>High-Risk:</strong> ${esc(p.highRiskNote || 'High-risk case')}</div>` : ''}
      ${isPrenatalOverdue(p) ? `<div class="alert alert-warning" style="margin-bottom:14px;">⏰ This patient is <strong>overdue</strong> for a prenatal check-up. Please advise her to visit the health center.</div>` : ''}

      <div style="max-height:65vh;overflow-y:auto;padding-right:4px;">
        <!-- 1. Client Information -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">1</span> Client Information &amp; Registration</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;font-size:0.83rem;">
            <div><span class="text-muted">Registration Date:</span> <strong>${fmtMDY(p.dateOfRegistration || p.createdAt)}</strong></div>
            <div><span class="text-muted">Family Serial No.:</span> <strong>${esc(p.familySerialNo || '—')}</strong></div>
            <div><span class="text-muted">First Name:</span> <strong>${esc(p.firstName || '—')}</strong></div>
            <div><span class="text-muted">Middle Name:</span> <strong>${esc(p.middleInitial || 'N/A')}</strong></div>
            <div><span class="text-muted">Last Name:</span> <strong>${esc(p.lastName || '—')}</strong></div>
            <div><span class="text-muted">Address / Purok:</span> <strong>${esc(p.address || '—')}</strong></div>
            <div><span class="text-muted">Socio-Economic:</span> <strong>${esc(p.socioEconomicStatus || '—')}</strong></div>
            <div><span class="text-muted">Age Category:</span> <strong>${esc(p.ageCategory || (p.age ? p.age + ' y/o' : '—'))}</strong></div>
          </div>
        </div>

        <!-- 2. Obstetric History -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">2</span> Obstetric History</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;font-size:0.83rem;">
            <div><span class="text-muted">LMP:</span> <strong>${fmtMDY(p.lmp)}</strong></div>
            <div><span class="text-muted">EDC / EDD:</span> <strong>${fmtMDY(p.edc || p.edd)}</strong></div>
            <div><span class="text-muted">Current AOG:</span> <strong>${calcAOG(p.lmp)} weeks</strong></div>
            <div><span class="text-muted">Gravida / Para (G-P):</span> <strong>G${p.gravida || 1} P${p.para || 0}</strong></div>
          </div>
        </div>

        <!-- 3. Prenatal Care & Supplementation -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">3</span> Prenatal Care &amp; Supplementation</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:10px;font-size:0.83rem;margin-bottom:12px;">
            <div><span class="text-muted">Nutritional Assessment (BMI 1st Trim):</span> <strong>${esc(p.nutritionalAssessmentBMI || '—')}</strong></div>
            <div><span class="text-muted">Iodine Capsules (1st Visit):</span> <strong>${p.iodineCapsuleDate ? fmtMDY(p.iodineCapsuleDate) + ' (2 caps)' : '—'}</strong></div>
            <div><span class="text-muted">Deworming Tablet:</span> <strong>${p.dewormingTabletDate ? fmtMDY(p.dewormingTabletDate) : '—'}</strong></div>
          </div>

          <div style="font-weight:600;font-size:0.82rem;margin-bottom:6px;">Check-up Visits (${visits.length})</div>
          ${visits.length ? `
            <div style="overflow-x:auto;">
              <table style="font-size:0.8rem;width:100%;">
                <thead><tr><th>Date</th><th>Trimester</th><th>AOG</th><th>BP</th><th>Weight</th><th>FH</th><th>FHR</th><th>Remarks</th></tr></thead>
                <tbody>${visits.map(v => `<tr>
                  <td>${fmtMDY(v.date)}</td>
                  <td>${v.trimester ? v.trimester + ' Trim' : '—'}</td>
                  <td>${v.aog ? v.aog + ' wks' : '—'}</td>
                  <td>${v.bp || '—'}</td>
                  <td>${v.weight ? v.weight + ' kg' : '—'}</td>
                  <td>${v.fundalHeight ? v.fundalHeight + ' cm' : '—'}</td>
                  <td>${v.fhr ? v.fhr + ' bpm' : '—'}</td>
                  <td class="text-muted">${esc(v.remarks || '—')}</td>
                </tr>`).join('')}</tbody>
              </table>
            </div>` : '<p class="text-muted" style="font-size:0.8rem;">No visits logged yet.</p>'}
        </div>

        <!-- 4. Immunization & Surveillance -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">4</span> Immunization &amp; Infectious Disease Surveillance</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:8px;font-size:0.8rem;margin-bottom:12px;">
            <div>Td1/TT1: <strong>${getImm('Td1/TT1').dateGiven ? fmtMDY(getImm('Td1/TT1').dateGiven) : '—'}</strong></div>
            <div>Td2/TT2: <strong>${getImm('Td2/TT2').dateGiven ? fmtMDY(getImm('Td2/TT2').dateGiven) : '—'}</strong></div>
            <div>Td3/TT3: <strong>${getImm('Td3/TT3').dateGiven ? fmtMDY(getImm('Td3/TT3').dateGiven) : '—'}</strong></div>
            <div>Td4/TT4: <strong>${getImm('Td4/TT4').dateGiven ? fmtMDY(getImm('Td4/TT4').dateGiven) : '—'}</strong></div>
            <div>Td5/TT5: <strong>${getImm('Td5/TT5').dateGiven ? fmtMDY(getImm('Td5/TT5').dateGiven) : '—'}</strong></div>
            <div>FIM Status: <strong>${p.fimStatus === 'Check' ? '✓ Check (FIM)' : p.fimStatus === 'Cross' ? '✗ Cross' : '—'}</strong></div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;">
            <div>Syphilis Screening: <strong>${p.syphilisScreeningDate ? fmtMDY(p.syphilisScreeningDate) + ' — ' + (p.syphilisResult || 'Pending') : '—'}</strong></div>
            <div>Hepatitis B (HBsAg): <strong>${p.hepatitisBScreeningDate ? fmtMDY(p.hepatitisBScreeningDate) + ' — ' + (p.hepatitisBResult || 'Pending') : '—'}</strong></div>
            <div>HIV Screening: <strong>${p.hivScreeningDate ? fmtMDY(p.hivScreeningDate) : '—'}</strong></div>
          </div>
        </div>

        <!-- 5. Laboratory Screening -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">5</span> Laboratory Screening</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;">
            <div>Gestational Diabetes: <strong>${p.gestationalDiabetesDate ? fmtMDY(p.gestationalDiabetesDate) + ' — ' + (p.gestationalDiabetesResult || 'Pending') : '—'}</strong></div>
            <div>CBC / Hgb &amp; Hct: <strong>${p.cbcHgbHctDate ? fmtMDY(p.cbcHgbHctDate) + ' — ' + (p.cbcHgbHctResult || '—') : '—'}</strong></div>
            <div>Given Iron: <strong>${esc(p.givenIron || '—')}</strong></div>
          </div>
        </div>

        <!-- 6. Delivery & Pregnancy Outcome -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">6</span> Delivery &amp; Pregnancy Outcome</div>
          ${p.delivery ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:8px;font-size:0.83rem;">
              <div>Date Concluded / Delivered: <strong>${fmtMDY(p.delivery.deliveryDate || p.delivery.dateTerminated || p.delivery.date)}</strong></div>
              <div>Outcome: <strong>${esc(p.delivery.outcome || '—')}</strong></div>
              <div>Sex: <strong>${esc(p.delivery.sex || '—')}</strong></div>
              <div>Type of Delivery: <strong>${esc(p.delivery.deliveryType || p.delivery.type || '—')}</strong></div>
              <div>Birth Weight: <strong>${esc(p.delivery.birthWeight || '—')}</strong></div>
              <div>Delivery Date &amp; Time: <strong>${fmtMDY(p.delivery.deliveryDate || p.delivery.date)} ${p.delivery.deliveryTime || ''}</strong></div>
            </div>
          ` : '<p class="text-muted" style="font-size:0.8rem;">No delivery or pregnancy conclusion recorded yet.</p>'}
        </div>

        <!-- 7. Postpartum Care -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">7</span> Postpartum Care</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;margin-bottom:10px;">
            <div>Check-up (Within 24 hours): <strong>${getPpChk('Within 24 hours').date ? fmtMDY(getPpChk('Within 24 hours').date) : '—'}</strong></div>
            <div>Check-up (Within 7 days): <strong>${getPpChk('Within 7 days').date ? fmtMDY(getPpChk('Within 7 days').date) : '—'}</strong></div>
            <div>Vitamin A: <strong>${p.vitaminADate ? fmtMDY(p.vitaminADate) : '—'}</strong></div>
          </div>
          ${p.remarks ? `<div style="font-size:0.8rem;"><strong>Remarks:</strong> ${esc(p.remarks)}</div>` : ''}
        </div>
      </div>
      <p class="text-muted mt-16" style="font-size:0.78rem;text-align:center;">Read-only view · To update records, contact the Midwife</p>
    `, { size: 'xl' });
  }
});
