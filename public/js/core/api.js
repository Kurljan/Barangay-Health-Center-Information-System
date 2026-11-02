'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   api.js — HTTP Client for REST API & Audit helper
   ================================================================ */

const API = {
  async req(endpoint, method = 'GET', body = null) {
    const s = sessionStorage.getItem(STORAGE.SESSION);
    const token = s ? JSON.parse(s).token : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = 'Bearer ' + token;

    const opts = { method, headers };
    if (body) opts.body = JSON.stringify(body);

    const apiBase = window.BHIS_API_BASE || '/api';
    try {
      const res = await fetch(apiBase + endpoint, opts);
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 && !endpoint.startsWith('/auth/login')) {
          sessionStorage.removeItem(STORAGE.SESSION);
          window.location.hash = '';
        }
        throw new Error(data.error || 'API Error');
      }
      return data;
    } catch (err) {
      console.error('API Error:', err);
      throw err;
    }
  },
  get(endpoint) { return this.req(endpoint); },
  post(endpoint, body) { return this.req(endpoint, 'POST', body); },
  put(endpoint, body) { return this.req(endpoint, 'PUT', body); },
  delete(endpoint, body) { return this.req(endpoint, 'DELETE', body); },
};

const Audit = {
  log(action, target, details = '') {
    // Audit logs are handled automatically by backend middleware
  },
};

window.API = API;
window.Audit = Audit;
