'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   api.js — HTTP Client for REST API & Audit helper
   ================================================================ */

const API = {
  _inFlightGets: new Map(),

  async req(endpoint, method = 'GET', body = null) {
    const isGet = method.toUpperCase() === 'GET' && !body;
    if (isGet && this._inFlightGets.has(endpoint)) {
      return this._inFlightGets.get(endpoint);
    }

    const exec = (async () => {
      const s = sessionStorage.getItem(STORAGE.SESSION);
      const token = s ? JSON.parse(s).token : null;
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = 'Bearer ' + token;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      const opts = { method, headers, signal: controller.signal };
      if (body) opts.body = JSON.stringify(body);

      const apiBase = window.BHIS_API_BASE || '/api';
      try {
        const res = await fetch(apiBase + endpoint, opts);
        clearTimeout(timeoutId);
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 401 && !endpoint.startsWith('/auth/login')) {
            sessionStorage.removeItem(STORAGE.SESSION);
            if (window.Router && window.Router.navigate) {
              window.Router.navigate('staff/login');
            } else {
              window.location.href = '/staff/login';
            }
          }
          throw new Error(data.error || 'API Error');
        }
        return data;
      } catch (err) {
        clearTimeout(timeoutId);
        if (err && err.name === 'AbortError') {
          const timeoutErr = new Error('Database request timed out. Please check your connection and try again.');
          console.warn('API Timeout:', endpoint);
          throw timeoutErr;
        }
        console.error('API Error:', err);
        throw err;
      } finally {
        if (isGet) {
          this._inFlightGets.delete(endpoint);
        }
      }
    })();

    if (isGet) {
      this._inFlightGets.set(endpoint, exec);
    }
    return exec;
  },
  get(endpoint) { return this.req(endpoint); },
  post(endpoint, body) { return this.req(endpoint, 'POST', body); },
  put(endpoint, body) { return this.req(endpoint, 'PUT', body); },
  delete(endpoint, body) { return this.req(endpoint, 'DELETE', body); },
};

const Audit = {
  log(action, target, details = '') {
    if (!action || !target) return;
    try {
      const s = sessionStorage.getItem(STORAGE?.SESSION || 'bhis_session');
      if (s) {
        API.post('/audit', { action, target, details }).catch(() => {});
      }
    } catch (e) {}
  },
};

window.API = API;
window.Audit = Audit;
