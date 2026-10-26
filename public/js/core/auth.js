'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   auth.js — Client Session Management, Login, Registration, 
             First-Login OTP & Google Auth Verification, Resets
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
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Signing in...';
    try {
      const data = await API.post('/auth/login', { username: uname, password: pw });

      // First-login verification required (OTP + Google Auth)
      if (data.requiresFirstLoginVerification) {
        btn.disabled = false;
        btn.innerHTML = 'Sign In';
        Auth.showFirstLoginModal(data);
        return;
      }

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

  showFirstLoginModal(data) {
    document.getElementById('first-login-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'first-login-overlay';
    overlay.className = 'first-login-overlay';

    const userId = data.userId;
    const email = data.email || data.rawEmail || 'your registered Gmail';
    const isOtpDone = !!data.isOtpVerified;
    const isGoogleDone = !!data.isGoogleVerified;

    overlay.innerHTML = `
      <div class="first-login-card">
        <div style="text-align:center; margin-bottom: 20px;">
          <div style="width: 52px; height: 52px; background: rgba(33, 150, 243, 0.1); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 12px; color: var(--blue); font-size: 26px;">
            <i class="ph-bold ph-shield-check"></i>
          </div>
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0f172a; margin-bottom: 6px;">First-Time Login Verification</h2>
          <p style="font-size: 0.85rem; color: #64748b; line-height: 1.5; margin: 0;">
            As a first-step security requirement, you must verify your Gmail with an OTP code and complete Google Authentication.
          </p>
        </div>

        <!-- STEP 1: Gmail OTP -->
        <div class="verification-step-box ${isOtpDone ? 'completed' : 'active'}" id="fl-step-otp">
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

        <!-- STEP 2: Google Authentication -->
        <div class="verification-step-box ${isGoogleDone ? 'completed' : (isOtpDone ? 'active' : '')}" id="fl-step-google">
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

    // Render Google button if not yet completed
    if (!isGoogleDone) {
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
    document.getElementById('forgot-pw-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'forgot-pw-overlay';
    overlay.className = 'forgot-pw-overlay';

    overlay.innerHTML = `
      <div class="forgot-pw-card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px;">
          <h3 style="font-size:1.25rem; font-weight:800; color:#0f172a; margin:0;">Reset Your Password</h3>
          <button type="button" onclick="document.getElementById('forgot-pw-overlay').remove()" style="background:none; border:none; font-size:1.4rem; color:#64748b; cursor:pointer; line-height:1;">&times;</button>
        </div>

        <!-- STEP 1: Enter Username or Email -->
        <div id="fp-step-1">
          <p style="font-size:0.85rem; color:#64748b; line-height:1.5; margin-bottom:18px;">
            Enter your username or registered Gmail address. We will send a 6-digit One-Time Password (OTP) to reset your password.
          </p>

          <form onsubmit="Auth.sendForgotPasswordOtp(event)" novalidate>
            <div class="form-group">
              <label for="fp-identifier">Username or Gmail</label>
              <input type="text" id="fp-identifier" class="form-control" placeholder="e.g. username or user@gmail.com" required>
            </div>

            <div id="fp-err-1" class="alert alert-danger" style="display:none; font-size:0.82rem; padding:8px 12px; margin-bottom:14px;"></div>

            <button type="submit" class="btn btn-dark btn-full" id="fp-btn-1" style="padding:10px 16px;">
              Send Verification OTP
            </button>
          </form>
        </div>

        <!-- STEP 2: Enter OTP and New Password -->
        <div id="fp-step-2" style="display:none;">
          <p style="font-size:0.85rem; color:#64748b; line-height:1.5; margin-bottom:18px;">
            We sent a 6-digit OTP code to <strong id="fp-masked-email" style="color:#0f172a;"></strong>. Enter the OTP code and set your new password:
          </p>

          <form onsubmit="Auth.submitResetPasswordOtp(event)" novalidate>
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
                required
              >
            </div>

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

            <div id="fp-err-2" class="alert alert-danger" style="display:none; font-size:0.82rem; padding:8px 12px; margin-bottom:14px;"></div>

            <div style="display:flex; gap:10px;">
              <button type="submit" class="btn btn-dark" id="fp-btn-2" style="flex:2; padding:10px 16px;">
                Reset Password
              </button>
              <button type="button" class="btn btn-outline" id="fp-resend-btn" onclick="Auth.resendForgotPasswordOtp()" style="flex:1; padding:10px 12px; font-size:0.8rem;">
                Resend OTP
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
  },

  async sendForgotPasswordOtp(e) {
    e.preventDefault();
    const identifier = document.getElementById('fp-identifier')?.value.trim();
    const errEl = document.getElementById('fp-err-1');
    const btn = document.getElementById('fp-btn-1');

    if (errEl) errEl.style.display = 'none';

    if (!identifier) {
      if (errEl) {
        errEl.textContent = 'Please enter your username or Gmail.';
        errEl.style.display = 'block';
      }
      return;
    }

    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Sending OTP...'; }

    try {
      const res = await API.post('/auth/forgot-password-otp/send', { identifier });

      document.getElementById('fp-step-1').style.display = 'none';
      document.getElementById('fp-step-2').style.display = 'block';
      document.getElementById('fp-user-id').value = res.userId;
      const maskEl = document.getElementById('fp-masked-email');
      if (maskEl) maskEl.textContent = res.email;

      UI.toast(res.message || 'OTP sent to your Gmail!', 'success');
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Failed to send reset OTP.';
        errEl.style.display = 'block';
      }
      if (btn) { btn.disabled = false; btn.textContent = 'Send Verification OTP'; }
    }
  },

  async resendForgotPasswordOtp() {
    const identifier = document.getElementById('fp-identifier')?.value.trim();
    const btn = document.getElementById('fp-resend-btn');

    if (!identifier) return;
    if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }

    try {
      await API.post('/auth/forgot-password-otp/send', { identifier });
      UI.toast('New OTP sent to your Gmail!', 'success');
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

  async submitResetPasswordOtp(e) {
    e.preventDefault();
    const userId = document.getElementById('fp-user-id')?.value;
    const otp = document.getElementById('fp-otp-code')?.value.trim();
    const newPassword = document.getElementById('fp-new-pw')?.value;
    const confPassword = document.getElementById('fp-conf-pw')?.value;
    const errEl = document.getElementById('fp-err-2');
    const btn = document.getElementById('fp-btn-2');

    if (errEl) errEl.style.display = 'none';

    if (!otp || otp.length < 6) {
      if (errEl) { errEl.textContent = 'Please enter the 6-digit OTP code.'; errEl.style.display = 'block'; }
      return;
    }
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
      const res = await API.post('/auth/forgot-password-otp/verify-reset', {
        userId,
        otp,
        newPassword,
      });

      document.getElementById('forgot-pw-overlay')?.remove();
      UI.toast(res.message || 'Password reset successfully! Please sign in.', 'success');

      Auth.switchAuthTab('login');
      const uField = document.getElementById('login-username');
      const pField = document.getElementById('login-password');
      if (uField) {
        const idVal = document.getElementById('fp-identifier')?.value;
        if (idVal) uField.value = idVal;
      }
      if (pField) {
        pField.value = '';
        pField.focus();
      }
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Password reset failed.';
        errEl.style.display = 'block';
      }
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
