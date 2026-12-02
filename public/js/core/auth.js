'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   auth.js — Client Session Management, Login, Registration, 
             First-Login OTP & Google Auth Verification, Resets
   ================================================================ */

// ── Global API feature flags (loaded on page init) ──────────────
window.BHIS_API_FLAGS = {
  emailEnabled: true,   // default optimistic; overwritten by applyApiFlags()
  smsEnabled: true,
  googleEnabled: true,
  reCaptchaEnabled: false,
  googleCalendarEnabled: true,
};

const Auth = {
  SESSION_TIMEOUT: 20 * 60 * 1000, // 20 minutes idle auto-logout

  _apiFlagsApplied: false,
  _apiFlagsPromise: null,
  _googleButtonRendered: false,
  _recaptchaWidgetId: null,
  _idleTimerInitialized: false,
  _lastTouchTs: 0,

  /**
   * Fetch public settings, then show/hide login-page
   * UI elements depending on which APIs the admin has enabled.
   */
  applyApiFlags(force = false) {
    if (this._apiFlagsPromise && !force) return this._apiFlagsPromise;
    if (this._apiFlagsApplied && !force) return Promise.resolve();
    this._apiFlagsApplied = true;

    this._apiFlagsPromise = (async () => {
    try {
      // Always fetch fresh public flags directly from API to prevent stale localStorage cache
      let s = null;
      try {
        const res = await API.get('/settings');
        if (res && res.settings) {
          s = res.settings;
          if (window.State && window.State.cache) window.State.cache.settings = s;
          if (typeof Store !== 'undefined' && Store.set) Store.set(STORAGE.SETTINGS, s);
        }
      } catch (err) {
        console.warn('[applyApiFlags] API fetch failed, falling back to cache:', err);
      }

      if (!s) {
        s = (window.State && window.State.cache && window.State.cache.settings)
          || ((typeof Store !== 'undefined' && Store.get) ? Store.get(STORAGE.SETTINGS) : null);
      }

      const emailEnabled     = s ? (s.emailEnabled !== false) : true;
      const smsEnabled       = s ? (s.smsEnabled !== false) : true;
      const googleEnabled    = s ? (s.googleAuthEnabled !== false) : true;
      const reCaptchaEnabled = Boolean(s && s.reCaptchaEnabled && s.reCaptchaSiteKey);
      const googleCalendarEnabled = s ? (s.googleCalendarEnabled !== false) : true;

      window.BHIS_API_FLAGS.emailEnabled     = emailEnabled;
      window.BHIS_API_FLAGS.smsEnabled       = smsEnabled;
      window.BHIS_API_FLAGS.googleEnabled    = googleEnabled;
      window.BHIS_API_FLAGS.reCaptchaEnabled = reCaptchaEnabled;
      window.BHIS_API_FLAGS.googleCalendarEnabled = googleCalendarEnabled;

      // ── Forgot Password link ─────────────────────────────────
      const forgotLink = document.getElementById('forgot-pw-link');
      const canResetPw = emailEnabled || smsEnabled;
      if (forgotLink) {
        forgotLink.style.display       = canResetPw ? '' : 'none';
        forgotLink.style.pointerEvents = canResetPw ? '' : 'none';
      }

      // ── Google Sign-In button + separator ────────────────────
      const separator       = document.getElementById('google-login-separator');
      const googleContainer = document.getElementById('google-button-container');
      if (separator)       separator.style.display       = googleEnabled ? 'flex' : 'none';
      if (googleContainer) googleContainer.style.display = googleEnabled ? 'flex' : 'none';

      // Initialize Google button once if enabled
      if (googleEnabled && !this._googleButtonRendered) {
        API.get('/auth/google-config').then(g => {
          if (g && g.enabled && g.clientId) {
            Auth._renderGoogleLoginButton(g.clientId);
          }
        }).catch(() => {});
      }

      // ── Google reCAPTCHA v2 Widget ───────────────────────────
      const wrapper = document.getElementById('recaptcha-wrapper');
      if (reCaptchaEnabled) {
        if (wrapper) wrapper.style.display = 'flex';
        Auth._renderRecaptchaWidget(s.reCaptchaSiteKey);
      } else {
        if (wrapper) wrapper.style.display = 'none';
      }

      // ── Facility Logo on Login Page ─────────────────────────
      if (s && s.facilityLogo) {
        document.querySelectorAll('.login-seal-img').forEach(img => { img.src = s.facilityLogo; });
      }

      // ── Facility Location Map on Login Page ──────────────────
      const mapWrap = document.getElementById('login-facility-map-wrapper');
      const mapIframe = document.getElementById('login-map-iframe');
      const mapEnabled = s ? (s.facilityMapEnabled !== false) : true;
      if (mapWrap) {
        mapWrap.style.display = mapEnabled ? 'block' : 'none';
        if (mapEnabled && mapIframe && s && s.facilityMapEmbedUrl) {
          mapIframe.src = s.facilityMapEmbedUrl.trim();
        }
      }

    } catch (e) {
      console.warn('[applyApiFlags] Could not load API flags:', e);
    } finally {
      this._apiFlagsPromise = null;
    }
    })();
    return this._apiFlagsPromise;
  },

  toggleLoginFacilityMap(e) {
    if (e) e.preventDefault();
    const box = document.getElementById('login-map-box');
    if (!box) return;
    box.style.display = (box.style.display === 'block') ? 'none' : 'block';
  },

  /**
   * Render the official Google Identity Services (GIS) Sign-In button.
   * Uses ID Token verification (works on both localhost and Vercel without redirect_uri_mismatch).
   */
  _renderGoogleLoginButton(clientId) {
    if (this._googleButtonRendered) return;
    const container = document.getElementById('google-button-container');
    if (!container) return;

    this._googleButtonRendered = true;
    const oldCombined = document.getElementById('btn-google-oauth-combined');
    if (oldCombined) oldCombined.remove();

    // Ensure Google Identity Services script is loaded
    if (!window.google?.accounts?.id && !document.querySelector('script[src*="accounts.google.com/gsi/client"]')) {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    }

    const renderFallbackBtn = () => {
      container.innerHTML = '';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btn-google-signin';
      btn.style.cssText = 'display:inline-flex; align-items:center; justify-content:center; gap:10px; background:#ffffff; color:#3c4043; border:1px solid #dadce0; border-radius:4px; padding:10px 20px; font-family:Roboto,Inter,sans-serif; font-size:14px; font-weight:500; cursor:pointer; box-shadow:0 1px 2px rgba(0,0,0,0.08); transition:background 0.15s;';
      btn.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
        </svg>
        <span>Sign in with Google</span>
      `;
      btn.onmouseenter = () => { btn.style.background = '#f8f9fa'; };
      btn.onmouseleave = () => { btn.style.background = '#ffffff'; };
      btn.onclick = () => Auth.startGoogleOAuthWithServices(clientId);
      container.appendChild(btn);
    };

    let attempts = 0;
    const maxAttempts = 50; // 50 * 150ms = 7.5s
    const tryRenderGis = () => {
      attempts++;
      if (window.google?.accounts?.id) {
        try {
          container.innerHTML = '';
          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: (response) => {
              if (typeof window.handleGoogleLogin === 'function') {
                window.handleGoogleLogin(response);
              }
            },
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          window.google.accounts.id.renderButton(container, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'signin_with',
            shape: 'rectangular',
            width: Math.min(320, Math.max(240, (container.offsetWidth || 300))),
          });
          return;
        } catch (err) {
          console.warn('[Google Sign-In] GIS render error, using fallback:', err);
          renderFallbackBtn();
          return;
        }
      }
      if (attempts < maxAttempts) {
        setTimeout(tryRenderGis, 150);
      } else {
        renderFallbackBtn();
      }
    };
    tryRenderGis();
  },

  /**
   * Prompt to activate Google Calendar & Tasks and Google Drive OAuth tokens right after Google Sign-In
   */
  async maybePromptGoogleServicesActivation(clientId, user) {
    try {
      if (!clientId || !window.google?.accounts?.oauth2) return;
      const res = await API.get('/settings');
      const s = res?.settings || {};
      const cfg = res?.activeConfig || {};

      const needCalendar = (s.googleCalendarEnabled !== false) && !cfg.googleCalendar?.hasToken;
      const needDrive = !!s.googleDriveEnabled && !cfg.googleDrive?.hasToken;

      if (!needCalendar && !needDrive) return;

      const labels = [];
      if (needCalendar) labels.push('Google Calendar & Tasks');
      if (needDrive) labels.push('Google Drive Backup');

      setTimeout(() => {
        UI.showModal(`
          <div style="padding:10px 4px; text-align:center;">
            <div style="width:60px;height:60px;border-radius:50%;background:#f0fdf4;color:#0e382c;display:inline-flex;align-items:center;justify-content:center;font-size:1.85rem;margin-bottom:12px;border:2px solid #bbf7d0;">
              <i class="ph-bold ph-google-logo"></i>
            </div>
            <h2 style="font-family:'Outfit',sans-serif;font-size:1.3rem;font-weight:800;color:#0f172a;margin:0 0 8px;">
              Activate ${labels.join(' &amp; ')}
            </h2>
            <p style="font-size:0.86rem;color:#64748b;margin:0 0 18px;line-height:1.5;">
              You signed in with Google (<strong>${esc(user?.email || '')}</strong>). Click below to grant permission so <strong>${labels.join(' and ')}</strong> can sync automatically.
            </p>
            <div id="gservices-activate-err" style="display:none;color:#dc2626;font-size:0.82rem;font-weight:600;margin-bottom:12px;"></div>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Skip for Now</button>
              <button type="button" class="btn btn-primary" id="btn-activate-gservices" style="background:#0e382c;border-color:#0e382c;font-weight:700;">
                <i class="ph-bold ph-check-circle"></i> Authorize &amp; Activate
              </button>
            </div>
          </div>
        `);

        const btn = document.getElementById('btn-activate-gservices');
        if (btn) {
          btn.onclick = () => {
            btn.disabled = true;
            btn.innerHTML = 'Redirecting to Google...';
            Auth.startGoogleOAuthWithServices(clientId, user?.email);
          };
        }
      }, 450);
    } catch (e) {
      console.warn('maybePromptGoogleServicesActivation error:', e);
    }
  },

  /**
   * Reliable full-page Google OAuth2 redirect flow (avoids GIS popup_closed errors)
   */
  startGoogleOAuthWithServices(clientId, loginHint = '') {
    const redirectUri = window.location.origin + '/staff/login';
    const scopes = [
      'openid',
      'email',
      'profile',
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/tasks',
      'https://www.googleapis.com/auth/drive.file',
    ].join(' ');
    const state = 'bhis_oauth_' + Math.random().toString(36).slice(2);
    try {
      sessionStorage.setItem('bhis_google_oauth_state', state);
    } catch (e) {}

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      access_type: 'offline',
      scope: scopes,
      include_granted_scopes: 'true',
      prompt: 'consent',
      state,
    });
    if (loginHint) params.set('login_hint', loginHint);
    window.location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString();
  },

  /**
   * Handle ?code=... (or legacy #access_token=...) returned by Google OAuth2 redirect,
   * log in if needed, and persist refresh_token + access_token for Calendar & Drive.
   */
  async handleGoogleOAuthRedirect() {
    const search = window.location.search || '';
    const hash = window.location.hash || '';
    const searchParams = new URLSearchParams(search);
    const hashParams = new URLSearchParams(hash.replace(/^#/, ''));

    const oauthError = searchParams.get('error') || hashParams.get('error');
    if (oauthError) {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
      const errDesc = searchParams.get('error_description') || oauthError;
      const errEl = document.getElementById('login-error');
      if (errEl) {
        errEl.textContent = 'Google Sign-In failed: ' + errDesc;
        errEl.style.display = 'flex';
      }
      if (window.UI && window.UI.toast) {
        UI.toast('Google Sign-In failed: ' + errDesc, 'error');
      }
      return;
    }

    const code = searchParams.get('code');
    const accessToken = hashParams.get('access_token');
    if (!code && !accessToken) return;

    const state = code ? searchParams.get('state') : hashParams.get('state');
    const savedState = sessionStorage.getItem('bhis_google_oauth_state');
    const redirectUri = window.location.origin + '/staff/login';

    // Clean the sensitive token/code from URL immediately
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    try { sessionStorage.removeItem('bhis_google_oauth_state'); } catch (e) {}

    if (savedState && state !== savedState) return;

    try {
      // 1. If not logged in yet, sign into BHIS using the Google code (or accessToken)
      if (!Auth.getSession()) {
        const payload = code ? { code, redirectUri } : { accessToken };
        const data = await API.post('/auth/google-login', payload);
        if (data.requiresFirstLoginVerification) {
          Auth.showFirstLoginModal(data);
          return;
        }
        if (data.token && data.user) {
          Auth.setSession(data.token, data.user);
          if (data.mustChangePassword) {
            document.getElementById('login-page').style.display = 'none';
            Auth.showForceChangeModal();
            return;
          }
          await Promise.all([
            Pages.getSettings ? Pages.getSettings().catch(() => {}) : Promise.resolve(),
            Router.reloadVaccines().catch(() => {}),
          ]);
          Router.navigate(Auth.defaultRoute(data.user.role));
        }
      } else if (code) {
        await API.post('/auth/google-exchange', { code, redirectUri });
        if (window.UI && window.UI.toast) {
          UI.toast('Google Calendar & Drive connected with automatic token refresh!', 'success');
        }
        return;
      }

      if (code) {
        if (window.UI && window.UI.toast) {
          UI.toast('Google Calendar & Drive connected with automatic token refresh!', 'success');
        }
        return;
      }

      // 2. Save OAuth token for Google Calendar & Tasks + Google Drive, and clean up any old test items
      const settingsRes = await API.get('/settings');
      const s = settingsRes?.settings || {};
      const calEnabled = s.googleCalendarEnabled !== false;
      const driveEnabled = !!s.googleDriveEnabled;

      const connectedLabels = [];
      if (calEnabled) {
        await API.post('/settings/google-calendar/token', { accessToken });
        connectedLabels.push('Google Calendar & Tasks');
      }
      if (driveEnabled) {
        await API.post('/settings/google-drive/token', { accessToken });
        connectedLabels.push('Google Drive');
      }

      if (connectedLabels.length > 0) {
        await API.post('/settings/cleanup-google-tests', { accessToken }).catch(() => {});
        if (window.UI && window.UI.toast) {
          UI.toast(`${connectedLabels.join(' & ')} connected!`, 'success');
        }
      }
    } catch (err) {
      if (window.UI && window.UI.toast) {
        UI.toast('Google authorization failed: ' + err.message, 'error');
      }
    }
  },

  /**
   * Render Google reCAPTCHA v2 checkbox widget with polling for script load
   */
  _renderRecaptchaWidget(siteKey) {
    const container = document.getElementById('recaptcha-container');
    const wrapper = document.getElementById('recaptcha-wrapper');
    if (!container || !wrapper) return;

    wrapper.style.display = 'flex';

    if (this._recaptchaWidgetId !== null && container.children.length > 0) {
      return;
    }

    // Ensure the Google reCAPTCHA script is injected if not already present
    if (typeof window.grecaptcha === 'undefined' && !document.querySelector('script[src*="recaptcha/api.js"]')) {
      const s = document.createElement('script');
      s.src = 'https://www.google.com/recaptcha/api.js';
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    }

    let attempts = 0;
    const maxAttempts = 60; // 60 * 150ms = 9 seconds
    const initWidget = () => {
      attempts++;
      if (typeof window.grecaptcha !== 'undefined') {
        const renderAction = () => {
          if (this._recaptchaWidgetId !== null && container.children.length > 0) return;
          try {
            if (container.children.length > 0) container.innerHTML = '';
            this._recaptchaWidgetId = window.grecaptcha.render(container, {
              sitekey: siteKey,
              theme: 'light',
              callback: () => {
                const errEl = document.getElementById('login-error');
                if (errEl) errEl.style.display = 'none';
                const wrapperEl = document.getElementById('recaptcha-wrapper');
                if (wrapperEl) {
                  wrapperEl.classList.remove('error');
                  wrapperEl.classList.add('verified');
                }
                const statusText = document.getElementById('recaptcha-status-text');
                if (statusText) statusText.textContent = 'Verified';
              },
              'expired-callback': () => {
                const wrapperEl = document.getElementById('recaptcha-wrapper');
                if (wrapperEl) wrapperEl.classList.remove('verified');
                const statusText = document.getElementById('recaptcha-status-text');
                if (statusText) statusText.textContent = 'Verification Required';
              }
            });
          } catch (err) {
            console.warn('[reCAPTCHA] render error:', err);
          }
        };

        if (typeof window.grecaptcha.ready === 'function') {
          window.grecaptcha.ready(renderAction);
          return;
        } else if (typeof window.grecaptcha.render === 'function') {
          renderAction();
          return;
        }
      }

      if (attempts < maxAttempts) {
        setTimeout(initWidget, 150);
      } else {
        console.warn('[reCAPTCHA] Script load timed out.');
      }
    };
    initWidget();
  },

  getSession() {
    const s = sessionStorage.getItem(STORAGE.SESSION);
    if (!s) return null;
    try {
      const parsed = JSON.parse(s);
      if (parsed.lastActivity && (Date.now() - new Date(parsed.lastActivity).getTime() >= this.SESSION_TIMEOUT)) {
        sessionStorage.removeItem(STORAGE.SESSION);
        return null;
      }
      if (parsed.user && !parsed.user.loginTime) {
        parsed.user.loginTime = parsed.sessionStartedAt || parsed.user.lastLogin || parsed.lastActivity || null;
      }
      return parsed.user;
    } catch (e) {
      return null;
    }
  },

  setSession(token, user) {
    const nowIso = new Date().toISOString();
    const enrichedUser = user ? { ...user, loginTime: user.loginTime || nowIso } : user;
    sessionStorage.setItem(STORAGE.SESSION, JSON.stringify({
      token,
      user: enrichedUser,
      sessionStartedAt: nowIso,
      lastActivity: nowIso,
    }));
  },

  clearSession() { sessionStorage.removeItem(STORAGE.SESSION); },

  async syncSession() {
    const s = sessionStorage.getItem(STORAGE.SESSION);
    if (!s) return null;
    try {
      const data = JSON.parse(s);
      const res = await API.get('/auth/me');
      if (res && res.user) {
        const u = res.user;
        const freshUser = {
          id: String(u._id || u.id),
          _id: String(u._id || u.id),
          name: u.name,
          username: u.username,
          email: u.email || '',
          role: u.role,
          profession: u.profession !== undefined ? u.profession : (data.user?.profession || ''),
          permissions: u.permissions || data.user?.permissions || null,
          contact: u.contact || '',
          status: u.status,
          profilePhoto: u.profilePhotoUrl || u.profilePhoto || null,
          profilePhotoUrl: u.profilePhotoUrl || u.profilePhoto || null,
          lastLogin: u.lastLogin || data.user?.lastLogin || null,
          loginTime: data.user?.loginTime || data.sessionStartedAt || u.lastLogin || data.lastActivity || new Date().toISOString(),
        };
        const roleChanged = data.user && (data.user.role !== freshUser.role || data.user.profession !== freshUser.profession);
        data.user = freshUser;
        sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
        if (roleChanged && window.Router && window.Router.resolve) {
          window.Router.resolve();
        }
        return freshUser;
      }
    } catch (e) {}
    return null;
  },

  touch() {
    const now = Date.now();
    this._lastTouchTs = now;
    const s = sessionStorage.getItem(STORAGE.SESSION);
    if (s) {
      try {
        const data = JSON.parse(s);
        data.lastActivity = new Date(now).toISOString();
        sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
      } catch (e) { }
    }
  },

  async forceIdleLogout() {
    if (!sessionStorage.getItem(STORAGE.SESSION)) return;
    try { await API.post('/auth/logout'); } catch (e) { }
    Auth.clearSession();
    if (window.UI && typeof UI.closeModal === 'function') {
      try { UI.closeModal(); } catch (e) { }
    }
    const shell = document.getElementById('app-shell');
    const loginPage = document.getElementById('login-page');
    if (shell) shell.style.display = 'none';
    if (loginPage) loginPage.style.display = 'flex';
    const f = document.getElementById('login-form');
    if (f) f.reset();
    if (typeof grecaptcha !== 'undefined' && Auth._recaptchaWidgetId !== null) {
      try { grecaptcha.reset(Auth._recaptchaWidgetId); } catch (e) { }
    }
    const btn = document.getElementById('login-btn');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<span>Sign In to System</span> <i class="ph-bold ph-arrow-right"></i>';
    }
    if (window.UI && typeof UI.toast === 'function') {
      UI.toast('Logged out due to 20 minutes of inactivity.', 'warning', 6000);
    }
    if (window.Router && typeof Router.navigate === 'function') {
      Router.navigate('staff/login');
    }
  },

  initIdleTimeout() {
    if (this._idleTimerInitialized) return;
    this._idleTimerInitialized = true;

    const onActivity = () => {
      if (!sessionStorage.getItem(STORAGE.SESSION)) return;
      const now = Date.now();
      if (now - this._lastTouchTs >= 15000) {
        this.touch();
      }
    };

    ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach((evt) => {
      window.addEventListener(evt, onActivity, { passive: true });
    });

    const checkIdle = () => {
      const s = sessionStorage.getItem(STORAGE.SESSION);
      if (!s) return;
      try {
        const data = JSON.parse(s);
        const last = data.lastActivity ? new Date(data.lastActivity).getTime() : 0;
        if (last && (Date.now() - last >= this.SESSION_TIMEOUT)) {
          this.forceIdleLogout();
        }
      } catch (e) { }
    };

    setInterval(checkIdle, 30 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkIdle();
    });
  },

  defaultRoute(role) { return { Admin: 'admin-dashboard', Midwife: 'midwife-dashboard', BHW: 'bhw-dashboard' }[role] || 'admin-dashboard'; },

  switchAuthTab(tab) {
    const isLogin = tab === 'login';
    const btnL = document.getElementById('tab-btn-login');
    const btnR = document.getElementById('tab-btn-register');
    if (btnL && btnR) {
      btnL.classList.toggle('active', isLogin);
      btnR.classList.toggle('active', !isLogin);
      btnL.style.background = isLogin ? 'var(--bg-card)' : 'transparent';
      btnL.style.color = isLogin ? 'var(--text-primary)' : 'var(--text-muted)';
      btnL.style.boxShadow = isLogin ? 'var(--shadow-sm)' : 'none';

      btnR.style.background = !isLogin ? 'var(--bg-card)' : 'transparent';
      btnR.style.color = !isLogin ? 'var(--text-primary)' : 'var(--text-muted)';
      btnR.style.boxShadow = !isLogin ? 'var(--shadow-sm)' : 'none';
    }

    const formLogin = document.getElementById('login-form');
    const formReg = document.getElementById('register-form');
    if (formLogin) formLogin.style.display = isLogin ? 'block' : 'none';
    if (formReg) formReg.style.display = !isLogin ? 'block' : 'none';

    const errL = document.getElementById('login-error');
    const errR = document.getElementById('reg-error');
    if (errL) errL.style.display = 'none';
    if (errR) errR.style.display = 'none';
  },

  async handleRegister(e) {
    e.preventDefault();
    const name = document.getElementById('reg-name').value.trim();
    const username = document.getElementById('reg-username').value.trim().toLowerCase();
    const email = document.getElementById('reg-email').value.trim().toLowerCase();
    const roleRadio = document.querySelector('input[name="reg-role"]:checked');
    const role = roleRadio ? roleRadio.value : 'Midwife';
    const contact = document.getElementById('reg-contact').value.trim();
    const password = document.getElementById('reg-password').value;
    const confirmPassword = document.getElementById('reg-confirm-password').value;
    const errEl = document.getElementById('reg-error');
    const btn = document.getElementById('reg-btn');

    errEl.style.display = 'none';

    if (!name || !username || !email || !password) {
      errEl.textContent = 'Please fill in all required fields.';
      errEl.style.display = 'block';
      return;
    }

    if (!email.includes('@') || !email.includes('.')) {
      errEl.textContent = 'Please enter a valid Gmail / email address.';
      errEl.style.display = 'block';
      return;
    }

    if (password.length < 6) {
      errEl.textContent = 'Password must be at least 6 characters.';
      errEl.style.display = 'block';
      return;
    }

    if (password !== confirmPassword) {
      errEl.textContent = 'Passwords do not match.';
      errEl.style.display = 'block';
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Registering...';

    try {
      const data = await API.post('/auth/register', {
        name,
        username,
        email,
        role,
        contact,
        password,
      });

      btn.disabled = false;
      btn.innerHTML = 'Register &amp; Verify Account';
      UI.toast('Account registered! Verification required.', 'success');

      if (data.requiresFirstLoginVerification) {
        Auth.showFirstLoginModal(data);
      }
    } catch (err) {
      errEl.textContent = err.message || 'Registration failed.';
      errEl.style.display = 'block';
      btn.disabled = false;
      btn.innerHTML = 'Register &amp; Verify Account';
    }
  },

  async handleLogin(e) {
    e.preventDefault();
    const uname = document.getElementById('login-username').value.trim();
    const pw = document.getElementById('login-password').value;
    const errEl = document.getElementById('login-error');
    const btn = document.getElementById('login-btn');

    errEl.style.display = 'none';

    // Wait for /api/settings flags if still loading on initial page load
    if (this._apiFlagsPromise) {
      try { await this._apiFlagsPromise; } catch (_) {}
    }

    // Verify reCAPTCHA token if enabled
    let recaptchaToken = '';
    if (window.BHIS_API_FLAGS?.reCaptchaEnabled) {
      if (typeof grecaptcha !== 'undefined' && Auth._recaptchaWidgetId !== null) {
        try {
          recaptchaToken = grecaptcha.getResponse(Auth._recaptchaWidgetId);
        } catch (e) {
          recaptchaToken = '';
        }
      }
      if (!recaptchaToken) {
        const rcWrapper = document.getElementById('recaptcha-wrapper');
        if (rcWrapper) {
          rcWrapper.style.display = 'flex';
          rcWrapper.classList.add('error');
          rcWrapper.classList.remove('verified');
        }
        errEl.textContent = 'Please check the "I\'m not a robot" security box above before signing in.';
        errEl.style.display = 'flex';
        return;
      }
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Signing in...';
    try {
      const data = await API.post('/auth/login', { username: uname, password: pw, recaptchaToken });

      // First-login verification required (OTP + Google Auth)
      if (data.requiresFirstLoginVerification) {
        btn.disabled = false;
        btn.innerHTML = '<span>Sign In to System</span> <i class="ph-bold ph-arrow-right"></i>';
        Auth.showFirstLoginModal(data);
        return;
      }

      Auth.setSession(data.token, data.user);

      // Force password change on first login with temp password
      if (data.mustChangePassword) {
        document.getElementById('login-page').style.display = 'none';
        Auth.showForceChangeModal();
        btn.disabled = false;
        btn.innerHTML = '<span>Sign In to System</span> <i class="ph-bold ph-arrow-right"></i>';
        return;
      }

      // Refresh settings & vaccines non-blocking in background so dashboard opens immediately
      if (Pages.getSettings) Pages.getSettings().catch(e => console.warn(e));
      Router.reloadVaccines().catch(e => console.warn(e));

      UI.toast(`Signed in successfully! Welcome back, ${data.user.name || data.user.username}.`, 'success');

      const redirectUrl = sessionStorage.getItem('bhis_redirect_after_login');
      if (redirectUrl) {
        sessionStorage.removeItem('bhis_redirect_after_login');
        Router.navigate(redirectUrl.replace(/^\/+/, ''));
      } else {
        Router.navigate(Auth.defaultRoute(data.user.role));
      }
    } catch (err) {
      // Reset reCAPTCHA challenge on failed login attempt
      if (typeof grecaptcha !== 'undefined' && Auth._recaptchaWidgetId !== null) {
        try { grecaptcha.reset(Auth._recaptchaWidgetId); } catch (e) {}
        const rcWrapper = document.getElementById('recaptcha-wrapper');
        if (rcWrapper) rcWrapper.classList.remove('verified', 'error');
        const statusText = document.getElementById('recaptcha-status-text');
        if (statusText) statusText.textContent = 'Verification Required';
      }
      errEl.textContent = err.message || 'Invalid username or password.';
      errEl.style.display = 'flex';
      btn.disabled = false;
      btn.innerHTML = '<span>Sign In to System</span> <i class="ph-bold ph-arrow-right"></i>';
    }
  },

  showFirstLoginModal(data) {
    document.getElementById('first-login-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'first-login-overlay';
    overlay.className = 'first-login-overlay';

    const userId = data.userId;
    const email = data.email || data.rawEmail || 'your registered Gmail';
    const emailActive = data.emailEnabled !== undefined ? Boolean(data.emailEnabled) : (window.BHIS_API_FLAGS?.emailEnabled !== false);
    const googleActive = data.googleEnabled !== undefined ? Boolean(data.googleEnabled) : (window.BHIS_API_FLAGS?.googleEnabled !== false);
    const isOtpDone = !emailActive || !!data.isOtpVerified;
    const isGoogleDone = !googleActive || !!data.isGoogleVerified;

    let subMsg = 'As a first-step security requirement, you must verify your Gmail with an OTP code and complete Google Authentication.';
    if (!emailActive && googleActive) {
      subMsg = 'As a first-step security requirement, you must complete Google Authentication to verify your identity.';
    } else if (emailActive && !googleActive) {
      subMsg = 'As a first-step security requirement, you must verify your Gmail with a one-time OTP verification code.';
    }

    overlay.innerHTML = `
      <div class="first-login-card">
        <div style="text-align:center; margin-bottom: 20px;">
          <div style="width: 52px; height: 52px; background: rgba(33, 150, 243, 0.1); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 12px; color: var(--blue); font-size: 26px;">
            <i class="ph-bold ph-shield-check"></i>
          </div>
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0f172a; margin-bottom: 6px;">First-Time Login Verification</h2>
          <p style="font-size: 0.85rem; color: #64748b; line-height: 1.5; margin: 0;">
            ${subMsg}
          </p>
        </div>

        <!-- STEP 1: Gmail OTP (hidden if email service disabled) -->
        <div class="verification-step-box ${isOtpDone ? 'completed' : 'active'}" id="fl-step-otp" style="${emailActive ? '' : 'display:none;'}">
          <div class="step-header">
            <div class="step-title">
              <i class="ph-bold ${isOtpDone ? 'ph-check-circle text-success' : 'ph-envelope-simple'}" style="font-size:1.15rem; color: ${isOtpDone ? '#10b981' : '#2563eb'};"></i>
              <span>Step 1: Gmail OTP Verification</span>
            </div>
            <span class="step-badge ${isOtpDone ? 'completed' : 'active'}" id="fl-badge-otp">
              ${isOtpDone ? 'Verified ✓' : 'Required'}
            </span>
          </div>

          <div id="fl-otp-content">
            ${isOtpDone ? `
              <div style="font-size: 0.82rem; color: #047857; font-weight: 600;">
                ✓ Gmail address has been verified with OTP code.
              </div>
            ` : `
              <p style="font-size: 0.82rem; color: #475569; margin-bottom: 12px;">
                Enter the 6-digit OTP code sent to: <strong style="color:#0f172a;">${esc(email)}</strong>
              </p>
              <div style="margin-bottom: 12px;">
                <input
                  type="text"
                  id="fl-otp-input"
                  class="form-control otp-code-input"
                  maxlength="6"
                  placeholder="&bull;&bull;&bull;&bull;&bull;&bull;"
                  autocomplete="one-time-code"
                >
              </div>
              <div id="fl-otp-error" class="alert alert-danger" style="display:none; font-size:0.8rem; padding:8px 12px; margin-bottom:10px;"></div>
              <div style="display: flex; gap: 8px;">
                <button type="button" class="btn btn-dark btn-sm" id="fl-verify-otp-btn" onclick="Auth.submitFirstLoginOtp('${userId}')" style="flex: 2; padding: 9px;">
                  Verify OTP
                </button>
                <button type="button" class="btn btn-outline btn-sm" id="fl-resend-otp-btn" onclick="Auth.resendFirstLoginOtp('${userId}')" style="flex: 1; padding: 9px; font-size: 0.8rem;">
                  Resend Code
                </button>
              </div>
            `}
          </div>
        </div>

        <!-- STEP 2: Google Authentication (hidden if Google Auth disabled) -->
        <div class="verification-step-box ${isGoogleDone ? 'completed' : (isOtpDone ? 'active' : '')}" id="fl-step-google" style="${googleActive ? '' : 'display:none;'}">
          <div class="step-header">
            <div class="step-title">
              <i class="ph-bold ${isGoogleDone ? 'ph-check-circle text-success' : 'ph-google-logo'}" style="font-size:1.15rem; color: ${isGoogleDone ? '#10b981' : '#ea4335'};"></i>
              <span>Step 2: Google Authentication</span>
            </div>
            <span class="step-badge ${isGoogleDone ? 'completed' : (isOtpDone ? 'active' : 'pending')}" id="fl-badge-google">
              ${isGoogleDone ? 'Verified ✓' : 'Required'}
            </span>
          </div>

          <div id="fl-google-content">
            ${isGoogleDone ? `
              <div style="font-size: 0.82rem; color: #047857; font-weight: 600;">
                ✓ Google account identity has been verified and linked.
              </div>
            ` : `
              <p style="font-size: 0.82rem; color: #475569; margin-bottom: 14px;">
                Authenticate with your Google account to complete setup and enable Google Sign-In:
              </p>
              <div id="fl-google-btn-container" style="display:flex; justify-content:center; min-height:44px;">
                <span style="font-size:0.8rem; color:#64748b;">Loading Google Auth...</span>
              </div>
              <div id="fl-google-error" class="alert alert-danger" style="display:none; font-size:0.8rem; padding:8px 12px; margin-top:10px;"></div>
            `}
          </div>
        </div>

        <div style="margin-top: 20px; text-align: center;">
          <button type="button" class="btn btn-outline btn-full btn-sm" onclick="Auth.cancelFirstLoginModal()">
            Cancel &amp; Return to Sign In
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    // Render Google button if Google Auth is enabled and not yet completed
    if (googleActive && !isGoogleDone) {
      Auth.renderFirstLoginGoogleButton(userId);
    }
  },

  cancelFirstLoginModal() {
    document.getElementById('first-login-overlay')?.remove();
  },

  async resendFirstLoginOtp(userId) {
    const btn = document.getElementById('fl-resend-otp-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
    try {
      const res = await API.post('/auth/first-login/send-otp', { userId });
      UI.toast(res.message || 'New OTP sent to your Gmail!', 'success');
      let countdown = 60;
      if (btn) {
        btn.textContent = `Wait ${countdown}s`;
        const interval = setInterval(() => {
          countdown--;
          if (countdown <= 0) {
            clearInterval(interval);
            btn.disabled = false;
            btn.textContent = 'Resend Code';
          } else {
            btn.textContent = `Wait ${countdown}s`;
          }
        }, 1000);
      }
    } catch (err) {
      UI.toast(err.message || 'Failed to resend OTP.', 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Resend Code'; }
    }
  },

  async submitFirstLoginOtp(userId) {
    const otpInput = document.getElementById('fl-otp-input');
    const otp = otpInput ? otpInput.value.trim() : '';
    const errEl = document.getElementById('fl-otp-error');
    const btn = document.getElementById('fl-verify-otp-btn');

    if (errEl) errEl.style.display = 'none';

    if (!otp || otp.length < 6) {
      if (errEl) {
        errEl.textContent = 'Please enter the 6-digit OTP code.';
        errEl.style.display = 'block';
      }
      return;
    }

    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Verifying...'; }

    try {
      const res = await API.post('/auth/first-login/verify-otp', { userId, otp });

      if (res.complete && res.token && res.user) {
        // Both verified!
        Auth.setSession(res.token, res.user);
        document.getElementById('first-login-overlay')?.remove();
        UI.toast('Verification complete! Welcome to BHIS.', 'success');
        await Promise.all([
          Pages.getSettings ? Pages.getSettings().catch(() => {}) : Promise.resolve(),
          Router.reloadVaccines().catch(() => {})
        ]);
        Router.navigate(Auth.defaultRoute(res.user.role));
        return;
      }

      // Step 1 done, update UI
      UI.toast(res.message || 'OTP verified! Now complete Google Auth.', 'info');
      const stepOtp = document.getElementById('fl-step-otp');
      const badgeOtp = document.getElementById('fl-badge-otp');
      const contentOtp = document.getElementById('fl-otp-content');
      if (stepOtp) { stepOtp.className = 'verification-step-box completed'; }
      if (badgeOtp) { badgeOtp.className = 'step-badge completed'; badgeOtp.textContent = 'Verified ✓'; }
      if (contentOtp) { contentOtp.innerHTML = '<div style="font-size:0.82rem; color:#047857; font-weight:600;">✓ Gmail address verified with OTP.</div>'; }

      const stepGoogle = document.getElementById('fl-step-google');
      const badgeGoogle = document.getElementById('fl-badge-google');
      if (stepGoogle) stepGoogle.className = 'verification-step-box active';
      if (badgeGoogle) { badgeGoogle.className = 'step-badge active'; badgeGoogle.textContent = 'Required'; }

      Auth.renderFirstLoginGoogleButton(userId);
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'OTP verification failed.';
        errEl.style.display = 'block';
      }
      if (btn) { btn.disabled = false; btn.textContent = 'Verify OTP'; }
    }
  },

  renderFirstLoginGoogleButton(userId) {
    const container = document.getElementById('fl-google-btn-container');
    if (!container) return;

    API.get('/auth/google-config').then(cfg => {
      if (cfg.enabled === false) {
        container.innerHTML = '<span style="color:#64748b;font-size:0.82rem;font-weight:600;">Google verification is disabled by system administrator (bypassed).</span>';
        const badge = document.getElementById('fl-badge-google');
        if (badge) {
          badge.className = 'step-badge completed';
          badge.textContent = 'Disabled ✓';
        }
        return;
      }
      if (!cfg.clientId) {
        container.innerHTML = '<span style="color:#ef4444;font-size:0.8rem;">Google Client ID not configured.</span>';
        return;
      }

      const initBtn = () => {
        if (window.google && window.google.accounts) {
          window.google.accounts.id.initialize({
            client_id: cfg.clientId,
            callback: async (resp) => {
              await Auth.submitFirstLoginGoogle(userId, resp.credential);
            }
          });
          container.innerHTML = '';
          window.google.accounts.id.renderButton(
            container,
            { theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular' }
          );
        } else {
          setTimeout(initBtn, 100);
        }
      };
      initBtn();
    }).catch(e => {
      container.innerHTML = '<span style="color:#ef4444;font-size:0.8rem;">Failed to initialize Google button.</span>';
    });
  },

  async submitFirstLoginGoogle(userId, token) {
    const errEl = document.getElementById('fl-google-error');
    if (errEl) errEl.style.display = 'none';

    try {
      const res = await API.post('/auth/first-login/verify-google', { userId, token });

      if (res.complete && res.token && res.user) {
        // Both verified!
        Auth.setSession(res.token, res.user);
        document.getElementById('first-login-overlay')?.remove();
        UI.toast('Verification complete! Welcome to BHIS.', 'success');
        await Promise.all([
          Pages.getSettings ? Pages.getSettings().catch(() => {}) : Promise.resolve(),
          Router.reloadVaccines().catch(() => {})
        ]);
        Router.navigate(Auth.defaultRoute(res.user.role));
        return;
      }

      // Google done, update UI
      UI.toast(res.message || 'Google verified! Please enter your Gmail OTP.', 'info');
      const stepGoogle = document.getElementById('fl-step-google');
      const badgeGoogle = document.getElementById('fl-badge-google');
      const contentGoogle = document.getElementById('fl-google-content');
      if (stepGoogle) stepGoogle.className = 'verification-step-box completed';
      if (badgeGoogle) { badgeGoogle.className = 'step-badge completed'; badgeGoogle.textContent = 'Verified ✓'; }
      if (contentGoogle) contentGoogle.innerHTML = '<div style="font-size:0.82rem; color:#047857; font-weight:600;">✓ Google account verified and linked.</div>';
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Google verification failed.';
        errEl.style.display = 'block';
      }
    }
  },

  showForgotPasswordModal(e) {
    if (e) e.preventDefault();

    const emailEnabled = window.BHIS_API_FLAGS ? (window.BHIS_API_FLAGS.emailEnabled !== false) : true;
    const smsEnabled = window.BHIS_API_FLAGS ? (window.BHIS_API_FLAGS.smsEnabled !== false) : true;

    // Guard: block only if both email and SMS APIs are disabled by admin
    if (!emailEnabled && !smsEnabled) {
      UI.toast('Forgot Password is unavailable — both Email and SMS notifications are currently disabled by the administrator.', 'error');
      return;
    }

    const defaultChannel = smsEnabled ? 'sms' : 'email';

    document.getElementById('forgot-pw-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'forgot-pw-overlay';
    overlay.className = 'forgot-pw-overlay';

    overlay.innerHTML = `
      <div class="forgot-pw-card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
          <h3 style="font-size:1.25rem; font-weight:800; color:#0f172a; margin:0;">Reset Your Password</h3>
          <button type="button" onclick="document.getElementById('forgot-pw-overlay').remove()" style="background:none; border:none; font-size:1.4rem; color:#64748b; cursor:pointer; line-height:1;">&times;</button>
        </div>

        <!-- STEP 1: Choose SMS or Email & Enter Account Info -->
        <div id="fp-step-1">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; background:#f1f5f9; padding:5px; border-radius:10px; margin-bottom:16px;">
            <button
              type="button"
              id="fp-tab-sms"
              onclick="Auth.switchForgotChannel('sms')"
              ${!smsEnabled ? 'disabled title="SMS API is disabled in Settings"' : ''}
              style="border:none; border-radius:8px; padding:9px 10px; font-size:0.82rem; font-weight:700; cursor:${smsEnabled ? 'pointer' : 'not-allowed'}; display:flex; align-items:center; justify-content:center; gap:6px; transition:all 0.18s; ${defaultChannel === 'sms' ? 'background:#0e382c; color:#ffffff; box-shadow:0 2px 6px rgba(14,56,44,0.18);' : 'background:transparent; color:#475569;'}"
            >
              <i class="ph-bold ph-device-mobile"></i> Via SMS (Mobile)
            </button>
            <button
              type="button"
              id="fp-tab-email"
              onclick="Auth.switchForgotChannel('email')"
              ${!emailEnabled ? 'disabled title="Email API is disabled in Settings"' : ''}
              style="border:none; border-radius:8px; padding:9px 10px; font-size:0.82rem; font-weight:700; cursor:${emailEnabled ? 'pointer' : 'not-allowed'}; display:flex; align-items:center; justify-content:center; gap:6px; transition:all 0.18s; ${defaultChannel === 'email' ? 'background:#0e382c; color:#ffffff; box-shadow:0 2px 6px rgba(14,56,44,0.18);' : 'background:transparent; color:#475569;'}"
            >
              <i class="ph-bold ph-envelope-simple"></i> Via Gmail OTP
            </button>
          </div>

          <input type="hidden" id="fp-channel" value="${defaultChannel}">

          <p id="fp-step1-desc" style="font-size:0.84rem; color:#64748b; line-height:1.5; margin-bottom:16px;">
            ${defaultChannel === 'sms'
              ? 'Enter your username and mobile number. We will text a 6-digit One-Time Password (OTP) via SMS to reset your password.'
              : 'Enter your username or registered Gmail address. We will send a 6-digit One-Time Password (OTP) to reset your password.'}
          </p>

          <form onsubmit="Auth.sendForgotPasswordOtp(event)" novalidate>
            <div class="form-group">
              <label id="fp-identifier-label" for="fp-identifier">${defaultChannel === 'sms' ? 'Username (or Registered Email)' : 'Username or Gmail'}</label>
              <input type="text" id="fp-identifier" class="form-control" placeholder="${defaultChannel === 'sms' ? 'e.g. admin or midwife' : 'e.g. username or user@gmail.com'}" required>
            </div>

            <div class="form-group" id="fp-phone-group" style="display:${defaultChannel === 'sms' ? 'block' : 'none'};">
              <label for="fp-phone">Mobile Number (for SMS OTP)</label>
              <input type="tel" id="fp-phone" class="form-control" placeholder="e.g. 09972839222" inputmode="tel">
              <small style="display:block; margin-top:4px; font-size:0.75rem; color:#64748b;">
                Enter your 11-digit Philippine mobile number (Smart / Globe / DITO).
              </small>
            </div>

            <div id="fp-err-1" class="alert alert-danger" style="display:none; font-size:0.82rem; padding:8px 12px; margin-bottom:14px;"></div>

            <button type="submit" class="btn btn-dark btn-full" id="fp-btn-1" style="padding:10px 16px;">
              ${defaultChannel === 'sms' ? 'Send SMS Verification OTP' : 'Send Email Verification OTP'}
            </button>
          </form>
        </div>

        <!-- STEP 2: Enter OTP only -->
        <div id="fp-step-2" style="display:none;">
          <p style="font-size:0.85rem; color:#64748b; line-height:1.5; margin-bottom:8px;">
            We sent a 6-digit OTP code via <span id="fp-sent-via-label" style="font-weight:700; color:#0e382c;">SMS</span> to <strong id="fp-masked-email" style="color:#0f172a;"></strong>.
          </p>
          <p style="font-size:0.82rem; color:#64748b; margin-bottom:18px;">Enter the 6-digit code below to verify your identity first.</p>

          <form onsubmit="Auth.submitVerifyOtp(event)" novalidate>
            <input type="hidden" id="fp-user-id">

            <div class="form-group">
              <label for="fp-otp-code">6-Digit Verification Code</label>
              <input
                type="text"
                id="fp-otp-code"
                class="form-control otp-code-input"
                maxlength="6"
                placeholder="&bull;&bull;&bull;&bull;&bull;&bull;"
                autocomplete="one-time-code"
                inputmode="numeric"
                required
              >
            </div>

            <div id="fp-err-2" class="alert alert-danger" style="display:none; font-size:0.82rem; padding:8px 12px; margin-bottom:14px;"></div>

            <div style="display:flex; gap:10px;">
              <button type="submit" class="btn btn-dark" id="fp-btn-2" style="flex:2; padding:10px 16px;">
                Verify OTP
              </button>
              <button type="button" class="btn btn-outline" id="fp-resend-btn" onclick="Auth.resendForgotPasswordOtp()" style="flex:1; padding:10px 12px; font-size:0.8rem;">
                Resend OTP
              </button>
            </div>
          </form>
        </div>

        <!-- STEP 3: Set New Password (only after OTP verified) -->
        <div id="fp-step-3" style="display:none;">
          <p style="font-size:0.85rem; color:#64748b; line-height:1.5; margin-bottom:18px;">
            ✅ OTP verified! Now set your new password.
          </p>

          <form onsubmit="Auth.submitResetPasswordOtp(event)" novalidate>
            <input type="hidden" id="fp-reset-token">

            <div class="form-group">
              <label for="fp-new-pw">New Password (Min. 6 characters)</label>
              <div style="position: relative;">
                <input type="password" id="fp-new-pw" class="form-control" placeholder="Enter new password" minlength="6" required style="padding-right: 40px;">
                <button type="button" onclick="const p = document.getElementById('fp-new-pw'); const i = this.querySelector('i'); if (p.type === 'password') { p.type = 'text'; i.classList.replace('ph-eye-slash', 'ph-eye'); } else { p.type = 'password'; i.classList.replace('ph-eye', 'ph-eye-slash'); }" style="position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: none; border: none; padding: 0; color: var(--gray-500); cursor: pointer; display: flex;" aria-label="Toggle password visibility">
                  <i class="ph-bold ph-eye-slash" style="font-size: 1.1rem;"></i>
                </button>
              </div>
            </div>

            <div class="form-group">
              <label for="fp-conf-pw">Confirm New Password</label>
              <div style="position: relative;">
                <input type="password" id="fp-conf-pw" class="form-control" placeholder="Confirm new password" minlength="6" required style="padding-right: 40px;">
                <button type="button" onclick="const p = document.getElementById('fp-conf-pw'); const i = this.querySelector('i'); if (p.type === 'password') { p.type = 'text'; i.classList.replace('ph-eye-slash', 'ph-eye'); } else { p.type = 'password'; i.classList.replace('ph-eye', 'ph-eye-slash'); }" style="position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: none; border: none; padding: 0; color: var(--gray-500); cursor: pointer; display: flex;" aria-label="Toggle password visibility">
                  <i class="ph-bold ph-eye-slash" style="font-size: 1.1rem;"></i>
                </button>
              </div>
            </div>

            <div id="fp-err-3" class="alert alert-danger" style="display:none; font-size:0.82rem; padding:8px 12px; margin-bottom:14px;"></div>

            <button type="submit" class="btn btn-dark btn-full" id="fp-btn-3" style="padding:10px 16px;">
              Reset Password
            </button>
          </form>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
  },

  switchForgotChannel(channel) {
    const chInput = document.getElementById('fp-channel');
    if (chInput) chInput.value = channel;

    const tabSms = document.getElementById('fp-tab-sms');
    const tabEmail = document.getElementById('fp-tab-email');
    const descEl = document.getElementById('fp-step1-desc');
    const labelEl = document.getElementById('fp-identifier-label');
    const idInput = document.getElementById('fp-identifier');
    const phoneGroup = document.getElementById('fp-phone-group');
    const btn1 = document.getElementById('fp-btn-1');
    const errEl = document.getElementById('fp-err-1');

    if (errEl) errEl.style.display = 'none';

    if (channel === 'sms') {
      if (tabSms) {
        tabSms.style.background = '#0e382c';
        tabSms.style.color = '#ffffff';
        tabSms.style.boxShadow = '0 2px 6px rgba(14,56,44,0.18)';
      }
      if (tabEmail) {
        tabEmail.style.background = 'transparent';
        tabEmail.style.color = '#475569';
        tabEmail.style.boxShadow = 'none';
      }
      if (descEl) descEl.textContent = 'Enter your username and mobile number. We will text a 6-digit One-Time Password (OTP) via SMS to reset your password.';
      if (labelEl) labelEl.textContent = 'Username (or Registered Email)';
      if (idInput) idInput.placeholder = 'e.g. admin or midwife';
      if (phoneGroup) phoneGroup.style.display = 'block';
      if (btn1) btn1.textContent = 'Send SMS Verification OTP';
    } else {
      if (tabEmail) {
        tabEmail.style.background = '#0e382c';
        tabEmail.style.color = '#ffffff';
        tabEmail.style.boxShadow = '0 2px 6px rgba(14,56,44,0.18)';
      }
      if (tabSms) {
        tabSms.style.background = 'transparent';
        tabSms.style.color = '#475569';
        tabSms.style.boxShadow = 'none';
      }
      if (descEl) descEl.textContent = 'Enter your username or registered Gmail address. We will send a 6-digit One-Time Password (OTP) to reset your password.';
      if (labelEl) labelEl.textContent = 'Username or Gmail';
      if (idInput) idInput.placeholder = 'e.g. username or user@gmail.com';
      if (phoneGroup) phoneGroup.style.display = 'none';
      if (btn1) btn1.textContent = 'Send Email Verification OTP';
    }
  },

  async sendForgotPasswordOtp(e) {
    e.preventDefault();
    const channel = document.getElementById('fp-channel')?.value || 'email';
    const identifier = document.getElementById('fp-identifier')?.value.trim();
    const phone = document.getElementById('fp-phone')?.value.trim() || '';
    const errEl = document.getElementById('fp-err-1');
    const btn = document.getElementById('fp-btn-1');

    if (errEl) errEl.style.display = 'none';

    if (!identifier && !phone) {
      if (errEl) {
        errEl.textContent = channel === 'sms'
          ? 'Please enter your username and mobile number.'
          : 'Please enter your username or Gmail.';
        errEl.style.display = 'block';
      }
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner"></span> ${channel === 'sms' ? 'Sending SMS OTP...' : 'Sending Email OTP...'}`;
    }

    try {
      const res = await API.post('/auth/forgot-password-otp/send', { identifier, channel, phone });

      document.getElementById('fp-step-1').style.display = 'none';
      document.getElementById('fp-step-2').style.display = 'block';
      document.getElementById('fp-user-id').value = res.userId;
      const maskEl = document.getElementById('fp-masked-email');
      if (maskEl) maskEl.textContent = res.target || res.email;
      const viaEl = document.getElementById('fp-sent-via-label');
      if (viaEl) viaEl.textContent = (res.channel === 'sms' || channel === 'sms') ? 'SMS' : 'Gmail';

      UI.toast(res.message || (channel === 'sms' ? 'OTP sent via SMS!' : 'OTP sent to your Gmail!'), 'success');
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Failed to send reset OTP.';
        errEl.style.display = 'block';
      }
      if (btn) {
        btn.disabled = false;
        btn.textContent = channel === 'sms' ? 'Send SMS Verification OTP' : 'Send Email Verification OTP';
      }
    }
  },

  async resendForgotPasswordOtp() {
    const channel = document.getElementById('fp-channel')?.value || 'email';
    const identifier = document.getElementById('fp-identifier')?.value.trim();
    const phone = document.getElementById('fp-phone')?.value.trim() || '';
    const btn = document.getElementById('fp-resend-btn');

    if (!identifier && !phone) return;
    if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }

    try {
      await API.post('/auth/forgot-password-otp/send', { identifier, channel, phone });
      UI.toast(channel === 'sms' ? 'New OTP sent via SMS!' : 'New OTP sent to your Gmail!', 'success');
      let countdown = 60;
      if (btn) {
        btn.textContent = `Wait ${countdown}s`;
        const interval = setInterval(() => {
          countdown--;
          if (countdown <= 0) {
            clearInterval(interval);
            btn.disabled = false;
            btn.textContent = 'Resend OTP';
          } else {
            btn.textContent = `Wait ${countdown}s`;
          }
        }, 1000);
      }
    } catch (err) {
      UI.toast(err.message || 'Failed to resend OTP.', 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Resend OTP'; }
    }
  },

  // Step 2: Verify OTP only — called by fp-step-2 form
  async submitVerifyOtp(e) {
    e.preventDefault();
    const userId = document.getElementById('fp-user-id')?.value;
    const otp = document.getElementById('fp-otp-code')?.value.trim();
    const channel = document.getElementById('fp-channel')?.value || 'email';
    const errEl = document.getElementById('fp-err-2');
    const btn = document.getElementById('fp-btn-2');

    if (errEl) errEl.style.display = 'none';

    if (!otp || otp.length < 6) {
      if (errEl) { errEl.textContent = 'Please enter the 6-digit OTP code.'; errEl.style.display = 'block'; }
      return;
    }

    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Verifying...'; }

    try {
      const res = await API.post('/auth/forgot-password-otp/verify-otp', { userId, otp, channel });

      // Store the short-lived reset token then advance to Step 3
      document.getElementById('fp-reset-token').value = res.resetToken;
      document.getElementById('fp-step-2').style.display = 'none';
      document.getElementById('fp-step-3').style.display = 'block';
      document.getElementById('fp-new-pw')?.focus();
      UI.toast('OTP verified! Please set your new password.', 'success');
    } catch (err) {
      if (errEl) { errEl.textContent = err.message || 'Invalid OTP code.'; errEl.style.display = 'block'; }
      if (btn) { btn.disabled = false; btn.textContent = 'Verify OTP'; }
    }
  },

  // Step 3: Set new password — called by fp-step-3 form
  async submitResetPasswordOtp(e) {
    e.preventDefault();
    const resetToken = document.getElementById('fp-reset-token')?.value;
    const newPassword = document.getElementById('fp-new-pw')?.value;
    const confPassword = document.getElementById('fp-conf-pw')?.value;
    const errEl = document.getElementById('fp-err-3');
    const btn = document.getElementById('fp-btn-3');

    if (errEl) errEl.style.display = 'none';

    if (!newPassword || newPassword.length < 6) {
      if (errEl) { errEl.textContent = 'New password must be at least 6 characters.'; errEl.style.display = 'block'; }
      return;
    }
    if (newPassword !== confPassword) {
      if (errEl) { errEl.textContent = 'Passwords do not match.'; errEl.style.display = 'block'; }
      return;
    }

    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Resetting...'; }

    try {
      const res = await API.post('/auth/forgot-password-otp/do-reset', { resetToken, newPassword });

      document.getElementById('forgot-pw-overlay')?.remove();
      UI.toast(res.message || 'Password reset successfully! Please sign in.', 'success');

      Auth.switchAuthTab('login');
      const uField = document.getElementById('login-username');
      const pField = document.getElementById('login-password');
      if (uField) {
        const idVal = document.getElementById('fp-identifier')?.value;
        if (idVal) uField.value = idVal;
      }
      if (pField) { pField.value = ''; pField.focus(); }
    } catch (err) {
      if (errEl) { errEl.textContent = err.message || 'Password reset failed. Session may have expired — please start over.'; errEl.style.display = 'block'; }
      if (btn) { btn.disabled = false; btn.textContent = 'Reset Password'; }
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
    Router.navigate('staff/login');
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

      if (typeof grecaptcha !== 'undefined' && Auth._recaptchaWidgetId !== null) {
        try { grecaptcha.reset(Auth._recaptchaWidgetId); } catch (e) {}
      }

      const btn = document.getElementById('login-btn');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<span>Sign In to System</span> <i class="ph-bold ph-arrow-right"></i>';
      }

      Router.navigate('staff/login');

      // Refresh public API flags and ensure reCAPTCHA widget is ready on login card
      Auth.applyApiFlags(true).catch(() => {});
    }, 'logout');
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
      Router.navigate('staff/login');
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
        <button type="button" class="btn btn-outline" style="width:100%;margin-top:10px;" onclick="Router.navigate('staff/login');document.getElementById('force-pw-overlay').remove()">Cancel</button>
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
      await API.post('/auth/reset-via-token', { userId: uid, token, newPassword: newPw });

      document.getElementById('force-pw-overlay')?.remove();
      UI.toast('Password reset successfully! You can now sign in.', 'success');
      Router.navigate('staff/login');
    } catch (err) {
      errEl.textContent = err.message || 'Error saving password. Link may have expired.';
      errEl.style.display = 'block';
      btn.disabled = false; btn.textContent = 'Update Password';
    }
  }
};

window.toggleLoginFacilityMap = (e) => Auth.toggleLoginFacilityMap(e);

window.Auth = Auth;
Auth.initIdleTimeout();
