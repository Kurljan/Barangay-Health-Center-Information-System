'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   app.js — Core Application Entry Point & Client Bootstrap
   ================================================================ */

/**
 * Handle Google Identity Services response callback
 */
window.handleGoogleLogin = async function (response) {
  const errEl = document.getElementById('login-error');
  const btn = document.getElementById('login-btn');
  try {
    errEl.style.display = 'none';
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Authenticating...';

    const data = await API.post('/auth/google-login', { token: response.credential });

    if (data.requiresFirstLoginVerification) {
      btn.disabled = false;
      btn.innerHTML = 'Sign In';
      Auth.showFirstLoginModal(data);
      return;
    }

    Auth.setSession(data.token, data.user);
    if (data.mustChangePassword) {
      document.getElementById('login-page').style.display = 'none';
      Auth.showForceChangeModal();
      return;
    }
    await Promise.all([
      Pages.getSettings ? Pages.getSettings().catch(e => console.warn(e)) : Promise.resolve(),
      Router.reloadVaccines().catch(e => console.warn(e))
    ]);
    Router.navigate(Auth.defaultRoute(data.user.role));
  } catch (err) {
    errEl.textContent = err.message || 'Google Login failed.';
    errEl.style.display = 'flex';
    btn.disabled = false;
    btn.innerHTML = 'Sign In';
  }
};

/**
 * Application Bootstrap on DOM Ready
 */
document.addEventListener('DOMContentLoaded', async () => {
  // Initialize Router and resolve initial route
  Router.init();

  // Initialize Google Sign-In if client ID is configured
  try {
    const config = await API.get('/auth/google-config');
    if (config.clientId) {
      document.getElementById('google-login-separator').style.display = 'flex';

      const initGoogle = () => {
        if (window.google && window.google.accounts) {
          window.google.accounts.id.initialize({
            client_id: config.clientId,
            callback: window.handleGoogleLogin
          });
          window.google.accounts.id.renderButton(
            document.getElementById('google-button-container'),
            { theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular' }
          );
        } else {
          setTimeout(initGoogle, 100);
        }
      };
      initGoogle();
    }
  } catch (e) {
    console.warn('Google login initialization notice:', e.message);
  }

  // Global Quick Search Shortcut: Ctrl+F, Cmd+F, Ctrl+K
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'k')) {
      const searchInput = document.getElementById('bhis-search-input') || document.getElementById('donezo-search-input');
      if (searchInput) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    }
  });

  console.log('✅ BHIS Single Page Application initialized successfully.');
});

// System Namespace
window.BHIS = {
  version: '2.0.0',
  Store,
  API,
  Auth,
  UI,
  Imm,
  Router,
  Pages,
  State,
};
