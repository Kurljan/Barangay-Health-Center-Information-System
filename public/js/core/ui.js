'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   ui.js — Toasts, Modals, Confirm Dialogs, Navigation, and Sidebar
   ================================================================ */

const State = {
  cache: {},
  prenatal: { page: 1, search: '', filter: 'all' },
  children: { page: 1, search: '', filter: 'all', activeTab: 'children', schedulerFilter: 'all', schedulerVaccine: 'all', schedulerPeriod: 'all', schedulerSearch: '', schedulerPage: 1, verifierDob: '' },
  users: { page: 1, search: '', filter: 'all' },
  audit: { page: 1, search: '', filterAction: 'all', dateFrom: '', dateTo: '' },
  reports: { tab: 'generate' },
};

const UI = {
  _pendingConfirm: null,

  // ---- Toasts ----
  toast(msg, type = 'info', ms = 3800) {
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const id = uid();
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.id = `t-${id}`;
    el.innerHTML = `<span class="toast-icon">${icons[type] || icons.info}</span><span class="toast-message">${esc(msg)}</span><button class="toast-close" onclick="UI._rmToast('${id}')">✕</button>`;
    document.getElementById('toast-container').appendChild(el);
    setTimeout(() => UI._rmToast(id), ms);
  },

  _rmToast(id) {
    const el = document.getElementById(`t-${id}`);
    if (el) { el.style.animation = 'toastOut 0.28s ease forwards'; setTimeout(() => el?.remove(), 280); }
  },

  // ---- Modal ----
  showModal(html, opts = {}) {
    const ov = document.getElementById('modal-overlay');
    const c = document.getElementById('modal-container');
    const sz = opts.size === 'xl' ? 'modal-xl' : opts.size === 'lg' ? 'modal-lg' : opts.size === 'sm' ? 'modal-sm' : '';
    c.innerHTML = `<div class="modal ${sz}">${html}</div>`;
    ov.style.display = 'flex';
    if (window.lucide) lucide.createIcons();
  },

  closeModal() {
    document.getElementById('modal-overlay').style.display = 'none';
    document.getElementById('modal-container').innerHTML = '';
    UI._pendingConfirm = null;
  },

  closeModalOnOverlay(e) {
    if (e.target === document.getElementById('modal-overlay')) UI.closeModal();
  },

  // ---- Confirm ----
  confirm(title, msg, cb, type = 'danger') {
    UI._pendingConfirm = cb;
    const icons = { danger: '🗑️', warning: '⚠️', info: 'ℹ️', download: '📥' };
    const btnClass = type === 'warning' ? 'btn-outline' : (type === 'download' || type === 'info' || type === 'primary') ? 'btn-dark' : 'btn-danger';
    const confirmText = type === 'download' ? 'Download' : 'Confirm';
    UI.showModal(`
      <div class="confirm-body">
        <div class="confirm-icon ${type}">${icons[type] || '❓'}</div>
        <h3>${esc(title)}</h3>
        <p>${esc(msg)}</p>
      </div>
      <div class="modal-footer" style="justify-content:center;margin-top:20px;">
        <button class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
        <button class="btn ${btnClass}" onclick="UI._doConfirm()">${confirmText}</button>
      </div>
    `, { size: 'sm' });
  },

  _doConfirm() {
    const cb = UI._pendingConfirm;
    UI.closeModal();
    if (cb) cb();
  },

  // ---- Timer ----
  timer: {
    seconds: 5048,
    running: true,
    interval: null,
    init() {
      if (this.interval) clearInterval(this.interval);
      this.running = true;
      this.interval = setInterval(() => {
        if (this.running) {
          this.seconds++;
          this.updateDisplay();
        }
      }, 1000);
    },
    pause() {
      this.running = !this.running;
      const btn = document.getElementById('donezo-timer-toggle-btn');
      if (btn) {
        btn.innerHTML = this.running ? '<i data-lucide="pause"></i>' : '<i data-lucide="play"></i>';
        if (window.lucide) lucide.createIcons();
      }
    },
    reset() {
      this.seconds = 0;
      this.updateDisplay();
    },
    format() {
      const h = String(Math.floor(this.seconds / 3600)).padStart(2, '0');
      const m = String(Math.floor((this.seconds % 3600) / 60)).padStart(2, '0');
      const s = String(this.seconds % 60).padStart(2, '0');
      return `${h}:${m}:${s}`;
    },
    updateDisplay() {
      const el = document.getElementById('donezo-timer-digits');
      if (el) el.textContent = this.format();
    }
  },

  // ---- Global Live Search ----
  handleGlobalSearch(e) {
    const q = (e.target.value || '').trim().toLowerCase();
    const dropdown = document.getElementById('donezo-search-dropdown');
    if (!dropdown) return;
    if (!q) {
      dropdown.style.display = 'none';
      return;
    }

    const users = State.cache.users || [];
    const prenatal = State.cache.prenatal || [];
    const children = State.cache.children || [];

    const matchedUsers = users.filter(u => (u.name || '').toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q)).slice(0, 3);
    const matchedPrenatal = prenatal.filter(p => (p.name || '').toLowerCase().includes(q) || (p.address || '').toLowerCase().includes(q)).slice(0, 3);
    const matchedChildren = children.filter(c => (c.name || '').toLowerCase().includes(q) || (c.motherName || '').toLowerCase().includes(q)).slice(0, 3);

    const hasResults = matchedUsers.length || matchedPrenatal.length || matchedChildren.length;
    if (!hasResults) {
      dropdown.innerHTML = '<div style="padding:14px; text-align:center; color:#94a3b8; font-size:0.8rem;">No matching tasks, patients, or staff found</div>';
      dropdown.style.display = 'block';
      return;
    }

    const role = (Auth.getSession()?.role) || 'Admin';
    const prenatalRoute = role === 'Midwife' ? 'midwife-prenatal' : (role === 'BHW' ? 'bhw-prenatal' : 'admin-prenatal');
    const childRoute = role === 'Midwife' ? 'midwife-immunization' : (role === 'BHW' ? 'bhw-children' : 'admin-immunization');

    let html = '';
    if (matchedUsers.length && role === 'Admin') {
      html += '<div style="font-size:0.68rem; font-weight:700; color:#9ca3af; padding:8px 12px 4px; text-transform:uppercase;">Staff & Users</div>';
      matchedUsers.forEach(u => {
        html += `<div style="padding:8px 12px; display:flex; align-items:center; justify-content:space-between; cursor:pointer; border-radius:8px;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'" onclick="UI.closeSearchDropdown(); Pages.showEditUserModal('${u.id || u._id}')">
          <div><div style="font-weight:600; font-size:0.82rem; color:#111827;">${esc(u.name)}</div><div style="font-size:0.7rem; color:#6b7280;">@${esc(u.username)} · ${u.role}</div></div>
          <span class="donezo-pill-badge" style="font-size:0.62rem;">${u.role}</span>
        </div>`;
      });
    }
    if (matchedPrenatal.length) {
      html += '<div style="font-size:0.68rem; font-weight:700; color:#9ca3af; padding:8px 12px 4px; text-transform:uppercase;">Prenatal Patients</div>';
      matchedPrenatal.forEach(p => {
        html += `<div style="padding:8px 12px; display:flex; align-items:center; justify-content:space-between; cursor:pointer; border-radius:8px;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'" onclick="UI.closeSearchDropdown(); Router.navigate('${prenatalRoute}'); setTimeout(() => Pages.showViewPrenatalModal && Pages.showViewPrenatalModal('${p.id || p._id}'), 100);">
          <div><div style="font-weight:600; font-size:0.82rem; color:#111827;">${esc(p.name)}</div><div style="font-size:0.7rem; color:#6b7280;">${esc(p.address || 'Barangay Center')}</div></div>
          <span style="font-size:0.65rem; color:#0e382c; font-weight:600;">Patient</span>
        </div>`;
      });
    }
    if (matchedChildren.length) {
      html += '<div style="font-size:0.68rem; font-weight:700; color:#9ca3af; padding:8px 12px 4px; text-transform:uppercase;">Children & Immunization</div>';
      matchedChildren.forEach(c => {
        html += `<div style="padding:8px 12px; display:flex; align-items:center; justify-content:space-between; cursor:pointer; border-radius:8px;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'" onclick="UI.closeSearchDropdown(); Router.navigate('${childRoute}'); setTimeout(() => Pages.showChildCard && Pages.showChildCard('${c.id || c._id}', '${childRoute}'), 100);">
          <div><div style="font-weight:600; font-size:0.82rem; color:#111827;">${esc(c.name)}</div><div style="font-size:0.7rem; color:#6b7280;">Mother: ${esc(c.motherName || '—')}</div></div>
          <span style="font-size:0.65rem; color:#10b981; font-weight:600;">Immunization</span>
        </div>`;
      });
    }

    dropdown.innerHTML = html;
    dropdown.style.display = 'block';
  },

  closeSearchDropdown() {
    const dropdown = document.getElementById('donezo-search-dropdown');
    if (dropdown) dropdown.style.display = 'none';
  },

  toggleNotifications(e) {
    if (e) e.stopPropagation();
    const dropdown = document.getElementById('donezo-notif-dropdown');
    if (!dropdown) return;
    const isVisible = dropdown.style.display === 'block';
    dropdown.style.display = isVisible ? 'none' : 'block';
  },

  toggleMessages(e) {
    if (e) e.stopPropagation();
    const dropdown = document.getElementById('donezo-msg-dropdown');
    if (!dropdown) return;
    const isVisible = dropdown.style.display === 'block';
    dropdown.style.display = isVisible ? 'none' : 'block';
  },

  showQuickAddModal() {
    UI.showModal(`
      <div class="donezo-modal-card">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
          <h2 style="font-family:'Outfit',sans-serif; font-size:1.3rem; font-weight:700; color:#111827; margin:0;">Create New Item</h2>
          <button style="border:none; background:none; font-size:1.2rem; cursor:pointer; color:#9ca3af;" onclick="UI.closeModal()">&times;</button>
        </div>
        <p style="font-size:0.85rem; color:#6b7280; margin:0 0 18px;">Select a clinical registry or administrative action to proceed:</p>

        <div class="donezo-quick-action-grid">
          <div class="donezo-action-tile" onclick="UI.closeModal(); Pages.showAddPrenatalModal('admin-prenatal');">
            <div class="donezo-action-tile-icon" style="background:#e8f7f0; color:#0e382c;"><i data-lucide="heart-pulse"></i></div>
            <div class="donezo-action-tile-title">Prenatal Patient</div>
            <div class="donezo-action-tile-desc">Register expecting mother, LMP, and risk factors.</div>
          </div>
          <div class="donezo-action-tile" onclick="UI.closeModal(); Pages.showRegisterChildModal('admin-immunization');">
            <div class="donezo-action-tile-icon" style="background:#e0f2fe; color:#0284c7;"><i data-lucide="syringe"></i></div>
            <div class="donezo-action-tile-title">Child Immunization</div>
            <div class="donezo-action-tile-desc">Enroll infant and initialize DOH vaccine schedule.</div>
          </div>
          <div class="donezo-action-tile" onclick="UI.closeModal(); Pages.showCreateUserModal();">
            <div class="donezo-action-tile-icon" style="background:#fef3c7; color:#d97706;"><i data-lucide="user-plus"></i></div>
            <div class="donezo-action-tile-title">System User / Staff</div>
            <div class="donezo-action-tile-desc">Create Admin, Midwife, or BHW account.</div>
          </div>
          <div class="donezo-action-tile" onclick="UI.closeModal(); Router.navigate('admin-reports');">
            <div class="donezo-action-tile-icon" style="background:#f3e8ff; color:#9333ea;"><i data-lucide="file-bar-chart"></i></div>
            <div class="donezo-action-tile-title">Generate Report</div>
            <div class="donezo-action-tile-desc">Compile monthly FHSIS M1/M2 health metrics.</div>
          </div>
        </div>
      </div>
    `, { size: 'lg' });
  },

  showImportExportModal() {
    UI.showModal(`
      <div class="donezo-modal-card">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
          <h2 style="font-family:'Outfit',sans-serif; font-size:1.3rem; font-weight:700; color:#111827; margin:0;">Data Import & Exports</h2>
          <button style="border:none; background:none; font-size:1.2rem; cursor:pointer; color:#9ca3af;" onclick="UI.closeModal()">&times;</button>
        </div>
        <p style="font-size:0.85rem; color:#6b7280; margin:0 0 18px;">Export healthcare registry spreadsheets or upload scanned documentation:</p>

        <div style="display:flex; flex-direction:column; gap:12px; margin-bottom:20px;">
          <div style="padding:14px; border:1px solid #e2e8f0; border-radius:14px; display:flex; align-items:center; justify-content:space-between; cursor:pointer;" onclick="UI.closeModal(); Router.navigate('admin-reports');">
            <div style="display:flex; align-items:center; gap:12px;">
              <div style="width:36px; height:36px; border-radius:10px; background:#ecfdf5; color:#0e382c; display:flex; align-items:center; justify-content:center;"><i data-lucide="file-spreadsheet"></i></div>
              <div>
                <div style="font-size:0.88rem; font-weight:700; color:#111827;">Export Full Registry (Excel .xlsx)</div>
                <div style="font-size:0.74rem; color:#6b7280;">Complete prenatal and immunization records via SheetJS</div>
              </div>
            </div>
            <i data-lucide="arrow-right" style="width:16px; height:16px; color:#94a3b8;"></i>
          </div>

          <div style="padding:14px; border:1px solid #e2e8f0; border-radius:14px; display:flex; align-items:center; justify-content:space-between; cursor:pointer;" onclick="UI.closeModal(); Router.navigate('admin-audit');">
            <div style="display:flex; align-items:center; gap:12px;">
              <div style="width:36px; height:36px; border-radius:10px; background:#eff6ff; color:#2563eb; display:flex; align-items:center; justify-content:center;"><i data-lucide="shield-check"></i></div>
              <div>
                <div style="font-size:0.88rem; font-weight:700; color:#111827;">Export Security Audit Trail (CSV)</div>
                <div style="font-size:0.74rem; color:#6b7280;">Timestamped mutation logs, login history, and admin actions</div>
              </div>
            </div>
            <i data-lucide="arrow-right" style="width:16px; height:16px; color:#94a3b8;"></i>
          </div>

          <div style="padding:14px; border:1px solid #e2e8f0; border-radius:14px; display:flex; align-items:center; justify-content:space-between; cursor:pointer;" onclick="UI.closeModal(); Router.navigate('admin-reports'); setTimeout(() => Pages._reportsPage(document.getElementById('main-content'), Auth.getSession(), 'admin-reports', 'scanned'), 100);">
            <div style="display:flex; align-items:center; gap:12px;">
              <div style="width:36px; height:36px; border-radius:10px; background:#fef3c7; color:#d97706; display:flex; align-items:center; justify-content:center;"><i data-lucide="upload-cloud"></i></div>
              <div>
                <div style="font-size:0.88rem; font-weight:700; color:#111827;">Upload Scanned Physical Reports</div>
                <div style="font-size:0.74rem; color:#6b7280;">Attach paper DOH / FHSIS forms as digital scans</div>
              </div>
            </div>
            <i data-lucide="arrow-right" style="width:16px; height:16px; color:#94a3b8;"></i>
          </div>
        </div>
      </div>
    `, { size: 'lg' });
  },

  showRemindersModal() {
    UI.showModal(`
      <div class="donezo-modal-card">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
          <div style="display:flex; align-items:center; gap:10px;">
            <div style="width:38px; height:38px; border-radius:50%; background:#e8f7f0; color:#0e382c; display:flex; align-items:center; justify-content:center;"><i data-lucide="calendar"></i></div>
            <div>
              <h2 style="font-family:'Outfit',sans-serif; font-size:1.2rem; font-weight:700; color:#111827; margin:0;">Clinic Schedule &amp; Directives</h2>
              <div style="font-size:0.76rem; color:#6b7280;">Barangay Health Center Operations &middot; Wed &amp; Fri 08:00 AM &ndash; 04:00 PM</div>
            </div>
          </div>
          <button style="border:none; background:none; font-size:1.2rem; cursor:pointer; color:#9ca3af;" onclick="UI.closeModal()">&times;</button>
        </div>

        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:14px; padding:16px; margin:16px 0;">
          <div style="font-weight:700; font-size:0.82rem; color:#111827; margin-bottom:8px;">Clinical Schedule &amp; Health Center Directives:</div>
          <ul style="font-size:0.78rem; color:#4b5563; line-height:1.6; margin:0; padding-left:18px;">
            <li><strong>Wednesday:</strong> Infant &amp; Child Immunization Day (BCG, Pentavalent, OPV/IPV, PCV, MMR).</li>
            <li><strong>Friday:</strong> Maternal &amp; Prenatal Consultation Clinic, Ultrasound referral, micronutrient distribution.</li>
            <li><strong>Daily:</strong> General health triage, vital signs monitoring, and emergency maternal transfers.</li>
            <li><strong>Field Operations:</strong> Barangay Health Worker (BHW) house-to-house purok tracking of overdue vaccines.</li>
          </ul>
        </div>

        <div style="display:flex; gap:10px; justify-content:flex-end;">
          <button class="donezo-btn-secondary" onclick="UI.closeModal()">Close</button>
          <button class="donezo-btn-primary" onclick="Router.navigate('admin-immunization'); UI.closeModal();"><i data-lucide="calendar"></i> Open Clinical Schedule</button>
        </div>
      </div>
    `, { size: 'lg' });
  },

  showHelpModal() {
    UI.showModal(`
      <div class="donezo-modal-card">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:14px;">
          <h2 style="font-family:'Outfit',sans-serif; font-size:1.3rem; font-weight:700; color:#111827; margin:0;">Admin Help & Center Guide</h2>
          <button style="border:none; background:none; font-size:1.2rem; cursor:pointer; color:#9ca3af;" onclick="UI.closeModal()">&times;</button>
        </div>
        <p style="font-size:0.84rem; color:#6b7280; margin:0 0 16px;">System documentation and role privileges for Barangay Health Center Administrators:</p>

        <div style="display:flex; flex-direction:column; gap:12px; max-height:360px; overflow-y:auto; padding-right:6px;">
          <div style="border-left:3px solid #0e382c; padding:8px 12px; background:#f8fafc; border-radius:0 8px 8px 0;">
            <strong style="font-size:0.82rem; color:#111827;">Role-Based Account Governance</strong>
            <p style="font-size:0.75rem; color:#64748b; margin:3px 0 0;">Create, archive, and reset passwords for Midwives, BHWs, and Administrators. Archived accounts are preserved for audit accountability.</p>
          </div>
          <div style="border-left:3px solid #10b981; padding:8px 12px; background:#f8fafc; border-radius:0 8px 8px 0;">
            <strong style="font-size:0.82rem; color:#111827;">Clinical Registries & Overdue Detection</strong>
            <p style="font-size:0.75rem; color:#64748b; margin:3px 0 0;">Automated flagging detects prenatal check-up visits overdue past 28 days, and flags missed child vaccine doses according to official DOH schedules.</p>
          </div>
          <div style="border-left:3px solid #0284c7; padding:8px 12px; background:#f8fafc; border-radius:0 8px 8px 0;">
            <strong style="font-size:0.82rem; color:#111827;">FHSIS & Statistical Reporting</strong>
            <p style="font-size:0.75rem; color:#64748b; margin:3px 0 0;">Generate monthly demographic and maternal-child health reports with one-click export to PDF and Excel (xlsx).</p>
          </div>
          <div style="border-left:3px solid #f59e0b; padding:8px 12px; background:#f8fafc; border-radius:0 8px 8px 0;">
            <strong style="font-size:0.82rem; color:#111827;">Security Audit Trail</strong>
            <p style="font-size:0.75rem; color:#64748b; margin:3px 0 0;">Immutable logging captures all user logins, record mutations, status changes, and exports.</p>
          </div>
        </div>

        <div style="margin-top:20px; display:flex; justify-content:flex-end;">
          <button class="donezo-btn-primary" onclick="UI.closeModal()">Understood</button>
        </div>
      </div>
    `, { size: 'lg' });
  },

  showMobileAppModal() {
    UI.closeModal();
  },

  renderSidebar(session) {
    const { role, name, profilePhoto } = session;
    const nameEl = document.getElementById('sidebar-name');
    if (nameEl) nameEl.textContent = name;
    const roleEl = document.getElementById('sidebar-role');
    if (roleEl) roleEl.textContent = role;
    const avatarEl = document.getElementById('sidebar-avatar');
    if (avatarEl) {
      if (profilePhoto) {
        avatarEl.style.backgroundImage = `url('${profilePhoto}')`;
        avatarEl.textContent = '';
      } else {
        avatarEl.style.backgroundImage = '';
        avatarEl.textContent = (name || 'U').charAt(0).toUpperCase();
      }
    }

    const current = Router.currentRoute;
    const navEl = document.getElementById('sidebar-nav');
    if (!navEl) return;

    // Header logo
    const headerBox = document.querySelector('.donezo-sidebar-header');
    if (headerBox) {
      headerBox.innerHTML = `
        <div class="med-sidebar-logo" style="padding: 4px 0;">
          <span class="med-logo-your">BHIS</span><span class="med-logo-logo">Health</span>
        </div>
      `;
    }

    const isDash = current === 'admin-dashboard' || current === 'midwife-dashboard' || current === 'bhw-dashboard';
    const isPrenatal = current.includes('prenatal');
    const isImm = current.includes('immunization');
    const isScheduler = current.includes('scheduler');
    const isReports = current.includes('reports');
    const isUsers = current.includes('users');
    const isArchives = current.includes('archives');
    const isSettings = current.includes('settings');
    const isAudit = current.includes('audit');

    const prenatalCount = State.cache.prenatal?.length || '';
    const overdueCount = (State.cache.children || []).filter(c => Imm.isOverdue(c)).length;

    navEl.innerHTML = `
      <div class="med-sidebar-section">Clinical Services</div>
      <button class="med-sidebar-item ${isDash ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-dashboard' : (role === 'BHW' ? 'bhw-dashboard' : 'admin-dashboard')}');UI.closeSidebar()">
        <i class="ph-bold ph-browsers"></i> <span>Dashboard</span>
      </button>
      <button class="med-sidebar-item ${isPrenatal ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-prenatal' : (role === 'BHW' ? 'bhw-prenatal' : 'admin-prenatal')}');UI.closeSidebar()">
        <i class="ph-bold ph-heartbeat"></i> <span>Prenatal Care</span>
        ${prenatalCount ? `<span style="background:var(--med-mint-subtle); color:var(--med-forest); font-size:0.68rem; font-weight:700; margin-left:auto; border-radius:12px; padding:2px 8px;">${prenatalCount}</span>` : ''}
      </button>
      <button class="med-sidebar-item ${isImm ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-immunization' : (role === 'BHW' ? 'bhw-children' : 'admin-immunization')}');UI.closeSidebar()">
        <i class="ph-bold ph-syringe"></i> <span>Immunization</span>
        ${overdueCount ? `<span style="background:#fee2e2; color:#dc2626; font-size:0.68rem; font-weight:700; margin-left:auto; border-radius:12px; padding:2px 8px;">${overdueCount}</span>` : ''}
      </button>
      ${role !== 'BHW' ? `
      <button class="med-sidebar-item ${isScheduler ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-scheduler' : 'admin-scheduler'}');UI.closeSidebar()">
        <i class="ph-bold ph-calendar-check"></i> <span>Vaccine Scheduler</span>
      </button>
      <button class="med-sidebar-item ${isReports ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-reports' : 'admin-reports'}');UI.closeSidebar()">
        <i class="ph-bold ph-files"></i> <span>Health Reports</span>
      </button>
      ` : ''}

      <div class="med-sidebar-section">Management</div>
      ${role === 'Admin' ? `
      <button class="med-sidebar-item ${isUsers ? 'active' : ''}" onclick="Router.navigate('admin-users');UI.closeSidebar()">
        <i class="ph-bold ph-users"></i> <span>Health Staff</span>
      </button>
      ` : ''}
      ${role !== 'BHW' ? `
      <button class="med-sidebar-item ${isArchives ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-archives' : 'admin-archives'}');UI.closeSidebar()">
        <i class="ph-bold ph-archive"></i> <span>Archives</span>
      </button>
      ` : ''}
      ${role === 'Admin' ? `
      <button class="med-sidebar-item ${isSettings ? 'active' : ''}" onclick="Router.navigate('admin-settings');UI.closeSidebar()">
        <i class="ph-bold ph-gear"></i> <span>Settings</span>
      </button>
      <button class="med-sidebar-item ${isAudit ? 'active' : ''}" onclick="Router.navigate('admin-audit');UI.closeSidebar()">
        <i class="ph-bold ph-shield-check"></i> <span>Audit Logs</span>
      </button>
      ` : `
      <button class="med-sidebar-item" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-profile' : 'bhw-profile'}');UI.closeSidebar()">
        <i class="ph-bold ph-user"></i> <span>My Profile</span>
      </button>
      `}
      <button class="med-sidebar-item" onclick="UI.showHelpModal();UI.closeSidebar()">
        <i class="ph-bold ph-question"></i> <span>Help &amp; Guide</span>
      </button>
      <button class="med-sidebar-item" onclick="Auth.logout()">
        <i class="ph-bold ph-sign-out"></i> <span>Logout</span>
      </button>
    `;

    if (window.lucide) lucide.createIcons();
  },

  toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebar-overlay').classList.toggle('show');
  },

  closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-overlay').classList.remove('show');
  },

  // ---- Pagination ----
  paginate(arr, page, perPage = 10) {
    const total = arr.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const pg = Math.min(Math.max(1, page), totalPages);
    return { items: arr.slice((pg - 1) * perPage, pg * perPage), page: pg, totalPages, total };
  },

  paginationHtml(page, totalPages, fnName) {
    if (totalPages <= 1) return '';
    let h = '<div class="pagination">';
    h += `<button class="page-btn" ${page === 1 ? 'disabled' : ''} onclick="${fnName}(${page - 1})">‹</button>`;
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - page) <= 1)
        h += `<button class="page-btn ${i === page ? 'active' : ''}" onclick="${fnName}(${i})">${i}</button>`;
      else if (Math.abs(i - page) === 2)
        h += `<button class="page-btn" disabled>…</button>`;
    }
    h += `<button class="page-btn" ${page === totalPages ? 'disabled' : ''} onclick="${fnName}(${page + 1})">›</button>`;
    return h + '</div>';
  },

  updateSidebarAvatar(photoSrc) {
    const avatarEl = document.getElementById('sidebar-avatar');
    if (!avatarEl) return;
    const sess = Auth.getSession();
    if (photoSrc) {
      avatarEl.style.backgroundImage = `url('${photoSrc}')`;
      avatarEl.style.backgroundSize = 'cover';
      avatarEl.style.backgroundPosition = 'center';
      avatarEl.textContent = '';
    } else {
      avatarEl.style.backgroundImage = '';
      avatarEl.textContent = sess ? sess.name.charAt(0).toUpperCase() : '?';
    }
  },
};

window.State = State;
window.UI = UI;
