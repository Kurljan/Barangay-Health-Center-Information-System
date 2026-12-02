'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   router.js — Clean Path & SPA Route Dispatcher
   ================================================================ */

const Router = {
  currentRoute: null,
  pendingExport: null,

  init() {
    // 0. Handle Google OAuth2 redirect callback (?code=..., ?error=..., or #access_token=...) before resolving routes
    const hasOAuthCallback =
      (window.location.search && (window.location.search.includes('code=') || window.location.search.includes('error='))) ||
      (window.location.hash && (window.location.hash.includes('access_token=') || window.location.hash.includes('error=')));
    if (hasOAuthCallback && window.Auth && window.Auth.handleGoogleOAuthRedirect) {
      window.Auth.handleGoogleOAuthRedirect();
    }

    // 1. Immediately bind HTML5 history and legacy hash listeners
    window.addEventListener('popstate', () => this.resolve());
    window.addEventListener('hashchange', () => this.resolve());
    this.resolve();

    // 2. Preload settings & API feature flags in background (non-blocking)
    if (window.Auth && window.Auth.applyApiFlags) {
      window.Auth.applyApiFlags().catch(() => {});
    }

    // 3. If an authenticated session is active, refresh vaccines, facility settings & session profile in background
    const session = (window.Auth && window.Auth.getSession) ? window.Auth.getSession() : null;
    if (session) {
      if (window.Auth && window.Auth.syncSession) {
        window.Auth.syncSession().catch(() => {});
      }
      if (window.Pages && window.Pages.getSettings) {
        window.Pages.getSettings().catch(() => {});
      }
      this.reloadVaccines().catch(() => {});
    }
  },

  async reloadVaccines() {
    try {
      const data = await API.get('/vaccines');
      if (data && data.vaccines) {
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
          writeTS: v.writeTS || v.updatedAt || null,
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

  navigate(route, query = '') {
    if (window.Concurrency) Concurrency.release();
    if (!route) route = '';
    let cleanRoute = String(route).replace(/^[#/]+/, '');
    if (cleanRoute === 'login') {
      cleanRoute = 'staff/login';
    }
    const qStr = query ? (query.startsWith('?') ? query : '?' + query) : '';
    const targetPath = '/' + cleanRoute + qStr;

    // Use HTML5 pushState to update URL cleanly without hash
    if ((window.location.pathname + window.location.search) === targetPath && !window.location.hash) {
      this.resolve();
    } else {
      if (window.history && window.history.pushState) {
        window.history.pushState(null, '', targetPath);
      } else {
        window.location.hash = '#/' + cleanRoute;
      }
      this.resolve();
    }
  },

  resolve() {
    // 1. Check for legacy hash routes (e.g. #/admin-dashboard or #admin-dashboard)
    let hashRoute = '';
    let hashQs = '';
    if (window.location.hash) {
      const hashClean = window.location.hash.replace(/^#\/?/, '');
      const hParts = hashClean.split('?');
      hashRoute = hParts[0] || '';
      hashQs = hParts[1] || '';
    }

    // 2. Parse current pathname
    let rawPath = window.location.pathname || '';
    // Strip leading multiple slashes (e.g. //admin-reports/generate/pdf) and trailing slashes
    let path = rawPath.replace(/^\/+/, '').replace(/\/+$/, '');

    // Allow typo alias from prompt: "dmin-reports" -> "admin-reports"
    if (path.startsWith('dmin-reports')) {
      path = 'admin-reports' + path.slice('dmin-reports'.length);
    }

    // If legacy hash was present and on /app.html or /, modernize address bar
    if (hashRoute && (path === '' || path === 'app.html')) {
      path = hashRoute;
      if (window.history && window.history.replaceState) {
        const newSearch = window.location.search
          ? window.location.search + (hashQs ? '&' + hashQs : '')
          : (hashQs ? '?' + hashQs : '');
        window.history.replaceState(null, '', '/' + path + newSearch);
      }
    }

    const searchParams = window.location.search
      ? window.location.search.substring(1)
      : (hashQs || '');

    // 3. Check direct report generation pattern:
    // e.g. admin-reports/generate/pdf, admin-reports/generate/excel, admin-reports/generate/exel, admin-reports/generate/csv
    const genMatch = path.match(/^(admin-reports|midwife-reports)\/generate\/(pdf|excel|exel|csv)$/i);
    if (genMatch) {
      path = genMatch[1].toLowerCase();
      let fmt = genMatch[2].toLowerCase();
      if (fmt === 'exel') fmt = 'excel';
      this.pendingExport = { route: path, format: fmt };
    }

    // 4. Allow unauthenticated reset password page
    if (path === 'reset-password' || hashRoute === 'reset-password') {
      document.getElementById('app-shell').style.display = 'none';
      document.getElementById('login-page').style.display = 'none';
      Auth.renderResetPasswordPage(searchParams);
      return;
    }

    // 5. Redirect /staff or /staff/ to staff.html if currently in app.html
    if (path === 'staff' || path === 'staff/index.html') {
      window.location.href = '/staff';
      return;
    }

    const session = Auth.getSession();
    const isLoginRoute = (path === 'staff/login' || path === 'login');

    if (!session) {
      // Remember where the user was trying to navigate
      if (path && !isLoginRoute && path !== 'app.html') {
        try {
          sessionStorage.setItem('bhis_redirect_after_login', window.location.pathname + window.location.search);
        } catch (e) {}
      }
      document.getElementById('app-shell').style.display = 'none';
      document.getElementById('login-page').style.display = 'flex';
      if (window.Auth && window.Auth.applyApiFlags) {
        window.Auth.applyApiFlags().catch(() => {});
      }
      return;
    }

    // If already logged in and visiting login route, redirect to default dashboard
    if (isLoginRoute) {
      const def = Auth.defaultRoute(session.role);
      this.navigate(def);
      return;
    }

    Auth.touch();

    // Resolve target route
    const target = (path && path !== 'app.html') ? path : Auth.defaultRoute(session.role);
    const allowed = ROUTES[target];

    if (!allowed || !allowed.includes(session.role)) {
      this.navigate(Auth.defaultRoute(session.role));
      return;
    }

    // Block medical routes for IT Specialist Admins
    const medicalRoutes = ['admin-prenatal', 'admin-immunization', 'admin-scheduler', 'admin-reports', 'admin-archives'];
    if (medicalRoutes.includes(target) && window.Permissions && !Permissions.has('canReadMedical', session)) {
      if (window.UI && UI.toast) UI.toast('Medical records are restricted for IT Specialist accounts.', 'warning');
      this.navigate('admin-dashboard');
      return;
    }

    this.currentRoute = target;
    document.getElementById('login-page').style.display = 'none';
    document.getElementById('app-shell').style.display = 'flex';

    UI.renderSidebar(session);
    this._render(target, session);

    // Auto-trigger export if requested via /generate/:format route
    if (this.pendingExport && this.pendingExport.route === target) {
      const exportInfo = this.pendingExport;
      this.pendingExport = null;
      setTimeout(() => {
        if (window.Pages && window.Pages.autoGenerateAndExport) {
          window.Pages.autoGenerateAndExport(exportInfo.format, target);
        }
      }, 350);
    }
  },

  _render(route, session) {
    const el = document.getElementById('main-content');
    const rk = route; // routeKey passed to shared pages

    switch (route) {
      case 'admin-dashboard': Pages.adminDashboard(el, session); break;
      case 'admin-users': Pages.adminUsers(el, session); break;
      case 'admin-audit': Pages.adminAudit(el, session); break;
      case 'admin-settings': Pages.adminSettings(el, session); break;
      case 'admin-prenatal':
        if (window.Permissions && !Permissions.has('canWriteMedical', session)) Pages.bhwPrenatal(el, session);
        else Pages.prenatalPage(el, session, rk);
        break;
      case 'admin-immunization':
        if (window.Permissions && !Permissions.has('canWriteMedical', session)) Pages.bhwChildren(el, session);
        else Pages.immunizationPage(el, session, rk);
        break;
      case 'admin-scheduler':
        if (window.Permissions && !Permissions.has('canWriteMedical', session)) {
          if (window.UI && UI.toast) UI.toast('Read-only medical mode: scheduler editing is disabled for Admin (BHW).', 'warning');
          Pages.bhwChildren(el, session);
        } else {
          Pages.schedulerPage(el, session, 'admin-immunization');
        }
        break;
      case 'admin-reports': Pages.reportsPage(el, session, rk); break;
      case 'admin-archives':
        if (window.Permissions && !Permissions.has('canWriteMedical', session)) Pages.bhwPrenatal(el, session);
        else { State.prenatal.activeTab = 'archives'; Pages.prenatalPage(el, session, 'admin-prenatal'); }
        break;
      case 'admin-profile': Pages.profilePage(el, session); break;
      case 'admin-my-log': Pages.myActivityLog(el, session); break;
      case 'midwife-dashboard': Pages.midwifeDashboard(el, session); break;
      case 'midwife-prenatal': Pages.prenatalPage(el, session, rk); break;
      case 'midwife-immunization': Pages.immunizationPage(el, session, rk); break;
      case 'midwife-scheduler': Pages.schedulerPage(el, session, 'midwife-immunization'); break;
      case 'midwife-reports': Pages.reportsPage(el, session, rk); break;
      case 'midwife-archives': State.prenatal.activeTab = 'archives'; Pages.prenatalPage(el, session, 'midwife-prenatal'); break;
      case 'midwife-profile': Pages.profilePage(el, session); break;
      case 'midwife-my-log': Pages.myActivityLog(el, session); break;
      case 'bhw-dashboard': Pages.bhwDashboard(el, session); break;
      case 'bhw-prenatal': Pages.bhwPrenatal(el, session); break;
      case 'bhw-children': Pages.bhwChildren(el, session); break;
      case 'bhw-profile': Pages.profilePage(el, session); break;
      case 'bhw-my-log': Pages.myActivityLog(el, session); break;
      default: this.navigate(Auth.defaultRoute(session.role)); break;
    }
    if (window.lucide) lucide.createIcons();
    el.scrollTop = 0;
  },
};

function isPrenatalOverdue(p) {
  if (!p || p.status === 'Delivered' || p.archived) return false;
  const today = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().split('T')[0];
  if (p.nextVisitDate) {
    return p.nextVisitDate < today;
  }
  if (!p.lmp) return false;
  const threshold = (typeof Pages !== 'undefined' && Pages.getPrenatalScheduleConfig)
    ? (Pages.getPrenatalScheduleConfig().overdueThresholdDays || 28)
    : 28;
  const visits = (p.visits || []).filter(v => v && v.date);
  if (!visits.length) return daysDiff(p.createdAt || new Date(), new Date()) > threshold;
  const last = [...visits].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  if (!last || !last.date) return daysDiff(p.createdAt || new Date(), new Date()) > threshold;
  return daysDiff(last.date, new Date()) > threshold;
}

window.Router = Router;
window.isPrenatalOverdue = isPrenatalOverdue;
