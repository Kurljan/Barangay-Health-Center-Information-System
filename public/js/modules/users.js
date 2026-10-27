'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   users.js — Health Staff & System User Management
   ================================================================ */

window.Pages = window.Pages || {};

Object.assign(window.Pages, {
    adminUsers(el, session) { this._usersPage(el, session, 1); },

  async _usersPage(el, session, page) {
    State.users.page = page;
    const params = new URLSearchParams({ page, limit: 10 });
    if (State.users.search) params.set('search', State.users.search);
    if (State.users.filter !== 'all') params.set('role', State.users.filter);

    const tbody = el.querySelector('#users-tbody');
    const footer = el.querySelector('#users-footer');
    const isRefresh = !!(tbody && footer);

    if (!isRefresh) {
      el.innerHTML = `<div class="page-header"><h1>User Management</h1><p>Create, update, and manage all system user accounts and roles.</p></div><div class="page-content"><div class="section-header mb-16"><div></div><button class="btn btn-dark" onclick="Pages.showCreateUserModal()"><i data-lucide="user-plus"></i> Add User</button></div><div style="text-align:center;padding:40px;color:var(--text-secondary);"><i data-lucide="loader"></i> Loading…</div></div>`;
      if (window.lucide) lucide.createIcons();
    }

    State.users._seq = (State.users._seq || 0) + 1;
    const currentSeq = State.users._seq;

    let items = [], total = 0, pg = page, totalPages = 1;
    try {
      const data = await API.get('/users?' + params);
      if (currentSeq !== State.users._seq) return;
      items = (data.users || []).map(u => ({ ...u, id: String(u._id) }));
      total = data.total || 0;
      pg = data.page || page;
      totalPages = data.pages || 1;
      State.cache.users = items; // Store in cache for modals
    } catch (err) {
      if (currentSeq !== State.users._seq) return;
      el.innerHTML = `<div class="page-header"><h1>User Management</h1></div><div class="page-content"><div class="alert alert-danger">⚠️ Failed to load users: ${esc(err.message)}</div></div>`;
      return;
    }

    const rowsHtml = items.length ? items.map(u => `
      <tr>
        <td><strong>${esc(u.name)}</strong></td>
        <td><code>${esc(u.username)}</code></td>
        <td><span class="badge badge-${u.role.toLowerCase()}">${u.role}</span></td>
        <td class="text-muted">${esc(u.contact || '—')}</td>
        <td><span class="badge badge-${u.status === 'Active' ? 'active' : 'archived'}">${u.status}</span></td>
        <td class="text-muted" style="font-size:0.78rem;">${u.lastLogin ? fmtDT(u.lastLogin) : 'Never'}</td>
        <td>
          <div style="display:flex;gap:5px;flex-wrap:nowrap;">
            <button class="btn btn-outline btn-sm" onclick="Pages.showEditUserModal('${u.id}')">Edit</button>
            <button class="btn btn-outline btn-sm" onclick="Pages.showResetPwModal('${u.id}')">Reset PW</button>
            ${u.id !== session.id ? `<button class="btn btn-${u.status === 'Active' ? 'danger' : 'outline'} btn-sm" onclick="Pages.toggleUserStatus('${u.id}','${rk_esc(session)}')">${u.status === 'Active' ? 'Archive' : 'Restore'}</button>` : ''}
          </div>
        </td>
      </tr>`).join('') : `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">👤</div><p>No users found</p></div></td></tr>`;

    const footerHtml = `
      <span class="table-info">Showing ${items.length} of ${total} users</span>
      ${UI.paginationHtml(pg, totalPages, '_UPg')}
    `;

    const curTbody = el.querySelector('#users-tbody');
    const curFooter = el.querySelector('#users-footer');
    if (isRefresh && curTbody && curFooter) {
      curTbody.innerHTML = rowsHtml;
      curFooter.innerHTML = footerHtml;
      window._UPg = p => Pages._usersPage(el, session, p);
      if (window.lucide) lucide.createIcons();
      return;
    }

    const activeEl = document.activeElement;
    const wasSearchFocused = activeEl && activeEl.classList.contains('search-input');
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    el.innerHTML = `
      <div class="page-header">
        <h1>User Management</h1>
        <p>Create, update, and manage all system user accounts and roles.</p>
      </div>
      <div class="page-content">
        <div class="section-header mb-16">
          <div></div>
          <button class="btn btn-dark" onclick="Pages.showCreateUserModal()"><i data-lucide="user-plus"></i> Add User</button>
        </div>
        <div class="table-wrapper">
          <div class="table-toolbar">
            <div class="search-input-wrapper">
              <span class="search-icon"><i data-lucide="search"></i></span>
              <input type="text" class="search-input" placeholder="Search name or username…" value="${esc(State.users.search)}"
                oninput="State.users.search=this.value; clearTimeout(window._usrTmr); window._usrTmr=setTimeout(()=>Pages._usersPage(document.getElementById('main-content'),Auth.getSession(),1), 300);"
                onkeydown="if(event.key==='Enter'){clearTimeout(window._usrTmr);Pages._usersPage(document.getElementById('main-content'),Auth.getSession(),1);}">
            </div>
            <div class="radio-pills" onchange="State.users.filter=event.target.value;Pages._usersPage(document.getElementById('main-content'),Auth.getSession(),1)">
              <input type="radio" name="uf-filter" id="uf-all" value="all" ${State.users.filter === 'all' ? 'checked' : ''}><label for="uf-all">All Roles</label>
              <input type="radio" name="uf-filter" id="uf-admin" value="Admin" ${State.users.filter === 'Admin' ? 'checked' : ''}><label for="uf-admin">Admin</label>
              <input type="radio" name="uf-filter" id="uf-mw" value="Midwife" ${State.users.filter === 'Midwife' ? 'checked' : ''}><label for="uf-mw">Midwife</label>
              <input type="radio" name="uf-filter" id="uf-bhw" value="BHW" ${State.users.filter === 'BHW' ? 'checked' : ''}><label for="uf-bhw">BHW</label>
            </div>
          </div>
          <div style="overflow-x:auto;">
            <table>
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Contact</th><th>Status</th><th>Last Login</th><th>Actions</th></tr></thead>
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
      const newSearch = el.querySelector('.search-input');
      if (newSearch) {
        newSearch.focus();
        try { newSearch.setSelectionRange(selStart, selEnd); } catch (e) { }
      }
    }
  },

  showCreateUserModal() {
    UI.showModal(`
      <div class="modal-header">
        <h3>Add New User</h3>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>
      <form onsubmit="Pages.createUser(event)" novalidate>
        <div class="form-row">
          <div class="form-group">
            <label>Full Name <span class="req">*</span></label>
            <input type="text" class="form-control" id="cu-name" required placeholder="Juan Dela Cruz">
          </div>
          <div class="form-group">
            <label>Username <span class="req">*</span></label>
            <input type="text" class="form-control" id="cu-uname" required placeholder="jdelacruz" autocomplete="off">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Temporary Password <span class="req">*</span></label>
            <div class="pw-input-wrap">
              <input type="password" class="form-control" id="cu-pw" required minlength="6" placeholder="Min. 6 characters" autocomplete="new-password">
              <button type="button" class="pw-eye-btn" onclick="Pages.togglePw('cu-pw', this)" tabindex="-1"><i data-lucide="eye"></i></button>
            </div>
          </div>
          <div class="form-group">
            <label>Role <span class="req">*</span></label>
            <div style="display:flex;gap:15px;margin-top:6px;">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="radio" name="cu-role-radio" value="Admin" required> Admin
              </label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="radio" name="cu-role-radio" value="Midwife"> Midwife
              </label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="radio" name="cu-role-radio" value="BHW"> BHW
              </label>
            </div>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Contact Number</label>
            <input type="text" class="form-control" id="cu-contact" placeholder="09XX XXX XXXX">
          </div>
          <div class="form-group">
            <label>Gmail Address <span class="req">*</span> <span style="font-size:0.72rem;color:var(--text-muted);font-weight:400;">(Required for first-login OTP &amp; Google Auth)</span></label>
            <input type="email" class="form-control" id="cu-email" placeholder="user@gmail.com" required>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-dark">Create User</button>
        </div>
      </form>`);
    if (window.lucide) lucide.createIcons();
  },

  async createUser(e) {
    e.preventDefault();
    const name = document.getElementById('cu-name').value.trim();
    const username = document.getElementById('cu-uname').value.trim().toLowerCase();
    const password = document.getElementById('cu-pw').value;
    const roleRadio = document.querySelector('input[name="cu-role-radio"]:checked');
    const role = roleRadio ? roleRadio.value : '';
    const contact = document.getElementById('cu-contact').value.trim();
    const email = (document.getElementById('cu-email')?.value || '').trim();

    if (!role) { UI.toast('Please select a role.', 'error'); return; }
    if (!email) { UI.toast('Please enter a Gmail address for OTP and Google login verification.', 'error'); return; }

    UI.confirm('Create User', `Are you sure you want to create user "${name}"? A welcome email and verification OTP will be sent to ${email}.`, async () => {
      const btn = e.target.querySelector('[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
      try {
        const res = await API.post('/users', { name, username, password, role, contact, email, status: 'Active' });
        UI.closeModal();
        UI.toast(res.message || `User "${name}" created! Credentials and verification OTP sent.`, 'success');
        await Pages._usersPage(document.getElementById('main-content'), Auth.getSession(), 1);
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
        if (btn) { btn.disabled = false; btn.textContent = 'Create User'; }
      }
    });
  },

  showEditUserModal(userId) {
    const u = State.cache.users.find(u => u.id === userId);
    if (!u) { UI.toast('User not found. Please refresh.', 'error'); return; }
    UI.showModal(`
      <div class="modal-header">
        <h3>Edit User</h3>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>
      <form onsubmit="Pages.updateUser(event,'${userId}')" novalidate>
        <div class="form-row">
          <div class="form-group">
            <label>Full Name <span class="req">*</span></label>
            <input type="text" class="form-control" id="eu-name" value="${esc(u.name)}" required>
          </div>
          <div class="form-group">
            <label>Username</label>
            <input class="form-control" value="${esc(u.username)}" disabled>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Role <span class="req">*</span></label>
            <div style="display:flex;gap:15px;margin-top:6px;">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="radio" name="eu-role-radio" value="Admin" ${u.role === 'Admin' ? 'checked' : ''} required> Admin
              </label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="radio" name="eu-role-radio" value="Midwife" ${u.role === 'Midwife' ? 'checked' : ''}> Midwife
              </label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="radio" name="eu-role-radio" value="BHW" ${u.role === 'BHW' ? 'checked' : ''}> BHW
              </label>
            </div>
          </div>
          <div class="form-group">
            <label>Contact</label>
            <input type="text" class="form-control" id="eu-contact" value="${esc(u.contact || '')}">
          </div>
        </div>
        <div class="form-group">
          <label>Email Address <span style="font-size:0.72rem;color:var(--text-muted);font-weight:400;">(needed for email reset link)</span></label>
          <input type="email" class="form-control" id="eu-email" value="${esc(u.email || '')}" placeholder="user@example.com">
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-dark">Save Changes</button>
        </div>
      </form>`);
    if (window.lucide) lucide.createIcons();
  },

  async updateUser(e, userId) {
    e.preventDefault();
    const name = document.getElementById('eu-name').value.trim();
    const roleRadio = document.querySelector('input[name="eu-role-radio"]:checked');
    const role = roleRadio ? roleRadio.value : '';
    const contact = document.getElementById('eu-contact').value.trim();
    const email = (document.getElementById('eu-email')?.value || '').trim();

    UI.confirm('Update User', `Are you sure you want to save changes for "${name}"?`, async () => {
      const btn = e.target.querySelector('[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
      try {
        await API.put('/users/' + userId, { name, role, contact, email });
        UI.closeModal();
        UI.toast('User updated successfully!', 'success');
        await Pages._usersPage(document.getElementById('main-content'), Auth.getSession(), State.users.page);
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
        if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      }
    });
  },

  // togglePw — shared eye-toggle helper for all modals
  togglePw(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isHidden = inp.type === 'password';
    inp.type = isHidden ? 'text' : 'password';
    const icon = btn.querySelector('i[data-lucide]');
    if (icon) {
      icon.setAttribute('data-lucide', isHidden ? 'eye-off' : 'eye');
      if (window.lucide) lucide.createIcons();
    }
  },

  showResetPwModal(userId) {
    const u = State.cache.users.find(u => u.id === userId);
    if (!u) { UI.toast('User not found. Please refresh.', 'error'); return; }

    const emailActive = window.BHIS_API_FLAGS ? window.BHIS_API_FLAGS.emailEnabled : (State.cache.settings?.emailEnabled !== false);

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>Reset Password</h3>
          <p class="modal-user-name">${esc(u.name)}</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>

      ${emailActive ? `
        <!-- Two-tab toggle -->
        <div class="reset-tabs">
          <button class="reset-tab active" id="rtab-email" onclick="Pages._switchResetTab('email')">Way 1 &mdash; Email Link</button>
          <button class="reset-tab" id="rtab-temp" onclick="Pages._switchResetTab('temp')">Way 2 &mdash; Temp Password</button>
        </div>

        <!-- WAY 1: Email reset link -->
        <div id="rpanel-email">
          <div class="reset-way-desc">
            <strong>Secure Email Link</strong><br>
            A one-time reset link (expires in 25 min) is emailed directly to the user. The admin never sees the new password.
            ${u.email ? `<div class="reset-email-badge">${esc(u.email)}</div>` : '<div class="reset-warn">⚠️ No email on file. Edit the user first to add one.</div>'}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
            <button type="button" class="btn btn-dark" onclick="Pages.sendResetEmail('${u.id}')" ${!u.email ? 'disabled' : ''}>Send Reset Link</button>
          </div>
        </div>

        <!-- WAY 2: Temp password -->
        <div id="rpanel-temp" style="display:none;">
          <div class="reset-way-desc">
            <strong>Temporary Password</strong><br>
            The system generates a random secure password. The user must create a permanent password on their very next login &mdash; they cannot access any data until they do.
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
            <button type="button" class="btn btn-dark" onclick="Pages.generateTempPassword('${u.id}')">Generate Temp Password</button>
          </div>
        </div>
      ` : `
        <!-- Email disabled: only Temporary Password available -->
        <div class="alert alert-info" style="font-size:0.8rem; margin-bottom:14px;">
          ℹ️ Email API is currently disabled in System Settings. Direct email reset links are unavailable.
        </div>
        <div id="rpanel-temp">
          <div class="reset-way-desc">
            <strong>Temporary Password</strong><br>
            The system generates a random secure password. The user must create a permanent password on their very next login &mdash; they cannot access any data until they do.
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
            <button type="button" class="btn btn-dark" onclick="Pages.generateTempPassword('${u.id}')">Generate Temp Password</button>
          </div>
        </div>
      `}
    `);
    if (window.lucide) lucide.createIcons();
  },

  _switchResetTab(tab) {
    document.getElementById('rtab-email').classList.toggle('active', tab === 'email');
    document.getElementById('rtab-temp').classList.toggle('active', tab === 'temp');
    document.getElementById('rpanel-email').style.display = tab === 'email' ? '' : 'none';
    document.getElementById('rpanel-temp').style.display = tab === 'temp' ? '' : 'none';
  },

  async sendResetEmail(userId) {
    try {
      const res = await API.post('/auth/forgot-password', { userId });
      UI.closeModal();
      UI.toast(res.message || 'Reset link sent!', 'success');
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
    }
  },

  async generateTempPassword(userId) {
    const genBtn = event?.target;
    if (genBtn) { genBtn.disabled = true; genBtn.textContent = 'Generating...'; }
    try {
      const res = await API.post(`/users/${userId}/temp-password`, {});
      UI.closeModal();
      // Show the temp password in a "copy it now" modal
      UI.showModal(`
        <div class="modal-header">
          <h3>Temporary Password Generated</h3>
          <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
        </div>
        <div class="temp-pw-result">
          <div class="temp-pw-warn">
            ⚠️ This password is shown <strong>once only</strong>. Copy and share it securely with the user.
          </div>
          <div class="temp-pw-box">
            <code id="temp-pw-val">${esc(res.tempPassword)}</code>
            <button class="btn btn-outline btn-sm" onclick="Pages._copyTempPw()">Copy</button>
          </div>
          <p style="font-size:0.8rem;color:var(--text-muted);margin-top:12px;">
            The user will be <strong>forced to change this password</strong> immediately upon their next login before they can access any data.
          </p>
        </div>
        <div class="modal-footer">
          <button class="btn btn-dark" onclick="UI.closeModal()">Done</button>
        </div>
      `);
      if (window.lucide) lucide.createIcons();
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (genBtn) { genBtn.disabled = false; genBtn.textContent = 'Generate Temp Password'; }
    }
  },

  _copyTempPw() {
    const val = document.getElementById('temp-pw-val')?.textContent;
    if (!val) return;
    navigator.clipboard.writeText(val).then(() => UI.toast('Copied to clipboard!', 'success'));
  },

  async toggleUserStatus(userId) {
    const u = State.cache.users.find(u => u.id === userId);
    if (!u) { UI.toast('User not found. Please refresh.', 'error'); return; }
    const toArchive = u.status === 'Active';
    UI.confirm(
      toArchive ? 'Archive User' : 'Restore User',
      toArchive ? `Archive "${u.name}"? They will no longer be able to log in.`
        : `Restore "${u.name}"? They will regain access to the system.`,
      async () => {
        try {
          await API.put('/users/' + userId, { status: toArchive ? 'Archived' : 'Active' });
          UI.toast(`"${u.name}" ${toArchive ? 'archived' : 'restored'}.`, 'success');
          await Pages._usersPage(document.getElementById('main-content'), Auth.getSession(), State.users.page);
        } catch (err) {
          UI.toast('Error: ' + err.message, 'error');
        }
      },
      toArchive ? 'danger' : 'warning'
    );
  }
});
