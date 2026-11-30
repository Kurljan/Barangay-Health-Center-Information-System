'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   ui.js — Toasts, Modals, Confirm Dialogs, Navigation, and Sidebar
   ================================================================ */

const State = {
  cache: {
    settings: (typeof Store !== 'undefined' && Store.get) ? Store.get(STORAGE.SETTINGS) : null,
  },
  prenatal: { page: 1, search: '', filter: 'all', activeTab: 'patients', schedulerSearch: '', schedulerFilter: 'all', schedulerTrimester: 'all', schedulerPeriod: 'all', schedulerPage: 1, archiveSearch: '', selected: new Set() },
  children: { page: 1, search: '', filter: 'all', activeTab: 'children', schedulerFilter: 'all', schedulerVaccine: 'all', schedulerPeriod: 'all', schedulerSearch: '', schedulerPage: 1, verifierDob: '', archiveSearch: '', selected: new Set() },
  users: { page: 1, search: '', filter: 'all', statusFilter: 'all' },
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
    const sz = opts.size === 'xl' ? 'modal-xl' : opts.size === 'lg' ? 'modal-lg' : opts.size === 'sm' ? 'modal-sm' : opts.size === 'confirm' ? 'modal-confirm' : '';
    c.innerHTML = `<div class="modal ${sz}">${html}</div>`;
    ov.style.display = 'flex';

    // Ensure all close buttons have visible Phosphor 'X' icon and proper accessibility
    const closeBtns = c.querySelectorAll('.modal-close');
    closeBtns.forEach(btn => {
      btn.innerHTML = '<i class="ph-bold ph-x"></i>';
      btn.setAttribute('title', 'Close (Esc)');
      btn.setAttribute('aria-label', 'Close dialog');
    });

    // If a modal-header exists but has no close button, automatically add one
    const headers = c.querySelectorAll('.modal-header');
    headers.forEach(hdr => {
      if (!hdr.querySelector('.modal-close')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'modal-close';
        btn.setAttribute('onclick', 'UI.closeModal()');
        btn.setAttribute('title', 'Close (Esc)');
        btn.setAttribute('aria-label', 'Close dialog');
        btn.innerHTML = '<i class="ph-bold ph-x"></i>';
        hdr.appendChild(btn);
      }
    });

    // If no modal-header exists, add a floating close button in top right
    const modalBox = c.querySelector('.modal');
    if (modalBox && !c.querySelector('.modal-close')) {
      const flBtn = document.createElement('button');
      flBtn.type = 'button';
      flBtn.className = 'modal-close modal-floating-close';
      flBtn.setAttribute('onclick', 'UI.closeModal()');
      flBtn.setAttribute('title', 'Close (Esc)');
      flBtn.setAttribute('aria-label', 'Close dialog');
      flBtn.innerHTML = '<i class="ph-bold ph-x"></i>';
      modalBox.style.position = 'relative';
      modalBox.prepend(flBtn);
    }

    if (!UI._escListenerAttached) {
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          const overlay = document.getElementById('modal-overlay');
          if (overlay && overlay.style.display !== 'none') {
            UI.closeModal();
          }
        }
      });
      UI._escListenerAttached = true;
    }

    if (window.lucide) lucide.createIcons();
  },

  closeModal() {
    if (window.Concurrency) Concurrency.release('modal');
    document.getElementById('modal-overlay').style.display = 'none';
    document.getElementById('modal-container').innerHTML = '';
    UI._pendingConfirm = null;
  },

  closeModalOnOverlay(e) {
    if (e.target === document.getElementById('modal-overlay')) UI.closeModal();
  },

  // ---- Confirm Dialog ----
  confirm(title, msg, cb, type = null, opts = {}) {
    UI._pendingConfirm = cb;

    // Support object as 4th argument: UI.confirm(title, msg, cb, { type: '...' })
    if (typeof type === 'object' && type !== null) {
      opts = type;
      type = opts.type || null;
    }

    const tLower = (title || '').toLowerCase();
    const mLower = (msg || '').toLowerCase();

    // 1. Precise Action Determination (Sign Out ALWAYS takes highest priority)
    let actionType = 'primary';
    if (tLower.includes('sign out') || tLower.includes('logout') || mLower.includes('log out') || type === 'logout') {
      actionType = 'logout';
    } else if (tLower.includes('delete') || tLower.includes('purge') || tLower.includes('clear old') || (tLower.includes('remove') && !tLower.includes('tag')) || mLower.includes('cannot be undone')) {
      actionType = 'danger';
    } else if (tLower.includes('archive') || mLower.includes('archive')) {
      actionType = 'archive';
    } else if (tLower.includes('restore') || tLower.includes('unarchive') || mLower.includes('restore')) {
      actionType = 'restore';
    } else if (tLower.includes('download') || tLower.includes('export') || tLower.includes('generate report') || type === 'download') {
      actionType = 'download';
    } else if (tLower.includes('reset') || tLower.includes('revert')) {
      actionType = 'reset';
    } else if (tLower.includes('cancel') && (tLower.includes('schedule') || tLower.includes('vaccine'))) {
      actionType = 'cancel_schedule';
    } else if (
      tLower.includes('settings') || tLower.includes('save') || tLower.includes('update') || 
      tLower.includes('create') || tLower.includes('sync') || tLower.includes('preference') || 
      tLower.includes('password') || tLower.includes('username') || tLower.includes('email') ||
      mLower.includes('save') || mLower.includes('update') || type === 'success' || type === 'primary'
    ) {
      actionType = 'save';
    } else if (type === 'danger') {
      actionType = 'danger';
    } else if (type === 'warning') {
      actionType = 'warning';
    } else {
      actionType = type || 'primary';
    }

    // 2. Action Configuration Presets
    const configs = {
      logout: {
        themeClass: 'confirm-theme-slate',
        badgeClass: 'badge-slate',
        badgeIcon: 'ph-bold ph-sign-out',
        badgeText: 'Account Session',
        icon: 'ph-duotone ph-sign-out',
        btnClass: 'btn-confirm-dark',
        btnIcon: 'ph-bold ph-sign-out',
        defaultConfirmText: 'Sign Out'
      },
      save: {
        themeClass: 'confirm-theme-success',
        badgeClass: 'badge-emerald',
        badgeIcon: 'ph-bold ph-sliders-horizontal',
        badgeText: 'System Configuration',
        icon: 'ph-duotone ph-floppy-disk',
        btnClass: 'btn-confirm-primary',
        btnIcon: 'ph-bold ph-check',
        defaultConfirmText: 'Save Changes'
      },
      danger: {
        themeClass: 'confirm-theme-danger',
        badgeClass: 'badge-crimson',
        badgeIcon: 'ph-bold ph-warning-octagon',
        badgeText: 'Irreversible Action',
        icon: 'ph-duotone ph-trash',
        btnClass: 'btn-confirm-danger',
        btnIcon: 'ph-bold ph-trash',
        defaultConfirmText: 'Delete Record'
      },
      archive: {
        themeClass: 'confirm-theme-amber',
        badgeClass: 'badge-amber',
        badgeIcon: 'ph-bold ph-archive',
        badgeText: 'Record Archival',
        icon: 'ph-duotone ph-archive',
        btnClass: 'btn-confirm-archive',
        btnIcon: 'ph-bold ph-archive',
        defaultConfirmText: 'Archive Record'
      },
      restore: {
        themeClass: 'confirm-theme-teal',
        badgeClass: 'badge-teal',
        badgeIcon: 'ph-bold ph-arrow-counter-clockwise',
        badgeText: 'Record Restoration',
        icon: 'ph-duotone ph-arrow-counter-clockwise',
        btnClass: 'btn-confirm-teal',
        btnIcon: 'ph-bold ph-arrow-counter-clockwise',
        defaultConfirmText: 'Restore Record'
      },
      reset: {
        themeClass: 'confirm-theme-amber',
        badgeClass: 'badge-amber',
        badgeIcon: 'ph-bold ph-arrow-counter-clockwise',
        badgeText: 'Schedule Reset',
        icon: 'ph-duotone ph-arrow-counter-clockwise',
        btnClass: 'btn-confirm-warning',
        btnIcon: 'ph-bold ph-arrow-counter-clockwise',
        defaultConfirmText: 'Reset Schedule'
      },
      cancel_schedule: {
        themeClass: 'confirm-theme-amber',
        badgeClass: 'badge-amber',
        badgeIcon: 'ph-bold ph-calendar-x',
        badgeText: 'Schedule Cancellation',
        icon: 'ph-duotone ph-calendar-x',
        btnClass: 'btn-confirm-warning',
        btnIcon: 'ph-bold ph-x',
        defaultConfirmText: 'Cancel Schedule'
      },
      warning: {
        themeClass: 'confirm-theme-amber',
        badgeClass: 'badge-amber',
        badgeIcon: 'ph-bold ph-warning-circle',
        badgeText: 'Confirmation Required',
        icon: 'ph-duotone ph-warning-circle',
        btnClass: 'btn-confirm-warning',
        btnIcon: 'ph-bold ph-arrow-right',
        defaultConfirmText: 'Confirm'
      },
      download: {
        themeClass: 'confirm-theme-emerald',
        badgeClass: 'badge-emerald',
        badgeIcon: 'ph-bold ph-file-arrow-down',
        badgeText: 'Report Export',
        icon: 'ph-duotone ph-file-arrow-down',
        btnClass: 'btn-confirm-emerald',
        btnIcon: 'ph-bold ph-download-simple',
        defaultConfirmText: 'Generate & Download'
      },
      primary: {
        themeClass: 'confirm-theme-success',
        badgeClass: 'badge-emerald',
        badgeIcon: 'ph-bold ph-check-circle',
        badgeText: 'Confirmation Required',
        icon: 'ph-duotone ph-check-circle',
        btnClass: 'btn-confirm-primary',
        btnIcon: 'ph-bold ph-check',
        defaultConfirmText: 'Confirm'
      }
    };

    const cfg = configs[actionType] || configs.primary;

    const confirmText = opts.confirmText || (
      actionType === 'logout' ? 'Sign Out' :
      actionType === 'danger' && tLower.includes('delete') ? 'Delete Record' :
      actionType === 'danger' && tLower.includes('clear') ? 'Clear Logs' :
      actionType === 'archive' ? 'Archive Record' :
      actionType === 'restore' ? 'Restore Record' :
      actionType === 'download' ? 'Download Report' :
      actionType === 'reset' ? 'Reset Schedule' :
      actionType === 'cancel_schedule' ? 'Cancel Schedule' :
      actionType === 'save' && tLower.includes('settings') ? 'Save Settings' :
      actionType === 'save' && tLower.includes('password') ? 'Update Password' :
      actionType === 'save' && tLower.includes('staff') ? (tLower.includes('create') ? 'Create Account' : 'Save Staff') :
      actionType === 'save' && tLower.includes('sync') ? 'Sync Vaccines' :
      cfg.defaultConfirmText
    );

    const cancelText = opts.cancelText || 'Cancel';
    const badgeText = opts.badgeText || cfg.badgeText;

    UI.showModal(`
      <div class="bhis-confirm-modal">
        <div class="confirm-badge-wrap">
          <span class="confirm-category-badge ${cfg.badgeClass}">
            <i class="${cfg.badgeIcon}"></i>
            <span>${badgeText}</span>
          </span>
        </div>
        <div class="confirm-icon-bubble ${cfg.themeClass}">
          <div class="confirm-icon-ring">
            <i class="${cfg.icon}"></i>
          </div>
        </div>
        <div class="confirm-content-block">
          <h3 class="confirm-title">${esc(title)}</h3>
          <p class="confirm-desc">${esc(msg)}</p>
        </div>
        <div class="confirm-actions-row">
          <button type="button" class="btn btn-confirm-cancel" onclick="UI.closeModal()">${esc(cancelText)}</button>
          <button type="button" class="btn btn-confirm-action ${cfg.btnClass}" onclick="UI._doConfirm()">
            <i class="${cfg.btnIcon}"></i>
            <span>${esc(confirmText)}</span>
          </button>
        </div>
      </div>
    `, { size: 'confirm' });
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

    const session = Auth.getSession();
    const role = (session && session.role) || 'Admin';
    const canReadMed = window.Permissions ? Permissions.has('canReadMedical', session) : true;
    const canWriteMed = window.Permissions ? Permissions.has('canWriteMedical', session) : (role !== 'BHW');
    const users = State.cache.users || [];
    const prenatal = canReadMed ? (State.cache.prenatal || []) : [];
    const children = canReadMed ? (State.cache.children || []) : [];
    const logs = role === 'Admin' ? (State.cache.logs || []) : [];

    const matchedUsers = role === 'Admin'
      ? users.filter(u =>
          (u.name || '').toLowerCase().includes(q) ||
          (u.username || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.role || '').toLowerCase().includes(q) ||
          (u.profession || '').toLowerCase().includes(q)
        ).slice(0, 4)
      : [];
    const matchedPrenatal = prenatal.filter(p =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.address || '').toLowerCase().includes(q) ||
      (p.purok || '').toLowerCase().includes(q) ||
      (p.familySerialNo || '').toLowerCase().includes(q)
    ).slice(0, 4);
    const matchedChildren = children.filter(c =>
      (c.name || '').toLowerCase().includes(q) ||
      (c.motherName || '').toLowerCase().includes(q) ||
      (c.purok || '').toLowerCase().includes(q) ||
      (c.address || '').toLowerCase().includes(q)
    ).slice(0, 4);
    const matchedLogs = logs.filter(l =>
      (l.action || '').toLowerCase().includes(q) ||
      (l.target || '').toLowerCase().includes(q) ||
      (l.details || '').toLowerCase().includes(q) ||
      (l.username || '').toLowerCase().includes(q)
    ).slice(0, 3);

    const hasResults = matchedUsers.length || matchedPrenatal.length || matchedChildren.length || matchedLogs.length;
    if (!hasResults) {
      dropdown.innerHTML = '<div style="padding:14px; text-align:center; color:#94a3b8; font-size:0.8rem;">No matching records, patients, or staff found</div>';
      dropdown.style.display = 'block';
      return;
    }

    const prenatalRoute = role === 'Midwife' ? 'midwife-prenatal' : (role === 'BHW' ? 'bhw-prenatal' : 'admin-prenatal');
    const childRoute = role === 'Midwife' ? 'midwife-immunization' : (role === 'BHW' ? 'bhw-children' : 'admin-immunization');

    let html = '';
    if (matchedUsers.length && role === 'Admin') {
      html += '<div style="font-size:0.68rem; font-weight:700; color:#9ca3af; padding:8px 12px 4px; text-transform:uppercase;">Staff & Users</div>';
      matchedUsers.forEach(u => {
        const uid = String(u.id || u._id || '');
        const roleLabel = u.role === 'Admin' && u.profession ? `${u.role} • ${u.profession}` : u.role;
        html += `<div style="padding:8px 12px; display:flex; align-items:center; justify-content:space-between; cursor:pointer; border-radius:8px;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'" onclick="UI.closeSearchDropdown(); State.users.search='${esc(u.username || u.name)}'; Router.navigate('admin-users'); setTimeout(() => Pages.showEditUserModal && Pages.showEditUserModal('${uid}'), 400);">
          <div><div style="font-weight:600; font-size:0.82rem; color:#111827;">${esc(u.name)}</div><div style="font-size:0.7rem; color:#6b7280;">@${esc(u.username)} · ${esc(roleLabel)}</div></div>
          <span class="donezo-pill-badge" style="font-size:0.62rem;">${esc(u.role)}</span>
        </div>`;
      });
    }
    if (matchedPrenatal.length) {
      html += '<div style="font-size:0.68rem; font-weight:700; color:#9ca3af; padding:8px 12px 4px; text-transform:uppercase;">Prenatal Patients</div>';
      matchedPrenatal.forEach(p => {
        const pid = String(p.id || p._id || '');
        const onPrenatalClick = !canWriteMed
          ? `UI.closeSearchDropdown(); Router.navigate('${prenatalRoute}');`
          : `UI.closeSearchDropdown(); Router.navigate('${prenatalRoute}'); setTimeout(() => Pages.showPrenatalDetail && Pages.showPrenatalDetail('${pid}', '${prenatalRoute}'), 350);`;
        html += `<div style="padding:8px 12px; display:flex; align-items:center; justify-content:space-between; cursor:pointer; border-radius:8px;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'" onclick="${onPrenatalClick}">
          <div><div style="font-weight:600; font-size:0.82rem; color:#111827;">${esc(p.name)}</div><div style="font-size:0.7rem; color:#6b7280;">${esc(p.purok || p.address || 'Barangay Center')}</div></div>
          <span style="font-size:0.65rem; color:#0e382c; font-weight:600;">Patient</span>
        </div>`;
      });
    }
    if (matchedChildren.length) {
      html += '<div style="font-size:0.68rem; font-weight:700; color:#9ca3af; padding:8px 12px 4px; text-transform:uppercase;">Children & Immunization</div>';
      matchedChildren.forEach(c => {
        const cid = String(c.id || c._id || '');
        const onChildClick = !canWriteMed
          ? `UI.closeSearchDropdown(); Router.navigate('${childRoute}'); setTimeout(() => Pages.bhwViewSchedule && Pages.bhwViewSchedule('${cid}'), 350);`
          : `UI.closeSearchDropdown(); Router.navigate('${childRoute}'); setTimeout(() => Pages.showChildDetail && Pages.showChildDetail('${cid}', '${childRoute}'), 350);`;
        html += `<div style="padding:8px 12px; display:flex; align-items:center; justify-content:space-between; cursor:pointer; border-radius:8px;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'" onclick="${onChildClick}">
          <div><div style="font-weight:600; font-size:0.82rem; color:#111827;">${esc(c.name)}</div><div style="font-size:0.7rem; color:#6b7280;">Mother: ${esc(c.motherName || '—')}</div></div>
          <span style="font-size:0.65rem; color:#10b981; font-weight:600;">Immunization</span>
        </div>`;
      });
    }
    if (matchedLogs.length && role === 'Admin') {
      html += '<div style="font-size:0.68rem; font-weight:700; color:#9ca3af; padding:8px 12px 4px; text-transform:uppercase;">Audit Events</div>';
      matchedLogs.forEach(l => {
        html += `<div style="padding:8px 12px; display:flex; align-items:center; justify-content:space-between; cursor:pointer; border-radius:8px;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'" onclick="UI.closeSearchDropdown(); Router.navigate('admin-audit');">
          <div style="min-width:0;overflow:hidden;"><div style="font-weight:600; font-size:0.8rem; color:#111827; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(l.action || 'Event')}: ${esc(l.target || l.details || '')}</div><div style="font-size:0.7rem; color:#6b7280;">By @${esc(l.username || 'system')}</div></div>
          <span style="font-size:0.65rem; color:#d97706; font-weight:600; flex-shrink:0;">Audit</span>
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
    if (!isVisible) {
      this._notifSeen = true;
      try { sessionStorage.setItem('bhis_notif_seen', '1'); } catch (_) {}
      const dot = document.getElementById('notif-bell-dot');
      if (dot) dot.style.display = 'none';
    }
  },

  openNotifPatient(kind, id, route) {
    this._notifSeen = true;
    try { sessionStorage.setItem('bhis_notif_seen', '1'); } catch (_) {}
    const dot = document.getElementById('notif-bell-dot');
    if (dot) dot.style.display = 'none';
    const dropdown = document.getElementById('donezo-notif-dropdown');
    if (dropdown) dropdown.style.display = 'none';

    Router.navigate(route);
    if (!id) return;
    setTimeout(() => {
      if (kind === 'prenatal' && window.Pages && Pages.showPrenatalDetail) {
        Pages.showPrenatalDetail(id, route);
      } else if (kind === 'child' && window.Pages && Pages.showChildDetail) {
        Pages.showChildDetail(id, route);
      }
    }, 350);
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

  async showHelpModal() {
    const session = (typeof Auth !== 'undefined' && Auth.getSession()) || {};
    const isMidwife = session.role === 'Midwife';
    const isBhw = session.role === 'BHW';
    const isAdmin = session.role === 'Admin';
    const routePrefix = isAdmin ? 'admin' : (isBhw ? 'bhw' : 'midwife');

    // Fetch staff if available to get Main Administrator info
    let mainAdmin = {
      name: 'Super Administrator',
      username: 'admin',
      email: 'maxismad63@gmail.com',
      contact: '0917-000-0000'
    };
    try {
      if (typeof API !== 'undefined' && API.get) {
        const staffRes = await API.get('/users/staff').catch(() => ({ staff: [] }));
        const staffList = staffRes.staff || [];
        const found = staffList.find(u => (u.email || '').toLowerCase().trim() === 'maxismad63@gmail.com') || staffList.find(u => u.role === 'Admin');
        if (found) mainAdmin = found;
      }
    } catch (e) {}

    const isSuperAdmin = (session.role || '').toLowerCase() === 'admin' && (session.email || '').toLowerCase().trim() === 'maxismad63@gmail.com';
    const adminSuffix = (mainAdmin.id || mainAdmin._id || mainAdmin.username || 'ADMIN').toString().replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '7729';
    const expectedMasterCode = `BHIS-MASTER-${adminSuffix}-SA01`;

    UI.showModal(`
      <div style="padding: 4px 2px;">
        <!-- Modal Header -->
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:20px; padding-bottom:16px; border-bottom:1px solid #e2e8f0; gap:12px;">
          <div>
            <div style="display:inline-flex; align-items:center; gap:6px; font-size:0.72rem; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:#0e382c; background:#dcf2e6; border:1px solid #bbf7d0; border-radius:9999px; padding:4px 12px; margin-bottom:8px;">
              <i class="ph-bold ph-book-open"></i> ${isMidwife ? 'Clinical Operations Guide' : (isBhw ? 'BHW Operations Guide' : 'System Administration Guide')}
            </div>
            <h2 style="font-family:'Outfit',sans-serif; font-size:1.4rem; font-weight:800; color:#0f172a; margin:0 0 4px 0;">
              ${isMidwife ? 'Midwife Clinical Action & Support Guide' : (isBhw ? 'Barangay Health Worker Support Guide' : 'Barangay Health Center Administrator Guide')}
            </h2>
            <p style="font-size:0.84rem; color:#64748b; margin:0;">
              Direct clinical operations directory and official Main Administrator support desk.
            </p>
          </div>
          <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
        </div>

        <div style="display:flex; flex-direction:column; gap:22px;">

          <!-- 1. DIRECT CLINICAL ACTIONS (Only for clinical write staff: Midwife & Admin-Midwife) -->
          ${(window.Permissions ? Permissions.has('canWriteMedical', session) : (session?.role === 'Midwife')) ? `
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
              <div style="font-size:0.90rem; font-weight:800; color:#0f172a; display:flex; align-items:center; gap:8px;">
                <i class="ph-bold ph-lightning" style="color:#0284c7; font-size:1.05rem;"></i> Direct Clinical Actions
              </div>
              <span class="badge badge-info" style="font-size:0.72rem; font-weight:700;">6 Quick Actions</span>
            </div>

            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:12px;">
              <!-- 1. Expecting Mother -->
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="width:38px; height:38px; border-radius:10px; background:#fce7f3; color:#be185d; display:flex; align-items:center; justify-content:center; font-size:1.2rem; flex-shrink:0;">
                    <i class="ph-bold ph-heartbeat"></i>
                  </div>
                  <div>
                    <strong style="font-size:0.84rem; display:block; color:#0f172a;">Expecting Mother</strong>
                    <span style="font-size:0.73rem; color:#64748b;">Maternal registration</span>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" onclick="UI.closeModal();setTimeout(()=>Pages.showAddPrenatalModal('${routePrefix}-prenatal'),150)" style="background:#0e382c; border-color:#0e382c; font-size:0.76rem; font-weight:700; padding:6px 14px; border-radius:8px; white-space:nowrap; display:inline-flex; align-items:center; gap:6px;">
                  <i class="ph-bold ph-user-plus"></i> Register
                </button>
              </div>

              <!-- 2. Maternal Check-up -->
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="width:38px; height:38px; border-radius:10px; background:#eff6ff; color:#1d4ed8; display:flex; align-items:center; justify-content:center; font-size:1.2rem; flex-shrink:0;">
                    <i class="ph-bold ph-calendar-plus"></i>
                  </div>
                  <div>
                    <strong style="font-size:0.84rem; display:block; color:#0f172a;">Maternal Check-up</strong>
                    <span style="font-size:0.73rem; color:#64748b;">Schedule trimester visit</span>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" onclick="UI.closeModal();setTimeout(()=>Pages.showSchedulePrenatalVisitModal(null, '${routePrefix}-prenatal'),150)" style="background:#0e382c; border-color:#0e382c; font-size:0.76rem; font-weight:700; padding:6px 14px; border-radius:8px; white-space:nowrap; display:inline-flex; align-items:center; gap:6px;">
                  <i class="ph-bold ph-calendar-plus"></i> Schedule
                </button>
              </div>

              <!-- 3. Infant EPI Registry -->
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="width:38px; height:38px; border-radius:10px; background:#dcfce7; color:#15803d; display:flex; align-items:center; justify-content:center; font-size:1.2rem; flex-shrink:0;">
                    <i class="ph-bold ph-baby"></i>
                  </div>
                  <div>
                    <strong style="font-size:0.84rem; display:block; color:#0f172a;">Infant EPI Registry</strong>
                    <span style="font-size:0.73rem; color:#64748b;">Enroll newborn infant</span>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" onclick="UI.closeModal();setTimeout(()=>Pages.showRegisterChildModal('${routePrefix}-immunization'),150)" style="background:#0e382c; border-color:#0e382c; font-size:0.76rem; font-weight:700; padding:6px 14px; border-radius:8px; white-space:nowrap; display:inline-flex; align-items:center; gap:6px;">
                  <i class="ph-bold ph-baby"></i> Enroll
                </button>
              </div>

              <!-- 4. Vaccine Session -->
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="width:38px; height:38px; border-radius:10px; background:#fef3c7; color:#b45309; display:flex; align-items:center; justify-content:center; font-size:1.2rem; flex-shrink:0;">
                    <i class="ph-bold ph-calendar-check"></i>
                  </div>
                  <div>
                    <strong style="font-size:0.84rem; display:block; color:#0f172a;">Vaccine Session</strong>
                    <span style="font-size:0.73rem; color:#64748b;">Book clinic dose</span>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" onclick="UI.closeModal();setTimeout(()=>Pages.showScheduleVaccineModal(),150)" style="background:#0e382c; border-color:#0e382c; font-size:0.76rem; font-weight:700; padding:6px 14px; border-radius:8px; white-space:nowrap; display:inline-flex; align-items:center; gap:6px;">
                  <i class="ph-bold ph-calendar-check"></i> Schedule
                </button>
              </div>

              <!-- 5. Administer Dose -->
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="width:38px; height:38px; border-radius:10px; background:#e0f2fe; color:#0284c7; display:flex; align-items:center; justify-content:center; font-size:1.2rem; flex-shrink:0;">
                    <i class="ph-bold ph-syringe"></i>
                  </div>
                  <div>
                    <strong style="font-size:0.84rem; display:block; color:#0f172a;">Administer Dose</strong>
                    <span style="font-size:0.73rem; color:#64748b;">Record given vaccine</span>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" onclick="UI.closeModal();setTimeout(()=>Pages.quickLogVaccineModal('${routePrefix}-immunization'),150)" style="background:#0e382c; border-color:#0e382c; font-size:0.76rem; font-weight:700; padding:6px 14px; border-radius:8px; white-space:nowrap; display:inline-flex; align-items:center; gap:6px;">
                  <i class="ph-bold ph-syringe"></i> Log Dose
                </button>
              </div>

              <!-- 6. Reports -->
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="width:38px; height:38px; border-radius:10px; background:#f3e8ff; color:#7e22ce; display:flex; align-items:center; justify-content:center; font-size:1.2rem; flex-shrink:0;">
                    <i class="ph-bold ph-file-text"></i>
                  </div>
                  <div>
                    <strong style="font-size:0.84rem; display:block; color:#0f172a;">DOH / FHSIS Reports</strong>
                    <span style="font-size:0.73rem; color:#64748b;">PDF &amp; Excel census</span>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" onclick="UI.closeModal();Router.navigate('${routePrefix}-reports')" style="background:#0e382c; border-color:#0e382c; font-size:0.76rem; font-weight:700; padding:6px 14px; border-radius:8px; white-space:nowrap; display:inline-flex; align-items:center; gap:6px;">
                  <i class="ph-bold ph-chart-pie-slice"></i> Reports
                </button>
              </div>
            </div>
          </div>
          ` : ''}

          <!-- 2. MAIN ADMINISTRATOR HELP CONTACT -->
          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:14px; padding:18px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px; padding-bottom:12px; border-bottom:1px solid #e2e8f0;">
              <div style="display:flex; align-items:center; gap:12px;">
                <div style="width:44px; height:44px; border-radius:12px; background:#0e382c; color:#ffffff; display:flex; align-items:center; justify-content:center; font-size:1.35rem; flex-shrink:0; box-shadow:0 4px 12px rgba(14,56,44,0.18);">
                  <i class="ph-bold ph-shield-star"></i>
                </div>
                <div>
                  <div style="font-size:1.02rem; font-weight:800; color:#0f172a;">${esc(mainAdmin.name || 'Alan Reye')}</div>
                  <div style="font-size:0.78rem; color:#0e382c; font-weight:700;">Main Health Center &amp; System Administrator (Super Admin)</div>
                </div>
              </div>
              <span class="badge badge-high-risk" style="font-size:0.74rem; font-weight:800; padding:4px 12px;">
                <i class="ph-bold ph-shield-check"></i> Root Authority
              </span>
            </div>

            <!-- Contact Grid -->
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:12px; background:#ffffff; padding:14px; border-radius:10px; border:1px solid #e2e8f0;">
              <div style="display:flex; align-items:center; gap:10px;">
                <div style="width:32px; height:32px; border-radius:8px; background:#eff6ff; color:#1d4ed8; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                  <i class="ph-bold ph-hospital"></i>
                </div>
                <div>
                  <span style="color:#64748b; font-size:0.70rem; font-weight:700; text-transform:uppercase; display:block;">Location</span>
                  <strong style="color:#0f172a; font-size:0.80rem;">Barangay Health Center Room 101</strong>
                </div>
              </div>

              <div style="display:flex; align-items:center; gap:10px;">
                <div style="width:32px; height:32px; border-radius:8px; background:#dcfce7; color:#15803d; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                  <i class="ph-bold ph-phone-call"></i>
                </div>
                <div>
                  <span style="color:#64748b; font-size:0.70rem; font-weight:700; text-transform:uppercase; display:block;">Direct Hotline</span>
                  <a href="tel:${esc(mainAdmin.contact || '029838713')}" style="color:#0f172a; font-weight:700; font-size:0.80rem; text-decoration:none;">${esc(mainAdmin.contact || '029838713')}</a>
                </div>
              </div>

              <div style="display:flex; align-items:center; gap:10px;">
                <div style="width:32px; height:32px; border-radius:8px; background:#fef3c7; color:#b45309; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                  <i class="ph-bold ph-envelope-simple"></i>
                </div>
                <div>
                  <span style="color:#64748b; font-size:0.70rem; font-weight:700; text-transform:uppercase; display:block;">Official Support Email</span>
                  <a href="mailto:${esc(mainAdmin.email || 'xsjdkh@gmail.com')}" style="color:#0f172a; font-weight:700; font-size:0.80rem; text-decoration:none;">${esc(mainAdmin.email || 'xsjdkh@gmail.com')}</a>
                </div>
              </div>

              <div style="display:flex; align-items:center; gap:10px;">
                <div style="width:32px; height:32px; border-radius:8px; background:#f3e8ff; color:#7e22ce; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                  <i class="ph-bold ph-clock"></i>
                </div>
                <div>
                  <span style="color:#64748b; font-size:0.70rem; font-weight:700; text-transform:uppercase; display:block;">Escalation Duty</span>
                  <strong style="color:#0f172a; font-size:0.80rem;">Mon – Fri: 8AM – 5PM (24/7 On-Call)</strong>
                </div>
              </div>
            </div>

            <!-- RESTRICTED NOTICE FOR NON-SUPERADMIN (NO INPUT ALLOWED) -->
            ${!isSuperAdmin ? `
            <div style="margin-top:16px; padding:14px 18px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:12px; display:flex; align-items:flex-start; gap:14px;">
              <div style="width:36px; height:36px; border-radius:10px; background:#dbeafe; color:#1d4ed8; display:flex; align-items:center; justify-content:center; font-size:1.25rem; flex-shrink:0;">
                <i class="ph-bold ph-lock-key"></i>
              </div>
              <div>
                <div style="font-size:0.85rem; font-weight:800; color:#1e40af; margin-bottom:3px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                  <span>Super Admin Master Control Key Restricted</span>
                  <span class="badge" style="background:#dbeafe; color:#1e40af; font-size:0.68rem; font-weight:800; padding:2px 8px;">Super Admin Only</span>
                </div>
                <p style="font-size:0.77rem; color:#1e3a8a; margin:0; line-height:1.5;">
                  Master control code entry is <strong>strictly restricted to the Super Administrator</strong> (${esc(mainAdmin.name || 'maxismad63@gmail.com')}). Clinical personnel and other staff are not permitted to input or execute master control codes. If you require record overrides, patient record deletions, or security adjustments, the Super Administrator must authenticate in person.
                </p>
              </div>
            </div>
            ` : `
            <!-- FOR SUPER ADMIN (maxismad63@gmail.com) ONLY: Master control input! -->
            <div style="margin-top:16px; padding:16px 18px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
                <div style="font-size:0.85rem; font-weight:800; color:#166534; display:flex; align-items:center; gap:8px;">
                  <i class="ph-bold ph-shield-check" style="font-size:1.15rem; color:#15803d;"></i> Super Admin Master Control Authorization
                </div>
                <span class="badge badge-high-risk" style="font-size:0.68rem; font-weight:800;">Super Administrator (maxismad63@gmail.com)</span>
              </div>
              <p style="font-size:0.77rem; color:#15803d; margin:0 0 12px; line-height:1.45;">
                Enter your Super Admin Master Control Code (found in your Profile) to authorize emergency overrides and administrative modifications:
              </p>
              <div style="display:flex; gap:10px;">
                <input
                  type="password"
                  id="modal-admin-code-input"
                  class="form-control"
                  placeholder="Enter Super Admin Master Control Code..."
                  style="font-family:monospace; font-size:0.84rem; font-weight:700; background:#ffffff; border-color:#86efac;"
                >
                <button type="button" class="btn btn-sm btn-primary" onclick="Pages.verifyAdminControlCode('modal-admin-code-input', 'modal-admin-verify-feedback')" style="background:#0e382c; border-color:#0e382c; font-weight:700; white-space:nowrap; padding:8px 20px; border-radius:8px;">
                  <i class="ph-bold ph-shield-check"></i> Authorize
                </button>
              </div>
              <div id="modal-admin-verify-feedback" style="display:none; margin-top:10px;"></div>
            </div>
            `}
          </div>

        </div>

        <!-- Modal Footer -->
        <div style="margin-top:20px; padding-top:16px; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end;">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()" style="font-weight:700; padding:8px 24px; border-radius:8px;">
            <i class="ph-bold ph-x"></i> Close Guide
          </button>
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
    const isImm = current.includes('immunization') || current === 'bhw-children';
    const isScheduler = current.includes('scheduler');
    const isReports = current.includes('reports');
    const isUsers = current.includes('users');
    const isArchives = current.includes('archives');
    const isSettings = current.includes('settings');
    const isAudit = current === 'admin-audit';
    const isMyLog = current.includes('my-log');
    const isProfile = current.includes('profile');

    const canReadMed = window.Permissions ? Permissions.has('canReadMedical', session) : true;
    const canManageSys = window.Permissions ? Permissions.has('canManageSystem', session) : (role === 'Admin');
    const effProf = window.Permissions ? Permissions.effectiveProfession(session) : '';
    const sidebarRoleEl = document.getElementById('sidebar-user-role');
    if (sidebarRoleEl && role === 'Admin' && effProf) {
      sidebarRoleEl.textContent = `Admin • ${effProf}`;
    }

    const prenatalCount = canReadMed ? (State.cache.prenatal?.length || '') : '';
    const childrenCount = canReadMed ? (State.cache.children?.length || '') : '';
    const overdueCount = canReadMed ? (State.cache.children || []).filter(c => Imm.isOverdue(c)).length : 0;

    navEl.innerHTML = `
      <div class="med-sidebar-section">${canReadMed ? 'Clinical Services' : 'System Overview'}</div>
      <button class="med-sidebar-item ${isDash ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-dashboard' : (role === 'BHW' ? 'bhw-dashboard' : 'admin-dashboard')}');UI.closeSidebar()">
        <i class="ph-bold ph-browsers"></i> <span>Dashboard</span>
      </button>
      ${canReadMed ? `
      <button class="med-sidebar-item ${isPrenatal ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-prenatal' : (role === 'BHW' ? 'bhw-prenatal' : 'admin-prenatal')}');UI.closeSidebar()">
        <i class="ph-bold ph-heartbeat"></i> <span>Prenatal Care</span>
        ${prenatalCount ? `<span style="background:var(--med-mint-subtle); color:var(--med-forest); font-size:0.68rem; font-weight:700; margin-left:auto; border-radius:12px; padding:2px 8px;">${prenatalCount}</span>` : ''}
      </button>
      <button class="med-sidebar-item ${isImm ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-immunization' : (role === 'BHW' ? 'bhw-children' : 'admin-immunization')}');UI.closeSidebar()">
        <i class="ph-bold ph-syringe"></i> <span>Immunization</span>
        ${childrenCount ? `<span style="background:var(--med-mint-subtle); color:var(--med-forest); font-size:0.68rem; font-weight:700; margin-left:auto; border-radius:12px; padding:2px 8px;">${childrenCount}</span>` : ''}
      </button>
      ${role !== 'BHW' ? `
      <button class="med-sidebar-item ${isReports ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-reports' : 'admin-reports'}');UI.closeSidebar()">
        <i class="ph-bold ph-files"></i> <span>Health Reports</span>
      </button>
      ` : ''}
      ` : ''}

      <div class="med-sidebar-section">Management</div>
      ${canManageSys ? `
      <button class="med-sidebar-item ${isUsers ? 'active' : ''}" onclick="Router.navigate('admin-users');UI.closeSidebar()">
        <i class="ph-bold ph-users"></i> <span>Health Staff</span>
      </button>
      <button class="med-sidebar-item ${isSettings ? 'active' : ''}" onclick="Router.navigate('admin-settings');UI.closeSidebar()">
        <i class="ph-bold ph-gear"></i> <span>Settings</span>
      </button>
      <button class="med-sidebar-item ${isAudit ? 'active' : ''}" onclick="Router.navigate('admin-audit');UI.closeSidebar()">
        <i class="ph-bold ph-shield-check"></i> <span>Audit Logs</span>
      </button>
      ` : ''}
      <button class="med-sidebar-item ${isMyLog ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-my-log' : (role === 'BHW' ? 'bhw-my-log' : 'admin-my-log')}');UI.closeSidebar()">
        <i class="ph-bold ph-clock-counter-clockwise"></i> <span>My Activity Log</span>
      </button>
      <button class="med-sidebar-item ${isProfile ? 'active' : ''}" onclick="Router.navigate('${role === 'Midwife' ? 'midwife-profile' : (role === 'BHW' ? 'bhw-profile' : 'admin-profile')}');UI.closeSidebar()">
        <i class="ph-bold ph-user-circle"></i> <span>My Profile</span>
      </button>
      <button class="med-sidebar-item" onclick="UI.showHelpModal();UI.closeSidebar()">
        <i class="ph-bold ph-question"></i> <span>Help &amp; Guide</span>
      </button>
      <button class="med-sidebar-item" onclick="Auth.logout()">
        <i class="ph-bold ph-sign-out"></i> <span>Logout</span>
      </button>

      <div id="pwa-status-widget" style="padding:12px 14px;margin-top:16px;border-top:1px solid #e2e8f0;font-size:0.75rem;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
          <span style="color:#64748b;font-weight:600;">Status:</span>
          <span id="pwa-network-badge" style="display:inline-flex;align-items:center;gap:4px;font-weight:700;color:${navigator.onLine ? '#16a34a' : '#d97706'};">
            <span style="width:7px;height:7px;border-radius:50%;background:${navigator.onLine ? '#16a34a' : '#d97706'};"></span>
            ${navigator.onLine ? 'Online' : 'Field Mode (Offline)'}
          </span>
        </div>
        <button type="button" id="pwa-install-btn" class="btn btn-outline btn-sm" style="width:100%;font-size:0.75rem;padding:4px 8px;display:none;align-items:center;justify-content:center;gap:6px;" onclick="window._installPwaApp()">
          <i class="ph-bold ph-download-simple"></i> Install App (PWA)
        </button>
      </div>
    `;

    this.renderMobileAppShell(session, {
      current,
      isDash,
      isPrenatal,
      isImm,
      isReports,
      isUsers,
      isSettings,
      isAudit,
      isMyLog,
      isProfile,
      canReadMed,
      canManageSys,
      prenatalCount,
      overdueCount
    });

    if (window.lucide) lucide.createIcons();
  },

  navigateToHome() {
    const sess = window.Auth ? Auth.getSession() : null;
    if (!sess) return;
    const route = sess.role === 'Midwife' ? 'midwife-dashboard' : (sess.role === 'BHW' ? 'bhw-dashboard' : 'admin-dashboard');
    Router.navigate(route);
    this.closeSidebar();
  },

  navigateToProfile() {
    const sess = window.Auth ? Auth.getSession() : null;
    if (!sess) return;
    const route = sess.role === 'Midwife' ? 'midwife-profile' : (sess.role === 'BHW' ? 'bhw-profile' : 'admin-profile');
    Router.navigate(route);
    this.closeSidebar();
  },

  renderMobileAppShell(session, flags = {}) {
    const { role, name, profilePhoto } = session || {};
    const {
      current = '',
      isDash,
      isPrenatal,
      isImm,
      isReports,
      isUsers,
      isSettings,
      isAudit,
      isMyLog,
      isProfile,
      canReadMed,
      canManageSys,
      prenatalCount,
      overdueCount
    } = flags;

    // 1. Update mobile top bar title, subtitle & avatar
    const titleEl = document.getElementById('mobile-topbar-title');
    const subEl = document.getElementById('mobile-topbar-sub');
    const mobAvatarEl = document.getElementById('mobile-topbar-avatar');
    const netDotEl = document.getElementById('mobile-net-dot');

    const routeLabels = {
      'admin-dashboard': 'Dashboard',
      'midwife-dashboard': 'Dashboard',
      'bhw-dashboard': 'Dashboard',
      'admin-prenatal': 'Prenatal Care',
      'midwife-prenatal': 'Prenatal Care',
      'bhw-prenatal': 'Prenatal Care',
      'admin-immunization': 'Immunization',
      'midwife-immunization': 'Immunization',
      'bhw-children': 'Immunization',
      'admin-scheduler': 'Vaccine Scheduler',
      'midwife-scheduler': 'Vaccine Scheduler',
      'admin-reports': 'Health Reports',
      'midwife-reports': 'Health Reports',
      'admin-users': 'Health Staff',
      'admin-settings': 'System Settings',
      'admin-audit': 'Audit Logs',
      'admin-my-log': 'My Activity Log',
      'midwife-my-log': 'My Activity Log',
      'bhw-my-log': 'My Activity Log',
      'admin-profile': 'My Profile',
      'midwife-profile': 'My Profile',
      'bhw-profile': 'My Profile',
      'admin-archives': 'Archives',
      'midwife-archives': 'Archives'
    };

    if (titleEl) {
      titleEl.textContent = routeLabels[current] || 'BHIS Health';
    }
    if (subEl) {
      const effProf = window.Permissions ? Permissions.effectiveProfession(session) : '';
      subEl.textContent = (role === 'Admin' && effProf) ? `Admin • ${effProf}` : `${role || 'Staff'} Portal`;
    }
    if (mobAvatarEl) {
      if (profilePhoto) {
        mobAvatarEl.style.backgroundImage = `url('${profilePhoto}')`;
        mobAvatarEl.style.backgroundSize = 'cover';
        mobAvatarEl.style.backgroundPosition = 'center';
        mobAvatarEl.textContent = '';
      } else {
        mobAvatarEl.style.backgroundImage = '';
        mobAvatarEl.textContent = (name || 'U').charAt(0).toUpperCase();
      }
      mobAvatarEl.classList.toggle('active', Boolean(isProfile));
    }
    if (netDotEl) {
      const online = navigator.onLine;
      netDotEl.style.background = online ? '#22c55e' : '#f59e0b';
      netDotEl.title = online ? 'Online' : 'Field Mode (Offline)';
    }

    // 2. Render Mobile Bottom Navigation Tabs (5 ergonomic tabs)
    const bottomNav = document.getElementById('mobile-bottom-nav');
    if (!bottomNav) return;

    const dashRoute = role === 'Midwife' ? 'midwife-dashboard' : (role === 'BHW' ? 'bhw-dashboard' : 'admin-dashboard');
    const prenatalRoute = role === 'Midwife' ? 'midwife-prenatal' : (role === 'BHW' ? 'bhw-prenatal' : 'admin-prenatal');
    const immRoute = role === 'Midwife' ? 'midwife-immunization' : (role === 'BHW' ? 'bhw-children' : 'admin-immunization');
    const reportsRoute = role === 'Midwife' ? 'midwife-reports' : 'admin-reports';
    const myLogRoute = role === 'Midwife' ? 'midwife-my-log' : (role === 'BHW' ? 'bhw-my-log' : 'admin-my-log');
    const profileRoute = role === 'Midwife' ? 'midwife-profile' : (role === 'BHW' ? 'bhw-profile' : 'admin-profile');

    let tabsHtml = `
      <button type="button" class="mobile-nav-tab ${isDash ? 'active' : ''}" onclick="Router.navigate('${dashRoute}');UI.closeSidebar()">
        <div class="mobile-nav-icon-wrap">
          <i class="${isDash ? 'ph-fill' : 'ph-bold'} ph-squares-four"></i>
        </div>
        <span>Home</span>
      </button>
    `;

    if (canReadMed) {
      tabsHtml += `
        <button type="button" class="mobile-nav-tab ${isPrenatal ? 'active' : ''}" onclick="Router.navigate('${prenatalRoute}');UI.closeSidebar()">
          <div class="mobile-nav-icon-wrap">
            <i class="${isPrenatal ? 'ph-fill' : 'ph-bold'} ph-heartbeat"></i>
            ${prenatalCount ? `<span class="mobile-nav-badge">${prenatalCount}</span>` : ''}
          </div>
          <span>Prenatal</span>
        </button>
        <button type="button" class="mobile-nav-tab ${isImm ? 'active' : ''}" onclick="Router.navigate('${immRoute}');UI.closeSidebar()">
          <div class="mobile-nav-icon-wrap">
            <i class="${isImm ? 'ph-fill' : 'ph-bold'} ph-syringe"></i>
            ${overdueCount ? `<span class="mobile-nav-badge badge-alert">${overdueCount}</span>` : ''}
          </div>
          <span>Vaccines</span>
        </button>
      `;
      if (role !== 'BHW') {
        tabsHtml += `
          <button type="button" class="mobile-nav-tab ${isReports ? 'active' : ''}" onclick="Router.navigate('${reportsRoute}');UI.closeSidebar()">
            <div class="mobile-nav-icon-wrap">
              <i class="${isReports ? 'ph-fill' : 'ph-bold'} ph-files"></i>
            </div>
            <span>Reports</span>
          </button>
        `;
      } else {
        tabsHtml += `
          <button type="button" class="mobile-nav-tab ${isMyLog ? 'active' : ''}" onclick="Router.navigate('${myLogRoute}');UI.closeSidebar()">
            <div class="mobile-nav-icon-wrap">
              <i class="${isMyLog ? 'ph-fill' : 'ph-bold'} ph-clock-counter-clockwise"></i>
            </div>
            <span>Activity</span>
          </button>
        `;
      }
    } else if (canManageSys) {
      tabsHtml += `
        <button type="button" class="mobile-nav-tab ${isUsers ? 'active' : ''}" onclick="Router.navigate('admin-users');UI.closeSidebar()">
          <div class="mobile-nav-icon-wrap">
            <i class="${isUsers ? 'ph-fill' : 'ph-bold'} ph-users"></i>
          </div>
          <span>Staff</span>
        </button>
        <button type="button" class="mobile-nav-tab ${isSettings ? 'active' : ''}" onclick="Router.navigate('admin-settings');UI.closeSidebar()">
          <div class="mobile-nav-icon-wrap">
            <i class="${isSettings ? 'ph-fill' : 'ph-bold'} ph-gear"></i>
          </div>
          <span>Settings</span>
        </button>
        <button type="button" class="mobile-nav-tab ${isAudit ? 'active' : ''}" onclick="Router.navigate('admin-audit');UI.closeSidebar()">
          <div class="mobile-nav-icon-wrap">
            <i class="${isAudit ? 'ph-fill' : 'ph-bold'} ph-shield-check"></i>
          </div>
          <span>Audit</span>
        </button>
      `;
    }

    const isMoreActive = (canReadMed && (isUsers || isSettings || isAudit || (role !== 'BHW' && isMyLog) || isProfile)) || (!canReadMed && (isMyLog || isProfile));
    tabsHtml += `
      <button type="button" class="mobile-nav-tab ${isMoreActive ? 'active' : ''}" onclick="UI.toggleSidebar()">
        <div class="mobile-nav-icon-wrap">
          <i class="ph-bold ph-dots-three-circle"></i>
        </div>
        <span>Menu</span>
      </button>
    `;

    bottomNav.innerHTML = tabsHtml;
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
    const mobAvatarEl = document.getElementById('mobile-topbar-avatar');
    const sess = Auth.getSession();
    const initial = sess && sess.name ? sess.name.charAt(0).toUpperCase() : '?';

    if (avatarEl) {
      if (photoSrc) {
        avatarEl.style.backgroundImage = `url('${photoSrc}')`;
        avatarEl.style.backgroundSize = 'cover';
        avatarEl.style.backgroundPosition = 'center';
        avatarEl.textContent = '';
      } else {
        avatarEl.style.backgroundImage = '';
        avatarEl.textContent = initial;
      }
    }

    if (mobAvatarEl) {
      if (photoSrc) {
        mobAvatarEl.style.backgroundImage = `url('${photoSrc}')`;
        mobAvatarEl.style.backgroundSize = 'cover';
        mobAvatarEl.style.backgroundPosition = 'center';
        mobAvatarEl.textContent = '';
      } else {
        mobAvatarEl.style.backgroundImage = '';
        mobAvatarEl.textContent = initial;
      }
    }
  },
};

window.State = State;
window.UI = UI;
