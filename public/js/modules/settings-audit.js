'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   settings-audit.js — System Settings, Audit Logs, Profile, & Archives
   ================================================================ */

window.Pages = window.Pages || {};

Object.assign(window.Pages, {
  async getSettings() {
    if (State.cache.settings && State.cache.settings.barangayName) {
      return State.cache.settings;
    }
    try {
      const res = await API.get('/settings');
      if (res && res.settings) {
        State.cache.settings = res.settings;
        Store.set(STORAGE.SETTINGS, res.settings);
        const sideEl = document.getElementById('sidebar-barangay');
        if (sideEl) sideEl.textContent = res.settings.barangayName || 'Barangay Health System';
        return res.settings;
      }
    } catch (e) {
      console.warn('Could not fetch settings from API:', e);
    }
    const fallback = Store.get(STORAGE.SETTINGS);
    if (fallback && fallback.barangayName) {
      State.cache.settings = fallback;
      return fallback;
    }
    return {
      barangayName: 'Barangay San Jose',
      municipality: 'Municipality of San Pedro, Laguna',
      healthCenterName: 'San Jose Barangay Health Center',
      address: 'Brgy. San Jose, San Pedro, Laguna 4023',
      contact: '(049) 561-2345'
    };
  },

  // ──────────────────────────────────────────────────────────────
  // ADMIN: AUDIT LOG (CLINICAL DONEZO DESIGN SYSTEM)
  // ──────────────────────────────────────────────────────────────
  adminAudit(el, session) { this._auditPage(el, session, 1); },

  setAuditActionFilter(action) {
    State.audit.filterAction = action;
    State.audit.page = 1;
    const el = document.getElementById('main-content');
    const session = Auth.getSession();
    this._auditPage(el, session, 1);
  },

  resetAuditFilters() {
    State.audit.search = '';
    State.audit.filterAction = 'all';
    State.audit.dateFrom = '';
    State.audit.dateTo = '';
    State.audit.page = 1;
    const el = document.getElementById('main-content');
    const session = Auth.getSession();
    this._auditPage(el, session, 1);
  },

  async _auditPage(el, session, page) {
    State.audit.page = page || 1;
    const params = new URLSearchParams({ page: State.audit.page, limit: 15 });
    if (State.audit.search && State.audit.search.trim()) params.set('search', State.audit.search.trim());
    if (State.audit.filterAction && State.audit.filterAction !== 'all') {
      if (State.audit.filterAction === 'updates') {
        params.set('action', 'update');
      } else if (State.audit.filterAction === 'sessions') {
        params.set('action', 'login');
      } else {
        params.set('action', State.audit.filterAction);
      }
    }
    if (State.audit.dateFrom) params.set('dateFrom', State.audit.dateFrom);
    if (State.audit.dateTo) params.set('dateTo', State.audit.dateTo);

    const tbody = el.querySelector('#audit-tbody');
    const footer = el.querySelector('#audit-footer');
    const isRefresh = !!(tbody && footer);

    if (!isRefresh) {
      el.innerHTML = `
        <div class="prenatal-header-wrap">
          <div class="prenatal-header-left">
            <div class="prenatal-hero-badge"><i class="ph-bold ph-shield-check"></i> System Accountability &amp; Security Logs</div>
            <h1 class="prenatal-title">Audit Logs</h1>
            <p class="prenatal-subtitle">Complete chronological record of all system events, authentication sessions, and clinical data modifications.</p>
          </div>
          <div class="prenatal-header-actions" style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-prenatal-action" onclick="Pages.exportAuditPDF()" title="Export audit logs to PDF">
              <i class="ph-bold ph-file-pdf" style="color:#dc2626;"></i> PDF
            </button>
            <button class="btn-prenatal-action" onclick="Pages.exportAuditCSV()" title="Export audit logs to CSV">
              <i class="ph-bold ph-file-csv" style="color:#0284c7;"></i> CSV
            </button>
            <button class="btn-prenatal-action" style="color:#dc2626;border-color:#fecaca;" onclick="Pages.showClearLogsModal()" title="Permanently delete older audit logs">
              <i class="ph-bold ph-trash"></i> Clear Old
            </button>
          </div>
        </div>
        <div class="page-content">
          <div style="text-align:center;padding:60px 20px;color:var(--text-secondary);">
            <div class="spinner-border text-success" role="status" style="width:2.5rem;height:2.5rem;"></div>
            <div style="margin-top:14px;font-weight:600;font-size:0.95rem;color:#475569;">Loading Audit Trail Records...</div>
          </div>
        </div>`;
      if (window.lucide) lucide.createIcons();
    }

    State.audit._seq = (State.audit._seq || 0) + 1;
    const currentSeq = State.audit._seq;

    let items = [], total = 0, pg = page, totalPages = 1;
    let summary = null;
    try {
      const data = await API.get('/audit?' + params);
      if (currentSeq !== State.audit._seq) return;
      items = data.logs || [];
      total = data.total || 0;
      pg = data.page || page;
      totalPages = data.pages || 1;
      summary = data.summary || null;
      if (pg === 1 && (!State.audit.search || !State.audit.search.trim()) && (!State.audit.filterAction || State.audit.filterAction === 'all')) {
        State.cache.logs = items;
      }
    } catch (err) {
      if (currentSeq !== State.audit._seq) return;
      el.innerHTML = `
        <div class="prenatal-header-wrap">
          <div class="prenatal-header-left">
            <div class="prenatal-hero-badge"><i class="ph-bold ph-shield-check"></i> System Accountability</div>
            <h1 class="prenatal-title">Audit Logs</h1>
          </div>
        </div>
        <div class="page-content">
          <div class="alert alert-danger" style="border-radius:12px;padding:16px 20px;">
            ⚠️ Failed to load audit logs: ${esc(err.message)}
          </div>
        </div>`;
      return;
    }

    // KPI Metrics calculation (uses fast server-side aggregation summary)
    const totalLogs = summary ? summary.totalAll : total;
    const loginCount = summary ? summary.loginCount : items.filter(l => ['login', 'logout'].includes((l.action || '').toLowerCase())).length;
    const clinicalCount = summary ? summary.clinicalCount : items.filter(l => ['create', 'edit', 'update'].includes((l.action || '').toLowerCase())).length;
    const systemCount = summary ? summary.systemCount : items.filter(l => ['delete', 'archive', 'export', 'view'].includes((l.action || '').toLowerCase())).length;

    const rowsHtml = items.length ? items.map(l => {
      const actionLower = (l.action || '').toLowerCase();
      const isAuth = actionLower === 'login' || actionLower === 'logout';
      const roleStr = l.role || 'Admin';

      let userTheme = {
        bg: '#eff6ff',
        border: '#bfdbfe',
        text: '#1d4ed8',
        roleIcon: 'ph-shield-check'
      };
      if (roleStr === 'Midwife') {
        userTheme = {
          bg: '#ecfdf5',
          border: '#a7f3d0',
          text: '#047857',
          roleIcon: 'ph-heartbeat'
        };
      } else if (roleStr === 'BHW') {
        userTheme = {
          bg: '#fffbeb',
          border: '#fde68a',
          text: '#b45309',
          roleIcon: 'ph-identification-card'
        };
      }

      // Action badge styling
      let actionBadge = '';
      if (actionLower === 'login') {
        actionBadge = `<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;font-size:0.75rem;font-weight:700;background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;"><i class="ph-bold ph-sign-in"></i> Login</span>`;
      } else if (actionLower === 'logout') {
        actionBadge = `<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;font-size:0.75rem;font-weight:700;background:#f8fafc;color:#64748b;border:1px solid #e2e8f0;"><i class="ph-bold ph-sign-out"></i> Logout</span>`;
      } else if (actionLower === 'create') {
        actionBadge = `<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;font-size:0.75rem;font-weight:700;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;"><i class="ph-bold ph-plus-circle"></i> Create</span>`;
      } else if (actionLower === 'update' || actionLower === 'edit') {
        actionBadge = `<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;font-size:0.75rem;font-weight:700;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;"><i class="ph-bold ph-pencil-simple"></i> Update</span>`;
      } else if (actionLower === 'delete') {
        actionBadge = `<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;font-size:0.75rem;font-weight:700;background:#fef2f2;color:#dc2626;border:1px solid #fecaca;"><i class="ph-bold ph-trash"></i> Delete</span>`;
      } else if (actionLower === 'archive') {
        actionBadge = `<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;font-size:0.75rem;font-weight:700;background:#fffbeb;color:#b45309;border:1px solid #fde68a;"><i class="ph-bold ph-archive"></i> Archive</span>`;
      } else if (actionLower === 'export') {
        actionBadge = `<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;font-size:0.75rem;font-weight:700;background:#faf5ff;color:#7e22ce;border:1px solid #e9d5ff;"><i class="ph-bold ph-download-simple"></i> Export</span>`;
      } else {
        actionBadge = `<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;font-size:0.75rem;font-weight:700;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;"><i class="ph-bold ph-activity"></i> ${esc(l.action)}</span>`;
      }

      // Merged Detail & Target content:
      // When user logged in or logged out, target info is completely removed!
      let eventContentHtml = '';
      if (isAuth) {
        const authDetail = l.details || (actionLower === 'login' ? 'User logged in successfully' : 'User logged out');
        eventContentHtml = `
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="width:26px;height:26px;border-radius:6px;background:${actionLower === 'login' ? '#f0fdf4' : '#f8fafc'};color:${actionLower === 'login' ? '#16a34a' : '#64748b'};display:inline-flex;align-items:center;justify-content:center;font-size:0.95rem;flex-shrink:0;">
              <i class="ph-bold ${actionLower === 'login' ? 'ph-check-circle' : 'ph-arrow-square-out'}"></i>
            </span>
            <span style="font-weight:600;color:#0f172a;font-size:0.88rem;">${esc(authDetail)}</span>
          </div>`;
      } else {
        const detailText = l.details || l.target || 'System operation recorded';
        const hasTarget = l.target && l.target.trim() && l.target !== l.details;
        eventContentHtml = `
          <div>
            <div style="font-weight:700;color:#0f172a;font-size:0.88rem;line-height:1.35;">
              ${esc(detailText)}
            </div>
            ${hasTarget ? `
              <div style="font-size:0.78rem;color:#475569;margin-top:4px;display:flex;align-items:center;gap:6px;">
                <span style="display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:6px;background:#f1f5f9;color:#475569;font-weight:600;font-size:0.7rem;border:1px solid #e2e8f0;">
                  <i class="ph-bold ph-crosshair" style="color:#059669;font-size:0.75rem;"></i> Target
                </span>
                <span style="font-weight:600;color:#334155;">${esc(l.target)}</span>
              </div>
            ` : ''}
          </div>`;
      }

      return `
        <tr>
          <td style="font-size:0.82rem;color:#334155;white-space:nowrap;font-weight:500;">
            <div style="display:flex;align-items:center;gap:6px;">
              <i class="ph ph-clock" style="color:#94a3b8;font-size:0.95rem;"></i>
              <span>${fmtDT(l.timestamp)}</span>
            </div>
          </td>
          <td>
            <div style="font-weight:700;color:#0f172a;font-size:0.86rem;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">
              @${esc(l.username)}
            </div>
            ${l.userFullName ? `<div style="font-size:0.78rem;color:#64748b;font-weight:500;margin-top:2px;">${esc(l.userFullName)}</div>` : ''}
          </td>
          <td>
            <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:9999px;font-size:0.74rem;font-weight:600;background:${userTheme.bg};color:${userTheme.text};border:1px solid ${userTheme.border};">
              <i class="ph-bold ${userTheme.roleIcon}"></i> ${esc(roleStr)}
            </span>
          </td>
          <td>
            ${actionBadge}
          </td>
          <td>
            ${eventContentHtml}
          </td>
        </tr>`;
    }).join('') : `
      <tr>
        <td colspan="5">
          <div style="text-align:center;padding:50px 20px;">
            <div style="width:52px;height:52px;border-radius:50%;background:#f1f5f9;display:inline-flex;align-items:center;justify-content:center;color:#64748b;font-size:1.6rem;margin-bottom:12px;">
              <i class="ph-bold ph-shield-check"></i>
            </div>
            <div style="font-weight:700;font-size:1rem;color:#1e293b;margin-bottom:4px;">No audit trail events found</div>
            <div style="font-size:0.84rem;color:#64748b;max-width:380px;margin:0 auto 16px;">
              ${State.audit.search || State.audit.filterAction !== 'all' || State.audit.dateFrom || State.audit.dateTo ? 'Try clearing your date range or adjusting the action filters.' : 'System operations will appear here chronologically as activities take place.'}
            </div>
            ${State.audit.search || State.audit.filterAction !== 'all' || State.audit.dateFrom || State.audit.dateTo ? `
              <button class="btn-prenatal-action" onclick="Pages.resetAuditFilters()" style="margin:0 auto;">
                <i class="ph-bold ph-arrow-counter-clockwise"></i> Clear All Filters
              </button>
            ` : ''}
          </div>
        </td>
      </tr>`;

    const footerHtml = `
      <span class="table-info" style="font-size:0.84rem;color:#64748b;font-weight:500;">
        Showing <strong style="color:#0f172a;">${items.length}</strong> of <strong style="color:#0f172a;">${total}</strong> audit entries
        ${State.audit.filterAction !== 'all' ? `(${State.audit.filterAction})` : ''}
      </span>
      ${UI.paginationHtml(pg, totalPages, '_APg')}
    `;

    const curTbody = el.querySelector('#audit-tbody');
    const curFooter = el.querySelector('#audit-footer');
    if (isRefresh && curTbody && curFooter) {
      curTbody.innerHTML = rowsHtml;
      curFooter.innerHTML = footerHtml;
      window._APg = p => Pages._auditPage(el, session, p);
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
          <div class="prenatal-hero-badge"><i class="ph-bold ph-shield-check"></i> System Accountability &amp; Security Logs</div>
          <h1 class="prenatal-title">Audit Logs</h1>
          <p class="prenatal-subtitle">Complete chronological record of all system events, authentication sessions, and clinical data modifications.</p>
        </div>
        <div class="prenatal-header-actions" style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-prenatal-action" onclick="Pages.exportAuditPDF()" title="Export audit logs to PDF">
            <i class="ph-bold ph-file-pdf" style="color:#dc2626;"></i> PDF
          </button>
          <button class="btn-prenatal-action" onclick="Pages.exportAuditCSV()" title="Export audit logs to CSV">
            <i class="ph-bold ph-file-csv" style="color:#0284c7;"></i> CSV
          </button>
          <button class="btn-prenatal-action" style="color:#dc2626;border-color:#fecaca;" onclick="Pages.showClearLogsModal()" title="Permanently delete older audit logs">
            <i class="ph-bold ph-trash"></i> Clear Old
          </button>
        </div>
      </div>

      <div class="page-content">
        <!-- KPI Metrics Grid -->
        <div class="donezo-metrics-grid" style="grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 22px;">
          <!-- Card 1: Total Events -->
          <div class="donezo-metric-card ${State.audit.filterAction === 'all' && !State.audit.search ? 'donezo-metric-spotlight' : 'donezo-metric-white'}" 
               style="cursor:pointer;" onclick="Pages.setAuditActionFilter('all')" title="Filter: All Events">
            <div class="metric-top-row">
              <span class="metric-top-label" style="display:flex;align-items:center;gap:6px;">
                <i class="ph-bold ph-shield-check"></i> Total Audit Events
              </span>
              <div class="metric-arrow-btn"><i class="ph-bold ph-arrow-up-right"></i></div>
            </div>
            <div class="metric-value" style="font-size:2rem;font-weight:800;letter-spacing:-0.03em;margin:10px 0 4px;">
              ${totalLogs}
            </div>
            <div class="metric-trend" style="font-size:0.76rem;">
              <span style="display:inline-flex;align-items:center;gap:4px;">
                <i class="ph-bold ph-clock-counter-clockwise" style="color:#10b981;"></i> Complete activity trail
              </span>
            </div>
          </div>

          <!-- Card 2: User Sessions -->
          <div class="donezo-metric-card donezo-metric-white" 
               style="cursor:pointer; ${State.audit.filterAction === 'login' || State.audit.filterAction === 'logout' ? 'border:2px solid #2563eb;background:#f8faff;' : ''}" 
               onclick="Pages.setAuditActionFilter('login')" title="Filter: Logins">
            <div class="metric-top-row">
              <span class="metric-top-label" style="display:flex;align-items:center;gap:6px;color:#1e40af;">
                <i class="ph-bold ph-sign-in" style="color:#2563eb;font-size:1.1rem;"></i> Staff Logins
              </span>
              <div class="metric-arrow-btn"><i class="ph-bold ph-arrow-up-right"></i></div>
            </div>
            <div class="metric-value" style="font-size:2rem;font-weight:800;letter-spacing:-0.03em;margin:10px 0 4px;color:#0f172a;">
              ${loginCount}
            </div>
            <div class="metric-trend" style="font-size:0.76rem;color:#64748b;">
              Portal authentication sessions
            </div>
          </div>

          <!-- Card 3: Clinical Updates -->
          <div class="donezo-metric-card donezo-metric-white" 
               style="cursor:pointer; ${['create', 'edit', 'update'].includes(State.audit.filterAction) ? 'border:2px solid #059669;background:#f0fdf4;' : ''}" 
               onclick="Pages.setAuditActionFilter('update')" title="Filter: Record Updates">
            <div class="metric-top-row">
              <span class="metric-top-label" style="display:flex;align-items:center;gap:6px;color:#065f46;">
                <i class="ph-bold ph-heartbeat" style="color:#059669;font-size:1.1rem;"></i> Record Updates
              </span>
              <div class="metric-arrow-btn"><i class="ph-bold ph-arrow-up-right"></i></div>
            </div>
            <div class="metric-value" style="font-size:2rem;font-weight:800;letter-spacing:-0.03em;margin:10px 0 4px;color:#0f172a;">
              ${clinicalCount}
            </div>
            <div class="metric-trend" style="font-size:0.76rem;color:#64748b;">
              Maternal &amp; vaccine data edits
            </div>
          </div>

          <!-- Card 4: System Changes -->
          <div class="donezo-metric-card donezo-metric-white" 
               style="cursor:pointer; ${['delete', 'archive', 'export', 'view'].includes(State.audit.filterAction) ? 'border:2px solid #d97706;background:#fffbeb;' : ''}" 
               onclick="Pages.setAuditActionFilter('delete')" title="Filter: Deletions & System Changes">
            <div class="metric-top-row">
              <span class="metric-top-label" style="display:flex;align-items:center;gap:6px;color:#92400e;">
                <i class="ph-bold ph-gear" style="color:#d97706;font-size:1.1rem;"></i> System Operations
              </span>
              <div class="metric-arrow-btn"><i class="ph-bold ph-arrow-up-right"></i></div>
            </div>
            <div class="metric-value" style="font-size:2rem;font-weight:800;letter-spacing:-0.03em;margin:10px 0 4px;color:#0f172a;">
              ${systemCount}
            </div>
            <div class="metric-trend" style="font-size:0.76rem;color:#64748b;">
              Exports, deletions &amp; archives
            </div>
          </div>
        </div>

        <!-- Filter & Search Card -->
        <div class="prenatal-filter-card" style="margin-bottom:18px;flex-direction:column;align-items:stretch;gap:12px;">
          <!-- Row 1: Search + Date Range + Reset -->
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;width:100%;">
            <div class="prenatal-search-input-wrap" style="min-width:260px;flex:1;max-width:460px;">
              <span class="search-icon"><i class="ph-bold ph-magnifying-glass"></i></span>
              <input type="text" class="prenatal-search-input" placeholder="Search user, action, target, or details…" value="${esc(State.audit.search)}"
                oninput="State.audit.search=this.value; clearTimeout(window._auditTmr); window._auditTmr=setTimeout(()=>Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1), 300);"
                onkeydown="if(event.key==='Enter'){clearTimeout(window._auditTmr);Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1);}">
            </div>

            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto;">
              <div style="display:inline-flex;align-items:center;gap:6px;background:#f8fafc;border:1px solid #e2e8f0;padding:6px 12px;border-radius:10px;height:38px;">
                <i class="ph-bold ph-calendar" style="color:#64748b;font-size:0.95rem;"></i>
                <input type="date" value="${State.audit.dateFrom}" title="From date" style="border:none;background:transparent;font-size:0.8rem;color:#334155;outline:none;cursor:pointer;"
                  onchange="State.audit.dateFrom=this.value;Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1)">
                <span style="font-size:0.72rem;color:#94a3b8;font-weight:700;">TO</span>
                <input type="date" value="${State.audit.dateTo}" title="To date" style="border:none;background:transparent;font-size:0.8rem;color:#334155;outline:none;cursor:pointer;"
                  onchange="State.audit.dateTo=this.value;Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1)">
              </div>
              ${(State.audit.search || State.audit.filterAction !== 'all' || State.audit.dateFrom || State.audit.dateTo) ? `
                <button class="btn-prenatal-action" style="padding:6px 12px;font-size:0.78rem;height:38px;color:#64748b;" onclick="Pages.resetAuditFilters()" title="Clear all filters">
                  <i class="ph-bold ph-arrow-counter-clockwise"></i> Reset
                </button>
              ` : ''}
            </div>
          </div>

          <!-- Row 2: Action Filter Pills + More Actions -->
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:10px;border-top:1px solid #f1f5f9;">
            <div class="prenatal-status-pills" onchange="Pages.setAuditActionFilter(event.target.value)">
              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="af-pill" id="af-all" value="all" ${State.audit.filterAction === 'all' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="af-all"><i class="ph-bold ph-list-dashes"></i> All Actions</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="af-pill" id="af-login" value="login" ${State.audit.filterAction === 'login' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="af-login"><i class="ph-bold ph-sign-in" style="color:#2563eb;"></i> Logins</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="af-pill" id="af-update" value="update" ${State.audit.filterAction === 'update' || State.audit.filterAction === 'edit' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="af-update"><i class="ph-bold ph-pencil-simple" style="color:#059669;"></i> Updates</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="af-pill" id="af-delete" value="delete" ${State.audit.filterAction === 'delete' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="af-delete"><i class="ph-bold ph-trash" style="color:#dc2626;"></i> Deletions</label>
            </div>

            <div style="display:flex;align-items:center;gap:8px;">
              <label for="af-action-dropdown" style="font-size:0.78rem;font-weight:600;color:#64748b;margin:0;">Filter Type:</label>
              <select id="af-action-dropdown" class="form-select form-select-sm" style="border-radius:8px;font-size:0.8rem;font-weight:500;padding:6px 28px 6px 12px;border:1px solid #e2e8f0;background-color:#ffffff;color:#1e293b;cursor:pointer;min-width:155px;" onchange="Pages.setAuditActionFilter(this.value)">
                <option value="all" ${State.audit.filterAction === 'all' ? 'selected' : ''}>More Actions…</option>
                <option value="logout" ${State.audit.filterAction === 'logout' ? 'selected' : ''}>Logout Sessions</option>
                <option value="create" ${State.audit.filterAction === 'create' ? 'selected' : ''}>Create Records</option>
                <option value="archive" ${State.audit.filterAction === 'archive' ? 'selected' : ''}>Archive Records</option>
                <option value="export" ${State.audit.filterAction === 'export' ? 'selected' : ''}>Data Exports</option>
                <option value="view" ${State.audit.filterAction === 'view' ? 'selected' : ''}>Record Views</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Merged Audit Table Card -->
        <div class="prenatal-table-card">
          <div style="overflow-x:auto;">
            <table class="prenatal-table">
              <thead>
                <tr>
                  <th style="min-width:170px;"><i class="ph-bold ph-clock"></i> Timestamp</th>
                  <th style="min-width:140px;"><i class="ph-bold ph-user"></i> User</th>
                  <th style="min-width:110px;"><i class="ph-bold ph-shield"></i> Role</th>
                  <th style="min-width:110px;"><i class="ph-bold ph-activity"></i> Action</th>
                  <th><i class="ph-bold ph-article"></i> Details &amp; Target</th>
                </tr>
              </thead>
              <tbody id="audit-tbody">
                ${rowsHtml}
              </tbody>
            </table>
          </div>
          <div class="table-footer" id="audit-footer">
            ${footerHtml}
          </div>
        </div>
      </div>`;
    window._APg = p => Pages._auditPage(el, session, p);
    if (window.lucide) lucide.createIcons();

    if (wasSearchFocused) {
      const newSearch = el.querySelector('.prenatal-search-input');
      if (newSearch) {
        newSearch.focus();
        try { newSearch.setSelectionRange(selStart, selEnd); } catch (e) { }
      }
    }
  },

  async exportAuditPDF() {
    const params = new URLSearchParams({ limit: 10000 });
    if (State.audit.search) params.set('search', State.audit.search);
    let targetAction = State.audit.filterAction;
    if (targetAction === 'updates') targetAction = 'update';
    else if (targetAction === 'sessions') targetAction = 'login';
    if (targetAction && targetAction !== 'all') params.set('action', targetAction);
    if (State.audit.dateFrom) params.set('dateFrom', State.audit.dateFrom);
    if (State.audit.dateTo) params.set('dateTo', State.audit.dateTo);

    let logs = [];
    try {
      const data = await API.get('/audit?' + params);
      logs = data.logs || [];
    } catch (e) {
      UI.toast('Failed to fetch logs for export.', 'error');
      return;
    }

    const settings = await Pages.getSettings();
    if (!window.jspdf) { UI.toast('PDF library not loaded. Check internet connection.', 'error'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(13); doc.text(`${settings.healthCenterName || 'Barangay Health Center'} - System Audit Log`, 14, 14);
    doc.setFontSize(9); doc.text(`Generated: ${fmtDT(new Date().toISOString())} | Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`, 14, 21);
    doc.autoTable({
      startY: 26, styles: { fontSize: 7.5 },
      headStyles: { fillColor: [14, 56, 44] },
      head: [['Timestamp', 'Username', 'Role', 'Action', 'Details & Target']],
      body: logs.map(l => {
        const actionLower = (l.action || '').toLowerCase();
        const isAuth = actionLower === 'login' || actionLower === 'logout';
        let detailText = l.details || '';
        if (!isAuth && l.target && l.target !== l.details) {
          detailText = detailText ? `${detailText} - Target: ${l.target}` : l.target;
        }
        detailText = String(detailText).replace(/—/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/½/g, '1/2');
        return [fmtDT(l.timestamp), l.username, l.role, l.action, detailText];
      }),
    });
    doc.save('bhis-audit-log.pdf');
    if (typeof Audit !== 'undefined' && Audit.log) {
      Audit.log('export', 'Audit Logs', `Exported ${logs.length} audit trail records to PDF`);
    }
    UI.toast('Audit log exported to PDF!', 'success');
  },

  async exportAuditCSV() {
    const params = new URLSearchParams({ limit: 10000 });
    if (State.audit.search) params.set('search', State.audit.search);
    let targetAction = State.audit.filterAction;
    if (targetAction === 'updates') targetAction = 'update';
    else if (targetAction === 'sessions') targetAction = 'login';
    if (targetAction && targetAction !== 'all') params.set('action', targetAction);
    if (State.audit.dateFrom) params.set('dateFrom', State.audit.dateFrom);
    if (State.audit.dateTo) params.set('dateTo', State.audit.dateTo);

    let logs = [];
    try {
      const data = await API.get('/audit?' + params);
      logs = data.logs || [];
    } catch (e) {
      UI.toast('Failed to fetch logs for export.', 'error');
      return;
    }

    if (!window.XLSX) { UI.toast('Excel library not loaded.', 'error'); return; }
    const settings = await Pages.getSettings();
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      [`${settings.healthCenterName || 'Barangay Health Center'} — System Audit Log`],
      [`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`],
      [`Generated: ${fmtDT(new Date().toISOString())}`],
      [],
      ['Timestamp', 'Username', 'Role', 'Action', 'Details & Target'],
      ...logs.map(l => {
        const actionLower = (l.action || '').toLowerCase();
        const isAuth = actionLower === 'login' || actionLower === 'logout';
        let detailText = l.details || '';
        if (!isAuth && l.target && l.target !== l.details) {
          detailText = detailText ? `${detailText} (Target: ${l.target})` : l.target;
        }
        return [fmtDT(l.timestamp), l.username, l.role, l.action, detailText];
      })
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Audit Log');
    XLSX.writeFile(wb, 'bhis-audit-log.csv');
    if (typeof Audit !== 'undefined' && Audit.log) {
      Audit.log('export', 'Audit Logs', `Exported ${logs.length} audit trail records to CSV`);
    }
    UI.toast('Audit log exported to CSV!', 'success');
  },

  showClearLogsModal() {
    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3 style="margin:0;font-size:1.15rem;font-weight:700;color:#0f172a;">Clear Old Audit Logs</h3>
          <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">Purge historical log records older than a selected cutoff date</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>
      <div style="padding-top:10px;">
        <div style="background:#fff1f2;border:1px solid #fecaca;border-radius:10px;padding:12px 14px;display:flex;align-items:center;gap:10px;margin-bottom:16px;">
          <i class="ph-bold ph-warning" style="color:#dc2626;font-size:1.3rem;flex-shrink:0;"></i>
          <span style="font-size:0.82rem;color:#991b1b;line-height:1.4;">
            This permanently removes all audit entries logged before the selected cutoff date. <strong>This action cannot be undone.</strong>
          </span>
        </div>
        <form onsubmit="Pages.clearOldLogs(event)" novalidate>
          <div class="form-group" style="margin-bottom:18px;">
            <label style="font-weight:600;font-size:0.85rem;color:#1e293b;margin-bottom:6px;display:block;">Delete logs older than <span class="req">*</span></label>
            <input type="date" class="form-control" id="cl-date" required style="border-radius:8px;">
          </div>
          <div class="modal-footer" style="padding-top:14px;border-top:1px solid #f1f5f9;">
            <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
            <button type="submit" class="btn btn-danger" style="display:inline-flex;align-items:center;gap:6px;">
              <i class="ph-bold ph-trash"></i> Purge Historical Logs
            </button>
          </div>
        </form>
      </div>`, { size: 'sm' });
  },

  async clearOldLogs(e) {
    e.preventDefault();
    const cutoff = document.getElementById('cl-date').value;
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Clearing…'; }

    try {
      const res = await API.delete('/audit/clear', { beforeDate: cutoff });
      State.cache.allAuditLogs = null;
      UI.closeModal();
      UI.toast(res.message || 'Old logs cleared successfully.', 'success');
      await Pages._auditPage(document.getElementById('main-content'), Auth.getSession(), 1);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph-bold ph-trash"></i> Purge Historical Logs'; }
    }
  },

  // ──────────────────────────────────────────────────────────────
  // ADMIN: SYSTEM SETTINGS
  // ──────────────────────────────────────────────────────────────

  async syncDOHVaccines() {
    UI.confirm('Sync Philippine DOH Vaccine Schedule', 'This will initialize and update all 8 standard Philippine DOH EPI vaccines (BCG, Hepatitis B, Pentavalent, OPV, IPV, PCV, Rotavirus, MMR) with official routes, sites, dosages, and dosing intervals according to RA 10152. Proceed?', async () => {
      try {
        const res = await API.post('/vaccines/seed-doh');
        UI.toast(res.message || 'DOH Vaccine Schedule loaded!', 'success');
        await Router.reloadVaccines();
        Pages.manageVaccinesModal();
      } catch (err) {
        UI.toast('Error syncing DOH schedule: ' + err.message, 'error');
      }
    }, 'info');
  },

  manageVaccinesModal() {
    let listHtml = VACCINE_SCHEDULE.map(v => {
      const codeBadge = v.code ? `<span class="badge badge-info" style="font-size:0.7rem;text-transform:uppercase;">${esc(v.code)}</span>` : '';
      const routeBadge = v.route ? `<span class="badge badge-secondary" style="font-size:0.7rem;">${esc(v.route)}</span>` : '';
      const siteBadge = v.site ? `<span class="badge badge-secondary" style="font-size:0.7rem;">Site: ${esc(v.site)}</span>` : '';
      const doseBadge = v.dosage ? `<span class="badge badge-secondary" style="font-size:0.7rem;">Dose: ${esc(v.dosage)}</span>` : '';

      return `<div style="padding:12px;border:1px solid var(--border,#e2e8f0);border-radius:8px;margin-bottom:10px;background:#ffffff;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong style="font-size:0.9rem;color:var(--text-primary);">${esc(v.name)}</strong>
              ${codeBadge}
              ${routeBadge}
              ${doseBadge}
            </div>
            ${v.description ? `<p style="font-size:0.78rem;color:var(--text-secondary);margin:3px 0 6px;">${esc(v.description)}</p>` : ''}
            <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:0.75rem;color:var(--text-muted);margin-top:2px;">
              ${siteBadge}
              <span>• <strong>${v.doses.length} dose(s):</strong> ${v.doses.map(d => `D${d.dose} (${d.recommendedAge || d.label || d.dayOffset + 'd'})`).join(', ')}</span>
            </div>
          </div>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-outline btn-sm" onclick="Pages.editVaccineType('${v._id}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="Pages.deleteVaccineType('${v._id}')">Remove</button>
          </div>
        </div>
      </div>`;
    }).join('');

    if (!listHtml) listHtml = '<p class="text-muted">No vaccines registered in masterlist.</p>';

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>Manage Vaccine Masterlist</h3>
          <p class="text-muted" style="font-size:0.8rem;margin:2px 0 0;">Configure child immunization vaccines, routes, sites, dosages, and day offsets.</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>
      <div class="modal-body" style="padding-top:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
          <div style="font-size:0.85rem;font-weight:700;color:var(--text-primary);">
            Registered Vaccines (${VACCINE_SCHEDULE.length})
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="Pages.syncDOHVaccines()"><i data-lucide="refresh-cw"></i> 🇵🇭 Reset to Official DOH Schedule</button>
          </div>
        </div>
        <div style="max-height:280px;overflow-y:auto;margin-bottom:16px;border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:8px;background:#f8fafc;">
          ${listHtml}
        </div>

        <div style="background:#ffffff;border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:12px 14px;">
          <h4 style="margin:0 0 10px;font-size:0.88rem;color:var(--text-primary);font-weight:700;">Add Custom / Supplemental Vaccine</h4>
          <form onsubmit="Pages.addVaccineType(event)" novalidate>
            <div class="form-row">
              <div class="form-group" style="margin-bottom:8px;">
                <label style="font-size:0.8rem;font-weight:600;">Vaccine Name *</label>
                <input type="text" class="form-control" id="new-vaccine-name" required placeholder="e.g. Influenza (Flu)">
              </div>
              <div class="form-group" style="margin-bottom:8px;">
                <label style="font-size:0.8rem;font-weight:600;">Code / Slug</label>
                <input type="text" class="form-control" id="new-vaccine-code" placeholder="e.g. flu">
              </div>
            </div>
            <div class="form-row">
              <div class="form-group" style="margin-bottom:8px;">
                <label style="font-size:0.8rem;font-weight:600;">Route</label>
                <input type="text" class="form-control" id="new-vaccine-route" placeholder="e.g. Intramuscular (IM)">
              </div>
              <div class="form-group" style="margin-bottom:8px;">
                <label style="font-size:0.8rem;font-weight:600;">Site &amp; Dosage</label>
                <input type="text" class="form-control" id="new-vaccine-site" placeholder="e.g. Left Thigh · 0.5 mL">
              </div>
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Target Diseases / Description</label>
              <input type="text" class="form-control" id="new-vaccine-desc" placeholder="e.g. Annual protection against seasonal influenza">
            </div>
            <div class="form-group" style="margin-bottom:12px;">
              <label style="font-size:0.8rem;font-weight:600;">Doses (Comma separated day offsets, e.g. 0, 42, 70)</label>
              <input type="text" class="form-control" id="new-vaccine-doses" placeholder="e.g. 42, 70, 98">
              <small class="text-muted" style="font-size:0.72rem;">0 = At Birth, 42 = 6 weeks, 70 = 10 weeks, 98 = 14 weeks, 274 = 9 months, 365 = 12 months</small>
            </div>
            <button type="submit" class="btn btn-dark" style="width:100%"><i data-lucide="plus"></i> Add Vaccine</button>
          </form>
        </div>
      </div>
    `, { size: 'lg' });
    if (window.lucide) lucide.createIcons();
  },

  editVaccineType(id) {
    const v = VACCINE_SCHEDULE.find(x => x._id === id || x.id === id);
    if (!v) return;
    const offsets = v.doses.map(d => d.dayOffset).join(', ');
    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>Edit Vaccine: ${esc(v.name)}</h3>
          <p class="text-muted" style="font-size:0.8rem;margin:2px 0 0;">Update dosing schedule, route, site, and description.</p>
        </div>
        <button class="modal-close" onclick="Pages.manageVaccinesModal()"><i data-lucide="x"></i></button>
      </div>
      <div class="modal-body" style="padding-top:4px;">
        <form onsubmit="Pages.saveVaccineEdit(event, '${id}')" novalidate>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Vaccine Name *</label>
              <input type="text" class="form-control" id="edit-vaccine-name" value="${esc(v.name)}" required>
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Code / Slug</label>
              <input type="text" class="form-control" id="edit-vaccine-code" value="${esc(v.code || '')}">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Route</label>
              <input type="text" class="form-control" id="edit-vaccine-route" value="${esc(v.route || '')}" placeholder="e.g. Intramuscular (IM)">
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Prescribed Site</label>
              <input type="text" class="form-control" id="edit-vaccine-site" value="${esc(v.site || '')}" placeholder="e.g. Left Anterolateral Thigh">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Prescribed Dosage</label>
              <input type="text" class="form-control" id="edit-vaccine-dosage" value="${esc(v.dosage || '')}" placeholder="e.g. 0.5 mL">
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Doses (Comma separated day offsets)</label>
              <input type="text" class="form-control" id="edit-vaccine-doses" value="${offsets}">
            </div>
          </div>
          <div class="form-group" style="margin-bottom:14px;">
            <label style="font-size:0.8rem;font-weight:600;">Target Diseases / Description</label>
            <input type="text" class="form-control" id="edit-vaccine-desc" value="${esc(v.description || '')}">
            <small class="text-muted" style="font-size:0.72rem;">0 = At Birth, 42 = 6 weeks, 70 = 10 weeks, 98 = 14 weeks, 274 = 9 months, 365 = 12 months</small>
          </div>
          <button type="submit" class="btn btn-dark" style="width:100%"><i data-lucide="check"></i> Save Changes</button>
        </form>
      </div>
    `, { size: 'md' });
    if (window.Concurrency) Concurrency.acquire('vaccines', id, v.writeTS || v.updatedAt || null);
    if (window.lucide) lucide.createIcons();
  },

  async saveVaccineEdit(e, id) {
    e.preventDefault();
    const name = document.getElementById('edit-vaccine-name').value;
    const code = (document.getElementById('edit-vaccine-code')?.value || '').trim();
    const route = (document.getElementById('edit-vaccine-route')?.value || '').trim();
    const site = (document.getElementById('edit-vaccine-site')?.value || '').trim();
    const dosage = (document.getElementById('edit-vaccine-dosage')?.value || '').trim();
    const description = (document.getElementById('edit-vaccine-desc')?.value || '').trim();
    const doseStr = document.getElementById('edit-vaccine-doses').value;
    const offsets = doseStr ? doseStr.split(',').map(x => parseInt(x.trim())).filter(x => !isNaN(x)) : [0];
    const doses = offsets.map((off, i) => {
      let recAge = off === 0 ? 'At Birth' : off <= 42 ? '6 weeks' : off <= 70 ? '10 weeks' : off <= 98 ? '14 weeks' : off <= 274 ? '9 months' : '12 months';
      return { dose: i + 1, dayOffset: off, label: off + ' days', recommendedAge: recAge };
    });
    try {
      const expectedWriteTS = window.Concurrency ? Concurrency.getExpectedWriteTS() : undefined;
      await API.put('/vaccines/' + id, {
        name, code, route, site, dosage, description, doses,
        ...(expectedWriteTS ? { expectedWriteTS } : {})
      });
      UI.toast('Vaccine updated', 'success');
      await Router.reloadVaccines();
      Pages.manageVaccinesModal();
    } catch (err) {
      UI.toast(err.message, 'error');
    }
  },

  async deleteVaccineType(id) {
    if (!confirm('Remove this vaccine from the system masterlist?')) return;
    try {
      await API.delete('/vaccines/' + id);
      UI.toast('Vaccine removed');
      await Router.reloadVaccines(); // Refresh schedule
      Pages.manageVaccinesModal(); // reload modal
    } catch (err) {
      UI.toast(err.message, 'error');
    }
  },

  async addVaccineType(e) {
    e.preventDefault();
    const name = document.getElementById('new-vaccine-name').value;
    const code = (document.getElementById('new-vaccine-code')?.value || '').trim();
    const route = (document.getElementById('new-vaccine-route')?.value || '').trim();
    const site = (document.getElementById('new-vaccine-site')?.value || '').trim();
    const dosage = (document.getElementById('new-vaccine-dosage')?.value || '').trim();
    const description = (document.getElementById('new-vaccine-desc')?.value || '').trim();
    const doseStr = document.getElementById('new-vaccine-doses').value;
    const offsets = doseStr ? doseStr.split(',').map(x => parseInt(x.trim())).filter(x => !isNaN(x)) : [0];

    const doses = offsets.map((off, i) => {
      let recAge = off === 0 ? 'At Birth' : off <= 42 ? '6 weeks' : off <= 70 ? '10 weeks' : off <= 98 ? '14 weeks' : off <= 274 ? '9 months' : '12 months';
      return { dose: i + 1, dayOffset: off, label: off + ' days', recommendedAge: recAge };
    });

    try {
      await API.post('/vaccines', { name, code, route, site, dosage, description, doses });
      UI.toast('Vaccine added', 'success');
      await Router.reloadVaccines(); // refresh
      Pages.manageVaccinesModal();
    } catch (err) {
      UI.toast(err.message, 'error');
    }
  },
  async adminSettings(el, session, activeTab = 'general') {
    if (activeTab === 'api' && !State._apiTabUnlocked) {
      activeTab = 'general';
    }
    if (activeTab !== 'api') State._apiTabUnlocked = false;
    // Check if redirected from email approval link (?envApproved=1 or ?confirmEnv=...)
    const currentParams = (window.location.search || '') + (window.location.hash || '');
    if (currentParams.includes('envApproved=1')) {
      UI.toast('Environment change request approved and applied successfully!', 'success');
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    } else if (currentParams.includes('confirmEnv=')) {
      const matchReq = currentParams.match(/confirmEnv=([^&]+)/);
      const matchCode = currentParams.match(/code=([^&]+)/);
      if (matchReq && matchCode) {
        const reqId = matchReq[1];
        const confCode = matchCode[1];
        setTimeout(() => {
          UI.confirm(
            'Approve Environment Changes',
            `Administrator request pending approval with confirmation code: ${confCode}. Do you wish to confirm and apply these changes now?`,
            async () => {
              try {
                const res = await API.post('/settings/confirm-env-request', { requestId: reqId, code: confCode });
                UI.toast(res.message || 'Environment changes approved and applied!', 'success');
                if (window.Auth && window.Auth.applyApiFlags) await window.Auth.applyApiFlags(true);
                if (window.history && window.history.replaceState) {
                  window.history.replaceState(null, '', window.location.pathname);
                }
                Pages.adminSettings(el, session, State._apiTabUnlocked ? 'api' : 'general');
              } catch (e) {
                UI.toast('Approval failed: ' + e.message, 'error');
              }
            },
            'warning'
          );
        }, 300);
      }
    }

    let s = {}, cfg = {};
    try {
      const res = await API.get('/settings');
      s = res.settings || {};
      cfg = res.activeConfig || {};
      State.cache.settings = s;
      Store.set(STORAGE.SETTINGS, s);
    } catch (e) {
      console.warn('Could not fetch settings:', e);
      s = await Pages.getSettings();
    }
    const p = Store.get(STORAGE.DASH_PREFS) || { showUsers: true, showPrenatal: true, showChildren: true, showAlerts: true };

    const isGoogleActive = s.googleAuthEnabled !== false;
    const isEmailActive = s.emailEnabled !== false;
    const isSmsActive = !!s.smsEnabled;
    const isReCaptchaActive = !!s.reCaptchaEnabled;
    const isGoogleCalendarActive = s.googleCalendarEnabled !== false;
    const isGoogleDriveActive = !!s.googleDriveEnabled;
    const isFacilityMapActive = s.facilityMapEnabled !== false;

    el.innerHTML = `
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge"><i class="ph-bold ph-gear"></i> System &amp; Facility Configuration</div>
          <h1 class="prenatal-title">App &amp; System Settings</h1>
          <p class="prenatal-subtitle">Configure barangay health facility identity, manage cloud integrations, security credentials, and dashboard controls.</p>
        </div>
      </div>

      <div class="page-content">

        <!-- Modern Donezo Tabs Navigation -->
        <div class="prenatal-tabs-nav" style="margin-bottom:24px;">
          <button type="button" class="prenatal-tab-item ${activeTab === 'general' ? 'active' : ''}" id="stab-general" onclick="Pages.switchSettingsTab('general')" title="Health Center &amp; Barangay Details">
            <i class="ph-bold ph-buildings"></i>
            <span>Facility &amp; Barangay</span>
          </button>
          <button type="button" class="prenatal-tab-item ${activeTab === 'api' ? 'active' : ''}" id="stab-api" onclick="Pages.switchSettingsTab('api')" title="API &amp; Cloud Integrations">
            <i class="ph-bold ph-plugs-connected"></i>
            <span>API &amp; Cloud Integrations</span>
          </button>
          <button type="button" class="prenatal-tab-item ${activeTab === 'dash' ? 'active' : ''}" id="stab-dash" onclick="Pages.switchSettingsTab('dash')" title="Dashboard Preferences">
            <i class="ph-bold ph-sliders"></i>
            <span>Dashboard Preferences</span>
          </button>
        </div>

        <!-- TAB 1: GENERAL FACILITY & BARANGAY INFO -->
        <div id="tab-pane-general" style="display:${activeTab === 'general' ? 'block' : 'none'};">
          <form onsubmit="Pages.saveSettings(event, 'general')" novalidate>
            <div class="settings-identity-grid" style="display:grid;grid-template-columns: 1fr 340px;gap:24px;align-items:start;">
              
              <!-- LEFT COLUMN: FACILITY FORM CARDS -->
              <div style="display:flex;flex-direction:column;gap:20px;">
                
                <!-- Card 1: Jurisdiction & Identity -->
                <div class="api-section-card" style="margin-top:0;">
                  <div class="api-section-header" style="margin-bottom:18px;padding-bottom:14px;">
                    <div class="api-title-group">
                      <div class="api-title-icon" style="background:#ecfdf5;color:#059669;">
                        <i class="ph-bold ph-buildings"></i>
                      </div>
                      <div>
                        <h3 style="margin:0;font-size:1.05rem;font-weight:700;color:#0f172a;display:flex;align-items:center;gap:8px;">
                          Barangay Health Center Identity
                          <span style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:9999px;font-size:0.72rem;font-weight:600;background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;">
                            <span style="width:6px;height:6px;border-radius:50%;background:#16a34a;"></span> DOH Primary Center
                          </span>
                        </h3>
                        <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">
                          Official jurisdictional metadata displayed across maternal registries, immunization cards, and census reports.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div class="row g-3">
                    <div class="col-md-6">
                      <label style="font-size:0.82rem;font-weight:600;color:#1e293b;margin-bottom:6px;display:flex;align-items:center;gap:4px;">
                        Barangay Name <span style="color:#ef4444;">*</span>
                      </label>
                      <div style="position:relative;">
                        <i class="ph ph-map-pin" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:1.05rem;"></i>
                        <input type="text" class="form-control" id="s-bgy" value="${esc(s.barangayName || '')}" data-prev-bgy="${esc(s.barangayName || '')}" required placeholder="e.g. Kibalabag" oninput="Pages.onBarangayNameInput(this)" onchange="Pages.onBarangayNameInput(this)" style="border-radius:8px;padding-left:38px;">
                      </div>
                      <span style="font-size:0.74rem;color:#64748b;margin-top:4px;display:block;">Local barangay governmental unit name</span>
                    </div>

                    <div class="col-md-6">
                      <label style="font-size:0.82rem;font-weight:600;color:#1e293b;margin-bottom:6px;display:flex;align-items:center;gap:4px;">
                        Municipality / City <span style="color:#ef4444;">*</span>
                      </label>
                      <div style="position:relative;">
                        <i class="ph ph-buildings" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:1.05rem;"></i>
                        <input type="text" class="form-control" id="s-mun" value="${esc(s.municipality || '')}" data-prev-mun="${esc(s.municipality || '')}" required placeholder="e.g. Malaybalay City" oninput="Pages.onMunicipalityInput(this)" style="border-radius:8px;padding-left:38px;">
                      </div>
                      <span style="font-size:0.74rem;color:#64748b;margin-top:4px;display:block;">Component city or municipality</span>
                    </div>

                    <div class="col-12">
                      <label style="font-size:0.82rem;font-weight:600;color:#1e293b;margin-bottom:6px;display:flex;align-items:center;gap:4px;">
                        Health Center Official Name <span style="color:#ef4444;">*</span>
                      </label>
                      <div style="position:relative;">
                        <i class="ph ph-first-aid-kit" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:1.05rem;"></i>
                        <input type="text" class="form-control" id="s-hcn" value="${esc(s.healthCenterName || '')}" required placeholder="e.g. Kibalabag Barangay Health Center" oninput="Pages.updateFacilityPreviewCard()" style="border-radius:8px;padding-left:38px;font-weight:600;color:#0f172a;">
                      </div>
                      <span style="font-size:0.74rem;color:#64748b;margin-top:4px;display:block;">Full official title rendered on exported clinical documents and printouts</span>
                    </div>
                  </div>
                </div>

                <!-- Card 2: Contact Details & Location -->
                <div class="api-section-card" style="margin-top:0;">
                  <div class="api-section-header" style="margin-bottom:18px;padding-bottom:14px;">
                    <div class="api-title-group">
                      <div class="api-title-icon" style="background:#eff6ff;color:#2563eb;">
                        <i class="ph-bold ph-phone-call"></i>
                      </div>
                      <div>
                        <h3 style="margin:0;font-size:1.05rem;font-weight:700;color:#0f172a;">
                          Contact Information &amp; Facility Location
                        </h3>
                        <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">
                          Public center address and hotlines for patient checkup coordination and automated notification headers.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div class="row g-3">
                    <div class="col-12">
                      <label style="font-size:0.82rem;font-weight:600;color:#1e293b;margin-bottom:6px;display:flex;align-items:center;gap:4px;">
                        Physical Facility Address <span style="color:#ef4444;">*</span>
                      </label>
                      <div style="position:relative;">
                        <i class="ph ph-navigation-arrow" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:1.05rem;"></i>
                        <input type="text" class="form-control" id="s-addr" value="${esc(s.address || '')}" required placeholder="e.g. Brgy. Kibalabag, Malaybalay City, Bukidnon" oninput="Pages.updateFacilityPreviewCard()" style="border-radius:8px;padding-left:38px;">
                      </div>
                      <span style="font-size:0.74rem;color:#64748b;margin-top:4px;display:block;">Complete geographical location for clinic sessions and referral routing</span>
                    </div>

                    <div class="col-md-7">
                      <label style="font-size:0.82rem;font-weight:600;color:#1e293b;margin-bottom:6px;display:flex;align-items:center;gap:4px;">
                        Primary Clinic Hotline / Contact Number
                      </label>
                      <div style="position:relative;">
                        <i class="ph ph-phone" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:1.05rem;"></i>
                        <input type="text" class="form-control" id="s-tel" value="${esc(s.contact || '')}" placeholder="09XX XXX XXXX" oninput="Pages.updateFacilityPreviewCard()" style="border-radius:8px;padding-left:38px;">
                      </div>
                      <span style="font-size:0.74rem;color:#64748b;margin-top:4px;display:block;">Contact number for midwife consultations and staff coordination</span>
                    </div>
                  </div>
                </div>

                <!-- Action Button Row -->
                <div style="display:flex;justify-content:flex-end;margin-top:4px;">
                  <button type="submit" class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;padding:12px 28px;font-size:0.9rem;font-weight:600;display:inline-flex;align-items:center;gap:8px;border-radius:8px;">
                    <i class="ph-bold ph-check"></i> Save Facility Details
                  </button>
                </div>

              </div>

              <!-- RIGHT COLUMN: OFFICIAL FACILITY PREVIEW CARD -->
              <div style="display:flex;flex-direction:column;gap:18px;">
                <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px 20px;box-shadow:0 1px 3px rgba(0,0,0,0.05);text-align:center;">
                  <div style="width:76px;height:76px;border-radius:50%;background:#f1f5f9;margin:0 auto 10px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.06);border:2px solid #e2e8f0;overflow:hidden;cursor:pointer;" onclick="document.getElementById('s-logo-file').click()" title="Click to change facility logo">
                    <img id="preview-facility-logo" src="${esc(s.facilityLogo || 'assets/logo/KibalabagLogo.svg')}" alt="Official Seal" style="width:62px;height:62px;object-fit:contain;border-radius:50%;" onerror="this.src='assets/logo/KibalabagLogo.svg'">
                  </div>
                  <input type="hidden" id="s-logo" value="${esc(s.facilityLogo || '')}">
                  <input type="file" id="s-logo-file" accept="image/*" style="display:none;" onchange="Pages.handleFacilityLogoUpload(this)">
                  <div style="display:flex;justify-content:center;gap:6px;margin-bottom:14px;">
                    <button type="button" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:4px 10px;border-radius:9999px;" onclick="document.getElementById('s-logo-file').click()">
                      <i class="ph-bold ph-camera"></i> Change Logo
                    </button>
                    <button type="button" id="btn-reset-logo" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:4px 10px;border-radius:9999px;display:${s.facilityLogo ? 'inline-flex' : 'none'};" onclick="Pages.resetFacilityLogo()">
                      <i class="ph-bold ph-arrow-counter-clockwise"></i> Reset
                    </button>
                  </div>

                  <div id="preview-facility-name" style="font-weight:800;font-size:1.05rem;color:#0f172a;line-height:1.3;margin-bottom:4px;">
                    ${esc(s.healthCenterName || 'Barangay Health Center')}
                  </div>
                  <div id="preview-facility-addr" style="font-size:0.8rem;color:#64748b;margin-bottom:16px;">
                    ${esc(s.address || 'Malaybalay City, Bukidnon')}
                  </div>

                  <div style="display:inline-flex;align-items:center;gap:6px;background:#ecfdf5;color:#065f46;padding:4px 12px;border-radius:9999px;font-size:0.75rem;font-weight:700;border:1px solid #a7f3d0;margin-bottom:18px;">
                    <i class="ph-bold ph-shield-check"></i> DOH Accredited Facility
                  </div>

                  <div style="background:#f8fafc;border:1px solid #f1f5f9;border-radius:10px;padding:12px;text-align:left;display:flex;flex-direction:column;gap:10px;font-size:0.8rem;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <span style="color:#64748b;">Jurisdiction:</span>
                      <strong id="preview-facility-brgy" style="color:#0f172a;">${esc(s.barangayName || '—')}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <span style="color:#64748b;">Clinic Hours:</span>
                      <strong style="color:#0f172a;">Mon–Fri (8AM–5PM)</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <span style="color:#64748b;">Hotline:</span>
                      <strong id="preview-facility-tel" style="color:#0f172a;">${esc(s.contact || '—')}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <span style="color:#64748b;">System Status:</span>
                      <span style="color:#15803d;font-weight:700;display:inline-flex;align-items:center;gap:4px;">
                        <span style="width:6px;height:6px;border-radius:50%;background:#16a34a;"></span> Operational
                      </span>
                    </div>
                  </div>
                </div>

                <!-- Info Help Box -->
                <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:16px;font-size:0.8rem;color:#1e40af;line-height:1.5;">
                  <div style="font-weight:700;display:flex;align-items:center;gap:6px;margin-bottom:6px;">
                    <i class="ph-bold ph-info" style="font-size:1rem;"></i> Facility Metadata Notice
                  </div>
                  Updates made here immediately propagate across all generated PDF maternal health booklets, FHSIS quarterly summaries, and immunization records.
                </div>
              </div>

            </div>
          </form>
        </div>

        <!-- TAB 2: API & INTEGRATIONS -->
        <div id="tab-pane-api" style="display:${activeTab === 'api' ? 'block' : 'none'};">
          <form onsubmit="Pages.saveSettings(event, 'api')" novalidate>

            <!-- 1. GOOGLE OAUTH / GIS -->
            <div class="api-section-card" style="margin-top:0;">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(66, 133, 244, 0.1); color:#4285f4;">
                    <i class="ph-bold ph-google-logo"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px;">
                      Google Sign-In &amp; OAuth 2.0 API
                      <span id="badge-google-status" class="${isGoogleActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isGoogleActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Controls Google Identity Services login button on the sign-in portal and account verification.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable Google Auth</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-google-enabled" ${isGoogleActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-google-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-8">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Google OAuth Client ID
                  </label>
                  <input
                    type="text"
                    class="form-control"
                    id="s-google-client-id"
                    value="${esc(s.googleClientId || '')}"
                    placeholder="e.g. 900334273513-xxx.apps.googleusercontent.com"
                    oninput="Pages.updateEnvPill('pill-google-env', this.value, '${esc(cfg.google?.envClientIdMasked || '')}')"
                  >
                  <div id="pill-google-env" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:6px;">
                    <div>
                      ${(s.googleClientId && s.googleClientId.trim())
                        ? `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom Credential Active (Overriding .env)</span>`
                        : `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using default from .env: <code>${esc(cfg.google?.envClientIdMasked || 'Configured in .env')}</code></span>`}
                    </div>
                    ${(s.googleClientId && s.googleClientId.trim()) ? `
                      <button type="button" class="btn btn-outline btn-sm" onclick="Pages.restoreServiceEnv('google')" style="padding:3px 10px; font-size:0.75rem; border-color:#cbd5e1; color:#475569;" title="Revert to developer .env default credentials">
                        <i class="ph-bold ph-arrow-counter-clockwise"></i> Revert to Default .env
                      </button>
                    ` : ''}
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Enter your custom Google Cloud Client ID to replace the system .env value. Clear or click revert to restore .env default.
                  </span>
                </div>

                <div class="col-md-4">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Client Secret (Optional)
                  </label>
                  <input
                    type="password"
                    class="form-control"
                    id="s-google-client-secret"
                    value="${esc(s.googleClientSecret || '')}"
                    placeholder="${s.googleClientSecret ? '••••••••••••••••' : 'Optional client secret'}"
                  >
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Required only if your OAuth2 web flow requires backend exchange.
                  </span>
                </div>
              </div>
            </div>

            <!-- 2. GOOGLE CALENDAR & GOOGLE TASKS AUTOMATED SCHEDULE SYNC API (ON / OFF ONLY) -->
            <div class="api-section-card">
              <div class="api-section-header" style="margin-bottom:0; padding-bottom:0; border-bottom:none;">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(13, 148, 136, 0.12); color:#0d9488;">
                    <i class="ph-bold ph-calendar-check"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                      Google Calendar &amp; Tasks Automated Sync API
                      <span id="badge-gcal-status" class="${isGoogleCalendarActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isGoogleCalendarActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Automatically syncs booked Prenatal Check-ups and Child Immunization Schedules to Google Calendar.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable Google Calendar</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-gcal-enabled" ${isGoogleCalendarActive ? 'checked' : ''} onchange="Pages.toggleGoogleCalendarSwitch(this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>
            </div>

            <!-- 3. GOOGLE DRIVE CLOUD STORAGE & DOH BACKUP API -->
            <div class="api-section-card">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(234, 67, 53, 0.12); color:#ea4335;">
                    <i class="ph-bold ph-google-drive-logo"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                      Google Drive Cloud Backup &amp; DOH Archiving API
                      <span id="badge-gdrive-status" class="${isGoogleDriveActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isGoogleDriveActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Automatically backs up encrypted patient database snapshots, maternal care records, and FHSIS reports to your Barangay Google Drive folder.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable Google Drive</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-gdrive-enabled" ${isGoogleDriveActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-gdrive-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; padding-top:12px; border-top:1px solid var(--border-color, #e2e8f0);">
                <div id="gdrive-test-result" style="font-size:0.82rem; color:var(--text-muted);">
                  Creates a complete JSON snapshot of prenatal, immunization, reports, and system data in Google Drive.
                </div>
                <button type="button" class="btn-prenatal-action" id="btn-backup-gdrive" onclick="Pages.backupDatabaseToGoogleDrive(event)" style="background:#0e382c; color:#ffffff; border-color:#0e382c;">
                  <i class="ph-bold ph-cloud-arrow-up"></i> Backup Data to Google Drive
                </button>
              </div>
            </div>

            <!-- 3. EMAIL & SMTP SERVICE -->
            <div class="api-section-card">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(16, 185, 129, 0.1); color:#10b981;">
                    <i class="ph-bold ph-envelope-simple"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px;">
                      Email &amp; SMTP Notifications API
                      <span id="badge-email-status" class="${isEmailActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isEmailActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Delivers OTP authentication codes, password resets, and account creation notices to staff members.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable Email API</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-email-enabled" ${isEmailActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-email-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMTP Host
                  </label>
                  <input type="text" class="form-control" id="s-email-host" value="${esc(s.emailHost || '')}" placeholder="smtp.gmail.com">
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    e.g. smtp.gmail.com, smtp.office365.com, or mail.yourdomain.com
                  </span>
                </div>

                <div class="col-md-3">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMTP Port
                  </label>
                  <input type="number" class="form-control" id="s-email-port" value="${s.emailPort || 587}">
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Common: 587 (TLS), 465 (SSL)
                  </span>
                </div>

                <div class="col-md-3" style="display:flex; flex-direction:column; justify-content:center; padding-top:10px;">
                  <label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; font-weight:600; cursor:pointer;">
                    <input type="checkbox" id="s-email-secure" ${s.emailSecure ? 'checked' : ''}>
                    Use SSL (Port 465)
                  </label>
                  <span style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">
                    Unchecked for port 587 (STARTTLS)
                  </span>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMTP Username / Email Address
                  </label>
                  <input
                    type="text"
                    class="form-control"
                    id="s-email-user"
                    name="smtp_email_user"
                    autocomplete="off"
                    value="${esc(s.emailUser || '')}"
                    placeholder="e.g. clinic.kibalabag@gmail.com"
                    oninput="Pages.updateEnvPill('pill-email-env', this.value, '${esc(cfg.email?.envUser || '')}')"
                  >
                  <div id="pill-email-env" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:6px;">
                    <div>
                      ${(s.emailUser && s.emailUser.trim())
                        ? `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom SMTP Active (Overriding .env)</span>`
                        : `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using default from .env: <code>${esc(cfg.email?.envUser || 'Configured in .env')}</code></span>`}
                    </div>
                    ${(s.emailUser && s.emailUser.trim()) ? `
                      <button type="button" class="btn btn-outline btn-sm" onclick="Pages.restoreServiceEnv('email')" style="padding:3px 10px; font-size:0.75rem; border-color:#cbd5e1; color:#475569;" title="Revert to developer .env default credentials">
                        <i class="ph-bold ph-arrow-counter-clockwise"></i> Revert to Default .env
                      </button>
                    ` : ''}
                  </div>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMTP App Password / Password
                  </label>
                  <div style="position:relative;">
                    <input
                      type="password"
                      class="form-control"
                      id="s-email-pass"
                      name="smtp_app_password"
                      autocomplete="new-password"
                      placeholder="${cfg.email?.hasPassword ? '•••••••••••••••• (Configured — leave blank to keep unchanged)' : 'Enter SMTP password or App Password'}"
                      style="padding-right:40px;"
                    >
                    <button
                      type="button"
                      onclick="const p = document.getElementById('s-email-pass'); const i = this.querySelector('i'); if (p.type==='password'){ p.type='text'; i.classList.replace('ph-eye-slash','ph-eye'); }else{ p.type='password'; i.classList.replace('ph-eye','ph-eye-slash'); }"
                      style="position:absolute; right:10px; top:50%; transform:translateY(-50%); background:none; border:none; color:var(--text-muted); cursor:pointer;"
                    >
                      <i class="ph-bold ph-eye-slash"></i>
                    </button>
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    For Gmail, generate an <strong>App Password</strong> in Google Account Security.
                  </span>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Default "From" Sender Name &amp; Address
                  </label>
                  <input type="text" class="form-control" id="s-email-from" value="${esc(s.emailFrom || '')}" placeholder='"Kibalabag Health Center" &lt;noreply@gmail.com&gt;'>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Displayed in the sender field of emails received by patients and staff.
                  </span>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    System Portal URL
                  </label>
                  <input type="text" class="form-control" id="s-app-url" value="${esc(s.appUrl || '')}" placeholder="http://localhost:3000">
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Base URL for links included in reset emails and notifications.
                  </span>
                </div>
              </div>

              <!-- Test SMTP Connection Action -->
              <div style="margin-top:20px; padding-top:16px; border-top:1px dashed rgba(0,0,0,0.08); display:flex; align-items:center; flex-wrap:wrap; gap:12px;">
                <button type="button" class="btn btn-outline" id="btn-test-smtp" onclick="Pages.testEmailConnection(event)" style="display:inline-flex;align-items:center;gap:6px;">
                  <i class="ph-bold ph-paper-plane-tilt"></i> Test SMTP Connection
                </button>
                <span id="smtp-test-result" style="font-size:0.84rem;"></span>
              </div>
            </div>

            <!-- 3. SMS GATEWAY NOTIFICATIONS (SEMAPHORE / PHILIPPINES SMS) -->
            <div class="api-section-card">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(245, 158, 11, 0.1); color:#f59e0b;">
                    <i class="ph-bold ph-device-mobile"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px;">
                      SMS Gateway Notifications API
                      <span id="badge-sms-status" class="${isSmsActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isSmsActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Optional integration with Philippine SMS gateways (Semaphore / PhilSMS) for immunization reminders.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable SMS API</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-sms-enabled" ${isSmsActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-sms-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-8">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMS Gateway API Key
                  </label>
                  <input
                    type="password"
                    class="form-control"
                    id="s-sms-apikey"
                    value="${esc(s.smsApiKey || '')}"
                    placeholder="${s.smsApiKey ? '••••••••••••••••' : 'Enter Semaphore or SMS API Key (Optional)'}"
                  >
                  <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:6px;">
                    <div>
                      ${(s.smsApiKey && s.smsApiKey.trim())
                        ? `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom SMS API Key Active (Overriding .env)</span>`
                        : `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using default from .env: <code>${cfg.sms?.hasEnvFallback ? 'Configured in .env' : 'Not set in .env'}</code></span>`}
                    </div>
                    ${(s.smsApiKey && s.smsApiKey.trim()) ? `
                      <button type="button" class="btn btn-outline btn-sm" onclick="Pages.restoreServiceEnv('sms')" style="padding:3px 10px; font-size:0.75rem; border-color:#cbd5e1; color:#475569;" title="Revert to developer .env default credentials">
                        <i class="ph-bold ph-arrow-counter-clockwise"></i> Revert to Default .env
                      </button>
                    ` : ''}
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Enter your Semaphore API key here to replace the system .env variable. Clear or click revert to restore .env default.
                  </span>
                </div>

                <div class="col-md-4">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Device ID / Sender Name
                  </label>
                  <input type="text" class="form-control" id="s-sms-sender" value="${esc(s.smsSenderName || '')}" placeholder="e.g. 6af286411d68a35498679acf or BHIS">
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    TextBee Device ID (Smart/Globe/DITO) or Sender ID.
                  </span>
                </div>
              </div>

              <!-- Test SMS Delivery Action -->
              <div style="margin-top:20px; padding-top:16px; border-top:1px dashed rgba(0,0,0,0.08); display:flex; align-items:center; flex-wrap:wrap; gap:12px;">
                <input
                  type="text"
                  class="form-control"
                  id="s-sms-test-phone"
                  placeholder="Enter mobile number to test (e.g. 09171234567)"
                  style="max-width:280px; font-size:0.85rem;"
                >
                <button type="button" class="btn btn-outline" id="btn-test-sms" onclick="Pages.testSmsConnection(event)" style="display:inline-flex;align-items:center;gap:6px;">
                  <i class="ph-bold ph-paper-plane-tilt"></i> Send Test SMS
                </button>
                <span id="sms-test-result" style="font-size:0.84rem;"></span>
              </div>
            </div>

            <!-- 4. GOOGLE reCAPTCHA v2 SECURITY API -->
            <div class="api-section-card">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(59, 130, 246, 0.1); color:#3b82f6;">
                    <i class="ph-bold ph-shield-check"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px;">
                      Google reCAPTCHA v2 Security API
                      <span id="badge-recaptcha-status" class="${isReCaptchaActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isReCaptchaActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Protects login and password recovery against automated bots and credential stuffing using checkbox challenges.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable reCAPTCHA</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-recaptcha-enabled" ${isReCaptchaActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-recaptcha-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    reCAPTCHA v2 Site Key (Client Key)
                  </label>
                  <input
                    type="text"
                    class="form-control"
                    id="s-recaptcha-sitekey"
                    value="${esc(s.reCaptchaSiteKey || '')}"
                    placeholder="e.g. 6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI"
                    oninput="Pages.updateEnvPill('pill-recaptcha-env', this.value, '${esc(cfg.reCaptcha?.envSiteKey || '')}')"
                  >
                  <div id="pill-recaptcha-env" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:6px;">
                    <div>
                      ${(s.reCaptchaSiteKey && s.reCaptchaSiteKey.trim())
                        ? `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom Site Key Active (Overriding .env)</span>`
                        : `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using default from .env: <code>${cfg.reCaptcha?.hasEnvFallback ? esc(cfg.reCaptcha?.envSiteKey || 'Configured in .env') : 'Not set in .env'}</code></span>`}
                    </div>
                    ${(s.reCaptchaSiteKey && s.reCaptchaSiteKey.trim()) ? `
                      <button type="button" class="btn btn-outline btn-sm" onclick="Pages.restoreServiceEnv('recaptcha')" style="padding:3px 10px; font-size:0.75rem; border-color:#cbd5e1; color:#475569;" title="Revert to developer .env default credentials">
                        <i class="ph-bold ph-arrow-counter-clockwise"></i> Revert to Default .env
                      </button>
                    ` : ''}
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Public site key from Google reCAPTCHA v2 Admin Console (or official test key).
                  </span>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    reCAPTCHA v2 Secret Key (Server Key)
                  </label>
                  <div style="position:relative;">
                    <input
                      type="password"
                      class="form-control"
                      id="s-recaptcha-secretkey"
                      placeholder="${cfg.reCaptcha?.hasSecretKey ? '•••••••••••••••• (Configured — leave blank to keep unchanged)' : 'Enter reCAPTCHA secret key'}"
                      style="padding-right:40px;"
                    >
                    <button
                      type="button"
                      onclick="const p = document.getElementById('s-recaptcha-secretkey'); const i = this.querySelector('i'); if (p.type==='password'){ p.type='text'; i.classList.replace('ph-eye-slash','ph-eye'); }else{ p.type='password'; i.classList.replace('ph-eye','ph-eye-slash'); }"
                      style="position:absolute; right:10px; top:50%; transform:translateY(-50%); background:none; border:none; color:var(--text-muted); cursor:pointer;"
                    >
                      <i class="ph-bold ph-eye-slash"></i>
                    </button>
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Secret key kept confidential on the backend to verify challenge tokens with Google.
                  </span>
                </div>
              </div>
            </div>

            
            <!-- 7. GOOGLE MAPS & PUBLIC FACILITY LOCATION EMBED API -->
            <div class="api-section-card">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(234, 67, 53, 0.12); color:#ea4335;">
                    <i class="ph-bold ph-map-pin"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                      Google Maps &amp; Facility Location API
                      <span id="badge-map-status" class="${isFacilityMapActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isFacilityMapActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Controls the interactive Google Maps embed displayed on the public landing and login portal.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable Facility Map</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-map-enabled" ${isFacilityMapActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-map-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-12">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Google Maps Embed URL (iframe src)
                  </label>
                  <input
                    type="text"
                    class="form-control"
                    id="s-map-embed-url"
                    value="${esc(s.facilityMapEmbedUrl || 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d15814.770284483863!2d125.1011833!3d8.1578496!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x32ff19f7b1154c59%3A0x6b63c9b8abcefa6e!2sKibalabag%2C%20Malaybalay%20City%2C%20Bukidnon!5e0!3m2!1sen!2sph!4v1700000000000!5m2!1sen!2sph')}"
                    placeholder="https://www.google.com/maps/embed?pb=..."
                  >
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Paste your Google Maps Embed HTML link or coordinates. When enabled, this renders on the public site and login portal.
                  </span>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Facility Map Header Title
                  </label>
                  <input
                    type="text"
                    class="form-control"
                    id="s-map-title"
                    value="${esc(s.facilityMapTitle || 'Kibalabag Barangay Health Station')}"
                    placeholder="e.g. Kibalabag Barangay Health Station"
                  >
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Landmark &amp; Location Directions
                  </label>
                  <input
                    type="text"
                    class="form-control"
                    id="s-map-directions"
                    value="${esc(s.facilityMapDirections || 'Located adjacent to the Barangay Hall Complex, Barangay Kibalabag, Malaybalay City, Bukidnon.')}"
                    placeholder="e.g. Located adjacent to the Barangay Hall Complex"
                  >
                </div>
              </div>

              <!-- Test & Live Preview Button -->
              <div style="margin-top:16px; padding-top:14px; border-top:1px dashed rgba(0,0,0,0.08); display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
                <button type="button" class="btn btn-outline btn-sm" onclick="Pages.previewFacilityMapEmbed()" style="font-weight:600; font-size:0.8rem; display:inline-flex; align-items:center; gap:6px;">
                  <i class="ph-bold ph-eye"></i> Preview Map Embed
                </button>
                <div id="facility-map-preview-container" style="display:none; width:100%; margin-top:12px; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0;"></div>
              </div>
            </div>

            <!-- SUBMIT & RESTORE BUTTONS -->
            <div style="margin-top:24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
              <button type="button" class="btn btn-outline" onclick="Pages.restoreServiceEnv('all')" style="padding:10px 18px; font-size:0.85rem; display:inline-flex; align-items:center; gap:6px; color:#475569;" title="Clear all custom overrides and restore developer .env credentials">
                <i class="ph-bold ph-arrow-counter-clockwise"></i> Reset All APIs to System Default (.env)
              </button>
              <button type="submit" class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;padding:12px 28px;font-size:0.9rem;font-weight:600;display:inline-flex;align-items:center;gap:8px;border-radius:8px;">
                <i class="ph-bold ph-check"></i> Save API Configurations
              </button>
            </div>
          </form>
        </div>

        <!-- TAB 3: DASHBOARD PREFERENCES -->
        <div id="tab-pane-dash" style="display:${activeTab === 'dash' ? 'block' : 'none'};">
          <form onsubmit="Pages.saveDashPrefs(event)" novalidate>
            <div class="api-section-card" style="margin-top:0;max-width:880px;">
              <div class="api-section-header" style="margin-bottom:20px;padding-bottom:14px;">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:#f3e8ff;color:#7c3aed;">
                    <i class="ph-bold ph-sliders"></i>
                  </div>
                  <div>
                    <h3 style="margin:0;font-size:1.05rem;font-weight:700;color:#0f172a;">
                      Admin Dashboard Preferences
                    </h3>
                    <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">
                      Control which KPI metric cards, quick summaries, and clinical alert widgets appear on the main administrative dashboard.
                    </p>
                  </div>
                </div>
              </div>

              <div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:16px;margin-bottom:24px;">
                
                <!-- Tile 1: Active Users -->
                <label style="border:1.5px solid #e2e8f0;border-radius:12px;padding:16px;cursor:pointer;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;background:#ffffff;transition:all 0.2s;"
                       onmouseover="this.style.borderColor='#93c5fd'" onmouseout="this.style.borderColor='#e2e8f0'">
                  <div style="display:flex;gap:12px;align-items:flex-start;">
                    <div style="width:36px;height:36px;border-radius:8px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;font-size:1.15rem;flex-shrink:0;">
                      <i class="ph-bold ph-users-three"></i>
                    </div>
                    <div>
                      <div style="font-weight:700;font-size:0.88rem;color:#0f172a;">Active Personnel Card</div>
                      <div style="font-size:0.75rem;color:#64748b;margin-top:2px;line-height:1.4;">
                        Displays total registered staff, online users, and active healthcare personnel.
                      </div>
                    </div>
                  </div>
                  <label class="api-switch" style="margin-top:2px;">
                    <input type="checkbox" id="dp-users" ${p.showUsers ? 'checked' : ''}>
                    <span class="api-slider"></span>
                  </label>
                </label>

                <!-- Tile 2: Prenatal -->
                <label style="border:1.5px solid #e2e8f0;border-radius:12px;padding:16px;cursor:pointer;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;background:#ffffff;transition:all 0.2s;"
                       onmouseover="this.style.borderColor='#93c5fd'" onmouseout="this.style.borderColor='#e2e8f0'">
                  <div style="display:flex;gap:12px;align-items:flex-start;">
                    <div style="width:36px;height:36px;border-radius:8px;background:#ecfdf5;color:#059669;display:flex;align-items:center;justify-content:center;font-size:1.15rem;flex-shrink:0;">
                      <i class="ph-bold ph-heartbeat"></i>
                    </div>
                    <div>
                      <div style="font-weight:700;font-size:0.88rem;color:#0f172a;">Prenatal Patients Card</div>
                      <div style="font-size:0.75rem;color:#64748b;margin-top:2px;line-height:1.4;">
                        Displays active expectant mothers, trimester milestones, and high-risk pregnancy counts.
                      </div>
                    </div>
                  </div>
                  <label class="api-switch" style="margin-top:2px;">
                    <input type="checkbox" id="dp-prenatal" ${p.showPrenatal ? 'checked' : ''}>
                    <span class="api-slider"></span>
                  </label>
                </label>

                <!-- Tile 3: Registered Children -->
                <label style="border:1.5px solid #e2e8f0;border-radius:12px;padding:16px;cursor:pointer;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;background:#ffffff;transition:all 0.2s;"
                       onmouseover="this.style.borderColor='#93c5fd'" onmouseout="this.style.borderColor='#e2e8f0'">
                  <div style="display:flex;gap:12px;align-items:flex-start;">
                    <div style="width:36px;height:36px;border-radius:8px;background:#eff6ff;color:#1d4ed8;display:flex;align-items:center;justify-content:center;font-size:1.15rem;flex-shrink:0;">
                      <i class="ph-bold ph-baby"></i>
                    </div>
                    <div>
                      <div style="font-weight:700;font-size:0.88rem;color:#0f172a;">Registered Children Card</div>
                      <div style="font-size:0.75rem;color:#64748b;margin-top:2px;line-height:1.4;">
                        Displays registered infants under 5 years, FIC targets, and EPI census metrics.
                      </div>
                    </div>
                  </div>
                  <label class="api-switch" style="margin-top:2px;">
                    <input type="checkbox" id="dp-children" ${p.showChildren ? 'checked' : ''}>
                    <span class="api-slider"></span>
                  </label>
                </label>

                <!-- Tile 4: Overdue Alerts -->
                <label style="border:1.5px solid #e2e8f0;border-radius:12px;padding:16px;cursor:pointer;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;background:#ffffff;transition:all 0.2s;"
                       onmouseover="this.style.borderColor='#93c5fd'" onmouseout="this.style.borderColor='#e2e8f0'">
                  <div style="display:flex;gap:12px;align-items:flex-start;">
                    <div style="width:36px;height:36px;border-radius:8px;background:#fff1f2;color:#e11d48;display:flex;align-items:center;justify-content:center;font-size:1.15rem;flex-shrink:0;">
                      <i class="ph-bold ph-bell-ringing"></i>
                    </div>
                    <div>
                      <div style="font-weight:700;font-size:0.88rem;color:#0f172a;">Overdue Vaccine Alerts Card</div>
                      <div style="font-size:0.75rem;color:#64748b;margin-top:2px;line-height:1.4;">
                        Highlights immunization dropouts and pending doses requiring BHW home visitation.
                      </div>
                    </div>
                  </div>
                  <label class="api-switch" style="margin-top:2px;">
                    <input type="checkbox" id="dp-alerts" ${p.showAlerts ? 'checked' : ''}>
                    <span class="api-slider"></span>
                  </label>
                </label>

              </div>

              <div style="display:flex;justify-content:flex-end;">
                <button type="submit" class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;padding:12px 28px;font-size:0.9rem;font-weight:600;display:inline-flex;align-items:center;gap:8px;border-radius:8px;">
                  <i class="ph-bold ph-check"></i> Save Dashboard Preferences
                </button>
              </div>
            </div>
          </form>
        </div>

      </div>`;
    if (s && s._id && window.Concurrency) {
      Concurrency.acquire('settings', s._id, s.writeTS || s.updatedAt || null, { scope: 'page' });
    }
    if (window.lucide) lucide.createIcons();
  },

  switchSettingsTab(tabName) {
    if (tabName === 'api' && !State._apiTabUnlocked) {
      this.promptApiPinAndSwitch();
      return;
    }
    document.querySelectorAll('.settings-tab-btn, .prenatal-tab-item').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('[id^="tab-pane-"]').forEach(p => p.style.display = 'none');

    const pane = document.getElementById(`tab-pane-${tabName}`);
    if (pane) pane.style.display = 'block';

    const btn = document.getElementById(`stab-${tabName}`);
    if (btn) btn.classList.add('active');

    if (window.lucide) lucide.createIcons();
  },

  promptApiPinAndSwitch() {
    UI.showModal(`
      <div class="modal-header">
        <h3>Super Admin PIN Required</h3>
        <button type="button" class="modal-close" onclick="UI.closeModal()">&times;</button>
      </div>
      <form onsubmit="Pages.verifyApiPinSubmit(event)">
        <div class="modal-body" style="padding:18px 20px;">
          <p style="font-size:0.88rem;color:#334155;margin-bottom:14px;">
            Enter the Super Admin Master PIN to access <strong>API &amp; Cloud Integrations</strong>. Any changes made here will notify the Super Admin / IT Specialist.
          </p>
          <div class="form-group">
            <label style="font-weight:600;font-size:0.85rem;">Super Admin PIN <span class="req">*</span></label>
            <input type="password" class="form-control" id="api-tab-pin-input" required placeholder="Enter Super Admin PIN" autocomplete="off" autofocus>
          </div>
        </div>
        <div class="modal-footer" style="padding:12px 20px;border-top:1px solid #f1f5f9;">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-dark" id="api-tab-pin-btn" style="background:#0e382c;border-color:#0e382c;">Unlock Integrations</button>
        </div>
      </form>
    `);
  },

  async verifyApiPinSubmit(e) {
    e.preventDefault();
    const pin = (document.getElementById('api-tab-pin-input')?.value || '').trim();
    const btn = document.getElementById('api-tab-pin-btn');
    if (!pin) { UI.toast('Please enter the Super Admin PIN.', 'error'); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'Verifying...'; }
    try {
      await API.post('/settings/verify-api-pin', { pin });
      State._apiTabUnlocked = true;
      UI.closeModal();
      UI.toast('API & Cloud Integrations unlocked.', 'success');
      this.switchSettingsTab('api');
    } catch (err) {
      UI.toast(err.message || 'Invalid PIN.', 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Unlock Integrations'; }
    }
  },

  toggleApiBadge(badgeId, isChecked) {
    const badge = document.getElementById(badgeId);
    if (!badge) return;
    badge.className = isChecked ? 'api-badge-active' : 'api-badge-disabled';
    badge.textContent = isChecked ? '● Active' : '● Disabled';
  },

  toggleGoogleCalendarSwitch(isChecked) {
    const mainChk = document.getElementById('s-gcal-enabled');
    if (mainChk) mainChk.checked = isChecked;
    Pages.toggleApiBadge('badge-gcal-status', isChecked);
  },

  updateEnvPill(pillId, currentVal, envMasked) {
    const el = document.getElementById(pillId);
    if (!el) return;
    if (currentVal && currentVal.trim()) {
      el.innerHTML = `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom Credential Active (Replaces .env)</span>`;
    } else {
      el.innerHTML = `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using fallback from .env: <code>${esc(envMasked || 'None')}</code></span>`;
    }
    if (window.lucide) lucide.createIcons();
  },

  async testEmailConnection(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btn-test-smtp');
    const resultEl = document.getElementById('smtp-test-result');

    const host = document.getElementById('s-email-host')?.value.trim();
    const port = document.getElementById('s-email-port')?.value;
    const secure = document.getElementById('s-email-secure')?.checked;
    const user = document.getElementById('s-email-user')?.value.trim();
    const pass = document.getElementById('s-email-pass')?.value;

    if (btn) btn.disabled = true;
    if (resultEl) {
      resultEl.innerHTML = '<span style="color:var(--text-muted);"><span class="spinner-border spinner-border-sm" role="status" style="width:14px;height:14px;"></span> Testing SMTP connection...</span>';
    }

    try {
      const res = await API.post('/settings/test-email', { host, port, secure, user, pass });
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#059669; font-weight:600;"><i class="ph-bold ph-check-circle"></i> ${esc(res.message || 'SMTP Connection Succeeded!')}</span>`;
      }
      UI.toast(res.message || 'SMTP Connection Verified!', 'success');
    } catch (err) {
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#dc2626; font-weight:600;"><i class="ph-bold ph-x-circle"></i> ${esc(err.message || 'SMTP Connection Failed')}</span>`;
      }
      UI.toast('SMTP Test Failed: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async testSmsConnection(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btn-test-sms');
    const resultEl = document.getElementById('sms-test-result');
    const to = document.getElementById('s-sms-test-phone')?.value.trim();
    const apiKey = document.getElementById('s-sms-apikey')?.value.trim();
    const senderName = document.getElementById('s-sms-sender')?.value.trim();

    if (!to) {
      UI.toast('Please enter a recipient mobile number (e.g. 09171234567).', 'warning');
      return;
    }

    if (btn) btn.disabled = true;
    if (resultEl) {
      resultEl.innerHTML = '<span style="color:var(--text-muted);"><span class="spinner-border spinner-border-sm" role="status" style="width:14px;height:14px;"></span> Sending test SMS...</span>';
    }

    try {
      const res = await API.post('/settings/test-sms', { to, apiKey, senderName });
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#059669; font-weight:600;"><i class="ph-bold ph-check-circle"></i> ${esc(res.message || 'SMS Sent Successfully!')}</span>`;
      }
      UI.toast(res.message || 'Test SMS sent successfully!', 'success');
    } catch (err) {
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#dc2626; font-weight:600;"><i class="ph-bold ph-x-circle"></i> ${esc(err.message || 'SMS Test Failed')}</span>`;
      }
      UI.toast('SMS Test Failed: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async connectGoogleCalendarOAuth(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btn-connect-gcal');
    const resultEl = document.getElementById('gcal-test-result');
    const customClientId = document.getElementById('s-gcal-client-id')?.value.trim() || document.getElementById('s-google-client-id')?.value.trim() || null;

    if (btn) btn.disabled = true;
    if (resultEl) {
      resultEl.innerHTML = '<span style="color:var(--text-muted);"><span class="spinner-border spinner-border-sm" role="status" style="width:14px;height:14px;"></span> Opening Google OAuth authorization...</span>';
    }

    try {
      const token = await GoogleCalendar.requestOAuthToken(customClientId);
      const tokenInput = document.getElementById('s-gcal-access-token');
      if (tokenInput) tokenInput.value = token;
      const badge = document.getElementById('badge-gcal-token-status');
      if (badge) {
        badge.className = 'api-badge-active';
        badge.textContent = '✓ OAuth Connected';
      }
      if (resultEl) {
        resultEl.innerHTML = '<span style="color:#059669; font-weight:600;"><i class="ph-bold ph-check-circle"></i> Connected! All booked schedules will now automatically add to Google Calendar &amp; Tasks.</span>';
      }
      UI.toast('Google Calendar & Tasks OAuth connected and saved!', 'success');
    } catch (err) {
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#dc2626; font-weight:600;"><i class="ph-bold ph-x-circle"></i> ${esc(err.message || 'OAuth Connection Failed')}</span>`;
      }
      UI.toast('Google Calendar OAuth failed: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async testGoogleCalendarConnection(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btn-test-gcal');
    const resultEl = document.getElementById('gcal-test-result');

    const calendarId = document.getElementById('s-gcal-id')?.value.trim() || 'primary';
    const clientId = document.getElementById('s-gcal-client-id')?.value.trim();
    const clientSecret = document.getElementById('s-gcal-client-secret')?.value.trim();
    const refreshToken = document.getElementById('s-gcal-refresh-token')?.value.trim();
    let accessToken = document.getElementById('s-gcal-access-token')?.value.trim() || sessionStorage.getItem('bhis_gcal_access_token') || '';

    if (btn) btn.disabled = true;
    if (resultEl) {
      resultEl.innerHTML = '<span style="color:var(--text-muted);"><span class="spinner-border spinner-border-sm" role="status" style="width:14px;height:14px;"></span> Creating test Event &amp; Task in Google Calendar...</span>';
    }

    try {
      let res;
      try {
        res = await API.post('/settings/test-google-calendar', {
          calendarId,
          clientId,
          clientSecret,
          refreshToken,
          accessToken
        });
      } catch (firstErr) {
        // If no token is stored yet, automatically trigger 1-Click OAuth and retry
        if (firstErr.message && (firstErr.message.includes('OAuth') || firstErr.message.includes('token') || firstErr.message.includes('authorize'))) {
          const freshToken = await GoogleCalendar.requestOAuthToken(clientId || null);
          const tokenInput = document.getElementById('s-gcal-access-token');
          if (tokenInput) tokenInput.value = freshToken;
          res = await API.post('/settings/test-google-calendar', {
            calendarId,
            clientId,
            clientSecret,
            refreshToken,
            accessToken: freshToken
          });
        } else {
          throw firstErr;
        }
      }

      const linkHtml = res.eventLink
        ? ` <a href="${res.eventLink}" target="_blank" rel="noopener noreferrer" style="color:#0d9488;text-decoration:underline;margin-left:6px;">Open Event ↗</a>`
        : '';
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#059669; font-weight:600;"><i class="ph-bold ph-check-circle"></i> ${esc(res.message || 'Test Event & Task created!')}${linkHtml}</span>`;
      }
      const badge = document.getElementById('badge-gcal-token-status');
      if (badge) {
        badge.className = 'api-badge-active';
        badge.textContent = '✓ OAuth Connected';
      }
      UI.toast(res.message || 'Google Calendar & Tasks test succeeded!', 'success');
    } catch (err) {
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#dc2626; font-weight:600;"><i class="ph-bold ph-x-circle"></i> ${esc(err.message || 'Google Calendar Test Failed')}</span>`;
      }
      UI.toast('Google Calendar Test Failed: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async connectGoogleDriveOAuth(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btn-connect-gdrive');
    const resultEl = document.getElementById('gdrive-test-result');

    if (btn) btn.disabled = true;
    if (resultEl) {
      resultEl.innerHTML = '<span style="color:var(--text-muted);"><span class="spinner-border spinner-border-sm" role="status" style="width:14px;height:14px;"></span> Opening Google OAuth authorization...</span>';
    }

    try {
      const clientId = document.getElementById('s-google-client-id')?.value.trim() || null;
      let token = null;
      if (window.google?.accounts?.oauth2) {
        token = await new Promise((resolve, reject) => {
          const client = google.accounts.oauth2.initTokenClient({
            client_id: clientId || '900334273513-ck7ev43fc2fpk44v5g6q2kkffnse785e.apps.googleusercontent.com',
            scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/tasks',
            callback: (resp) => {
              if (resp.error) reject(new Error(resp.error_description || resp.error));
              else resolve(resp.access_token);
            },
            error_callback: (err) => {
              reject(new Error(err?.message || 'Google authorization popup was closed or blocked.'));
            },
          });
          client.requestAccessToken({ prompt: 'consent' });
        });
      } else {
        token = prompt('Please paste your Google OAuth Access Token for Google Drive:');
      }

      if (!token) throw new Error('Google OAuth authorization was cancelled.');

      const tokenInput = document.getElementById('s-gdrive-access-token');
      if (tokenInput) tokenInput.value = token;
      const folderId = document.getElementById('s-gdrive-folder-id')?.value.trim();

      await API.post('/settings/google-drive/token', { accessToken: token, folderId });

      const badge = document.getElementById('badge-gdrive-token-status');
      if (badge) {
        badge.className = 'api-badge-active';
        badge.textContent = '✓ Cloud Connected';
      }
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#059669; font-weight:600;"><i class="ph-bold ph-check-circle"></i> Connected to Google Drive!</span>`;
      }
      UI.toast('Connected to Google Drive successfully!', 'success');
    } catch (err) {
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#dc2626; font-weight:600;"><i class="ph-bold ph-x-circle"></i> ${esc(err.message || 'OAuth Connection Failed')}</span>`;
      }
      UI.toast('Google Drive OAuth failed: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async testGoogleDriveConnection(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btn-test-gdrive');
    const resultEl = document.getElementById('gdrive-test-result');
    const folderId = document.getElementById('s-gdrive-folder-id')?.value.trim();
    const accessToken = document.getElementById('s-gdrive-access-token')?.value.trim();

    if (btn) btn.disabled = true;
    if (resultEl) {
      resultEl.innerHTML = '<span style="color:var(--text-muted);"><span class="spinner-border spinner-border-sm" role="status" style="width:14px;height:14px;"></span> Testing Google Drive connection &amp; uploading diagnostic file...</span>';
    }

    try {
      const res = await API.post('/settings/test-google-drive', { folderId, accessToken });
      const linkHtml = res.webViewLink
        ? ` <a href="${res.webViewLink}" target="_blank" rel="noopener noreferrer" style="color:#ea4335;text-decoration:underline;margin-left:6px;">View on Drive ↗</a>`
        : '';
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#059669; font-weight:600;"><i class="ph-bold ph-check-circle"></i> ${esc(res.message || 'Drive Connected!')}${linkHtml}</span>`;
      }
      UI.toast(res.message || 'Google Drive verified successfully!', 'success');
    } catch (err) {
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#dc2626; font-weight:600;"><i class="ph-bold ph-x-circle"></i> ${esc(err.message || 'Drive Test Failed')}</span>`;
      }
      UI.toast('Google Drive Test Failed: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async backupDatabaseToGoogleDrive(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btn-backup-gdrive');
    const resultEl = document.getElementById('gdrive-test-result');
    const folderId = document.getElementById('s-gdrive-folder-id')?.value.trim();
    const accessToken = document.getElementById('s-gdrive-access-token')?.value.trim();

    UI.confirm('Google Drive Cloud Backup', 'Create a complete JSON snapshot of all maternal patients, child immunization records, and system settings, and upload it to Google Drive?', async () => {
      if (btn) btn.disabled = true;
      if (resultEl) {
        resultEl.innerHTML = '<span style="color:var(--text-muted);"><span class="spinner-border spinner-border-sm" role="status" style="width:14px;height:14px;"></span> Exporting database snapshot &amp; syncing to Google Drive...</span>';
      }

      try {
        const res = await API.post('/settings/backup-to-drive', { folderId, accessToken });
        const linkHtml = res.webViewLink
          ? ` <a href="${res.webViewLink}" target="_blank" rel="noopener noreferrer" style="color:#0e382c;text-decoration:underline;margin-left:6px;font-weight:700;">Open Backup File ↗</a>`
          : '';
        if (resultEl) {
          resultEl.innerHTML = `<span style="color:#059669; font-weight:600;"><i class="ph-bold ph-check-circle"></i> ${esc(res.message || 'Backup completed!')}${linkHtml}</span>`;
        }
        UI.toast(res.message || 'Database snapshot backed up to Google Drive!', 'success');
      } catch (err) {
        if (resultEl) {
          resultEl.innerHTML = `<span style="color:#dc2626; font-weight:600;"><i class="ph-bold ph-x-circle"></i> ${esc(err.message || 'Backup Failed')}</span>`;
        }
        UI.toast('Google Drive Backup Failed: ' + err.message, 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  },

  previewFacilityMapEmbed() {
    const container = document.getElementById('facility-map-preview-container');
    const urlInput = document.getElementById('s-map-embed-url');
    if (!container || !urlInput) return;
    const url = urlInput.value.trim();
    if (!url) {
      UI.toast('Please enter a Google Maps Embed URL first.', 'warning');
      return;
    }
    if (container.style.display === 'block') {
      container.style.display = 'none';
      return;
    }
    container.innerHTML = `<iframe src="${esc(url)}" width="100%" height="320" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;
    container.style.display = 'block';
  },

  onBarangayNameInput(inputEl) {
    const rawBgy = (inputEl?.value || '').trim();
    const formattedBgy = rawBgy
      ? rawBgy.replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase())
      : '';
    const prevBgy = (inputEl?.dataset?.prevBgy || '').trim();
    const hcnEl = document.getElementById('s-hcn');
    const addrEl = document.getElementById('s-addr');
    const mun = (document.getElementById('s-mun')?.value || '').trim();

    // Always sync Health Center Official Name live with Barangay Name (e.g. "manalog" -> "Manalog Barangay Health Center")
    if (hcnEl) {
      hcnEl.value = formattedBgy ? `${formattedBgy} Barangay Health Center` : 'Barangay Health Center';
    }

    // Sync Physical Facility Address live with Barangay Name
    if (addrEl) {
      const curAddr = (addrEl.value || '').trim();
      if (!curAddr) {
        addrEl.value = formattedBgy ? `Brgy. ${formattedBgy}${mun ? ', ' + mun : ''}` : mun;
      } else if (/^Brgy\.?\s+[^,]*/i.test(curAddr)) {
        addrEl.value = curAddr.replace(/^Brgy\.?\s+[^,]*/i, formattedBgy ? `Brgy. ${formattedBgy}` : 'Brgy.');
      } else if (prevBgy && curAddr.toLowerCase().includes(prevBgy.toLowerCase())) {
        const re = new RegExp(prevBgy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        addrEl.value = curAddr.replace(re, formattedBgy);
      }
    }

    if (inputEl) inputEl.dataset.prevBgy = rawBgy;
    this.updateFacilityPreviewCard();
  },

  onMunicipalityInput(inputEl) {
    const mun = (inputEl?.value || '').trim();
    const prevMun = (inputEl?.dataset?.prevMun || '').trim();
    const addrEl = document.getElementById('s-addr');
    if (addrEl && prevMun && addrEl.value && addrEl.value.toLowerCase().includes(prevMun.toLowerCase())) {
      const re = new RegExp(prevMun.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      addrEl.value = addrEl.value.replace(re, mun);
    }
    if (inputEl) inputEl.dataset.prevMun = mun;
    this.updateFacilityPreviewCard();
  },

  updateFacilityPreviewCard() {
    const bgy = document.getElementById('s-bgy')?.value.trim();
    const hcn = document.getElementById('s-hcn')?.value.trim();
    const addr = document.getElementById('s-addr')?.value.trim();
    const tel = document.getElementById('s-tel')?.value.trim();

    const pBrgy = document.getElementById('preview-facility-brgy');
    const pName = document.getElementById('preview-facility-name');
    const pAddr = document.getElementById('preview-facility-addr');
    const pTel = document.getElementById('preview-facility-tel');

    if (pBrgy) pBrgy.textContent = bgy || '—';
    if (pName) pName.textContent = hcn || (bgy ? `${bgy} Barangay Health Center` : 'Barangay Health Center');
    if (pAddr) pAddr.textContent = addr || (bgy ? `Brgy. ${bgy}` : '—');
    if (pTel) pTel.textContent = tel || '—';
  },

  handleFacilityLogoUpload(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      UI.toast('Please select an image file (PNG, JPG, SVG, or WebP).', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      UI.toast('Logo file must be under 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      const applyLogo = (finalUrl) => {
        const hidden = document.getElementById('s-logo');
        const img = document.getElementById('preview-facility-logo');
        const resetBtn = document.getElementById('btn-reset-logo');
        if (hidden) hidden.value = finalUrl;
        if (img) img.src = finalUrl;
        if (resetBtn) resetBtn.style.display = 'inline-flex';
        UI.toast('Logo preview updated. Click "Save Facility Details" to save.', 'info');
      };

      if (file.type === 'image/svg+xml') {
        applyLogo(dataUrl);
        return;
      }

      const image = new Image();
      image.onload = () => {
        const maxSide = 256;
        let w = image.width, h = image.height;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(image, 0, 0, w, h);
        applyLogo(canvas.toDataURL('image/png', 0.92));
      };
      image.onerror = () => applyLogo(dataUrl);
      image.src = dataUrl;
    };
    reader.readAsDataURL(file);
  },

  resetFacilityLogo() {
    const hidden = document.getElementById('s-logo');
    const img = document.getElementById('preview-facility-logo');
    const fileInp = document.getElementById('s-logo-file');
    const resetBtn = document.getElementById('btn-reset-logo');
    if (hidden) hidden.value = '';
    if (img) img.src = 'assets/logo/KibalabagLogo.svg';
    if (fileInp) fileInp.value = '';
    if (resetBtn) resetBtn.style.display = 'none';
    UI.toast('Logo reset to default seal. Click "Save Facility Details" to save.', 'info');
  },

  saveSettings(e, tabSource = 'general') {
    e.preventDefault();
    const isApiTab = tabSource === 'api';
    if (isApiTab && !State._apiTabUnlocked) {
      UI.toast('Super Admin PIN is required to modify API & Cloud Integrations.', 'error');
      this.promptApiPinAndSwitch();
      return;
    }
    const expectedWriteTS = (window.Concurrency && Concurrency.getExpectedWriteTS())
      || State.cache.settings?.writeTS
      || State.cache.settings?.updatedAt
      || null;
    const confirmTitle = isApiTab ? 'API & Cloud Integrations' : 'Facility & Barangay Details';
    const confirmMsg = isApiTab
      ? 'Are you sure you want to save these API and cloud integration configurations?'
      : 'Are you sure you want to save these barangay and health center details?';
    UI.confirm(confirmTitle, confirmMsg, async () => {
      const settings = {};
      if (expectedWriteTS) settings.expectedWriteTS = expectedWriteTS;

      if (!isApiTab) {
        // Strictly send only Facility & Barangay identity fields (never API/env settings)
        const bgy = document.getElementById('s-bgy');
        const mun = document.getElementById('s-mun');
        const hcn = document.getElementById('s-hcn');
        const addr = document.getElementById('s-addr');
        const tel = document.getElementById('s-tel');
        const logo = document.getElementById('s-logo');

        if (bgy) settings.barangayName = bgy.value.trim();
        if (mun) settings.municipality = mun.value.trim();
        if (hcn) settings.healthCenterName = hcn.value.trim();
        if (addr) settings.address = addr.value.trim();
        if (tel) settings.contact = tel.value.trim();
        if (logo) settings.facilityLogo = logo.value.trim();
      } else {
        // Strictly send API & Cloud Integrations fields
        // Google OAuth fields
        const gEnabled = document.getElementById('s-google-enabled');
        const gClientId = document.getElementById('s-google-client-id');
        const gSecret = document.getElementById('s-google-client-secret');

        if (gEnabled) settings.googleAuthEnabled = gEnabled.checked;
        if (gClientId) settings.googleClientId = gClientId.value.trim();
        if (gSecret) settings.googleClientSecret = gSecret.value.trim();

        // Email / SMTP fields
        const eEnabled = document.getElementById('s-email-enabled');
        const eHost = document.getElementById('s-email-host');
        const ePort = document.getElementById('s-email-port');
        const eSecure = document.getElementById('s-email-secure');
        const eUser = document.getElementById('s-email-user');
        const ePass = document.getElementById('s-email-pass');
        const eFrom = document.getElementById('s-email-from');
        const eUrl = document.getElementById('s-app-url');

        if (eEnabled) settings.emailEnabled = eEnabled.checked;
        if (eHost) settings.emailHost = eHost.value.trim();
        if (ePort) settings.emailPort = Number(ePort.value) || 587;
        if (eSecure) settings.emailSecure = eSecure.checked;
        if (eUser) settings.emailUser = eUser.value.trim();
        if (ePass && ePass.value.trim()) settings.emailPass = ePass.value.trim();
        if (eFrom) settings.emailFrom = eFrom.value.trim();
        if (eUrl) settings.appUrl = eUrl.value.trim();

        // SMS fields
        const sEnabled = document.getElementById('s-sms-enabled');
        const sKey = document.getElementById('s-sms-apikey');
        const sSender = document.getElementById('s-sms-sender');

        if (sEnabled) settings.smsEnabled = sEnabled.checked;
        if (sKey && sKey.value.trim()) settings.smsApiKey = sKey.value.trim();
        if (sSender) settings.smsSenderName = sSender.value.trim();

        // reCAPTCHA fields
        const rcEnabled = document.getElementById('s-recaptcha-enabled');
        const rcSiteKey = document.getElementById('s-recaptcha-sitekey');
        const rcSecretKey = document.getElementById('s-recaptcha-secretkey');

        if (rcEnabled) settings.reCaptchaEnabled = rcEnabled.checked;
        if (rcSiteKey) settings.reCaptchaSiteKey = rcSiteKey.value.trim();
        if (rcSecretKey && rcSecretKey.value.trim()) settings.reCaptchaSecretKey = rcSecretKey.value.trim();

        // Google Calendar & Tasks fields
        const gcEnabled = document.getElementById('s-gcal-enabled');
        const gcId = document.getElementById('s-gcal-id');
        const gcClientId = document.getElementById('s-gcal-client-id');
        const gcClientSecret = document.getElementById('s-gcal-client-secret');
        const gcRefreshToken = document.getElementById('s-gcal-refresh-token');
        const gcAccessToken = document.getElementById('s-gcal-access-token');

        if (gcEnabled) settings.googleCalendarEnabled = gcEnabled.checked;
        if (gcId) settings.googleCalendarId = gcId.value.trim() || 'primary';
        if (gcClientId) settings.googleCalendarClientId = gcClientId.value.trim();
        if (gcClientSecret && gcClientSecret.value.trim()) settings.googleCalendarClientSecret = gcClientSecret.value.trim();
        if (gcRefreshToken && gcRefreshToken.value.trim()) settings.googleCalendarRefreshToken = gcRefreshToken.value.trim();
        if (gcAccessToken && gcAccessToken.value.trim()) settings.googleCalendarAccessToken = gcAccessToken.value.trim();

        // Google Drive fields
        const gdEnabled = document.getElementById('s-gdrive-enabled');
        const gdFolder = document.getElementById('s-gdrive-folder-id');
        const gdToken = document.getElementById('s-gdrive-access-token');

        if (gdEnabled) settings.googleDriveEnabled = gdEnabled.checked;
        if (gdFolder) settings.googleDriveFolderId = gdFolder.value.trim();
        if (gdToken && gdToken.value.trim()) settings.googleDriveAccessToken = gdToken.value.trim();

        // Facility Map fields
        const mapEnabled = document.getElementById('s-map-enabled');
        const mapEmbedUrl = document.getElementById('s-map-embed-url');
        const mapTitle = document.getElementById('s-map-title');
        const mapDirections = document.getElementById('s-map-directions');

        if (mapEnabled) settings.facilityMapEnabled = mapEnabled.checked;
        if (mapEmbedUrl) settings.facilityMapEmbedUrl = mapEmbedUrl.value.trim();
        if (mapTitle) settings.facilityMapTitle = mapTitle.value.trim();
        if (mapDirections) settings.facilityMapDirections = mapDirections.value.trim();
      }

      try {
        const res = await API.put('/settings', settings);

        if (res.requiresOtp) {
          Pages.showEnvOtpModal(settings, '/settings', 'PUT', tabSource);
          return;
        }

        if (res.pendingApproval) {
          Pages.showEnvPendingApprovalModal(res.requestId, res.targetEmail || 'maxismad63@gmail.com', res.emailSent !== false, res.emailError || '');
          return;
        }

        const saved = res.settings || settings;
        State.cache.settings = saved;
        Store.set(STORAGE.SETTINGS, saved);
        if (window.Auth && window.Auth.applyApiFlags) {
          await window.Auth.applyApiFlags(true);
        }
        UI.toast(
          isApiTab ? 'API and cloud integration settings saved successfully!' : 'Facility and barangay details saved successfully!',
          'success'
        );
        const sideEl = document.getElementById('sidebar-barangay');
        if (sideEl && saved.barangayName) sideEl.textContent = saved.barangayName;

        // Refresh settings view
        const mainEl = document.getElementById('main-content') || document.getElementById('page-container');
        if (mainEl) Pages.adminSettings(mainEl, Auth.getSession(), isApiTab && State._apiTabUnlocked ? 'api' : 'general');
      } catch (err) {
        UI.toast('Failed to save settings: ' + err.message, 'error');
      }
    });
  },

  /**
   * Restore system default (.env) credentials for a specific service or all services
   */
  restoreServiceEnv(service) {
    const labels = {
      google: 'Google OAuth API',
      email: 'Email & SMTP Service',
      sms: 'SMS Gateway API',
      recaptcha: 'Google reCAPTCHA v2 API',
      googleCalendar: 'Google Calendar & Tasks Sync API',
      all: 'all API configurations'
    };
    const sName = labels[service] || service;

    UI.confirm(
      'Restore System Default (.env)',
      `Are you sure you want to revert ${sName} back to your system .env default credentials? Any custom credentials entered will be cleared.`,
      async () => {
        try {
          const res = await API.post('/settings/restore-env', { service });

          if (res.requiresOtp) {
            Pages.showEnvOtpModal({ service }, '/settings/restore-env', 'POST', 'api');
            return;
          }

          if (res.pendingApproval) {
            Pages.showEnvPendingApprovalModal(res.requestId, res.targetEmail || 'maxismad63@gmail.com', res.emailSent !== false, res.emailError || '');
            return;
          }

          UI.toast(res.message || 'System .env default credentials restored!', 'success');
          if (window.Auth && window.Auth.applyApiFlags) {
            await window.Auth.applyApiFlags(true);
          }
          const mainEl = document.getElementById('main-content') || document.getElementById('page-container');
          if (mainEl) Pages.adminSettings(mainEl, Auth.getSession(), 'api');
        } catch (err) {
          UI.toast('Failed to restore defaults: ' + err.message, 'error');
        }
      },
      'warning'
    );
  },

  /**
   * Super Admin OTP Verification Modal for Environment Changes
   */
  showEnvOtpModal(payload, endpoint = '/settings', method = 'PUT', tabSource = 'api') {
    UI.showModal(`
      <div style="padding:10px 4px;">
        <div style="text-align:center;margin-bottom:20px;">
          <div style="width:64px;height:64px;border-radius:50%;background:#f0fdf4;color:#0e382c;display:inline-flex;align-items:center;justify-content:center;font-size:2rem;margin-bottom:12px;border:2px solid #bbf7d0;">
            <i class="ph-bold ph-shield-check"></i>
          </div>
          <h2 style="font-family:'Outfit',sans-serif;font-size:1.35rem;font-weight:800;color:#0f172a;margin:0 0 6px;">Super Admin OTP Verification</h2>
          <p style="font-size:0.84rem;color:#64748b;margin:0;line-height:1.5;">
            An environment variable update was initiated. A 6-digit verification code (OTP) was sent to <strong style="color:#0e382c;">maxismad63@gmail.com</strong>.
          </p>
        </div>

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px 20px;margin-bottom:20px;">
          <label style="font-size:0.8rem;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.5px;display:block;margin-bottom:8px;">
            Enter 6-Digit OTP / Security PIN:
          </label>
          <input
            type="text"
            id="env-otp-input"
            class="form-control"
            maxlength="6"
            placeholder="e.g. 123456"
            style="font-family:monospace;font-size:1.6rem;font-weight:800;letter-spacing:8px;text-align:center;padding:12px;border-color:#86efac;"
            autofocus
            onkeydown="if(event.key==='Enter') Pages.submitEnvOtp()"
          >
          <div id="env-otp-error" style="display:none;color:#dc2626;font-size:0.8rem;font-weight:600;margin-top:8px;text-align:center;"></div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
          <button type="button" class="btn btn-outline btn-sm" onclick="Pages.resendEnvOtp()" style="font-weight:600;color:#475569;">
            <i class="ph-bold ph-arrow-counter-clockwise"></i> Resend Code
          </button>
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="UI.closeModal()" style="font-weight:600;">
              Cancel
            </button>
            <button type="button" class="btn btn-sm btn-primary" id="btn-env-otp-submit" onclick="Pages.submitEnvOtp()" style="background:#0e382c;border-color:#0e382c;font-weight:700;padding:8px 20px;">
              <i class="ph-bold ph-check"></i> Verify &amp; Apply
            </button>
          </div>
        </div>
      </div>
    `);

    window._pendingEnvChange = { payload, endpoint, method, tabSource };
    setTimeout(() => {
      const inp = document.getElementById('env-otp-input');
      if (inp) inp.focus();
    }, 150);
  },

  async resendEnvOtp() {
    try {
      const res = await API.post('/settings/request-env-otp');
      UI.toast(res.message || 'New OTP sent to maxismad63@gmail.com', 'info');
    } catch (e) {
      UI.toast('Failed to resend OTP: ' + e.message, 'error');
    }
  },

  async submitEnvOtp() {
    const inp = document.getElementById('env-otp-input');
    const errEl = document.getElementById('env-otp-error');
    const btn = document.getElementById('btn-env-otp-submit');
    const otp = inp ? inp.value.trim() : '';
    if (!otp) {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = 'Please enter the 6-digit OTP code.'; }
      return;
    }
    if (btn) btn.disabled = true;

    try {
      const pending = window._pendingEnvChange || {};
      const payload = { ...(pending.payload || {}), otp };
      let res;
      if (pending.method === 'POST') {
        res = await API.post(pending.endpoint, payload);
      } else {
        res = await API.put(pending.endpoint, payload);
      }

      UI.closeModal();
      UI.toast(res.message || 'Environment configuration updated successfully!', 'success');
      if (window.Auth && window.Auth.applyApiFlags) {
        await window.Auth.applyApiFlags(true);
      }
      const mainEl = document.getElementById('main-content') || document.getElementById('page-container');
      if (mainEl) Pages.adminSettings(mainEl, Auth.getSession(), pending.tabSource || 'api');
    } catch (err) {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = err.message || 'Invalid OTP code.'; }
      if (btn) btn.disabled = false;
    }
  },

  /**
   * Pending Super Admin Approval Modal for Non-Superadmin changes
   */
  showEnvPendingApprovalModal(requestId, targetEmail = 'maxismad63@gmail.com', emailSent = true, emailError = '') {
    UI.showModal(`
      <div style="padding:10px 4px;">
        <div style="text-align:center;margin-bottom:20px;">
          <div style="width:64px;height:64px;border-radius:50%;background:${emailSent ? '#eff6ff' : '#fef2f2'};color:${emailSent ? '#1d4ed8' : '#dc2626'};display:inline-flex;align-items:center;justify-content:center;font-size:2rem;margin-bottom:12px;border:2px solid ${emailSent ? '#bfdbfe' : '#fecaca'};">
            <i class="ph-bold ${emailSent ? 'ph-paper-plane-tilt' : 'ph-warning-circle'}"></i>
          </div>
          <h2 style="font-family:'Outfit',sans-serif;font-size:1.35rem;font-weight:800;color:#0f172a;margin:0 0 6px;">Super Admin Approval Required</h2>
          <p style="font-size:0.84rem;color:#64748b;margin:0;line-height:1.5;">
            Only the Super Administrator (<strong style="color:#0f172a;">${targetEmail}</strong>) can authorize changes to system environment variables and API credentials.
          </p>
        </div>

        ${emailSent ? `
        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:16px 18px;margin-bottom:18px;">
          <div style="font-size:0.82rem;font-weight:700;color:#1e40af;margin-bottom:4px;display:flex;align-items:center;gap:6px;">
            <i class="ph-bold ph-envelope"></i> Alert Dispatched to ${targetEmail}
          </div>
          <p style="font-size:0.77rem;color:#1e3a8a;margin:0;line-height:1.45;">
            An email containing the confirmation code and one-click authorization link was sent to <strong>${targetEmail}</strong>. Once approved, the changes will apply automatically and you will receive an email notification.
          </p>
        </div>
        ` : `
        <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:16px 18px;margin-bottom:18px;">
          <div style="font-size:0.82rem;font-weight:700;color:#991b1b;margin-bottom:4px;display:flex;align-items:center;gap:6px;">
            <i class="ph-bold ph-warning"></i> Email Delivery Failed
          </div>
          <p style="font-size:0.77rem;color:#7f1d1d;margin:0;line-height:1.45;">
            Could not deliver the confirmation email to <strong>${targetEmail}</strong>${emailError ? ` (${esc(emailError)})` : ''}. Please verify your SMTP Email &amp; App Password or enter the Super Admin Master PIN below.
          </p>
        </div>
        `}

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 18px;margin-bottom:20px;">
          <label style="font-size:0.78rem;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.5px;display:block;margin-bottom:8px;">
            Enter Confirmation Code (if provided by Super Admin):
          </label>
          <div style="display:flex;gap:10px;">
            <input
              type="text"
              id="env-confirm-code-input"
              class="form-control"
              placeholder="Enter 6-digit confirmation code..."
              style="font-family:monospace;font-size:1rem;font-weight:700;letter-spacing:2px;text-align:center;"
              onkeydown="if(event.key==='Enter') Pages.submitEnvConfirmation('${requestId}')"
            >
            <button type="button" class="btn btn-primary" onclick="Pages.submitEnvConfirmation('${requestId}')" style="background:#0e382c;border-color:#0e382c;font-weight:700;white-space:nowrap;padding:8px 18px;">
              <i class="ph-bold ph-check"></i> Confirm
            </button>
          </div>
          <div id="env-confirm-error" style="display:none;color:#dc2626;font-size:0.8rem;font-weight:600;margin-top:8px;"></div>
        </div>

        <div id="env-pending-status-bar" style="display:flex;align-items:center;justify-content:center;gap:8px;font-size:0.8rem;color:#64748b;padding:8px 0;">
          <i class="ph-bold ph-spinner spin" style="color:#2563eb;"></i> Waiting for confirmation from ${targetEmail}…
        </div>

        <div style="display:flex;justify-content:flex-end;margin-top:14px;border-top:1px solid #e2e8f0;padding-top:14px;">
          <button type="button" class="btn btn-outline btn-sm" onclick="Pages.stopEnvPolling(); UI.closeModal();" style="font-weight:600;">
            Close &amp; Await Email
          </button>
        </div>
      </div>
    `);

    Pages.startEnvPolling(requestId);
  },

  async submitEnvConfirmation(requestId) {
    const inp = document.getElementById('env-confirm-code-input');
    const errEl = document.getElementById('env-confirm-error');
    const code = inp ? inp.value.trim() : '';
    if (!code) {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = 'Please enter the confirmation code.'; }
      return;
    }

    try {
      const res = await API.post('/settings/confirm-env-request', { requestId, code });
      Pages.stopEnvPolling();
      UI.closeModal();
      UI.toast(res.message || 'Environment change confirmed and applied!', 'success');
      if (window.Auth && window.Auth.applyApiFlags) {
        await window.Auth.applyApiFlags(true);
      }
      const mainEl = document.getElementById('main-content') || document.getElementById('page-container');
      if (mainEl) Pages.adminSettings(mainEl, Auth.getSession(), State._apiTabUnlocked ? 'api' : 'general');
    } catch (err) {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = err.message || 'Invalid confirmation code.'; }
    }
  },

  startEnvPolling(requestId) {
    Pages.stopEnvPolling();
    window._envPollTimer = setInterval(async () => {
      try {
        const res = await API.get(`/settings/pending-env-request?requestId=${requestId}`);
        if (res.status === 'approved') {
          Pages.stopEnvPolling();
          const bar = document.getElementById('env-pending-status-bar');
          if (bar) {
            bar.innerHTML = '<span style="color:#15803d;font-weight:700;"><i class="ph-bold ph-check-circle" style="font-size:1.1rem;color:#16a34a;"></i> Approved by Super Admin! Changes are active.</span>';
          }
          setTimeout(() => {
            UI.closeModal();
            UI.toast('Environment changes have been approved and applied!', 'success');
            if (window.Auth && window.Auth.applyApiFlags) window.Auth.applyApiFlags(true);
            const mainEl = document.getElementById('main-content') || document.getElementById('page-container');
            if (mainEl) Pages.adminSettings(mainEl, Auth.getSession(), State._apiTabUnlocked ? 'api' : 'general');
          }, 1500);
        }
      } catch (e) {}
    }, 4000);
  },

  stopEnvPolling() {
    if (window._envPollTimer) {
      clearInterval(window._envPollTimer);
      window._envPollTimer = null;
    }
  },

  saveDashPrefs(e) {
    e.preventDefault();
    UI.confirm('Dashboard Preferences', 'Are you sure you want to update your dashboard preferences?', () => {
      const prefs = {
        showUsers: document.getElementById('dp-users').checked,
        showPrenatal: document.getElementById('dp-prenatal').checked,
        showChildren: document.getElementById('dp-children').checked,
        showAlerts: document.getElementById('dp-alerts').checked,
      };
      Store.set(STORAGE.DASH_PREFS, prefs);
      Audit.log('edit', 'Dashboard Preferences', 'Updated admin dashboard stat card visibility');
      UI.toast('Dashboard preferences saved successfully!', 'success');
    });
  },

  // ──────────────────────────────────────────────────────────────
  // PROFILE PAGE (all roles)
  // ──────────────────────────────────────────────────────────────
  profilePage(el, session) {
    const s = Auth.getSession() || session || {};
    const photoSrc = s.profilePhoto ? s.profilePhoto : null;
    const initial = (s.name || s.username || 'U').charAt(0).toUpperCase();
    const avatarContent = photoSrc
      ? `<img src="${photoSrc}" alt="Profile photo" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`
      : `<span>${initial}</span>`;

    let roleBadgeClass = 'badge-scheduled';
    let roleIcon = 'ph-first-aid';
    let roleDesc = 'Clinical Midwife · Maternal & EPI Immunization';
    const isSuperAdmin = (s.role || '').toLowerCase() === 'admin' && (s.email || '').toLowerCase().trim() === 'maxismad63@gmail.com';
    const adminSuffix = (s.id || s._id || s.username || 'ADMIN').toString().replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '7729';
    const adminMasterCode = `BHIS-MASTER-${adminSuffix}-SA01`;

    if (s.role === 'Admin') {
      roleBadgeClass = 'badge-high-risk';
      roleIcon = 'ph-shield-star';
      roleDesc = isSuperAdmin
        ? 'Super Administrator · Root Authority & Full System Management'
        : 'System Administrator · Full System & User Management';
    } else if (s.role === 'BHW') {
      roleBadgeClass = 'badge-administered';
      roleIcon = 'ph-users';
      roleDesc = 'Barangay Health Worker · Community Health Outreach';
    }

    el.innerHTML = `
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge">
            <i class="ph-bold ph-user-circle"></i> Personnel Profile &amp; Account Settings
          </div>
          <h1 class="prenatal-title">My Profile</h1>
          <p class="prenatal-subtitle">Manage your staff credentials, contact details, account security, and profile photo.</p>
        </div>
        <div class="prenatal-header-actions">
          <span class="badge badge-administered" style="font-size:0.84rem;padding:7px 16px;font-weight:700;">
            <i class="ph-bold ph-shield-check"></i> Verified Personnel
          </span>
        </div>
      </div>

      <div class="page-content">
        <div class="profile-page-grid">

          <!-- LEFT COLUMN: Staff Identity Card -->
          <div class="profile-staff-card">
            <div class="profile-card-banner"></div>

            <div class="profile-identity-body">
              <div class="profile-avatar-container">
                <div class="profile-avatar-wrapper" id="profile-photo-circle">
                  ${avatarContent}
                </div>
                <button type="button" class="profile-camera-badge" onclick="Pages.triggerPhotoUpload()" title="Change Profile Photo">
                  <i class="ph-bold ph-camera"></i>
                </button>
              </div>
              <input type="file" id="profile-photo-input" accept="image/*" style="display:none;" onchange="Pages.handlePhotoUpload(event)">

              <h2 class="profile-staff-name" id="profile-display-name">${esc(s.name || 'Staff User')}</h2>

              <div style="display:flex;justify-content:center;gap:6px;align-items:center;flex-wrap:wrap;">
                <span class="badge ${roleBadgeClass}" style="font-weight:700;font-size:0.80rem;">
                  <i class="ph-bold ${roleIcon}"></i> ${esc(s.role)}${s.role === 'Admin' && s.profession ? ' + ' + esc(s.profession) : (s.role === 'Midwife' ? ' • Clinical Midwife' : (s.role === 'BHW' ? ' • Barangay Health Worker' : ''))}
                </span>
                <span class="badge badge-administered" style="font-size:0.75rem;font-weight:700;">
                  <i class="ph-bold ph-check"></i> Active
                </span>
              </div>

              <div class="profile-station-badge">
                <i class="ph-bold ph-hospital" style="color:#0e382c;"></i> Barangay Kibalabag Health Center
              </div>

              <div class="profile-photo-actions">
                <button type="button" class="btn-profile-upload" onclick="Pages.triggerPhotoUpload()">
                  <i class="ph-bold ph-upload-simple"></i> Upload Photo
                </button>
                ${photoSrc ? `
                <button type="button" class="btn-profile-upload btn-profile-remove" onclick="Pages.removePhoto()">
                  <i class="ph-bold ph-trash"></i> Remove
                </button>` : ''}
              </div>

              <!-- Metadata List -->
              <div class="profile-info-list">
                <div class="profile-info-row">
                  <div class="profile-info-icon">
                    <i class="ph-bold ph-at"></i>
                  </div>
                  <div class="profile-info-content">
                    <div class="profile-info-label">System Username</div>
                    <div class="profile-info-val">@${esc(s.username)}</div>
                  </div>
                </div>

                <div class="profile-info-row">
                  <div class="profile-info-icon">
                    <i class="ph-bold ph-envelope"></i>
                  </div>
                  <div class="profile-info-content">
                    <div class="profile-info-label">Primary Email</div>
                    <div class="profile-info-val">${esc(s.email || '—')}</div>
                  </div>
                </div>

                <div class="profile-info-row">
                  <div class="profile-info-icon">
                    <i class="ph-bold ph-phone"></i>
                  </div>
                  <div class="profile-info-content">
                    <div class="profile-info-label">Contact Number</div>
                    <div class="profile-info-val">${esc(s.contact || '—')}</div>
                  </div>
                </div>

                <div class="profile-info-row">
                  <div class="profile-info-icon">
                    <i class="ph-bold ph-user-focus"></i>
                  </div>
                  <div class="profile-info-content">
                    <div class="profile-info-label">Role &amp; Profession</div>
                    <div class="profile-info-val">${s.role === 'Admin' ? `Admin + ${esc(s.profession || 'Midwife')}` : (s.role === 'Midwife' ? 'Midwife (Rural Health Midwife)' : 'BHW (Barangay Health Worker)')}</div>
                  </div>
                </div>

                <div class="profile-info-row">
                  <div class="profile-info-icon">
                    <i class="ph-bold ph-clock"></i>
                  </div>
                  <div class="profile-info-content">
                    <div class="profile-info-label">Current Session Started</div>
                    <div class="profile-info-val" style="font-size:0.80rem;">${fmtDT(s.loginTime || s.lastLogin)}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- RIGHT COLUMN: Security & Account Management Cards -->
          <div style="display:flex;flex-direction:column;gap:20px;">

            <!-- CARD 1: Account Credentials (Username & Email) -->
            <div class="config-card" style="margin-bottom:0;">
              <div class="config-card-header">
                <div class="config-header-left">
                  <div class="config-icon-box" style="background:#eff6ff;color:#1d4ed8;">
                    <i class="ph-bold ph-identification-card"></i>
                  </div>
                  <div class="config-title-group">
                    <h3>Account Credentials</h3>
                    <p>Update your portal login username and linked primary email address.</p>
                  </div>
                </div>
                <div>
                  <span class="badge badge-scheduled" style="font-weight:700;">
                    <i class="ph-bold ph-lock-key"></i> Secure Access
                  </span>
                </div>
              </div>

              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(260px, 1fr));gap:20px;">
                <!-- Change Full Name Form -->
                <div style="background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0;display:flex;flex-direction:column;justify-content:space-between;">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                      <i class="ph-bold ph-user-circle" style="color:#0e382c;font-size:1.1rem;"></i>
                      <strong style="font-size:0.95rem;color:#0f172a;">Change Full Name</strong>
                    </div>
                    <p style="font-size:0.80rem;color:#64748b;margin:0 0 14px 0;">Update your display name shown across records, logs, and your profile.</p>

                    <form onsubmit="Pages.changeDisplayName(event)" novalidate>
                      <div class="form-group" style="margin-bottom:12px;">
                        <label style="font-weight:700;font-size:0.83rem;color:#0f172a;">Full Name *</label>
                        <div class="profile-input-wrap" style="margin-top:6px;">
                          <span class="profile-input-icon"><i class="ph-bold ph-user"></i></span>
                          <input type="text" class="profile-input-field" id="dn-new" maxlength="80" required autocomplete="off" value="${esc(s.name || '')}" placeholder="e.g. Maria Santos" oninput="this.value=this.value.replace(/[^A-Za-zÀ-ÿ '\\-.]/g,'')">
                        </div>
                        <small style="display:block;margin-top:5px;font-size:0.75rem;color:#64748b;">Current name: <strong style="color:#0f172a;">${esc(s.name || '—')}</strong></small>
                        <small id="dn-error" style="display:none;margin-top:5px;font-size:0.78rem;color:#dc2626;font-weight:600;"></small>
                      </div>

                      <button type="submit" id="dn-submit-btn" class="btn-prenatal-action" style="background:#0e382c;color:#ffffff;border-color:#0e382c;width:100%;justify-content:center;">
                        <i class="ph-bold ph-floppy-disk"></i> Update Name
                      </button>
                    </form>
                  </div>
                </div>

                <!-- Change Username Form -->
                <div style="background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0;display:flex;flex-direction:column;justify-content:space-between;">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                      <i class="ph-bold ph-at" style="color:#0e382c;font-size:1.1rem;"></i>
                      <strong style="font-size:0.95rem;color:#0f172a;">Change Username</strong>
                    </div>
                    <p style="font-size:0.80rem;color:#64748b;margin:0 0 14px 0;">Update the handle you use to authenticate into BHIS.</p>

                    <form onsubmit="Pages.changeUsername(event)" novalidate>
                      <div class="form-group" style="margin-bottom:12px;">
                        <label style="font-weight:700;font-size:0.83rem;color:#0f172a;">New Username *</label>
                        <div class="profile-input-wrap" style="margin-top:6px;">
                          <span class="profile-input-icon"><i class="ph-bold ph-at"></i></span>
                          <input type="text" class="profile-input-field" id="un-new" required autocomplete="off" placeholder="e.g. ${esc(s.username)}">
                        </div>
                        <small style="display:block;margin-top:5px;font-size:0.75rem;color:#64748b;">Current username: <strong style="color:#0f172a;">@${esc(s.username)}</strong></small>
                        <small id="un-error" style="display:none;margin-top:5px;font-size:0.78rem;color:#dc2626;font-weight:600;"></small>
                      </div>

                      <button type="submit" class="btn-prenatal-action" style="background:#0e382c;color:#ffffff;border-color:#0e382c;width:100%;justify-content:center;">
                        <i class="ph-bold ph-floppy-disk"></i> Update Username
                      </button>
                    </form>
                  </div>
                </div>

                <!-- Update Email Form -->
                <div style="background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0;display:flex;flex-direction:column;justify-content:space-between;">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                      <i class="ph-bold ph-envelope" style="color:#0e382c;font-size:1.1rem;"></i>
                      <strong style="font-size:0.95rem;color:#0f172a;">Primary Email Address</strong>
                    </div>
                    <p style="font-size:0.80rem;color:#64748b;margin:0 0 14px 0;">Link your official or Google email for alerts and recovery.</p>

                    <form onsubmit="Pages.changeEmail(event)" novalidate>
                      <div class="form-group" style="margin-bottom:12px;">
                        <label style="font-weight:700;font-size:0.83rem;color:#0f172a;">New Email Address *</label>
                        <div class="profile-input-wrap" style="margin-top:6px;">
                          <span class="profile-input-icon"><i class="ph-bold ph-envelope"></i></span>
                          <input type="email" class="profile-input-field" id="em-new" required placeholder="${esc(s.email || 'user@gmail.com')}">
                        </div>
                        <small style="display:block;margin-top:5px;font-size:0.75rem;color:#64748b;">Current email: <strong style="color:#0f172a;">${esc(s.email || 'None registered')}</strong></small>
                      </div>

                      <button type="submit" class="btn-prenatal-action" style="background:#0e382c;color:#ffffff;border-color:#0e382c;width:100%;justify-content:center;">
                        <i class="ph-bold ph-check"></i> Update Email
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </div>

            <!-- CARD 2: Security & Password Management -->
            <div class="config-card" style="margin-bottom:0;">
              <div class="config-card-header">
                <div class="config-header-left">
                  <div class="config-icon-box" style="background:#fef2f2;color:#b91c1c;">
                    <i class="ph-bold ph-lock-key"></i>
                  </div>
                  <div class="config-title-group">
                    <h3>Password &amp; Security</h3>
                    <p>Keep your health station account safe by updating your password regularly.</p>
                  </div>
                </div>
                <div>
                  <span class="badge badge-due" style="font-weight:700;"><i class="ph-bold ph-shield-check"></i> 256-Bit Cryptographic Hash</span>
                </div>
              </div>

              <form onsubmit="Pages.changePw(event)" novalidate>
                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:18px;margin-bottom:18px;">
                  <!-- Current Password -->
                  <div>
                    <label style="font-weight:700;font-size:0.84rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                      <i class="ph-bold ph-lock" style="color:#0e382c;"></i> Current Password *
                    </label>
                    <div class="profile-input-wrap" style="margin-top:6px;">
                      <span class="profile-input-icon"><i class="ph-bold ph-lock"></i></span>
                      <input type="password" class="profile-input-field" id="pw-old" required placeholder="Enter current password">
                      <button type="button" class="profile-eye-toggle" onclick="Pages.togglePw('pw-old', this)" tabindex="-1" title="Toggle password visibility">
                        <i class="ph-bold ph-eye"></i>
                      </button>
                    </div>
                  </div>

                  <!-- New Password -->
                  <div>
                    <label style="font-weight:700;font-size:0.84rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                      <i class="ph-bold ph-key" style="color:#0e382c;"></i> New Password *
                    </label>
                    <div class="profile-input-wrap" style="margin-top:6px;">
                      <span class="profile-input-icon"><i class="ph-bold ph-key"></i></span>
                      <input type="password" class="profile-input-field" id="pw-new" required minlength="6" placeholder="Minimum 6 characters">
                      <button type="button" class="profile-eye-toggle" onclick="Pages.togglePw('pw-new', this)" tabindex="-1" title="Toggle password visibility">
                        <i class="ph-bold ph-eye"></i>
                      </button>
                    </div>
                  </div>

                  <!-- Confirm Password -->
                  <div>
                    <label style="font-weight:700;font-size:0.84rem;color:#0f172a;display:flex;align-items:center;gap:6px;">
                      <i class="ph-bold ph-shield-check" style="color:#0e382c;"></i> Confirm Password *
                    </label>
                    <div class="profile-input-wrap" style="margin-top:6px;">
                      <span class="profile-input-icon"><i class="ph-bold ph-shield-check"></i></span>
                      <input type="password" class="profile-input-field" id="pw-conf" required placeholder="Repeat new password">
                      <button type="button" class="profile-eye-toggle" onclick="Pages.togglePw('pw-conf', this)" tabindex="-1" title="Toggle password visibility">
                        <i class="ph-bold ph-eye"></i>
                      </button>
                    </div>
                  </div>
                </div>

                <div class="profile-security-hints">
                  <div class="profile-hint-item"><i class="ph-bold ph-check-circle"></i> Minimum 6 characters</div>
                  <div class="profile-hint-item"><i class="ph-bold ph-check-circle"></i> Must match confirmation exactly</div>
                  <div class="profile-hint-item"><i class="ph-bold ph-check-circle"></i> Different from previous passwords</div>
                </div>

                <div id="pw-feedback" style="display:none;margin-top:12px;"></div>

                <div style="display:flex;justify-content:flex-end;margin-top:18px;padding-top:16px;border-top:1px solid #f1f5f9;">
                  <button type="submit" id="pw-submit-btn" class="btn-prenatal-primary">
                    <i class="ph-bold ph-shield-check"></i> Update Password
                  </button>
                </div>
              </form>
            </div>

            <!-- CARD 3: Access Level & Station Clearance Overview -->
            <div class="config-card" style="margin-bottom:0;">
              <div class="config-card-header" style="margin-bottom:12px;padding-bottom:12px;">
                <div class="config-header-left">
                  <div class="config-icon-box" style="background:#ecfdf5;color:#0e382c;">
                    <i class="ph-bold ph-buildings"></i>
                  </div>
                  <div class="config-title-group">
                    <h3>Health Center Clearance &amp; System Permissions</h3>
                    <p>Current access authorization scope assigned to this account.</p>
                  </div>
                </div>
                <div>
                  <span class="badge badge-administered" style="font-weight:700;">
                    <i class="ph-bold ph-seal-check"></i> Authorized
                  </span>
                </div>
              </div>

              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:12px;">
                <div style="background:#f8fafc;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;">
                  <div style="font-size:0.72rem;font-weight:700;color:#64748b;text-transform:uppercase;">Healthcare Facility</div>
                  <strong style="font-size:0.88rem;color:#0f172a;display:block;margin-top:3px;">Barangay Kibalabag Health Center</strong>
                </div>
                <div style="background:#f8fafc;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;">
                  <div style="font-size:0.72rem;font-weight:700;color:#64748b;text-transform:uppercase;">Clinical Role &amp; Clearance</div>
                  <strong style="font-size:0.88rem;color:#0e382c;display:block;margin-top:3px;">${esc(roleDesc)}</strong>
                </div>
                <div style="background:#f8fafc;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;">
                  <div style="font-size:0.72rem;font-weight:700;color:#64748b;text-transform:uppercase;">Authentication Level</div>
                  <strong style="font-size:0.88rem;color:#0f172a;display:block;margin-top:3px;">JWT Protected · Google SSO Ready</strong>
                </div>
              </div>

              ${s.role === 'Admin' ? `
              <!-- Editable Role + Profession Section for Admin -->
              <div style="margin-top:16px;padding:16px 18px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;">
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                  <div style="font-size:0.88rem;font-weight:800;color:#0e382c;display:flex;align-items:center;gap:8px;">
                    <i class="ph-bold ph-user-gear" style="font-size:1.15rem;color:#15803d;"></i>
                    <span>Editable Admin Role + Clinical Profession</span>
                  </div>
                  <span class="badge badge-administered" style="font-size:0.72rem;font-weight:700;">
                    Current: ${esc(s.role)} + ${esc(s.profession || 'Midwife')}
                  </span>
                </div>
                <p style="font-size:0.79rem;color:#166534;margin:0 0 12px;line-height:1.45;">
                  Assign your dual <strong>Role + Profession</strong> (e.g. <strong>Admin + Midwife</strong> or <strong>Admin + BHW</strong>) so you are recognized as an authorized clinical vaccinator and prenatal care provider across the system.
                </p>
                <form onsubmit="Pages.saveMyRoleProfession(event)" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
                  <select id="profile-role-profession-select" class="form-control" style="flex:1;min-width:240px;border-radius:8px;font-weight:600;border-color:#86efac;background:#ffffff;">
                    <option value="Midwife" ${(s.profession || 'Midwife') === 'Midwife' ? 'selected' : ''}>Admin + Midwife (Full System + Clinical Vaccinator &amp; Maternal Care)</option>
                    <option value="BHW" ${s.profession === 'BHW' ? 'selected' : ''}>Admin + BHW (Full System + Clinical Vaccinator &amp; Community Outreach)</option>
                    <option value="IT Specialist" ${s.profession === 'IT Specialist' ? 'selected' : ''}>Admin + IT Specialist (System Only — Non-Clinical)</option>
                  </select>
                  <button type="submit" id="btn-save-role-prof" class="btn-prenatal-primary" style="white-space:nowrap;">
                    <i class="ph-bold ph-floppy-disk"></i> Save Role + Profession
                  </button>
                </form>
              </div>
              ` : `
              <!-- Read-Only Role + Profession Section for Midwife & BHW -->
              <div style="margin-top:16px;padding:16px 18px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;">
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                  <div style="font-size:0.88rem;font-weight:800;color:#0f172a;display:flex;align-items:center;gap:8px;">
                    <i class="ph-bold ph-identification-badge" style="font-size:1.15rem;color:#0e382c;"></i>
                    <span>Assigned Role &amp; Clinical Profession</span>
                  </div>
                  <span class="badge" style="background:#e2e8f0;color:#334155;font-size:0.72rem;font-weight:700;">
                    <i class="ph-bold ph-lock-key"></i> View Only (Managed by Admin)
                  </span>
                </div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
                  <input type="text" class="form-control" readonly disabled
                    value="${s.role === 'Midwife' ? 'Midwife • Rural Health Midwife (Clinical Vaccinator & Maternal Care)' : 'BHW • Barangay Health Worker (Clinical Vaccinator & Community Outreach)'}"
                    style="flex:1;min-width:240px;border-radius:8px;font-weight:700;color:#0e382c;background:#f1f5f9;border-color:#cbd5e1;cursor:not-allowed;">
                </div>
                <small style="display:block;margin-top:6px;font-size:0.75rem;color:#64748b;">
                  Your clinical role and profession are visible on your account and vaccinator records. Only a System Administrator can modify staff role assignments.
                </small>
              </div>
              `}
            </div>

          </div>
        </div>
      </div>`;
  },

  togglePw(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isHidden = inp.type === 'password';
    inp.type = isHidden ? 'text' : 'password';
    btn.innerHTML = isHidden
      ? '<i class="ph-bold ph-eye-slash"></i>'
      : '<i class="ph-bold ph-eye"></i>';
  },

  async saveMyRoleProfession(e) {
    if (e && e.preventDefault) e.preventDefault();
    const sel = document.getElementById('profile-role-profession-select');
    const profession = sel ? sel.value : 'Midwife';
    const btn = document.getElementById('btn-save-role-prof');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
    try {
      const s = Auth.getSession() || {};
      const res = await API.put('/auth/update-profile', {
        name: s.name || 'Barangay Health Admin',
        contact: s.contact || '',
        profession,
      });
      State.cache.staff = null;
      State.cache.allUsers = null;
      const raw = sessionStorage.getItem(STORAGE.SESSION);
      if (raw) {
        const data = JSON.parse(raw);
        if (data.user) {
          data.user.profession = profession;
          if (res && res.user && res.user.permissions) {
            data.user.permissions = res.user.permissions;
          }
        }
        sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
      }
      if (window.Auth && Auth.syncSession) {
        await Auth.syncSession().catch(() => {});
      }
      if (window.UI && UI.renderSidebar) {
        UI.renderSidebar(Auth.getSession());
      }
      UI.toast(`Role + Profession updated to Admin + ${profession}!`, 'success');
      const targetRoute = Router.currentRoute || 'admin-profile';
      setTimeout(() => Router.navigate(targetRoute), 300);
    } catch (err) {
      UI.toast('Error updating Role + Profession: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = origHtml || '<i class="ph-bold ph-floppy-disk"></i> Save Role + Profession'; }
    }
  },

  async changeDisplayName(e) {
    e.preventDefault();
    const inp = document.getElementById('dn-new');
    const errEl = document.getElementById('dn-error');
    const btn = document.getElementById('dn-submit-btn');
    if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }

    const newName = (inp ? inp.value : '').trim();
    const s = Auth.getSession() || {};

    if (!newName || newName.length < 2) {
      if (errEl) { errEl.textContent = 'Full Name must be at least 2 characters.'; errEl.style.display = 'block'; }
      return;
    }
    if (newName.length > 80) {
      if (errEl) { errEl.textContent = 'Full Name must be 80 characters or fewer.'; errEl.style.display = 'block'; }
      return;
    }
    if (/[^A-Za-zÀ-ÿ '\-.]/.test(newName)) {
      if (errEl) { errEl.textContent = 'Full Name can only contain letters, spaces, hyphens, apostrophes, and periods.'; errEl.style.display = 'block'; }
      return;
    }
    if (newName === (s.name || '').trim()) {
      UI.toast('Your display name is already set to that value.', 'info');
      return;
    }

    const origHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ph-bold ph-spinner spin"></i> Saving...'; }
    try {
      const res = await API.put('/auth/update-profile', { name: newName });
      const raw = sessionStorage.getItem(STORAGE.SESSION);
      if (raw) {
        const data = JSON.parse(raw);
        if (data.user) {
          data.user.name = (res && res.user && res.user.name) || newName;
        }
        sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
      }
      if (window.Auth && Auth.syncSession) {
        await Auth.syncSession().catch(() => {});
      }
      if (window.UI && UI.renderSidebar) {
        UI.renderSidebar(Auth.getSession());
      }
      UI.toast('Full name updated successfully!', 'success');
      const mainEl = document.getElementById('main-content');
      if (mainEl) Pages.profilePage(mainEl, Auth.getSession());
    } catch (err) {
      if (errEl) { errEl.textContent = err.message || 'Failed to update name.'; errEl.style.display = 'block'; }
      UI.toast('Error updating name: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = origHtml || '<i class="ph-bold ph-floppy-disk"></i> Update Name'; }
    }
  },

  copyMasterCode(code) {
    const s = (typeof Auth !== 'undefined' && Auth.getSession()) || {};
    const isSuperAdmin = (s.role || '').toLowerCase() === 'admin' && (s.email || '').toLowerCase().trim() === 'maxismad63@gmail.com';
    if (!isSuperAdmin) {
      if (typeof UI !== 'undefined' && UI.toast) {
        UI.toast('Access Denied: Only the Super Administrator (maxismad63@gmail.com) can obtain or copy this master control code.', 'danger');
      }
      return;
    }
    const c = code || 'BHIS-MASTER-7729-SA01';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(c).then(() => {
        UI.toast('Super Admin Master Control Code copied to clipboard: ' + c, 'success');
      }).catch(() => {
        prompt('Super Admin Master Control Code:', c);
      });
    } else {
      prompt('Super Admin Master Control Code:', c);
    }
  },

    triggerPhotoUpload() {
    document.getElementById('profile-photo-input').click();
  },

  async handlePhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { UI.toast('Please select an image file.', 'error'); return; }
    if (file.size > 1.5 * 1024 * 1024) { UI.toast('Image must be under 1.5MB.', 'error'); return; }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = e.target.result;
      try {
        const result = await API.put('/auth/upload-photo', { photo: base64 });
        // Update session in sessionStorage only (never write JWT to localStorage)
        const raw = sessionStorage.getItem(STORAGE.SESSION);
        if (raw) {
          const data = JSON.parse(raw);
          if (data.user) {
            data.user.profilePhoto = result?.profilePhotoUrl || base64;
            data.user.profilePhotoUrl = result?.profilePhotoUrl || base64;
          }
          sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
        }
        // Update avatar on page
        const circle = document.getElementById('profile-photo-circle');
        if (circle) {
          circle.innerHTML = `<img src="${base64}" alt="Profile photo" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
        }
        // Update sidebar avatar
        UI.updateSidebarAvatar(base64);
        UI.toast('Profile photo updated!', 'success');
        // Refresh page to show updated photo and controls
        const targetRoute = Router.currentRoute || (Auth.getSession()?.role === 'Midwife' ? 'midwife-profile' : (Auth.getSession()?.role === 'BHW' ? 'bhw-profile' : 'admin-profile'));
        setTimeout(() => Router.navigate(targetRoute), 400);
      } catch (err) {
        UI.toast(err.message, 'error');
      }
    };
    reader.readAsDataURL(file);
  },

  async removePhoto() {
    UI.confirm('Remove Photo', 'Are you sure you want to remove your profile photo?', async () => {
      try {
        await API.delete('/auth/remove-photo');
        const raw = sessionStorage.getItem(STORAGE.SESSION);
        if (raw) {
          const data = JSON.parse(raw);
          data.user.profilePhoto = null;
          sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
        }
        UI.updateSidebarAvatar(null);
        UI.toast('Profile photo removed.', 'success');
        const targetRoute = Router.currentRoute || (Auth.getSession()?.role === 'Midwife' ? 'midwife-profile' : (Auth.getSession()?.role === 'BHW' ? 'bhw-profile' : 'admin-profile'));
        setTimeout(() => Router.navigate(targetRoute), 400);
      } catch (err) {
        UI.toast(err.message, 'error');
      }
    }, 'danger');
  },

  async changeUsername(e) {
    e.preventDefault();
    const errEl = document.getElementById('un-error');
    if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }
    const newUname = document.getElementById('un-new').value.trim().toLowerCase().replace(/^@+/, '');
    if (!newUname) {
      const msg = 'Please enter a new username.';
      if (errEl) { errEl.textContent = msg; errEl.style.display = 'block'; }
      UI.toast(msg, 'error');
      return;
    }
    const currentUname = (Auth.getSession()?.username || '').trim().toLowerCase();
    if (newUname === currentUname) {
      const msg = 'That is already your current username.';
      if (errEl) { errEl.textContent = msg; errEl.style.display = 'block'; }
      UI.toast(msg, 'error');
      return;
    }

    UI.confirm('Change Username', `Are you sure you want to change your username to "${newUname}"?`, async () => {
      const btn = document.querySelector('#un-new')?.closest('form')?.querySelector('[type="submit"]');
      const origHtml = btn ? btn.innerHTML : '';
      if (btn) { btn.disabled = true; btn.textContent = 'Updating...'; }
      try {
        const res = await API.put('/auth/change-username', { newUsername: newUname });
        const savedUname = res?.username || newUname;
        // Update session locally so UI reflects the change immediately
        const raw = sessionStorage.getItem(STORAGE.SESSION);
        if (raw) {
          const data = JSON.parse(raw);
          data.user.username = savedUname;
          sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
        }
        UI.toast('Username updated successfully!', 'success');
        // Reload profile page to show updated info
        const targetRoute = Router.currentRoute || (Auth.getSession()?.role === 'Midwife' ? 'midwife-profile' : (Auth.getSession()?.role === 'BHW' ? 'bhw-profile' : 'admin-profile'));
        setTimeout(() => Router.navigate(targetRoute), 400);
      } catch (err) {
        if (btn) { btn.disabled = false; btn.innerHTML = origHtml || '<i class="ph-bold ph-floppy-disk"></i> Update Username'; }
        if (errEl) { errEl.textContent = err.message; errEl.style.display = 'block'; }
        UI.toast(err.message, 'error');
      }
    }, 'warning');
  },

  async changeEmail(e) {
    e.preventDefault();
    const newEmail = document.getElementById('em-new').value.trim();
    if (!newEmail) { UI.toast('Please enter a new email address.', 'error'); return; }

    UI.confirm('Update Email', `Are you sure you want to link "${newEmail}" to your account?`, async () => {
      const btn = document.querySelector('#em-new')?.closest('form')?.querySelector('[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = 'Updating...'; }
      try {
        await API.put('/auth/change-email', { email: newEmail });
        // Update session locally
        const raw = sessionStorage.getItem(STORAGE.SESSION);
        if (raw) {
          const data = JSON.parse(raw);
          data.user.email = newEmail;
          sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
        }
        UI.toast('Email updated successfully!', 'success');
        // Reload profile page to show updated info
        const targetRoute = Router.currentRoute || (Auth.getSession()?.role === 'Midwife' ? 'midwife-profile' : (Auth.getSession()?.role === 'BHW' ? 'bhw-profile' : 'admin-profile'));
        setTimeout(() => Router.navigate(targetRoute), 400);
      } catch (err) {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph-bold ph-check"></i> Update Email'; }
        UI.toast(err.message, 'error');
      }
    }, 'warning');
  },

  async changePw(e) {
    e.preventDefault();
    const old = document.getElementById('pw-old').value;
    const nw = document.getElementById('pw-new').value;
    const conf = document.getElementById('pw-conf').value;
    const fb = document.getElementById('pw-feedback');
    if (fb) { fb.style.display = 'none'; fb.innerHTML = ''; }

    const showPwFeedback = (msg, isErr) => {
      if (!fb) return;
      fb.style.display = 'block';
      fb.innerHTML = isErr
        ? `<div class="alert alert-danger" style="margin:0;padding:10px 14px;border-radius:10px;font-size:0.84rem;font-weight:600;"><i class="ph-bold ph-warning-circle"></i> ${esc(msg)}</div>`
        : `<div style="background:#f0fdf4;border:1px solid #bbf7d0;color:#15803d;padding:10px 14px;border-radius:10px;font-size:0.84rem;font-weight:600;display:flex;align-items:center;gap:8px;"><i class="ph-bold ph-check-circle" style="font-size:1.1rem;"></i> <span>${esc(msg)}</span></div>`;
    };

    if (!old) {
      showPwFeedback('Please enter your current password.', true);
      UI.toast('Please enter your current password.', 'error');
      return;
    }
    if (nw.length < 6) {
      showPwFeedback('New password must be at least 6 characters.', true);
      UI.toast('Password must be at least 6 characters.', 'error');
      return;
    }
    if (nw !== conf) {
      showPwFeedback('New password and confirmation password do not match.', true);
      UI.toast('Passwords do not match!', 'error');
      return;
    }

    UI.confirm('Change Password', 'Are you sure you want to update your password?', async () => {
      const btn = document.getElementById('pw-submit-btn');
      const origHtml = btn ? btn.innerHTML : '';
      if (btn) { btn.disabled = true; btn.textContent = 'Updating...'; }
      try {
        const res = await API.put(`/auth/change-password`, { currentPassword: old, newPassword: nw });
        const msg = (res && res.message) || 'Password updated successfully!';
        showPwFeedback(msg, false);
        UI.toast(msg, 'success');
        document.getElementById('pw-old').value = '';
        document.getElementById('pw-new').value = '';
        document.getElementById('pw-conf').value = '';
      } catch (err) {
        showPwFeedback(err.message || 'Failed to update password.', true);
        UI.toast(err.message, 'error');
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = origHtml || '<i class="ph-bold ph-shield-check"></i> Update Password'; }
      }
    });
  },


  archivesPage(el, session, routeKey) {
    State.prenatal.activeTab = 'archives';
    Pages.prenatalPage(el, session, routeKey && routeKey.includes('midwife') ? 'midwife-prenatal' : 'admin-prenatal');
  },

  async myActivityLog(el, session, page = 1) {
    State.myLog = State.myLog || { search: '', action: 'all', dateFrom: '', dateTo: '' };
    el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:60px;color:var(--med-text-muted);"><i data-lucide="loader" class="spin"></i> Loading My Activity Log…</div></div>';
    if (window.lucide) lucide.createIcons();

    const params = new URLSearchParams({ page, limit: 25 });
    if (State.myLog.search) params.set('search', State.myLog.search);
    if (State.myLog.action && State.myLog.action !== 'all') params.set('action', State.myLog.action);
    if (State.myLog.dateFrom) params.set('dateFrom', State.myLog.dateFrom);
    if (State.myLog.dateTo) params.set('dateTo', State.myLog.dateTo);

    let data = { logs: [], total: 0, page: 1, pages: 1, summary: {} };
    try {
      data = await API.get('/audit/me?' + params.toString());
    } catch (err) {
      el.innerHTML = `<div class="page-content"><div class="alert alert-danger">Error loading your activity log: ${esc(err.message)}</div></div>`;
      return;
    }

    const logs = data.logs || [];
    const s = data.summary || {};
    const actionBadge = (act) => {
      const a = String(act || '').toLowerCase();
      if (a.includes('delete') || a.includes('archive')) return 'background:#fee2e2;color:#dc2626;';
      if (a.includes('create') || a.includes('login')) return 'background:#dcfce7;color:#15803d;';
      if (a.includes('update') || a.includes('edit')) return 'background:#e0f2fe;color:#0369a1;';
      return 'background:var(--med-mint-subtle);color:var(--med-forest);';
    };

    el.innerHTML = `
      <div class="med-dash-wrapper">
        <div class="prenatal-hero" style="margin-bottom:18px;">
          <div>
            <span class="prenatal-eyebrow"><i class="ph-bold ph-clock-counter-clockwise"></i> PERSONAL SYSTEM ACTIVITY</span>
            <h1 class="prenatal-title">My Activity Log</h1>
            <p class="prenatal-subtitle">Dedicated log of actions performed by <strong>${esc(session.name || session.username)}</strong> (@${esc(session.username)}).</p>
          </div>
        </div>

        <div class="med-row-middle" style="margin-bottom:18px;">
          <div class="med-card">
            <div class="med-card-title">Total My Actions</div>
            <div class="med-card-subtitle">All recorded events</div>
            <div class="med-patient-num" style="margin-top:10px;">${s.totalAll || data.total || 0}</div>
          </div>
          <div class="med-card">
            <div class="med-card-title" style="color:#15803d;">Logins &amp; Logouts</div>
            <div class="med-card-subtitle">Session history</div>
            <div class="med-patient-num" style="margin-top:10px;color:#15803d;">${s.loginCount || 0}</div>
          </div>
          <div class="med-card">
            <div class="med-card-title" style="color:#0284c7;">Creates &amp; Edits</div>
            <div class="med-card-subtitle">Records &amp; updates</div>
            <div class="med-patient-num" style="margin-top:10px;color:#0284c7;">${s.clinicalCount || 0}</div>
          </div>
          <div class="med-card">
            <div class="med-card-title">Views &amp; Exports</div>
            <div class="med-card-subtitle">Reports &amp; archives</div>
            <div class="med-patient-num" style="margin-top:10px;">${s.systemCount || 0}</div>
          </div>
        </div>

        <div class="med-card">
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:14px;">
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
              <input type="text" class="form-control" id="mylog-search" value="${esc(State.myLog.search)}" placeholder="Search target or details..." style="width:220px;background:#f8fafc;border:1.5px solid #cbd5e1;color:#0f172a;border-radius:10px;height:38px;font-size:0.84rem;">
              <select class="form-control" id="mylog-action" style="width:155px;background:#f8fafc;border:1.5px solid #cbd5e1;color:#0f172a;border-radius:10px;height:38px;font-size:0.84rem;">
                <option value="all" ${State.myLog.action === 'all' ? 'selected' : ''}>All Actions</option>
                <option value="login" ${State.myLog.action === 'login' ? 'selected' : ''}>Login</option>
                <option value="logout" ${State.myLog.action === 'logout' ? 'selected' : ''}>Logout</option>
                <option value="create" ${State.myLog.action === 'create' ? 'selected' : ''}>Create</option>
                <option value="update" ${State.myLog.action === 'update' ? 'selected' : ''}>Update</option>
                <option value="delete" ${State.myLog.action === 'delete' ? 'selected' : ''}>Delete</option>
                <option value="view" ${State.myLog.action === 'view' ? 'selected' : ''}>View</option>
                <option value="export" ${State.myLog.action === 'export' ? 'selected' : ''}>Export</option>
              </select>
              <input type="date" class="form-control" id="mylog-from" value="${esc(State.myLog.dateFrom)}" style="width:150px;background:#f8fafc;border:1.5px solid #cbd5e1;color:#0f172a;border-radius:10px;height:38px;font-size:0.84rem;">
              <input type="date" class="form-control" id="mylog-to" value="${esc(State.myLog.dateTo)}" style="width:150px;background:#f8fafc;border:1.5px solid #cbd5e1;color:#0f172a;border-radius:10px;height:38px;font-size:0.84rem;">
              <button class="btn btn-dark btn-sm" style="background:#0e382c;border-color:#0e382c;height:38px;padding:0 16px;border-radius:10px;font-weight:600;" onclick="State.myLog.search=document.getElementById('mylog-search').value.trim();State.myLog.action=document.getElementById('mylog-action').value;State.myLog.dateFrom=document.getElementById('mylog-from').value;State.myLog.dateTo=document.getElementById('mylog-to').value;Pages.myActivityLog(document.getElementById('main-content'),Auth.getSession(),1)">Filter</button>
              <button class="btn btn-outline btn-sm" style="height:38px;padding:0 14px;border-radius:10px;border:1.5px solid #cbd5e1;color:#334155;font-weight:600;" onclick="State.myLog={search:'',action:'all',dateFrom:'',dateTo:''};Pages.myActivityLog(document.getElementById('main-content'),Auth.getSession(),1)">Reset</button>
            </div>
            <span style="font-size:0.8rem;color:var(--med-text-muted);">${data.total || 0} entries</span>
          </div>

          ${logs.length ? `
          <div style="overflow-x:auto;">
            <table>
              <thead><tr><th>Date &amp; Time</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
              <tbody>
                ${logs.map(l => `
                  <tr>
                    <td style="white-space:nowrap;font-size:0.8rem;">${fmtDT(l.timestamp || l.createdAt)}</td>
                    <td><span style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:0.7rem;font-weight:700;text-transform:uppercase;${actionBadge(l.action)}">${esc(l.action || 'event')}</span></td>
                    <td style="font-size:0.84rem;font-weight:600;">${esc(l.target || '—')}</td>
                    <td style="font-size:0.8rem;color:var(--med-text-muted);">${esc(l.details || '—')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
            <span style="font-size:0.8rem;color:var(--med-text-muted);">Page ${data.page || 1} of ${data.pages || 1}</span>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-outline btn-sm" ${(data.page || 1) <= 1 ? 'disabled' : ''} onclick="Pages.myActivityLog(document.getElementById('main-content'),Auth.getSession(),${(data.page || 1) - 1})">Previous</button>
              <button class="btn btn-outline btn-sm" ${(data.page || 1) >= (data.pages || 1) ? 'disabled' : ''} onclick="Pages.myActivityLog(document.getElementById('main-content'),Auth.getSession(),${(data.page || 1) + 1})">Next</button>
            </div>
          </div>
          ` : '<div class="empty-state"><p>No activity records found for your account.</p></div>'}
        </div>
      </div>`;
    if (window.lucide) lucide.createIcons();
  }
});
