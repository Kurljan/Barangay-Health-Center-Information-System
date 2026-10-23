'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   utils.js — Formatting, calculations, sanitization, and dates
   ================================================================ */

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
}

function hashPw(pw) {
  let h = 5381;
  for (let i = 0; i < pw.length; i++) { h = ((h << 5) + h) ^ pw.charCodeAt(i); }
  return 'h_' + Math.abs(h).toString(16);
}

function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}

function fmtMDY(d) {
  if (!d) return '—';
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(d)) return d;
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const yy = String(dt.getFullYear()).slice(-2);
  return `${mm}/${dd}/${yy}`;
}

function fmtDT(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return '—';
  return dt.toLocaleString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function daysDiff(a, b) {
  if (!a || !b) return 0;
  let da = new Date(a), db = new Date(b);
  if (isNaN(da.getTime()) || isNaN(db.getTime())) return 0;
  if (da.getFullYear() < 100) da.setFullYear(da.getFullYear() + 2000);
  if (db.getFullYear() < 100) db.setFullYear(db.getFullYear() + 2000);
  return Math.round((db - da) / 86400000);
}

function calcEDD(lmp) {
  if (!lmp) return '';
  let d = new Date(lmp);
  if (isNaN(d.getTime())) return '';
  if (d.getFullYear() < 100) d.setFullYear(d.getFullYear() + 2000);
  d.setDate(d.getDate() + 280);
  return d.toISOString().split('T')[0];
}

function calcAOG(lmp) {
  if (!lmp) return 0;
  let d = new Date(lmp);
  if (isNaN(d.getTime())) return 0;
  if (d.getFullYear() < 100) d.setFullYear(d.getFullYear() + 2000);
  const diffWeeks = Math.max(0, Math.floor((new Date() - d) / (7 * 86400000)));
  return diffWeeks > 45 ? 40 : diffWeeks;
}

function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function todayStr() { return new Date().toISOString().split('T')[0]; }

function monthName(n) {
  return ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'][n - 1] || '';
}

function toDateInputValue(d) {
  if (!d) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(d)) {
    const parts = d.split('/');
    let [m, day, y] = parts;
    if (y.length === 2) y = (parseInt(y, 10) > 50 ? '19' : '20') + y;
    return `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  const dt = new Date(d);
  if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
  return '';
}

function rk_esc(session) {
  return session && session.id ? String(session.id).replace(/'/g, '') : '';
}

// Attach to window
window.uid = uid;
window.hashPw = hashPw;
window.fmtDate = fmtDate;
window.fmtMDY = fmtMDY;
window.fmtDT = fmtDT;
window.daysDiff = daysDiff;
window.calcEDD = calcEDD;
window.calcAOG = calcAOG;
window.esc = esc;
window.todayStr = todayStr;
window.monthName = monthName;
window.toDateInputValue = toDateInputValue;
window.rk_esc = rk_esc;
