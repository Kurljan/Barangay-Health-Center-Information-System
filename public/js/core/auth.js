'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   auth.js — Client Session Management, Login, Logout, Password Resets
   ================================================================ */

const Auth = {
  SESSION_TIMEOUT: 30 * 60 * 1000,

  getSession() {
    const s = sessionStorage.getItem(STORAGE.SESSION);
    if (!s) return null;
    return JSON.parse(s).user;
  },

  setSession(token, user) {
    sessionStorage.setItem(STORAGE.SESSION, JSON.stringify({ token, user, lastActivity: new Date().toISOString() }));
  },

  clearSession() { sessionStorage.removeItem(STORAGE.SESSION); },

  touch() {
    const s = sessionStorage.getItem(STORAGE.SESSION);
    if (s) {
      try {
        const data = JSON.parse(s);
        data.lastActivity = new Date().toISOString();
        sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
      } catch (e) { }
    }
  },

  defaultRoute(role) { return { Admin: 'admin-dashboard', Midwife: 'midwife-dashboard', BHW: 'bhw-dashboard' }[role] || 'admin-dashboard'; },

  async handleLogin(e) {
    e.preventDefault();
    const uname = document.getElementById('login-username').value.trim();
    const pw = document.getElementById('login-password').value;
    const errEl = document.getElementById('login-error');
    const btn = document.getElementById('login-btn');

    errEl.style.display = 'none';
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Signing in...';
    try {
      const data = await API.post('/auth/login', { username: uname, password: pw });

      Auth.setSession(data.token, data.user);

      // Force password change on first login with temp password
      if (data.mustChangePassword) {
        document.getElementById('login-page').style.display = 'none';
        Auth.showForceChangeModal();
        btn.disabled = false;
        btn.innerHTML = 'Sign In';
        return;
      }

      await Promise.all([
        Pages.getSettings ? Pages.getSettings().catch(e => console.warn(e)) : Promise.resolve(),
        Router.reloadVaccines().catch(e => console.warn(e))
      ]);
      Router.navigate(Auth.defaultRoute(data.user.role));
    } catch (err) {
      errEl.textContent = err.message || 'Invalid username or password.';
      errEl.style.display = 'flex';
      btn.disabled = false;
      btn.innerHTML = 'Sign In';
    }
  },

  showForceChangeModal() {
    const overlay = document.createElement('div');
    overlay.id = 'force-pw-overlay';
    overlay.innerHTML = `
      <div class="force-pw-card">
        <div class="force-pw-icon">&#x1F512;</div>
        <h2>Set Your Password</h2>
        <p>You logged in with a temporary password. You must set a permanent password before continuing.</p>
        <form id="force-pw-form" onsubmit="Auth.submitForceChange(event)" novalidate>
          <div class="form-group">
            <label>New Password <span class="req">*</span></label>
            <div class="pw-input-wrap">
              <input type="password" class="form-control" id="fcp-new" required minlength="6" placeholder="At least 6 characters" autocomplete="new-password">
              <button type="button" class="pw-eye-btn" onclick="Pages.togglePw('fcp-new', this)" tabindex="-1"><i data-lucide="eye"></i></button>
            </div>
          </div>
          <div class="form-group">
            <label>Confirm Password <span class="req">*</span></label>
            <div class="pw-input-wrap">
              <input type="password" class="form-control" id="fcp-confirm" required placeholder="Repeat new password">
              <button type="button" class="pw-eye-btn" onclick="Pages.togglePw('fcp-confirm', this)" tabindex="-1"><i data-lucide="eye"></i></button>
            </div>
          </div>
          <div id="fcp-error" class="alert alert-danger" style="display:none;margin-bottom:14px;"></div>
          <button type="submit" class="btn btn-dark" id="fcp-btn" style="width:100%;padding:11px;">Set Password &amp; Continue</button>
        </form>
        <button class="btn btn-outline" style="width:100%;margin-top:10px;" onclick="Auth.cancelForceChange()">Cancel &mdash; Sign Out</button>
      </div>
    `;
    document.body.appendChild(overlay);
    if (window.lucide) lucide.createIcons();
  },

  async submitForceChange(e) {
    e.preventDefault();
    const newPw = document.getElementById('fcp-new').value;
    const confPw = document.getElementById('fcp-confirm').value;
    const errEl = document.getElementById('fcp-error');
    const btn = document.getElementById('fcp-btn');
    errEl.style.display = 'none';
    if (newPw.length < 6) { errEl.textContent = 'Password must be at least 6 characters.'; errEl.style.display = 'block'; return; }
    if (newPw !== confPw) { errEl.textContent = 'Passwords do not match.'; errEl.style.display = 'block'; return; }
    btn.disabled = true; btn.textContent = 'Saving...';
    try {
      await API.put('/auth/force-change-password', { newPassword: newPw });
      const sess = Auth.getSession();
      if (sess) { sess.mustChangePassword = false; }
      document.getElementById('force-pw-overlay')?.remove();
      UI.toast('Password set! Welcome to BHIS.', 'success');
      Router.navigate(Auth.defaultRoute(Auth.getSession()?.role));
    } catch (err) {
      errEl.textContent = err.message || 'Error saving password. Try again.';
      errEl.style.display = 'block';
      btn.disabled = false; btn.textContent = 'Set Password & Continue';
    }
  },

  cancelForceChange() {
    Auth.clearSession();
    document.getElementById('force-pw-overlay')?.remove();
    document.getElementById('login-page').style.display = 'flex';
    const btn = document.getElementById('login-btn');
    if (btn) { btn.disabled = false; btn.innerHTML = 'Sign In'; }
  },

  async logout() {
    UI.confirm('Sign Out', 'Are you sure you want to log out of BHIS?', async () => {
      try { await API.post('/auth/logout'); } catch (e) { }
      Auth.clearSession();
      document.getElementById('app-shell').style.display = 'none';
      document.getElementById('login-page').style.display = 'flex';
      const f = document.getElementById('login-form');
      if (f) f.reset();

      const errEl = document.getElementById('login-error');
      if (errEl) errEl.style.display = 'none';

      const btn = document.getElementById('login-btn');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = 'Sign In';
      }

      window.location.hash = '';
    }, 'warning');
  },

  async changePw(oldPw, newPw) {
    try {
      await API.put('/auth/change-password', { currentPassword: oldPw, newPassword: newPw });
      return true;
    } catch (e) {
      return false;
    }
  },

  renderResetPasswordPage(qs) {
    const params = new URLSearchParams(qs);
    const token = params.get('token');
    const uid = params.get('uid');

    if (!token || !uid) {
      UI.toast('Invalid password reset link.', 'error');
      window.location.hash = '';
      return;
    }

    const overlay = document.createElement('div');
    overlay.id = 'force-pw-overlay';
    overlay.innerHTML = `
      <div class="force-pw-card">
        <div class="force-pw-icon">&#x1F512;</div>
        <h2>Reset Your Password</h2>
        <p>Please enter your new password below.</p>
        <form id="reset-pw-form" onsubmit="Auth.submitResetPassword(event, '${token}', '${uid}')" novalidate>
          <div class="form-group">
            <label>New Password <span class="req">*</span></label>
            <div class="pw-input-wrap">
              <input type="password" class="form-control" id="reset-new" required minlength="6" placeholder="At least 6 characters" autocomplete="new-password">
              <button type="button" class="pw-eye-btn" onclick="Pages.togglePw('reset-new', this)" tabindex="-1"><i data-lucide="eye"></i></button>
            </div>
          </div>
          <div class="form-group">
            <label>Confirm Password <span class="req">*</span></label>
            <div class="pw-input-wrap">
              <input type="password" class="form-control" id="reset-confirm" required placeholder="Repeat new password">
              <button type="button" class="pw-eye-btn" onclick="Pages.togglePw('reset-confirm', this)" tabindex="-1"><i data-lucide="eye"></i></button>
            </div>
          </div>
          <div id="reset-error" class="alert alert-danger" style="display:none;margin-bottom:14px;"></div>
          <button type="submit" class="btn btn-dark" id="reset-btn" style="width:100%;padding:11px;">Update Password</button>
        </form>
        <button type="button" class="btn btn-outline" style="width:100%;margin-top:10px;" onclick="window.location.hash='';document.getElementById('force-pw-overlay').remove()">Cancel</button>
      </div>
    `;
    document.body.appendChild(overlay);
    if (window.lucide) lucide.createIcons();
  },

  async submitResetPassword(e, token, uid) {
    e.preventDefault();
    const newPw = document.getElementById('reset-new').value;
    const confPw = document.getElementById('reset-confirm').value;
    const errEl = document.getElementById('reset-error');
    const btn = document.getElementById('reset-btn');
    errEl.style.display = 'none';
    if (newPw.length < 6) { errEl.textContent = 'Password must be at least 6 characters.'; errEl.style.display = 'block'; return; }
    if (newPw !== confPw) { errEl.textContent = 'Passwords do not match.'; errEl.style.display = 'block'; return; }
    btn.disabled = true; btn.textContent = 'Saving...';
    try {
      await fetch('/api/auth/reset-via-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uid, token, newPassword: newPw })
      }).then(async r => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Failed to reset password');
      });

      document.getElementById('force-pw-overlay')?.remove();
      UI.toast('Password reset successfully! You can now sign in.', 'success');
      window.location.hash = ''; // Back to login page
    } catch (err) {
      errEl.textContent = err.message || 'Error saving password. Link may have expired.';
      errEl.style.display = 'block';
      btn.disabled = false; btn.textContent = 'Update Password';
    }
  }
};

window.Auth = Auth;
