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

    // Navigate immediately to user dashboard or saved redirect for instant responsiveness
    const redirectUrl = sessionStorage.getItem('bhis_redirect_after_login');
    if (redirectUrl) {
      sessionStorage.removeItem('bhis_redirect_after_login');
      Router.navigate(redirectUrl.replace(/^\/+/, ''));
    } else {
      Router.navigate(Auth.defaultRoute(data.user.role));
    }

    // Refresh settings and vaccines in background non-blocking
    Promise.all([
      Pages.getSettings ? Pages.getSettings().catch(e => console.warn(e)) : Promise.resolve(),
      Router.reloadVaccines().catch(e => console.warn(e))
    ]).catch(() => {});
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
document.addEventListener('DOMContentLoaded', () => {
  // Initialize Router and resolve initial route (instant 0ms frame response)
  Router.init();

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
