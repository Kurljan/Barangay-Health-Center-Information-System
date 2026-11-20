'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   users.js — Health Staff & System User Management
   Clinical Donezo UI / Modernized Healthcare Staff Operations
   ================================================================ */

window.Pages = window.Pages || {};

Object.assign(window.Pages, {
  adminUsers(el, session) {
    this._usersPage(el, session, 1);
  },

  setUserFilter(role) {
    State.users.filter = role;
    State.users.page = 1;
    const el = document.getElementById('main-content');
    const session = Auth.getSession();
    this._usersPage(el, session, 1);
  },

  setUserStatusFilter(status) {
    State.users.statusFilter = status;
    State.users.page = 1;
    const el = document.getElementById('main-content');
    const session = Auth.getSession();
    this._usersPage(el, session, 1);
  },

  resetUserFilters() {
    State.users.search = '';
    State.users.filter = 'all';
    State.users.statusFilter = 'all';
    State.users.page = 1;
    const el = document.getElementById('main-content');
    const session = Auth.getSession();
    this._usersPage(el, session, 1);
  },

  async _loadAllUsersSummary() {
    try {
      const res = await API.get('/users?limit=300&status=all');
      State.cache.allUsers = (res.users || []).map(u => ({ ...u, id: String(u._id) }));
      return State.cache.allUsers;
    } catch (e) {
      console.warn('Could not load staff summary counts:', e);
      return State.cache.allUsers || [];
    }
  },

  async _usersPage(el, session, page) {
    State.users.page = page || 1;
    const params = new URLSearchParams({ page: State.users.page, limit: 12 });
    if (State.users.search && State.users.search.trim()) {
      params.set('search', State.users.search.trim());
    }
    if (State.users.filter && State.users.filter !== 'all') {
      params.set('role', State.users.filter);
    }
    if (State.users.statusFilter && State.users.statusFilter !== 'all') {
      params.set('status', State.users.statusFilter);
    }

    const tbody = el.querySelector('#users-tbody');
    const footer = el.querySelector('#users-footer');
    const isRefresh = !!(tbody && footer);

    if (!isRefresh) {
      el.innerHTML = `
        <div class="prenatal-header-wrap">
          <div class="prenatal-header-left">
            <div class="prenatal-hero-badge"><i class="ph-bold ph-shield-check"></i> System Personnel &amp; Healthcare Workforce</div>
            <h1 class="prenatal-title">Health Staff Management</h1>
            <p class="prenatal-subtitle">Manage healthcare personnel, assign clinical roles, oversee active accounts, and configure system credentials.</p>
          </div>
          <div class="prenatal-header-actions">
            <button class="btn-prenatal-primary" onclick="Pages.showCreateUserModal()" title="Add New Health Staff Member">
              <i class="ph-bold ph-user-plus"></i> Add Health Staff
            </button>
          </div>
        </div>
        <div class="page-content">
          <div style="text-align:center;padding:60px 20px;color:var(--text-secondary);">
            <div class="spinner-border text-success" role="status" style="width:2.5rem;height:2.5rem;"></div>
            <div style="margin-top:14px;font-weight:600;font-size:0.95rem;color:#475569;">Loading Healthcare Staff Personnel...</div>
          </div>
        </div>`;
      if (window.lucide) lucide.createIcons();
    }

    State.users._seq = (State.users._seq || 0) + 1;
    const currentSeq = State.users._seq;

    // Load full summary counts in parallel if needed
    let allStaffPromise;
    if (!State.cache.allUsers) {
      allStaffPromise = this._loadAllUsersSummary();
    } else {
      allStaffPromise = Promise.resolve(State.cache.allUsers);
    }

    let items = [], total = 0, pg = page, totalPages = 1;
    let allStaff = [];
    try {
      const [data, allData] = await Promise.all([
        API.get('/users?' + params),
        allStaffPromise
      ]);
      if (currentSeq !== State.users._seq) return;
      items = (data.users || []).map(u => ({ ...u, id: String(u._id) }));
      total = data.total || 0;
      pg = data.page || page;
      totalPages = data.pages || 1;
      State.cache.users = items; // Store page items for modal lookups
      allStaff = allData || [];
    } catch (err) {
      if (currentSeq !== State.users._seq) return;
      el.innerHTML = `
        <div class="prenatal-header-wrap">
          <div class="prenatal-header-left">
            <div class="prenatal-hero-badge"><i class="ph-bold ph-shield-check"></i> System Personnel</div>
            <h1 class="prenatal-title">Health Staff Management</h1>
          </div>
        </div>
        <div class="page-content">
          <div class="alert alert-danger" style="border-radius:12px;padding:16px 20px;">
            ⚠️ Failed to load health staff records: ${esc(err.message)}
          </div>
        </div>`;
      return;
    }

    // KPI Metrics calculation
    const totalStaff = allStaff.length || total;
    const activeStaff = allStaff.filter(u => u.status === 'Active').length;
    const adminCount = allStaff.filter(u => u.role === 'Admin').length;
    const midwifeCount = allStaff.filter(u => u.role === 'Midwife').length;
    const bhwCount = allStaff.filter(u => u.role === 'BHW').length;

    function getInitials(name) {
      if (!name) return '??';
      const parts = name.trim().split(/\s+/);
      if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    const rowsHtml = items.length ? items.map(u => {
      const isSelf = u.id === session.id || String(u._id) === String(session.id || session._id);
      const isSuperAdmin = window.Permissions ? Permissions.isSuperAdmin(session) : ((session.email || '').toLowerCase().trim() === 'maxismad63@gmail.com');
      const canEditStaffRow = session.role === 'Admin' && (isSuperAdmin || isSelf || u.role === 'Midwife' || u.role === 'BHW');

      let roleTheme = {
        bg: '#eff6ff',
        border: '#bfdbfe',
        text: '#1d4ed8',
        icon: 'ph-shield-check'
      };
      if (u.role === 'Midwife') {
        roleTheme = {
          bg: '#ecfdf5',
          border: '#a7f3d0',
          text: '#047857',
          icon: 'ph-heartbeat'
        };
      } else if (u.role === 'BHW') {
        roleTheme = {
          bg: '#fffbeb',
          border: '#fde68a',
          text: '#b45309',
          icon: 'ph-identification-card'
        };
      }

      return `
        <tr>
          <td style="padding:10px 10px;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <div style="width:34px;height:34px;border-radius:9px;background:${roleTheme.bg};border:1.5px solid ${roleTheme.border};color:${roleTheme.text};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.78rem;letter-spacing:0.4px;flex-shrink:0;">
                ${getInitials(u.name)}
              </div>
              <div style="min-width:0;max-width:210px;">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span style="font-weight:700;color:#0f172a;font-size:0.84rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:155px;" title="${esc(u.name)}">${esc(u.name)}</span>
                  ${isSelf ? `<span class="badge" style="background:#e0e7ff;color:#3730a3;font-size:0.64rem;padding:1px 5px;border-radius:4px;font-weight:700;">You</span>` : ''}
                </div>
                <div style="font-size:0.72rem;color:#64748b;margin-top:2px;display:flex;align-items:center;gap:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="@${esc(u.username)} • ${esc(u.email || 'No email')}">
                  <code style="background:#f1f5f9;color:#334155;padding:1px 5px;border-radius:4px;font-size:0.69rem;font-weight:600;flex-shrink:0;">@${esc(u.username)}</code>
                  <span style="overflow:hidden;text-overflow:ellipsis;">${esc(u.email || 'No email')}</span>
                </div>
              </div>
            </div>
          </td>
          <td style="padding:10px 8px;white-space:nowrap;">
            <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:9999px;font-size:0.72rem;font-weight:600;background:${roleTheme.bg};color:${roleTheme.text};border:1px solid ${roleTheme.border};white-space:nowrap;">
              <i class="ph-bold ${roleTheme.icon}"></i> ${esc(u.role)}${u.role === 'Admin' ? ' &bull; ' + esc(u.profession || (window.Permissions ? Permissions.effectiveProfession(u) : 'Midwife')) : ''}
            </span>
          </td>
          <td style="padding:10px 8px;max-width:115px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(u.contact || '')}">
            ${u.contact ? `
              <span style="font-size:0.77rem;color:#334155;font-weight:500;">${esc(u.contact)}</span>
            ` : `<span style="color:#94a3b8;font-size:0.77rem;">—</span>`}
          </td>
          <td style="padding:10px 8px;white-space:nowrap;">
            ${u.status === 'Active' ? `
              <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:9999px;font-size:0.72rem;font-weight:600;background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;">
                <span style="width:6px;height:6px;border-radius:50%;background:#16a34a;display:inline-block;"></span> Active
              </span>
            ` : `
              <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:9999px;font-size:0.72rem;font-weight:600;background:#f8fafc;color:#64748b;border:1px solid #e2e8f0;">
                <span style="width:6px;height:6px;border-radius:50%;background:#94a3b8;display:inline-block;"></span> Archived
              </span>
            `}
          </td>
          <td style="padding:10px 8px;">
            ${u.lastLogin ? `
              <div style="font-size:0.73rem;color:#475569;line-height:1.25;">${fmtDT(u.lastLogin)}</div>
            ` : `<span style="font-size:0.73rem;color:#94a3b8;">Never</span>`}
          </td>
          <td style="padding:10px 10px;text-align:right;white-space:nowrap;">
            <div style="display:inline-flex;align-items:center;gap:4px;justify-content:flex-end;">
              ${canEditStaffRow ? `
              <button class="btn-prenatal-view" style="padding:5px 8px;font-size:0.72rem;height:auto;white-space:nowrap;" onclick="Pages.showEditUserModal('${u.id}')" title="Edit Staff Profile, Role &amp; Contact">
                <i class="ph-bold ph-pencil-simple"></i> Edit
              </button>
              <button class="btn-prenatal-action" style="padding:5px 8px;font-size:0.72rem;height:auto;white-space:nowrap;" onclick="Pages.showResetPwModal('${u.id}')" title="Reset Staff Password">
                <i class="ph-bold ph-key"></i> Reset
              </button>
              ${!isSelf ? `
                ${u.status === 'Active' ? `
                  <button class="btn-prenatal-action" style="padding:5px 8px;font-size:0.72rem;height:auto;white-space:nowrap;color:#dc2626;border-color:#fecaca;" onclick="Pages.toggleUserStatus('${u.id}')" title="Archive Account">
                    <i class="ph-bold ph-archive"></i> Archive
                  </button>
                ` : `
                  <button class="btn-prenatal-action" style="padding:5px 8px;font-size:0.72rem;height:auto;white-space:nowrap;color:#16a34a;border-color:#bbf7d0;" onclick="Pages.toggleUserStatus('${u.id}')" title="Restore Account">
                    <i class="ph-bold ph-arrow-counter-clockwise"></i> Restore
                  </button>
                `}
              ` : ''}
              ` : `<span style="font-size:0.72rem;color:#94a3b8;font-weight:600;"><i class="ph-bold ph-lock-key"></i> Protected Admin</span>`}
            </div>
          </td>
        </tr>`;
    }).join('') : `
      <tr>
        <td colspan="6">
          <div style="text-align:center;padding:50px 20px;">
            <div style="width:54px;height:54px;border-radius:50%;background:#f1f5f9;display:inline-flex;align-items:center;justify-content:center;color:#64748b;font-size:1.6rem;margin-bottom:12px;">
              <i class="ph-bold ph-user-circle-gear"></i>
            </div>
            <div style="font-weight:700;font-size:1rem;color:#1e293b;margin-bottom:4px;">No health staff accounts found</div>
            <div style="font-size:0.85rem;color:#64748b;max-width:380px;margin:0 auto 16px;">
              ${State.users.search || State.users.filter !== 'all' || State.users.statusFilter !== 'all' ? 'Try adjusting your search criteria or resetting filters.' : 'Click "Add Health Staff" above to create your first personnel account.'}
            </div>
            ${State.users.search || State.users.filter !== 'all' || State.users.statusFilter !== 'all' ? `
              <button class="btn-prenatal-action" onclick="Pages.resetUserFilters()" style="margin:0 auto;">
                <i class="ph-bold ph-arrow-counter-clockwise"></i> Clear All Filters
              </button>
            ` : ''}
          </div>
        </td>
      </tr>`;

    const footerHtml = `
      <span class="table-info" style="font-size:0.84rem;color:#64748b;font-weight:500;">
        Showing <strong style="color:#0f172a;">${items.length}</strong> of <strong style="color:#0f172a;">${total}</strong> staff members
        ${State.users.filter !== 'all' ? `(${State.users.filter}s)` : ''}
      </span>
      ${UI.paginationHtml(pg, totalPages, '_UPg')}
    `;

    // In-place refresh update (keep toolbar inputs, pills, counts & status dropdown in sync with State.users)
    const curTbody = el.querySelector('#users-tbody');
    const curFooter = el.querySelector('#users-footer');
    if (isRefresh && curTbody && curFooter) {
      curTbody.innerHTML = rowsHtml;
      curFooter.innerHTML = footerHtml;

      // Sync search input if not actively focused
      const searchEl = el.querySelector('#uf-search-input');
      if (searchEl && document.activeElement !== searchEl) {
        searchEl.value = State.users.search || '';
      }

      // Sync role radio pills
      const activeRoleVal = State.users.filter || 'all';
      el.querySelectorAll('input[name="uf-role"]').forEach(r => {
        r.checked = (r.value === activeRoleVal);
      });

      // Sync status dropdown
      const statusSel = el.querySelector('#uf-status-select');
      if (statusSel) {
        statusSel.value = State.users.statusFilter || 'all';
      }

      // Sync role pill counts
      const cAll = el.querySelector('#uf-count-all');
      const cAdm = el.querySelector('#uf-count-admin');
      const cMw = el.querySelector('#uf-count-mw');
      const cBhw = el.querySelector('#uf-count-bhw');
      if (cAll) cAll.textContent = totalStaff;
      if (cAdm) cAdm.textContent = adminCount;
      if (cMw) cMw.textContent = midwifeCount;
      if (cBhw) cBhw.textContent = bhwCount;

      // Sync Reset button visibility
      const resetBtn = el.querySelector('#uf-reset-btn');
      if (resetBtn) {
        const hasAnyFilter = Boolean((State.users.search && State.users.search.trim()) || activeRoleVal !== 'all' || (State.users.statusFilter && State.users.statusFilter !== 'all'));
        resetBtn.style.display = hasAnyFilter ? 'inline-flex' : 'none';
      }

      window._UPg = p => Pages._usersPage(el, session, p);
      if (window.lucide) lucide.createIcons();
      return;
    }

    // Preserve search input focus if active
    const activeEl = document.activeElement;
    const wasSearchFocused = activeEl && activeEl.classList.contains('prenatal-search-input');
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    el.innerHTML = `
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge"><i class="ph-bold ph-shield-check"></i> System Personnel &amp; Healthcare Workforce</div>
          <h1 class="prenatal-title">Health Staff Management</h1>
          <p class="prenatal-subtitle">Manage healthcare personnel, assign clinical roles, oversee active accounts, and configure system credentials.</p>
        </div>
        <div class="prenatal-header-actions">
          <button class="btn-prenatal-primary" onclick="Pages.showCreateUserModal()" title="Add New Health Staff Member">
            <i class="ph-bold ph-user-plus"></i> Add Health Staff
          </button>
        </div>
      </div>

      <div class="page-content">
        <!-- Filter & Search Toolbar -->
        <div class="prenatal-filter-card" style="margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div class="prenatal-filter-left" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;flex:1;min-width:260px;">
            <div class="prenatal-search-input-wrap" style="min-width:240px;flex:1;max-width:380px;">
              <span class="search-icon"><i class="ph-bold ph-magnifying-glass"></i></span>
              <input type="text" id="uf-search-input" class="prenatal-search-input" placeholder="Search staff name, username, or email…" value="${esc(State.users.search)}"
                oninput="State.users.search=this.value; clearTimeout(window._usrTmr); window._usrTmr=setTimeout(()=>Pages._usersPage(document.getElementById('main-content'),Auth.getSession(),1), 300);"
                onkeydown="if(event.key==='Enter'){clearTimeout(window._usrTmr);Pages._usersPage(document.getElementById('main-content'),Auth.getSession(),1);}">
            </div>

            <!-- Role Pills -->
            <div class="prenatal-status-pills" onchange="Pages.setUserFilter(event.target.value)">
              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="uf-role" id="uf-all" value="all" ${State.users.filter === 'all' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="uf-all"><i class="ph-bold ph-users-three"></i> All Roles (<span id="uf-count-all">${totalStaff}</span>)</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="uf-role" id="uf-admin" value="Admin" ${State.users.filter === 'Admin' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="uf-admin"><i class="ph-bold ph-shield-check" style="color:#2563eb;"></i> Admins (<span id="uf-count-admin">${adminCount}</span>)</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="uf-role" id="uf-mw" value="Midwife" ${State.users.filter === 'Midwife' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="uf-mw"><i class="ph-bold ph-heartbeat" style="color:#059669;"></i> Midwives (<span id="uf-count-mw">${midwifeCount}</span>)</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="uf-role" id="uf-bhw" value="BHW" ${State.users.filter === 'BHW' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="uf-bhw"><i class="ph-bold ph-identification-card" style="color:#d97706;"></i> BHW (<span id="uf-count-bhw">${bhwCount}</span>)</label>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:10px;margin-left:auto;flex-shrink:0;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <label for="uf-status-select" style="font-size:0.8rem;font-weight:600;color:#64748b;margin:0;display:flex;align-items:center;gap:4px;white-space:nowrap;">
                <i class="ph-bold ph-funnel"></i> Status:
              </label>
              <select id="uf-status-select" class="form-select form-select-sm" style="border-radius:8px;font-size:0.82rem;font-weight:600;padding:6px 34px 6px 12px;min-width:148px;width:auto;border:1px solid #cbd5e1;background-color:#ffffff;color:#1e293b;cursor:pointer;" onchange="Pages.setUserStatusFilter(this.value)">
                <option value="all" ${State.users.statusFilter === 'all' ? 'selected' : ''}>All Accounts</option>
                <option value="Active" ${State.users.statusFilter === 'Active' ? 'selected' : ''}>Active Only</option>
                <option value="Archived" ${State.users.statusFilter === 'Archived' ? 'selected' : ''}>Archived Only</option>
              </select>
            </div>
            <button id="uf-reset-btn" class="btn-prenatal-action" style="padding:6px 12px;font-size:0.78rem;height:auto;color:#64748b;display:${(State.users.search || State.users.filter !== 'all' || State.users.statusFilter !== 'all') ? 'inline-flex' : 'none'};" onclick="Pages.resetUserFilters()" title="Reset Filters">
              <i class="ph-bold ph-arrow-counter-clockwise"></i> Reset
            </button>
          </div>
        </div>

        <!-- Staff Table Card -->
        <div class="prenatal-table-card">
          <div style="overflow-x:auto;">
            <table class="prenatal-table" style="width:100%;">
              <thead>
                <tr>
                  <th style="padding:10px 10px;white-space:nowrap;"><i class="ph-bold ph-user"></i> Staff Member</th>
                  <th style="padding:10px 8px;white-space:nowrap;"><i class="ph-bold ph-shield"></i> System Role</th>
                  <th style="padding:10px 8px;white-space:nowrap;"><i class="ph-bold ph-phone"></i> Contact</th>
                  <th style="padding:10px 8px;white-space:nowrap;"><i class="ph-bold ph-tag"></i> Status</th>
                  <th style="padding:10px 8px;white-space:nowrap;"><i class="ph-bold ph-clock"></i> Last Login</th>
                  <th style="padding:10px 10px;text-align:right;white-space:nowrap;"><i class="ph-bold ph-dots-three-outline"></i> Actions</th>
                </tr>
              </thead>
              <tbody id="users-tbody">
                ${rowsHtml}
              </tbody>
            </table>
          </div>
          <div class="table-footer" id="users-footer">
            ${footerHtml}
          </div>
        </div>
      </div>`;

    window._UPg = p => Pages._usersPage(el, session, p);
    if (window.lucide) lucide.createIcons();

    if (wasSearchFocused) {
      const newSearch = el.querySelector('.prenatal-search-input');
      if (newSearch) {
        newSearch.focus();
        try { newSearch.setSelectionRange(selStart, selEnd); } catch (e) { }
      }
    }
  },

  showCreateUserModal() {
    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3 style="margin:0;font-size:1.15rem;font-weight:700;color:#0f172a;">Add New Health Staff</h3>
          <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">Create system credentials and assign healthcare center role</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>
      <form onsubmit="Pages.createUser(event)" novalidate style="padding-top:6px;">
        <div class="form-row">
          <div class="form-group">
            <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">Full Name <span class="req">*</span></label>
            <input type="text" class="form-control" id="cu-name" required placeholder="e.g. Maria Santos, RN" oninput="this.value=this.value.replace(/[0-9]/g,'')" style="border-radius:8px;">
          </div>
          <div class="form-group">
            <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">Username <span class="req">*</span></label>
            <input type="text" class="form-control" id="cu-uname" required minlength="3" maxlength="32" placeholder="e.g. msantos" autocomplete="off" oninput="this.value=this.value.toLowerCase().replace(/[^a-z0-9._-]/g,'')" style="border-radius:8px;">
          </div>
        </div>

        <!-- Visual Role Selector Cards -->
        <div class="form-group" style="margin-bottom:16px;">
          <label style="font-weight:600;font-size:0.85rem;color:#1e293b;display:block;margin-bottom:8px;">System Role <span class="req">*</span></label>
          <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;">
            <label style="border:1.5px solid #e2e8f0;border-radius:10px;padding:12px;cursor:pointer;transition:all 0.15s;display:flex;align-items:center;gap:10px;background:#f8fafc;"
                   onmouseover="this.style.borderColor='#93c5fd'" onmouseout="if(!this.querySelector('input').checked)this.style.borderColor='#e2e8f0'">
              <input type="radio" name="cu-role-radio" value="Admin" required onchange="document.querySelectorAll('.role-card-pick').forEach(el=>el.style.borderColor='#e2e8f0');this.closest('label').style.borderColor='#2563eb';document.getElementById('cu-profession-wrap').style.display='block';" style="margin:0;">
              <div>
                <div style="font-weight:700;font-size:0.85rem;color:#1e40af;display:flex;align-items:center;gap:4px;">
                  <i class="ph-bold ph-shield-check"></i> Admin
                </div>
                <div style="font-size:0.7rem;color:#64748b;">Full Access</div>
              </div>
            </label>

            <label style="border:1.5px solid #e2e8f0;border-radius:10px;padding:12px;cursor:pointer;transition:all 0.15s;display:flex;align-items:center;gap:10px;background:#f8fafc;"
                   onmouseover="this.style.borderColor='#86efac'" onmouseout="if(!this.querySelector('input').checked)this.style.borderColor='#e2e8f0'">
              <input type="radio" name="cu-role-radio" value="Midwife" required checked onchange="document.querySelectorAll('.role-card-pick').forEach(el=>el.style.borderColor='#e2e8f0');this.closest('label').style.borderColor='#16a34a';document.getElementById('cu-profession-wrap').style.display='none';" style="margin:0;">
              <div>
                <div style="font-weight:700;font-size:0.85rem;color:#065f46;display:flex;align-items:center;gap:4px;">
                  <i class="ph-bold ph-heartbeat"></i> Midwife
                </div>
                <div style="font-size:0.7rem;color:#64748b;">Clinical Care</div>
              </div>
            </label>

            <label style="border:1.5px solid #e2e8f0;border-radius:10px;padding:12px;cursor:pointer;transition:all 0.15s;display:flex;align-items:center;gap:10px;background:#f8fafc;"
                   onmouseover="this.style.borderColor='#fde68a'" onmouseout="if(!this.querySelector('input').checked)this.style.borderColor='#e2e8f0'">
              <input type="radio" name="cu-role-radio" value="BHW" required onchange="document.querySelectorAll('.role-card-pick').forEach(el=>el.style.borderColor='#e2e8f0');this.closest('label').style.borderColor='#d97706';document.getElementById('cu-profession-wrap').style.display='none';" style="margin:0;">
              <div>
                <div style="font-weight:700;font-size:0.85rem;color:#92400e;display:flex;align-items:center;gap:4px;">
                  <i class="ph-bold ph-identification-card"></i> BHW
                </div>
                <div style="font-size:0.7rem;color:#64748b;">Community</div>
              </div>
            </label>
          </div>
        </div>

        <div class="form-group" id="cu-profession-wrap" style="display:none;margin-bottom:16px;">
          <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">Admin Profession <span class="req">*</span></label>
          <select class="form-control" id="cu-profession" style="border-radius:8px;">
            <option value="Midwife">Midwife (Full System + Read/Write Medical)</option>
            <option value="IT Specialist">IT Specialist (Full System Only — No Medical Access)</option>
            <option value="BHW">BHW (Full System + Read-Only Medical)</option>
          </select>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">Temporary Password <span class="req">*</span></label>
            <div class="pw-input-wrap" style="position:relative;">
              <input type="password" class="form-control" id="cu-pw" required minlength="6" placeholder="Min. 6 characters" autocomplete="new-password" style="border-radius:8px;padding-right:40px;">
              <button type="button" class="pw-eye-btn" onclick="Pages.togglePw('cu-pw', this)" tabindex="-1" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:none;color:#64748b;cursor:pointer;padding:4px;">
                <i class="ph-bold ph-eye"></i>
              </button>
            </div>
          </div>
          <div class="form-group">
            <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">Contact Number</label>
            <input type="text" inputmode="numeric" maxlength="11" class="form-control" id="cu-contact" placeholder="09XXXXXXXXX (11 digits)" oninput="this.value=this.value.replace(/[^0-9]/g,'').slice(0,11);Pages._validateStaffField('cu','contact')" onblur="Pages._validateStaffField('cu','contact')" style="border-radius:8px;">
            <div id="cu-contact-err" style="display:none;color:#dc2626;font-size:0.75rem;font-weight:600;margin-top:4px;"></div>
          </div>
        </div>

        <div class="form-group">
          <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">
            Gmail Address <span class="req">*</span> 
            <span style="font-size:0.74rem;color:#64748b;font-weight:400;margin-left:4px;">(Required for login OTP &amp; Google Account link)</span>
          </label>
          <div style="position:relative;">
            <input type="email" class="form-control" id="cu-email" placeholder="user@gmail.com" required oninput="Pages._validateStaffField('cu','email')" onblur="Pages._validateStaffField('cu','email')" style="border-radius:8px;padding-left:36px;">
            <i class="ph ph-envelope-simple" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:1.05rem;"></i>
          </div>
          <div id="cu-email-err" style="display:none;color:#dc2626;font-size:0.75rem;font-weight:600;margin-top:4px;"></div>
        </div>

        <div id="cu-form-err" class="alert alert-danger" style="display:none;margin:12px 0 0;padding:10px 12px;border-radius:8px;font-size:0.82rem;font-weight:600;"></div>

        <div class="modal-footer" style="padding-top:16px;border-top:1px solid #f1f5f9;margin-top:18px;">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;display:inline-flex;align-items:center;gap:6px;">
            <i class="ph-bold ph-check"></i> Create Staff Account
          </button>
        </div>
      </form>`);
    if (window.lucide) lucide.createIcons();
  },

  _validateStaffField(pfx, field) {
    const inp = document.getElementById(`${pfx}-${field}`);
    const errEl = document.getElementById(`${pfx}-${field}-err`);
    if (!inp || !errEl) return true;
    const val = (inp.value || '').trim();
    let msg = '';

    if (field === 'contact') {
      if (val && !/^09\d{9}$/.test(val)) {
        msg = !val.startsWith('09')
          ? 'Mobile number must start with 09 (11 digits, e.g. 09171234567).'
          : `Mobile number must be 11 digits (${val.length}/11).`;
      }
    } else if (field === 'email') {
      if (pfx === 'cu' && !val) {
        msg = 'Gmail / email address is required.';
      } else if (val && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) {
        msg = 'Please enter a valid email address (e.g. user@gmail.com).';
      }
    }

    if (msg) {
      inp.style.borderColor = '#ef4444';
      errEl.textContent = msg;
      errEl.style.display = 'block';
      return false;
    }
    inp.style.borderColor = '';
    errEl.textContent = '';
    errEl.style.display = 'none';
    return true;
  },

  _showStaffFormErr(pfx, msg, focusId = null) {
    const box = document.getElementById(`${pfx}-form-err`);
    if (box) {
      box.textContent = msg;
      box.style.display = 'block';
    }
    if (focusId) document.getElementById(focusId)?.focus();
    UI.toast(msg, 'error');
  },

  async createUser(e) {
    e.preventDefault();
    const box = document.getElementById('cu-form-err');
    if (box) box.style.display = 'none';

    const name = document.getElementById('cu-name').value.replace(/[0-9]/g, '').trim();
    const username = document.getElementById('cu-uname').value.trim().toLowerCase();
    const password = document.getElementById('cu-pw').value;
    const roleRadio = document.querySelector('input[name="cu-role-radio"]:checked');
    const role = roleRadio ? roleRadio.value : '';
    const profession = role === 'Admin' ? (document.getElementById('cu-profession')?.value || 'Midwife') : '';
    const contact = document.getElementById('cu-contact').value.replace(/[^0-9]/g, '').trim();
    const email = (document.getElementById('cu-email')?.value || '').trim().toLowerCase();

    const contactOk = Pages._validateStaffField('cu', 'contact');
    const emailOk = Pages._validateStaffField('cu', 'email');

    if (!name) { Pages._showStaffFormErr('cu', 'Please enter a valid Full Name (letters only).', 'cu-name'); return; }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) { Pages._showStaffFormErr('cu', 'Username must be 3–32 characters (letters, numbers, ., _, -).', 'cu-uname'); return; }
    if (!role) { Pages._showStaffFormErr('cu', 'Please select a staff role.'); return; }
    if (!password || password.length < 6) { Pages._showStaffFormErr('cu', 'Temporary password must be at least 6 characters.', 'cu-pw'); return; }
    if (!contactOk) { Pages._showStaffFormErr('cu', 'Please enter a valid 11-digit PH mobile number starting with 09.', 'cu-contact'); return; }
    if (!emailOk || !email) { Pages._showStaffFormErr('cu', 'Please enter a valid Gmail / email address (e.g. user@gmail.com).', 'cu-email'); return; }

    const roleLabel = role === 'Admin' ? `${role} • ${profession}` : role;
    UI.confirm('Create Staff Account', `Create account for "${name}" (${roleLabel})? A welcome notification and verification OTP will be sent to ${email}.`, async () => {
      const btn = e.target.querySelector('[type="submit"]');
      if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status"></span> Creating Account...'; }
      try {
        const res = await API.post('/users', { name, username, password, role, profession, contact, email, status: 'Active' });
        State.cache.allUsers = null; // Clear cached metrics to refresh counts
        UI.closeModal();
        UI.toast(res.message || `Health staff "${name}" registered successfully!`, 'success');
        await Pages._usersPage(document.getElementById('main-content'), Auth.getSession(), 1);
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph-bold ph-check"></i> Create Staff Account'; }
      }
    });
  },

  showEditUserModal(userId) {
    const u = (State.cache.users || []).find(u => u.id === userId) || (State.cache.allUsers || []).find(u => u.id === userId);
    if (!u) { UI.toast('User record not found. Please refresh the page.', 'error'); return; }

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3 style="margin:0;font-size:1.15rem;font-weight:700;color:#0f172a;">Edit Staff Member</h3>
          <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">Update healthcare credentials, role assignment, and contact details</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>
      <form onsubmit="Pages.updateUser(event,'${userId}')" novalidate style="padding-top:6px;">
        <div class="form-row">
          <div class="form-group">
            <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">Full Name <span class="req">*</span></label>
            <input type="text" class="form-control" id="eu-name" value="${esc(u.name)}" required oninput="this.value=this.value.replace(/[0-9]/g,'')" style="border-radius:8px;">
          </div>
          <div class="form-group">
            <label style="font-weight:600;font-size:0.85rem;color:#64748b;">Username (System ID)</label>
            <input class="form-control" value="@${esc(u.username)}" disabled style="border-radius:8px;background:#f8fafc;color:#64748b;">
          </div>
        </div>

        <!-- Role Selector -->
        <div class="form-group" style="margin-bottom:16px;">
          <label style="font-weight:600;font-size:0.85rem;color:#1e293b;display:block;margin-bottom:8px;">System Role <span class="req">*</span></label>
          <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;">
            <label style="border:1.5px solid ${u.role === 'Admin' ? '#2563eb' : '#e2e8f0'};border-radius:10px;padding:12px;cursor:pointer;display:flex;align-items:center;gap:10px;background:#f8fafc;">
              <input type="radio" name="eu-role-radio" value="Admin" ${u.role === 'Admin' ? 'checked' : ''} required onchange="document.getElementById('eu-profession-wrap').style.display='block';" style="margin:0;">
              <div>
                <div style="font-weight:700;font-size:0.85rem;color:#1e40af;display:flex;align-items:center;gap:4px;">
                  <i class="ph-bold ph-shield-check"></i> Admin
                </div>
                <div style="font-size:0.7rem;color:#64748b;">Full Access</div>
              </div>
            </label>

            <label style="border:1.5px solid ${u.role === 'Midwife' ? '#16a34a' : '#e2e8f0'};border-radius:10px;padding:12px;cursor:pointer;display:flex;align-items:center;gap:10px;background:#f8fafc;">
              <input type="radio" name="eu-role-radio" value="Midwife" ${u.role === 'Midwife' ? 'checked' : ''} required onchange="document.getElementById('eu-profession-wrap').style.display='none';" style="margin:0;">
              <div>
                <div style="font-weight:700;font-size:0.85rem;color:#065f46;display:flex;align-items:center;gap:4px;">
                  <i class="ph-bold ph-heartbeat"></i> Midwife
                </div>
                <div style="font-size:0.7rem;color:#64748b;">Clinical Care</div>
              </div>
            </label>

            <label style="border:1.5px solid ${u.role === 'BHW' ? '#d97706' : '#e2e8f0'};border-radius:10px;padding:12px;cursor:pointer;display:flex;align-items:center;gap:10px;background:#f8fafc;">
              <input type="radio" name="eu-role-radio" value="BHW" ${u.role === 'BHW' ? 'checked' : ''} required onchange="document.getElementById('eu-profession-wrap').style.display='none';" style="margin:0;">
              <div>
                <div style="font-weight:700;font-size:0.85rem;color:#92400e;display:flex;align-items:center;gap:4px;">
                  <i class="ph-bold ph-identification-card"></i> BHW
                </div>
                <div style="font-size:0.7rem;color:#64748b;">Community</div>
              </div>
            </label>
          </div>
        </div>

        <div class="form-group" id="eu-profession-wrap" style="display:${u.role === 'Admin' ? 'block' : 'none'};margin-bottom:16px;">
          <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">
            Admin Role + Profession <span class="req">*</span>
          </label>
          <select class="form-control" id="eu-profession" style="border-radius:8px;">
            <option value="Midwife" ${(u.profession || 'Midwife') === 'Midwife' ? 'selected' : ''}>Admin + Midwife (Full System + Clinical Vaccinator &amp; Maternal Care)</option>
            <option value="BHW" ${u.profession === 'BHW' ? 'selected' : ''}>Admin + BHW (Full System + Clinical Vaccinator &amp; Community Health)</option>
            <option value="IT Specialist" ${u.profession === 'IT Specialist' ? 'selected' : ''}>Admin + IT Specialist (System Only — Non-Clinical)</option>
          </select>
          <small style="display:block;margin-top:5px;font-size:0.75rem;color:#047857;font-weight:600;">
            <i class="ph-bold ph-syringe"></i> Assigning <strong>Admin + Midwife</strong> or <strong>Admin + BHW</strong> authorizes this administrator as a clinical vaccinator.
          </small>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">Contact Number</label>
            <input type="text" inputmode="numeric" maxlength="11" class="form-control" id="eu-contact" value="${esc(u.contact || '')}" placeholder="09XXXXXXXXX (11 digits)" oninput="this.value=this.value.replace(/[^0-9]/g,'').slice(0,11);Pages._validateStaffField('eu','contact')" onblur="Pages._validateStaffField('eu','contact')" style="border-radius:8px;">
            <div id="eu-contact-err" style="display:none;color:#dc2626;font-size:0.75rem;font-weight:600;margin-top:4px;"></div>
          </div>
          <div class="form-group">
            <label style="font-weight:600;font-size:0.85rem;color:#1e293b;">Email Address</label>
            <input type="email" class="form-control" id="eu-email" value="${esc(u.email || '')}" placeholder="user@gmail.com" oninput="Pages._validateStaffField('eu','email')" onblur="Pages._validateStaffField('eu','email')" style="border-radius:8px;">
            <div id="eu-email-err" style="display:none;color:#dc2626;font-size:0.75rem;font-weight:600;margin-top:4px;"></div>
          </div>
        </div>

        <div id="eu-form-err" class="alert alert-danger" style="display:none;margin:12px 0 0;padding:10px 12px;border-radius:8px;font-size:0.82rem;font-weight:600;"></div>

        <div class="modal-footer" style="padding-top:16px;border-top:1px solid #f1f5f9;margin-top:18px;">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;display:inline-flex;align-items:center;gap:6px;">
            <i class="ph-bold ph-check"></i> Save Changes
          </button>
        </div>
      </form>`);
    if (window.lucide) lucide.createIcons();
    if (window.Concurrency) Concurrency.acquire('users', userId, u.writeTS || u.updatedAt || null);
  },

  async updateUser(e, userId) {
    e.preventDefault();
    const box = document.getElementById('eu-form-err');
    if (box) box.style.display = 'none';

    const name = document.getElementById('eu-name').value.replace(/[0-9]/g, '').trim();
    const roleRadio = document.querySelector('input[name="eu-role-radio"]:checked');
    const role = roleRadio ? roleRadio.value : '';
    const profession = role === 'Admin' ? (document.getElementById('eu-profession')?.value || 'Midwife') : '';
    const contact = document.getElementById('eu-contact').value.replace(/[^0-9]/g, '').trim();
    const email = (document.getElementById('eu-email')?.value || '').trim().toLowerCase();

    const contactOk = Pages._validateStaffField('eu', 'contact');
    const emailOk = Pages._validateStaffField('eu', 'email');

    if (!name) { Pages._showStaffFormErr('eu', 'Please enter a valid Full Name (letters only).', 'eu-name'); return; }
    if (!contactOk) { Pages._showStaffFormErr('eu', 'Please enter a valid 11-digit PH mobile number starting with 09.', 'eu-contact'); return; }
    if (!emailOk) { Pages._showStaffFormErr('eu', 'Please enter a valid email address (e.g. user@gmail.com).', 'eu-email'); return; }

    const btn = e.target.querySelector('[type="submit"]');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status"></span> Saving...'; }
    try {
      const expectedWriteTS = window.Concurrency ? Concurrency.getExpectedWriteTS() : null;
      const res = await API.put('/users/' + userId, { name, role, profession, contact, email, expectedWriteTS });
      State.cache.allUsers = null; // Clear metrics cache
      State.cache.staff = null; // Clear vaccinator staff cache so dropdowns reflect new role+profession immediately
      const curSess = Auth.getSession();
      if (curSess && String(curSess.id || curSess._id) === String(userId)) {
        if (window.Auth && Auth.syncSession) await Auth.syncSession().catch(() => {});
      }
      UI.closeModal();
      if (res && res.pendingSuperAdminApproval) {
        this.showConfirmProfessionModal(userId, res.requestedProfession, res.message);
      } else {
        UI.toast('Staff account updated successfully!', 'success');
      }
      await Pages._usersPage(document.getElementById('main-content'), Auth.getSession(), State.users.page);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.innerHTML = origHtml || '<i class="ph-bold ph-check"></i> Save Changes'; }
    }
  },

  showConfirmProfessionModal(userId, requestedProfession, msg) {
    UI.showModal(`
      <div class="modal-header">
        <h3>Super Admin (IT) Confirmation Required</h3>
        <button type="button" class="modal-close" onclick="UI.closeModal()">&times;</button>
      </div>
      <div class="modal-body" style="padding:18px 20px;">
        <p style="font-size:0.88rem;color:#334155;margin-bottom:12px;">
          ${esc(msg || `Changing Admin profession to "${requestedProfession}" requires Super Admin (IT) confirmation.`)}
        </p>
        <div class="form-group">
          <label style="font-weight:600;font-size:0.85rem;">Super Admin Confirmation Code or Master Control Code</label>
          <input type="text" class="form-control" id="prof-confirm-code" placeholder="6-digit code or BHIS-MASTER-..." autocomplete="off">
        </div>
      </div>
      <div class="modal-footer" style="padding:12px 20px;border-top:1px solid #f1f5f9;">
        <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Confirm Later</button>
        <button type="button" class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;" onclick="Pages.submitProfessionConfirmation('${userId}')">Verify &amp; Apply</button>
      </div>
    `);
  },

  async submitProfessionConfirmation(userId) {
    const code = (document.getElementById('prof-confirm-code')?.value || '').trim();
    if (!code) { UI.toast('Please enter the confirmation code.', 'error'); return; }
    try {
      const res = await API.post('/users/' + userId + '/confirm-profession', { code });
      State.cache.allUsers = null;
      UI.closeModal();
      UI.toast(res.message || 'Profession updated!', 'success');
      await Pages._usersPage(document.getElementById('main-content'), Auth.getSession(), State.users.page);
    } catch (err) {
      UI.toast('Confirmation failed: ' + err.message, 'error');
    }
  },

  togglePw(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isHidden = inp.type === 'password';
    inp.type = isHidden ? 'text' : 'password';
    const icon = btn.querySelector('i');
    if (icon) {
      icon.className = isHidden ? 'ph-bold ph-eye-slash' : 'ph-bold ph-eye';
    }
  },

  showResetPwModal(userId) {
    const u = (State.cache.users || []).find(u => u.id === userId) || (State.cache.allUsers || []).find(u => u.id === userId);
    if (!u) { UI.toast('User record not found. Please refresh.', 'error'); return; }

    const emailActive = window.BHIS_API_FLAGS ? window.BHIS_API_FLAGS.emailEnabled : (State.cache.settings?.emailEnabled !== false);

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3 style="margin:0;font-size:1.15rem;font-weight:700;color:#0f172a;">Reset Staff Password</h3>
          <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">Credentials management for <strong style="color:#0f172a;">${esc(u.name)}</strong> (@${esc(u.username)})</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      ${emailActive ? `
        <!-- Two-tab toggle -->
        <div style="display:flex;gap:8px;background:#f1f5f9;padding:4px;border-radius:10px;margin-bottom:18px;">
          <button type="button" class="reset-tab active" id="rtab-email" onclick="Pages._switchResetTab('email')" 
                  style="flex:1;padding:8px 12px;font-size:0.82rem;font-weight:600;border:none;border-radius:8px;cursor:pointer;background:#ffffff;color:#0f172a;box-shadow:0 1px 3px rgba(0,0,0,0.06);display:flex;align-items:center;justify-content:center;gap:6px;">
            <i class="ph-bold ph-paper-plane-tilt"></i> Email Reset Link
          </button>
          <button type="button" class="reset-tab" id="rtab-temp" onclick="Pages._switchResetTab('temp')"
                  style="flex:1;padding:8px 12px;font-size:0.82rem;font-weight:600;border:none;border-radius:8px;cursor:pointer;background:transparent;color:#64748b;display:flex;align-items:center;justify-content:center;gap:6px;">
            <i class="ph-bold ph-key"></i> Generate Temp Password
          </button>
        </div>

        <!-- OPTION 1: Email Reset Link -->
        <div id="rpanel-email">
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:18px;">
            <div style="font-weight:700;font-size:0.9rem;color:#0f172a;margin-bottom:4px;display:flex;align-items:center;gap:6px;">
              <i class="ph-bold ph-shield-check" style="color:#2563eb;"></i> Direct Secure Email Link
            </div>
            <p style="font-size:0.82rem;color:#64748b;margin:0 0 12px;line-height:1.5;">
              A single-use password reset link (valid for 25 minutes) will be sent straight to the staff member's registered email address.
            </p>
            ${u.email ? `
              <div style="display:flex;align-items:center;gap:8px;background:#ffffff;padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;font-size:0.84rem;color:#1e293b;">
                <i class="ph-bold ph-envelope-simple" style="color:#059669;"></i>
                <span style="font-weight:600;">${esc(u.email)}</span>
              </div>
            ` : `
              <div style="background:#fffbeb;border:1px solid #fde68a;padding:10px 12px;border-radius:8px;font-size:0.82rem;color:#b45309;display:flex;align-items:center;gap:6px;">
                <i class="ph-bold ph-warning"></i> No email registered on this account. Use the Temporary Password option instead.
              </div>
            `}
          </div>
          <div class="modal-footer" style="padding-top:14px;border-top:1px solid #f1f5f9;">
            <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
            <button type="button" class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;display:inline-flex;align-items:center;gap:6px;" onclick="Pages.sendResetEmail('${u.id}')" ${!u.email ? 'disabled' : ''}>
              <i class="ph-bold ph-paper-plane-tilt"></i> Send Reset Link
            </button>
          </div>
        </div>

        <!-- OPTION 2: Temp password -->
        <div id="rpanel-temp" style="display:none;">
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:18px;">
            <div style="font-weight:700;font-size:0.9rem;color:#0f172a;margin-bottom:4px;display:flex;align-items:center;gap:6px;">
              <i class="ph-bold ph-key" style="color:#d97706;"></i> Instant Temporary Password
            </div>
            <p style="font-size:0.82rem;color:#64748b;margin:0;line-height:1.5;">
              The system will generate an instant temporary password. Upon their next login, the user will be automatically forced to change it before accessing any patient records.
            </p>
          </div>
          <div class="modal-footer" style="padding-top:14px;border-top:1px solid #f1f5f9;">
            <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
            <button type="button" class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;display:inline-flex;align-items:center;gap:6px;" onclick="Pages.generateTempPassword('${u.id}')">
              <i class="ph-bold ph-lightning"></i> Generate Temp Password
            </button>
          </div>
        </div>
      ` : `
        <!-- Email disabled: only Temporary Password available -->
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:18px;">
          <div style="font-weight:700;font-size:0.9rem;color:#0f172a;margin-bottom:4px;display:flex;align-items:center;gap:6px;">
            <i class="ph-bold ph-key" style="color:#d97706;"></i> Instant Temporary Password
          </div>
          <p style="font-size:0.82rem;color:#64748b;margin:0;line-height:1.5;">
            The system will generate an instant temporary password. The staff member will be required to create a permanent password immediately upon logging in.
          </p>
        </div>
        <div class="modal-footer" style="padding-top:14px;border-top:1px solid #f1f5f9;">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="button" class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;display:inline-flex;align-items:center;gap:6px;" onclick="Pages.generateTempPassword('${u.id}')">
            <i class="ph-bold ph-lightning"></i> Generate Temp Password
          </button>
        </div>
      `}
    `);
    if (window.lucide) lucide.createIcons();
  },

  _switchResetTab(tab) {
    const isEmail = tab === 'email';
    const emailTab = document.getElementById('rtab-email');
    const tempTab = document.getElementById('rtab-temp');
    if (emailTab && tempTab) {
      emailTab.style.background = isEmail ? '#ffffff' : 'transparent';
      emailTab.style.color = isEmail ? '#0f172a' : '#64748b';
      emailTab.style.boxShadow = isEmail ? '0 1px 3px rgba(0,0,0,0.06)' : 'none';

      tempTab.style.background = !isEmail ? '#ffffff' : 'transparent';
      tempTab.style.color = !isEmail ? '#0f172a' : '#64748b';
      tempTab.style.boxShadow = !isEmail ? '0 1px 3px rgba(0,0,0,0.06)' : 'none';
    }

    const emailPanel = document.getElementById('rpanel-email');
    const tempPanel = document.getElementById('rpanel-temp');
    if (emailPanel) emailPanel.style.display = isEmail ? '' : 'none';
    if (tempPanel) tempPanel.style.display = !isEmail ? '' : 'none';
  },

  async sendResetEmail(userId) {
    try {
      const res = await API.post('/auth/forgot-password', { userId });
      UI.closeModal();
      UI.toast(res.message || 'Password reset link dispatched via email!', 'success');
    } catch (err) {
      UI.toast('Error sending email: ' + err.message, 'error');
    }
  },

  async generateTempPassword(userId) {
    const genBtn = event?.target;
    if (genBtn) {
      genBtn.disabled = true;
      genBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status"></span> Generating...';
    }
    try {
      const res = await API.post(`/users/${userId}/temp-password`, {});
      UI.closeModal();
      // Show the temp password in a clean copy modal
      UI.showModal(`
        <div class="modal-header">
          <div>
            <h3 style="margin:0;font-size:1.15rem;font-weight:700;color:#0f172a;">Temporary Password Ready</h3>
            <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">Share this password securely with the staff member</p>
          </div>
          <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
        </div>
        <div style="padding-top:10px;">
          <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 14px;display:flex;align-items:center;gap:10px;margin-bottom:16px;">
            <i class="ph-bold ph-warning" style="color:#d97706;font-size:1.25rem;flex-shrink:0;"></i>
            <span style="font-size:0.82rem;color:#92400e;">
              This password is shown <strong>once only</strong>. Copy it now and share it directly with the staff member.
            </span>
          </div>

          <div style="display:flex;align-items:center;gap:10px;background:#f8fafc;border:1.5px dashed #cbd5e1;padding:12px 16px;border-radius:10px;margin-bottom:14px;">
            <code id="temp-pw-val" style="font-size:1.2rem;font-weight:700;color:#0f172a;letter-spacing:1px;flex:1;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">${esc(res.tempPassword)}</code>
            <button class="btn-prenatal-action" style="padding:6px 14px;font-size:0.82rem;height:auto;" onclick="Pages._copyTempPw()" title="Copy to clipboard">
              <i class="ph-bold ph-copy"></i> Copy
            </button>
          </div>

          <p style="font-size:0.8rem;color:#64748b;margin:0 0 16px;line-height:1.5;">
            The staff member will be <strong>forced to establish a new password</strong> immediately upon their very next login before accessing any health records.
          </p>
        </div>
        <div class="modal-footer" style="padding-top:14px;border-top:1px solid #f1f5f9;">
          <button class="btn btn-dark" style="background:#0e382c;border-color:#0e382c;" onclick="UI.closeModal()">Done</button>
        </div>
      `);
      if (window.lucide) lucide.createIcons();
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (genBtn) {
        genBtn.disabled = false;
        genBtn.innerHTML = '<i class="ph-bold ph-lightning"></i> Generate Temp Password';
      }
    }
  },

  _copyTempPw() {
    const val = document.getElementById('temp-pw-val')?.textContent;
    if (!val) return;
    navigator.clipboard.writeText(val).then(() => UI.toast('Password copied to clipboard!', 'success'));
  },

  async toggleUserStatus(userId) {
    const u = (State.cache.users || []).find(u => u.id === userId) || (State.cache.allUsers || []).find(u => u.id === userId);
    if (!u) { UI.toast('User record not found. Please refresh.', 'error'); return; }
    const toArchive = u.status === 'Active';
    UI.confirm(
      toArchive ? 'Archive Staff Member' : 'Restore Staff Member',
      toArchive ? `Archive "${u.name}"? They will no longer be able to log in or access health records.`
        : `Restore "${u.name}"? Their account will be reactivated and login access restored.`,
      async () => {
        try {
          await API.put('/users/' + userId, { status: toArchive ? 'Archived' : 'Active' });
          State.cache.allUsers = null; // Clear cached metrics to refresh counters
          UI.toast(`Staff member "${u.name}" ${toArchive ? 'archived' : 'restored'}.`, 'success');
          await Pages._usersPage(document.getElementById('main-content'), Auth.getSession(), State.users.page);
        } catch (err) {
          UI.toast('Error: ' + err.message, 'error');
        }
      },
      toArchive ? 'danger' : 'warning'
    );
  }
});
