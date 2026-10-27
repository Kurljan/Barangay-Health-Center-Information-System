'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   router.js — Hash-based SPA Router & Route Dispatcher
   ================================================================ */

const Router = {
  currentRoute: null,

  init() {
    // 1. Immediately bind routing & render initial view with zero blocking wait
    window.addEventListener('hashchange', () => this.resolve());
    this.resolve();

    // 2. Preload settings & API feature flags in background (non-blocking)
    if (window.Auth && window.Auth.applyApiFlags) {
      window.Auth.applyApiFlags().catch(() => {});
    }

    // 3. If an authenticated session is active, refresh vaccines & facility settings in background
    const session = (window.Auth && window.Auth.getSession) ? window.Auth.getSession() : null;
    if (session) {
      if (window.Pages && window.Pages.getSettings) {
        window.Pages.getSettings().catch(() => {});
      }
      this.reloadVaccines().catch(() => {});
    }
  },

  async reloadVaccines() {
    try {
      const s = sessionStorage.getItem(STORAGE.SESSION);
      const token = s ? JSON.parse(s).token : null;
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = 'Bearer ' + token;
      const res = await fetch('/api/vaccines', { headers });
      if (res.ok) {
        const data = await res.json();
        VACCINE_SCHEDULE = (data.vaccines || []).map(v => ({
          id: String(v._id),
          _id: String(v._id),
          code: v.code || '',
          name: v.name,
          description: v.description || '',
          route: v.route || '',
          site: v.site || '',
          dosage: v.dosage || '',
          aliases: v.aliases || [],
          doses: (v.doses || []).map(d => ({
            dose: d.dose,
            dayOffset: d.dayOffset,
            label: d.label,
            recommendedAge: d.recommendedAge || d.label
          }))
        }));
        TOTAL_VACCINE_DOSES = VACCINE_SCHEDULE.reduce((s, v) => s + (v.doses || []).length, 0);
        window.VACCINE_SCHEDULE = VACCINE_SCHEDULE;
        window.TOTAL_VACCINE_DOSES = TOTAL_VACCINE_DOSES;
      }
    } catch (e) {
      console.warn('Could not load vaccines from DB.', e);
    }
  },

  navigate(route) {
    const target = '#/' + route;
    if (window.location.hash === target) {
      this.resolve();
    } else {
      window.location.hash = target;
    }
  },

  resolve() {
    const hashParts = (window.location.hash.replace('#/', '') || '').split('?');
    const route = hashParts[0];
    const qs = hashParts[1] || '';

    // Allow unauthenticated reset password page
    if (route === 'reset-password') {
      document.getElementById('app-shell').style.display = 'none';
      document.getElementById('login-page').style.display = 'none';
      Auth.renderResetPasswordPage(qs);
      return;
    }

    const session = Auth.getSession();

    if (!session) {
      document.getElementById('app-shell').style.display = 'none';
      document.getElementById('login-page').style.display = 'flex';
      return;
    }

    Auth.touch();

    const target = route || Auth.defaultRoute(session.role);
    const allowed = ROUTES[target];
    if (!allowed || !allowed.includes(session.role)) {
      this.navigate(Auth.defaultRoute(session.role));
      return;
    }

    this.currentRoute = target;
    document.getElementById('login-page').style.display = 'none';
    document.getElementById('app-shell').style.display = 'flex';

    UI.renderSidebar(session);
    this._render(target, session);
  },

  _render(route, session) {
    const el = document.getElementById('main-content');
    const rk = route; // routeKey passed to shared pages

    switch (route) {
      case 'admin-dashboard': Pages.adminDashboard(el, session); break;
      case 'admin-users': Pages.adminUsers(el, session); break;
      case 'admin-audit': Pages.adminAudit(el, session); break;
      case 'admin-settings': Pages.adminSettings(el, session); break;
      case 'admin-prenatal': Pages.prenatalPage(el, session, rk); break;
      case 'admin-immunization': Pages.immunizationPage(el, session, rk); break;
      case 'admin-scheduler': Pages.schedulerPage(el, session, 'admin-immunization'); break;
      case 'admin-reports': Pages.reportsPage(el, session, rk); break;
      case 'admin-archives': State.prenatal.activeTab = 'archives'; Pages.prenatalPage(el, session, 'admin-prenatal'); break;
      case 'admin-profile': Pages.profilePage(el, session); break;
      case 'midwife-dashboard': Pages.midwifeDashboard(el, session); break;
      case 'midwife-prenatal': Pages.prenatalPage(el, session, rk); break;
      case 'midwife-immunization': Pages.immunizationPage(el, session, rk); break;
      case 'midwife-scheduler': Pages.schedulerPage(el, session, 'midwife-immunization'); break;
      case 'midwife-reports': Pages.reportsPage(el, session, rk); break;
      case 'midwife-archives': State.prenatal.activeTab = 'archives'; Pages.prenatalPage(el, session, 'midwife-prenatal'); break;
      case 'midwife-profile': Pages.profilePage(el, session); break;
      case 'bhw-dashboard': Pages.bhwDashboard(el, session); break;
      case 'bhw-prenatal': Pages.bhwPrenatal(el, session); break;
      case 'bhw-children': Pages.bhwChildren(el, session); break;
      case 'bhw-profile': Pages.profilePage(el, session); break;
      default: this.navigate(Auth.defaultRoute(session.role)); break;
    }
    if (window.lucide) lucide.createIcons();
    el.scrollTop = 0;
  },
};

function isPrenatalOverdue(p) {
  if (!p || p.status === 'Delivered' || p.archived) return false;
  if (!p.lmp) return false;
  const visits = (p.visits || []).filter(v => v && v.date);
  if (!visits.length) return daysDiff(p.createdAt || new Date(), new Date()) > 28;
  const last = [...visits].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  if (!last || !last.date) return daysDiff(p.createdAt || new Date(), new Date()) > 28;
  return daysDiff(last.date, new Date()) > 28;
}

window.Router = Router;
window.isPrenatalOverdue = isPrenatalOverdue;
