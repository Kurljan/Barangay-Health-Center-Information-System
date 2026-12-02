'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   api.js — HTTP Client for REST API & Audit helper
   ================================================================ */

const API = {
  _inFlightGets: new Map(),

  isTokenValid(token) {
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    try {
      let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const payload = JSON.parse(atob(b64));
      if (payload && payload.exp && Date.now() >= payload.exp * 1000) {
        return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  },

  async req(endpoint, method = 'GET', body = null) {
    const upperMethod = method.toUpperCase();
    const isGet = upperMethod === 'GET' && !body;
    if (isGet && this._inFlightGets.has(endpoint)) {
      return this._inFlightGets.get(endpoint);
    }

    const exec = (async () => {
      const s = sessionStorage.getItem(STORAGE.SESSION);
      const token = s ? JSON.parse(s).token : null;

      // Validate API token before any save/mutation on protected endpoints
      const isWrite = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(upperMethod);
      const isPublicAuth =
        endpoint.startsWith('/auth/login') ||
        endpoint.startsWith('/auth/google') ||
        endpoint.startsWith('/auth/first-login') ||
        endpoint.startsWith('/auth/verify') ||
        endpoint.startsWith('/auth/resend') ||
        endpoint.startsWith('/auth/forgot') ||
        endpoint.startsWith('/auth/reset');
      if (isWrite && !isPublicAuth && !this.isTokenValid(token)) {
        sessionStorage.removeItem(STORAGE.SESSION);
        if (window.Router && window.Router.navigate) {
          window.Router.navigate('staff/login');
        }
        throw new Error('Invalid or expired API token. Please log in again before saving.');
      }

      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = 'Bearer ' + token;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);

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
