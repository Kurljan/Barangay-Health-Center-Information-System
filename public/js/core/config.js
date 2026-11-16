'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   config.js — Storage keys, Route permissions, Global constants
   ================================================================ */

const STORAGE = {
  USERS: 'bhis_users',
  SESSION: 'bhis_session',
  PRENATAL: 'bhis_prenatal',
  CHILDREN: 'bhis_children',
  AUDIT: 'bhis_audit',
  REPORTS: 'bhis_reports',
  SCANNED: 'bhis_scanned_reports',
  SETTINGS: 'bhis_settings',
  DASH_PREFS: 'bhis_dash_prefs',
  SEEDED: 'bhis_seeded_v2',
};

const Store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  arr(k) { const v = this.get(k); return Array.isArray(v) ? v : []; },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
  add(k, item) { const a = this.arr(k); a.push(item); this.set(k, a); },
  update(k, id, payload) {
    const a = this.arr(k);
    const i = a.findIndex(x => x.id === id);
    if (i > -1) { a[i] = { ...a[i], ...payload }; this.set(k, a); }
  },
  remove(k, id) {
    const a = this.arr(k);
    this.set(k, a.filter(x => x.id !== id));
  }
};

// Dynamic vaccine schedule loaded from database
let VACCINE_SCHEDULE = [];
let TOTAL_VACCINE_DOSES = 0;

const ROUTES = {
  'admin-dashboard': ['Admin'],
  'admin-users': ['Admin'],
  'admin-prenatal': ['Admin'],
  'admin-immunization': ['Admin'],
  'admin-scheduler': ['Admin'],
  'admin-reports': ['Admin'],
  'admin-archives': ['Admin'],
  'admin-audit': ['Admin'],
  'admin-settings': ['Admin'],
  'admin-profile': ['Admin'],
  'admin-my-log': ['Admin'],
  'midwife-dashboard': ['Midwife'],
  'midwife-prenatal': ['Midwife'],
  'midwife-immunization': ['Midwife'],
  'midwife-scheduler': ['Midwife'],
  'midwife-reports': ['Midwife'],
  'midwife-archives': ['Midwife'],
  'midwife-profile': ['Midwife'],
  'midwife-my-log': ['Midwife'],
  'bhw-dashboard': ['BHW'],
  'bhw-prenatal': ['BHW'],
  'bhw-children': ['BHW'],
  'bhw-profile': ['BHW'],
  'bhw-my-log': ['BHW'],
};

// Ensure globals on window for cross-script access
window.STORAGE = STORAGE;
window.Store = Store;
window.VACCINE_SCHEDULE = VACCINE_SCHEDULE;
window.TOTAL_VACCINE_DOSES = TOTAL_VACCINE_DOSES;
window.ROUTES = ROUTES;
