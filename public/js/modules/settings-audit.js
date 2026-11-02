'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   settings-audit.js — System Settings, Audit Logs, Profile, & Archives
   ================================================================ */

window.Pages = window.Pages || {};

Object.assign(window.Pages, {
  async getSettings() {
    if (State.cache.settings && State.cache.settings.barangayName) {
      return State.cache.settings;
    }
    try {
      const res = await API.get('/settings');
      if (res && res.settings) {
        State.cache.settings = res.settings;
        Store.set(STORAGE.SETTINGS, res.settings);
        const sideEl = document.getElementById('sidebar-barangay');
        if (sideEl) sideEl.textContent = res.settings.barangayName || 'Barangay Health System';
        return res.settings;
      }
    } catch (e) {
      console.warn('Could not fetch settings from API:', e);
    }
    const fallback = Store.get(STORAGE.SETTINGS);
    if (fallback && fallback.barangayName) {
      State.cache.settings = fallback;
      return fallback;
    }
    return {
      barangayName: 'Barangay San Jose',
      municipality: 'Municipality of San Pedro, Laguna',
      healthCenterName: 'San Jose Barangay Health Center',
      address: 'Brgy. San Jose, San Pedro, Laguna 4023',
      contact: '(049) 561-2345'
    };
  },

  // ──────────────────────────────────────────────────────────────
  // ADMIN: AUDIT LOG
  // ──────────────────────────────────────────────────────────────
  adminAudit(el, session) { this._auditPage(el, session, 1); },

  async _auditPage(el, session, page) {
    State.audit.page = page;
    const params = new URLSearchParams({ page, limit: 15 });
    if (State.audit.search) params.set('search', State.audit.search);
    if (State.audit.filterAction !== 'all') params.set('action', State.audit.filterAction);
    if (State.audit.dateFrom) params.set('dateFrom', State.audit.dateFrom);
    if (State.audit.dateTo) params.set('dateTo', State.audit.dateTo);

    const tbody = el.querySelector('#audit-tbody');
    const footer = el.querySelector('#audit-footer');
    const isRefresh = !!(tbody && footer);

    if (!isRefresh) {
      el.innerHTML = `<div class="page-header"><h1>Audit Logs</h1><p>Complete chronological record of all system actions for accountability.</p></div><div class="page-content"><div style="text-align:center;padding:40px;color:var(--text-secondary);"><i data-lucide="loader"></i> Loading…</div></div>`;
      if (window.lucide) lucide.createIcons();
    }

    State.audit._seq = (State.audit._seq || 0) + 1;
    const currentSeq = State.audit._seq;

    let items = [], total = 0, pg = page, totalPages = 1;
    try {
      const data = await API.get('/audit?' + params);
      if (currentSeq !== State.audit._seq) return;
      items = data.logs || [];
      total = data.total || 0;
      pg = data.page || page;
      totalPages = data.pages || 1;
    } catch (err) {
      if (currentSeq !== State.audit._seq) return;
      el.innerHTML = `<div class="page-header"><h1>Audit Logs</h1></div><div class="page-content"><div class="alert alert-danger">⚠️ Failed to load audit logs: ${esc(err.message)}</div></div>`;
      return;
    }

    const actColor = { login: 'active', logout: 'archived', create: 'midwife', edit: 'info', view: 'admin', archive: 'warning', export: 'accent', delete: 'danger' };

    const rowsHtml = items.length ? items.map(l => `
      <tr>
        <td class="text-muted" style="font-size:0.76rem;white-space:nowrap;">${fmtDT(l.timestamp)}</td>
        <td><strong>${esc(l.username)}</strong></td>
        <td><span class="badge badge-${(l.role || '').toLowerCase()}">${l.role}</span></td>
        <td><span class="badge badge-${actColor[l.action] || 'info'}">${l.action}</span></td>
        <td>${esc(l.target)}</td>
        <td class="text-muted" style="font-size:0.78rem;">${esc(l.details)}</td>
      </tr>`).join('') : `<tr><td colspan="6"><div class="empty-state"><div class="empty-state-icon">📋</div><p>No audit logs found</p></div></td></tr>`;

    const footerHtml = `
      <span class="table-info">Showing ${items.length} of ${total} entries</span>
      ${UI.paginationHtml(pg, totalPages, '_APg')}
    `;

    const curTbody = el.querySelector('#audit-tbody');
    const curFooter = el.querySelector('#audit-footer');
    if (isRefresh && curTbody && curFooter) {
      curTbody.innerHTML = rowsHtml;
      curFooter.innerHTML = footerHtml;
      window._APg = p => Pages._auditPage(el, session, p);
      if (window.lucide) lucide.createIcons();
      return;
    }

    const activeEl = document.activeElement;
    const wasSearchFocused = activeEl && activeEl.classList.contains('search-input');
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    el.innerHTML = `
      <div class="page-header">
        <h1>Audit Logs</h1>
        <p>Complete chronological record of all system actions for accountability.</p>
      </div>
      <div class="page-content">
        <div class="section-header mb-16">
          <div></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" onclick="Pages.exportAuditPDF()"><i data-lucide="file-text"></i> PDF</button>
            <button class="btn btn-outline btn-sm" onclick="Pages.exportAuditCSV()"><i data-lucide="download"></i> CSV</button>
            <button class="btn btn-danger btn-sm" onclick="Pages.showClearLogsModal()"><i data-lucide="trash-2"></i> Clear Old</button>
          </div>
        </div>
        <div class="table-wrapper">
          <div class="table-toolbar">
            <div class="search-input-wrapper">
              <span class="search-icon"><i data-lucide="search"></i></span>
              <input type="text" class="search-input" placeholder="Search user, action, or target…" value="${esc(State.audit.search)}"
                oninput="State.audit.search=this.value; clearTimeout(window._auditTmr); window._auditTmr=setTimeout(()=>Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1), 300);"
                onkeydown="if(event.key==='Enter'){clearTimeout(window._auditTmr);Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1);}">
            </div>
            <div class="radio-pills" onchange="State.audit.filterAction=event.target.value;Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1)">
              <input type="radio" name="af-filter" id="af-all" value="all" ${State.audit.filterAction === 'all' ? 'checked' : ''}><label for="af-all">All Actions</label>
              ${['login', 'logout', 'create', 'edit', 'view', 'archive', 'export', 'delete'].map(a =>
      `<input type="radio" name="af-filter" id="af-${a}" value="${a}" ${State.audit.filterAction === a ? 'checked' : ''}><label for="af-${a}">${a.charAt(0).toUpperCase() + a.slice(1)}</label>`).join('')}
            </div>
            <div class="date-range-wrapper">
              <input type="date" value="${State.audit.dateFrom}" title="From date"
                onchange="State.audit.dateFrom=this.value;Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1)">
              <span class="text-muted">to</span>
              <input type="date" value="${State.audit.dateTo}" title="To date"
                onchange="State.audit.dateTo=this.value;Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1)">
            </div>
          </div>
          <div style="overflow-x:auto;">
            <table>
              <thead><tr><th>Timestamp</th><th>User</th><th>Role</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
              <tbody id="audit-tbody">
                ${rowsHtml}
              </tbody>
            </table>
          </div>
          <div class="table-footer" id="audit-footer">
            ${footerHtml}
          </div>
        </div>
      </div>`;
    window._APg = p => Pages._auditPage(el, session, p);
    if (window.lucide) lucide.createIcons();

    if (wasSearchFocused) {
      const newSearch = el.querySelector('.search-input');
      if (newSearch) {
        newSearch.focus();
        try { newSearch.setSelectionRange(selStart, selEnd); } catch (e) { }
      }
    }
  },

  async exportAuditPDF() {
    const params = new URLSearchParams({ limit: 10000 });
    if (State.audit.search) params.set('search', State.audit.search);
    if (State.audit.filterAction !== 'all') params.set('action', State.audit.filterAction);
    if (State.audit.dateFrom) params.set('dateFrom', State.audit.dateFrom);
    if (State.audit.dateTo) params.set('dateTo', State.audit.dateTo);

    let logs = [];
    try {
      const data = await API.get('/audit?' + params);
      logs = data.logs || [];
    } catch (e) {
      UI.toast('Failed to fetch logs for export.', 'error');
      return;
    }

    const settings = await Pages.getSettings();
    if (!window.jspdf) { UI.toast('PDF library not loaded. Check internet connection.', 'error'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(13); doc.text(`${settings.healthCenterName || 'Barangay Health Center'} — System Audit Log`, 14, 14);
    doc.setFontSize(9); doc.text(`Generated: ${fmtDT(new Date().toISOString())} | Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`, 14, 21);
    doc.autoTable({
      startY: 26, styles: { fontSize: 7.5 },
      headStyles: { fillColor: [13, 115, 119] },
      head: [['Timestamp', 'Username', 'Role', 'Action', 'Target', 'Details']],
      body: logs.map(l => [fmtDT(l.timestamp), l.username, l.role, l.action, l.target, l.details]),
    });
    doc.save('bhis-audit-log.pdf');
    UI.toast('Audit log exported to PDF!', 'success');
  },

  async exportAuditCSV() {
    const params = new URLSearchParams({ limit: 10000 });
    if (State.audit.search) params.set('search', State.audit.search);
    if (State.audit.filterAction !== 'all') params.set('action', State.audit.filterAction);
    if (State.audit.dateFrom) params.set('dateFrom', State.audit.dateFrom);
    if (State.audit.dateTo) params.set('dateTo', State.audit.dateTo);

    let logs = [];
    try {
      const data = await API.get('/audit?' + params);
      logs = data.logs || [];
    } catch (e) {
      UI.toast('Failed to fetch logs for export.', 'error');
      return;
    }

    if (!window.XLSX) { UI.toast('Excel library not loaded.', 'error'); return; }
    const settings = await Pages.getSettings();
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      [`${settings.healthCenterName || 'Barangay Health Center'} — System Audit Log`],
      [`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`],
      [`Generated: ${fmtDT(new Date().toISOString())}`],
      [],
      ['Timestamp', 'Username', 'Role', 'Action', 'Target', 'Details'],
      ...logs.map(l => [fmtDT(l.timestamp), l.username, l.role, l.action, l.target, l.details])
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Audit Log');
    XLSX.writeFile(wb, 'bhis-audit-log.csv');
    UI.toast('Audit log exported to CSV!', 'success');
  },

  showClearLogsModal() {
    UI.showModal(`
      <div class="modal-header"><h3>Clear Old Audit Logs</h3><button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button></div>
      <div class="alert alert-warning">⚠️ This permanently deletes all logs older than the selected date. This cannot be undone.</div>
      <form onsubmit="Pages.clearOldLogs(event)" novalidate>
        <div class="form-group"><label>Delete logs older than *</label><input type="date" class="form-control" id="cl-date" required></div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-danger">Clear Logs</button>
        </div>
      </form>`, { size: 'sm' });
  },

  async clearOldLogs(e) {
    e.preventDefault();
    const cutoff = document.getElementById('cl-date').value;
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Clearing…'; }

    try {
      const res = await API.delete('/audit/clear', { beforeDate: cutoff });
      UI.closeModal();
      UI.toast(res.message || 'Old logs cleared.', 'success');
      await Pages._auditPage(document.getElementById('main-content'), Auth.getSession(), 1);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Clear Logs'; }
    }
  },

  // ──────────────────────────────────────────────────────────────
  // ADMIN: SYSTEM SETTINGS
  // ──────────────────────────────────────────────────────────────

  async syncDOHVaccines() {
    UI.confirm('Sync Philippine DOH Vaccine Schedule', 'This will initialize and update all 8 standard Philippine DOH EPI vaccines (BCG, Hepatitis B, Pentavalent, OPV, IPV, PCV, Rotavirus, MMR) with official routes, sites, dosages, and dosing intervals according to RA 10152. Proceed?', async () => {
      try {
        const res = await API.post('/vaccines/seed-doh');
        UI.toast(res.message || 'DOH Vaccine Schedule loaded!', 'success');
        await Router.reloadVaccines();
        Pages.manageVaccinesModal();
      } catch (err) {
        UI.toast('Error syncing DOH schedule: ' + err.message, 'error');
      }
    }, 'info');
  },

  manageVaccinesModal() {
    let listHtml = VACCINE_SCHEDULE.map(v => {
      const codeBadge = v.code ? `<span class="badge badge-info" style="font-size:0.7rem;text-transform:uppercase;">${esc(v.code)}</span>` : '';
      const routeBadge = v.route ? `<span class="badge badge-secondary" style="font-size:0.7rem;">${esc(v.route)}</span>` : '';
      const siteBadge = v.site ? `<span class="badge badge-secondary" style="font-size:0.7rem;">Site: ${esc(v.site)}</span>` : '';
      const doseBadge = v.dosage ? `<span class="badge badge-secondary" style="font-size:0.7rem;">Dose: ${esc(v.dosage)}</span>` : '';

      return `<div style="padding:12px;border:1px solid var(--border,#e2e8f0);border-radius:8px;margin-bottom:10px;background:#ffffff;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong style="font-size:0.9rem;color:var(--text-primary);">${esc(v.name)}</strong>
              ${codeBadge}
              ${routeBadge}
              ${doseBadge}
            </div>
            ${v.description ? `<p style="font-size:0.78rem;color:var(--text-secondary);margin:3px 0 6px;">${esc(v.description)}</p>` : ''}
            <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:0.75rem;color:var(--text-muted);margin-top:2px;">
              ${siteBadge}
              <span>• <strong>${v.doses.length} dose(s):</strong> ${v.doses.map(d => `D${d.dose} (${d.recommendedAge || d.label || d.dayOffset + 'd'})`).join(', ')}</span>
            </div>
          </div>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-outline btn-sm" onclick="Pages.editVaccineType('${v._id}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="Pages.deleteVaccineType('${v._id}')">Remove</button>
          </div>
        </div>
      </div>`;
    }).join('');

    if (!listHtml) listHtml = '<p class="text-muted">No vaccines registered in masterlist.</p>';

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>Manage Vaccine Masterlist</h3>
          <p class="text-muted" style="font-size:0.8rem;margin:2px 0 0;">Configure child immunization vaccines, routes, sites, dosages, and day offsets.</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>
      <div class="modal-body" style="padding-top:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
          <div style="font-size:0.85rem;font-weight:700;color:var(--text-primary);">
            Registered Vaccines (${VACCINE_SCHEDULE.length})
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="Pages.syncDOHVaccines()"><i data-lucide="refresh-cw"></i> 🇵🇭 Reset to Official DOH Schedule</button>
          </div>
        </div>
        <div style="max-height:280px;overflow-y:auto;margin-bottom:16px;border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:8px;background:#f8fafc;">
          ${listHtml}
        </div>

        <div style="background:#ffffff;border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:12px 14px;">
          <h4 style="margin:0 0 10px;font-size:0.88rem;color:var(--text-primary);font-weight:700;">Add Custom / Supplemental Vaccine</h4>
          <form onsubmit="Pages.addVaccineType(event)" novalidate>
            <div class="form-row">
              <div class="form-group" style="margin-bottom:8px;">
                <label style="font-size:0.8rem;font-weight:600;">Vaccine Name *</label>
                <input type="text" class="form-control" id="new-vaccine-name" required placeholder="e.g. Influenza (Flu)">
              </div>
              <div class="form-group" style="margin-bottom:8px;">
                <label style="font-size:0.8rem;font-weight:600;">Code / Slug</label>
                <input type="text" class="form-control" id="new-vaccine-code" placeholder="e.g. flu">
              </div>
            </div>
            <div class="form-row">
              <div class="form-group" style="margin-bottom:8px;">
                <label style="font-size:0.8rem;font-weight:600;">Route</label>
                <input type="text" class="form-control" id="new-vaccine-route" placeholder="e.g. Intramuscular (IM)">
              </div>
              <div class="form-group" style="margin-bottom:8px;">
                <label style="font-size:0.8rem;font-weight:600;">Site &amp; Dosage</label>
                <input type="text" class="form-control" id="new-vaccine-site" placeholder="e.g. Left Thigh · 0.5 mL">
              </div>
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Target Diseases / Description</label>
              <input type="text" class="form-control" id="new-vaccine-desc" placeholder="e.g. Annual protection against seasonal influenza">
            </div>
            <div class="form-group" style="margin-bottom:12px;">
              <label style="font-size:0.8rem;font-weight:600;">Doses (Comma separated day offsets, e.g. 0, 42, 70)</label>
              <input type="text" class="form-control" id="new-vaccine-doses" placeholder="e.g. 42, 70, 98">
              <small class="text-muted" style="font-size:0.72rem;">0 = At Birth, 42 = 6 weeks, 70 = 10 weeks, 98 = 14 weeks, 274 = 9 months, 365 = 12 months</small>
            </div>
            <button type="submit" class="btn btn-dark" style="width:100%"><i data-lucide="plus"></i> Add Vaccine</button>
          </form>
        </div>
      </div>
    `, { size: 'lg' });
    if (window.lucide) lucide.createIcons();
  },

  editVaccineType(id) {
    const v = VACCINE_SCHEDULE.find(x => x._id === id || x.id === id);
    if (!v) return;
    const offsets = v.doses.map(d => d.dayOffset).join(', ');
    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>Edit Vaccine: ${esc(v.name)}</h3>
          <p class="text-muted" style="font-size:0.8rem;margin:2px 0 0;">Update dosing schedule, route, site, and description.</p>
        </div>
        <button class="modal-close" onclick="Pages.manageVaccinesModal()"><i data-lucide="x"></i></button>
      </div>
      <div class="modal-body" style="padding-top:4px;">
        <form onsubmit="Pages.saveVaccineEdit(event, '${id}')" novalidate>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Vaccine Name *</label>
              <input type="text" class="form-control" id="edit-vaccine-name" value="${esc(v.name)}" required>
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Code / Slug</label>
              <input type="text" class="form-control" id="edit-vaccine-code" value="${esc(v.code || '')}">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Route</label>
              <input type="text" class="form-control" id="edit-vaccine-route" value="${esc(v.route || '')}" placeholder="e.g. Intramuscular (IM)">
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Prescribed Site</label>
              <input type="text" class="form-control" id="edit-vaccine-site" value="${esc(v.site || '')}" placeholder="e.g. Left Anterolateral Thigh">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Prescribed Dosage</label>
              <input type="text" class="form-control" id="edit-vaccine-dosage" value="${esc(v.dosage || '')}" placeholder="e.g. 0.5 mL">
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <label style="font-size:0.8rem;font-weight:600;">Doses (Comma separated day offsets)</label>
              <input type="text" class="form-control" id="edit-vaccine-doses" value="${offsets}">
            </div>
          </div>
          <div class="form-group" style="margin-bottom:14px;">
            <label style="font-size:0.8rem;font-weight:600;">Target Diseases / Description</label>
            <input type="text" class="form-control" id="edit-vaccine-desc" value="${esc(v.description || '')}">
            <small class="text-muted" style="font-size:0.72rem;">0 = At Birth, 42 = 6 weeks, 70 = 10 weeks, 98 = 14 weeks, 274 = 9 months, 365 = 12 months</small>
          </div>
          <button type="submit" class="btn btn-dark" style="width:100%"><i data-lucide="check"></i> Save Changes</button>
        </form>
      </div>
    `, { size: 'md' });
    if (window.lucide) lucide.createIcons();
  },

  async saveVaccineEdit(e, id) {
    e.preventDefault();
    const name = document.getElementById('edit-vaccine-name').value;
    const code = (document.getElementById('edit-vaccine-code')?.value || '').trim();
    const route = (document.getElementById('edit-vaccine-route')?.value || '').trim();
    const site = (document.getElementById('edit-vaccine-site')?.value || '').trim();
    const dosage = (document.getElementById('edit-vaccine-dosage')?.value || '').trim();
    const description = (document.getElementById('edit-vaccine-desc')?.value || '').trim();
    const doseStr = document.getElementById('edit-vaccine-doses').value;
    const offsets = doseStr ? doseStr.split(',').map(x => parseInt(x.trim())).filter(x => !isNaN(x)) : [0];
    const doses = offsets.map((off, i) => {
      let recAge = off === 0 ? 'At Birth' : off <= 42 ? '6 weeks' : off <= 70 ? '10 weeks' : off <= 98 ? '14 weeks' : off <= 274 ? '9 months' : '12 months';
      return { dose: i + 1, dayOffset: off, label: off + ' days', recommendedAge: recAge };
    });
    try {
      await API.put('/vaccines/' + id, { name, code, route, site, dosage, description, doses });
      UI.toast('Vaccine updated', 'success');
      await Router.reloadVaccines();
      Pages.manageVaccinesModal();
    } catch (err) {
      UI.toast(err.message, 'error');
    }
  },

  async deleteVaccineType(id) {
    if (!confirm('Remove this vaccine from the system masterlist?')) return;
    try {
      await API.delete('/vaccines/' + id);
      UI.toast('Vaccine removed');
      await Router.reloadVaccines(); // Refresh schedule
      Pages.manageVaccinesModal(); // reload modal
    } catch (err) {
      UI.toast(err.message, 'error');
    }
  },

  async addVaccineType(e) {
    e.preventDefault();
    const name = document.getElementById('new-vaccine-name').value;
    const code = (document.getElementById('new-vaccine-code')?.value || '').trim();
    const route = (document.getElementById('new-vaccine-route')?.value || '').trim();
    const site = (document.getElementById('new-vaccine-site')?.value || '').trim();
    const dosage = (document.getElementById('new-vaccine-dosage')?.value || '').trim();
    const description = (document.getElementById('new-vaccine-desc')?.value || '').trim();
    const doseStr = document.getElementById('new-vaccine-doses').value;
    const offsets = doseStr ? doseStr.split(',').map(x => parseInt(x.trim())).filter(x => !isNaN(x)) : [0];

    const doses = offsets.map((off, i) => {
      let recAge = off === 0 ? 'At Birth' : off <= 42 ? '6 weeks' : off <= 70 ? '10 weeks' : off <= 98 ? '14 weeks' : off <= 274 ? '9 months' : '12 months';
      return { dose: i + 1, dayOffset: off, label: off + ' days', recommendedAge: recAge };
    });

    try {
      await API.post('/vaccines', { name, code, route, site, dosage, description, doses });
      UI.toast('Vaccine added', 'success');
      await Router.reloadVaccines(); // refresh
      Pages.manageVaccinesModal();
    } catch (err) {
      UI.toast(err.message, 'error');
    }
  },
  async adminSettings(el, session, activeTab = 'api') {
    let s = {}, cfg = {};
    try {
      const res = await API.get('/settings');
      s = res.settings || {};
      cfg = res.activeConfig || {};
      State.cache.settings = s;
      Store.set(STORAGE.SETTINGS, s);
    } catch (e) {
      console.warn('Could not fetch settings:', e);
      s = await Pages.getSettings();
    }
    const p = Store.get(STORAGE.DASH_PREFS) || { showUsers: true, showPrenatal: true, showChildren: true, showAlerts: true };

    const isGoogleActive = s.googleAuthEnabled !== false;
    const isEmailActive = s.emailEnabled !== false;
    const isSmsActive = !!s.smsEnabled;
    const isReCaptchaActive = !!s.reCaptchaEnabled;

    el.innerHTML = `
      <div class="page-header">
        <h1>App &amp; System Settings</h1>
        <p>Configure health center information, manage external APIs (Google, SMTP, SMS), and control environment variable overrides.</p>
      </div>
      <div class="page-content">

        <!-- Navigation Tabs -->
        <div class="settings-tabs">
          <button type="button" class="settings-tab-btn ${activeTab === 'api' ? 'active' : ''}" onclick="Pages.switchSettingsTab('api')">
            <i data-lucide="plug"></i> API &amp; Cloud Integrations
          </button>
          <button type="button" class="settings-tab-btn ${activeTab === 'general' ? 'active' : ''}" onclick="Pages.switchSettingsTab('general')">
            <i data-lucide="building"></i> Facility &amp; Barangay
          </button>
          <button type="button" class="settings-tab-btn ${activeTab === 'dash' ? 'active' : ''}" onclick="Pages.switchSettingsTab('dash')">
            <i data-lucide="layout-dashboard"></i> Dashboard Preferences
          </button>
        </div>

        <!-- TAB 1: API & INTEGRATIONS -->
        <div id="tab-pane-api" style="display:${activeTab === 'api' ? 'block' : 'none'};">
          <form onsubmit="Pages.saveSettings(event, 'api')" novalidate>

            <!-- 1. GOOGLE OAUTH / GIS -->
            <div class="api-section-card">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(66, 133, 244, 0.1); color:#4285f4;">
                    <i class="ph-bold ph-google-logo"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px;">
                      Google Sign-In &amp; OAuth 2.0 API
                      <span id="badge-google-status" class="${isGoogleActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isGoogleActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Controls Google Identity Services login button on the sign-in portal and account verification.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable Google Auth</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-google-enabled" ${isGoogleActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-google-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-8">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Google OAuth Client ID
                  </label>
                  <input
                    type="text"
                    class="form-control"
                    id="s-google-client-id"
                    value="${esc(s.googleClientId || '')}"
                    placeholder="e.g. 900334273513-xxx.apps.googleusercontent.com"
                    oninput="Pages.updateEnvPill('pill-google-env', this.value, '${esc(cfg.google?.envClientIdMasked || '')}')"
                  >
                  <div id="pill-google-env" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:6px;">
                    <div>
                      ${(s.googleClientId && s.googleClientId.trim())
                        ? `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom Credential Active (Overriding .env)</span>`
                        : `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using default from .env: <code>${esc(cfg.google?.envClientIdMasked || 'Configured in .env')}</code></span>`}
                    </div>
                    ${(s.googleClientId && s.googleClientId.trim()) ? `
                      <button type="button" class="btn btn-outline btn-sm" onclick="Pages.restoreServiceEnv('google')" style="padding:3px 10px; font-size:0.75rem; border-color:#cbd5e1; color:#475569;" title="Revert to developer .env default credentials">
                        <i class="ph-bold ph-arrow-counter-clockwise"></i> Revert to Default .env
                      </button>
                    ` : ''}
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Enter your custom Google Cloud Client ID to replace the system .env value. Clear or click revert to restore .env default.
                  </span>
                </div>

                <div class="col-md-4">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Client Secret (Optional)
                  </label>
                  <input
                    type="password"
                    class="form-control"
                    id="s-google-client-secret"
                    value="${esc(s.googleClientSecret || '')}"
                    placeholder="${s.googleClientSecret ? '••••••••••••••••' : 'Optional client secret'}"
                  >
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Required only if your OAuth2 web flow requires backend exchange.
                  </span>
                </div>
              </div>
            </div>

            <!-- 2. EMAIL & SMTP SERVICE -->
            <div class="api-section-card">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(16, 185, 129, 0.1); color:#10b981;">
                    <i class="ph-bold ph-envelope-simple"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px;">
                      Email &amp; SMTP Notifications API
                      <span id="badge-email-status" class="${isEmailActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isEmailActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Delivers OTP authentication codes, password resets, and account creation notices to staff members.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable Email API</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-email-enabled" ${isEmailActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-email-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMTP Host
                  </label>
                  <input type="text" class="form-control" id="s-email-host" value="${esc(s.emailHost || '')}" placeholder="smtp.gmail.com">
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    e.g. smtp.gmail.com, smtp.office365.com, or mail.yourdomain.com
                  </span>
                </div>

                <div class="col-md-3">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMTP Port
                  </label>
                  <input type="number" class="form-control" id="s-email-port" value="${s.emailPort || 587}">
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Common: 587 (TLS), 465 (SSL)
                  </span>
                </div>

                <div class="col-md-3" style="display:flex; flex-direction:column; justify-content:center; padding-top:10px;">
                  <label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; font-weight:600; cursor:pointer;">
                    <input type="checkbox" id="s-email-secure" ${s.emailSecure ? 'checked' : ''}>
                    Use SSL (Port 465)
                  </label>
                  <span style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">
                    Unchecked for port 587 (STARTTLS)
                  </span>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMTP Username / Email Address
                  </label>
                  <input
                    type="text"
                    class="form-control"
                    id="s-email-user"
                    value="${esc(s.emailUser || '')}"
                    placeholder="e.g. clinic.kibalabag@gmail.com"
                    oninput="Pages.updateEnvPill('pill-email-env', this.value, '${esc(cfg.email?.envUser || '')}')"
                  >
                  <div id="pill-email-env" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:6px;">
                    <div>
                      ${(s.emailUser && s.emailUser.trim())
                        ? `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom SMTP Active (Overriding .env)</span>`
                        : `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using default from .env: <code>${esc(cfg.email?.envUser || 'Configured in .env')}</code></span>`}
                    </div>
                    ${(s.emailUser && s.emailUser.trim()) ? `
                      <button type="button" class="btn btn-outline btn-sm" onclick="Pages.restoreServiceEnv('email')" style="padding:3px 10px; font-size:0.75rem; border-color:#cbd5e1; color:#475569;" title="Revert to developer .env default credentials">
                        <i class="ph-bold ph-arrow-counter-clockwise"></i> Revert to Default .env
                      </button>
                    ` : ''}
                  </div>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMTP App Password / Password
                  </label>
                  <div style="position:relative;">
                    <input
                      type="password"
                      class="form-control"
                      id="s-email-pass"
                      placeholder="${cfg.email?.hasPassword ? '•••••••••••••••• (Configured — leave blank to keep unchanged)' : 'Enter SMTP password or App Password'}"
                      style="padding-right:40px;"
                    >
                    <button
                      type="button"
                      onclick="const p = document.getElementById('s-email-pass'); const i = this.querySelector('i'); if (p.type==='password'){ p.type='text'; i.classList.replace('ph-eye-slash','ph-eye'); }else{ p.type='password'; i.classList.replace('ph-eye','ph-eye-slash'); }"
                      style="position:absolute; right:10px; top:50%; transform:translateY(-50%); background:none; border:none; color:var(--text-muted); cursor:pointer;"
                    >
                      <i class="ph-bold ph-eye-slash"></i>
                    </button>
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    For Gmail, generate an <strong>App Password</strong> in Google Account Security.
                  </span>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Default "From" Sender Name &amp; Address
                  </label>
                  <input type="text" class="form-control" id="s-email-from" value="${esc(s.emailFrom || '')}" placeholder='"Kibalabag Health Center" &lt;noreply@gmail.com&gt;'>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Displayed in the sender field of emails received by patients and staff.
                  </span>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    System Portal URL
                  </label>
                  <input type="text" class="form-control" id="s-app-url" value="${esc(s.appUrl || '')}" placeholder="http://localhost:3000">
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Base URL for links included in reset emails and notifications.
                  </span>
                </div>
              </div>

              <!-- Test SMTP Connection Action -->
              <div style="margin-top:20px; padding-top:16px; border-top:1px dashed rgba(0,0,0,0.08); display:flex; align-items:center; flex-wrap:wrap; gap:12px;">
                <button type="button" class="btn btn-outline" id="btn-test-smtp" onclick="Pages.testEmailConnection(event)">
                  <i data-lucide="send"></i> Test SMTP Connection
                </button>
                <span id="smtp-test-result" style="font-size:0.84rem;"></span>
              </div>
            </div>

            <!-- 3. SMS GATEWAY NOTIFICATIONS (SEMAPHORE / PHILIPPINES SMS) -->
            <div class="api-section-card">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(245, 158, 11, 0.1); color:#f59e0b;">
                    <i class="ph-bold ph-device-mobile"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px;">
                      SMS Gateway Notifications API
                      <span id="badge-sms-status" class="${isSmsActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isSmsActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Optional integration with Philippine SMS gateways (Semaphore / PhilSMS) for immunization reminders.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable SMS API</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-sms-enabled" ${isSmsActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-sms-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-8">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    SMS Gateway API Key
                  </label>
                  <input
                    type="password"
                    class="form-control"
                    id="s-sms-apikey"
                    value="${esc(s.smsApiKey || '')}"
                    placeholder="${s.smsApiKey ? '••••••••••••••••' : 'Enter Semaphore or SMS API Key (Optional)'}"
                  >
                  <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:6px;">
                    <div>
                      ${(s.smsApiKey && s.smsApiKey.trim())
                        ? `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom SMS API Key Active (Overriding .env)</span>`
                        : `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using default from .env: <code>${cfg.sms?.hasEnvFallback ? 'Configured in .env' : 'Not set in .env'}</code></span>`}
                    </div>
                    ${(s.smsApiKey && s.smsApiKey.trim()) ? `
                      <button type="button" class="btn btn-outline btn-sm" onclick="Pages.restoreServiceEnv('sms')" style="padding:3px 10px; font-size:0.75rem; border-color:#cbd5e1; color:#475569;" title="Revert to developer .env default credentials">
                        <i class="ph-bold ph-arrow-counter-clockwise"></i> Revert to Default .env
                      </button>
                    ` : ''}
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Enter your Semaphore API key here to replace the system .env variable. Clear or click revert to restore .env default.
                  </span>
                </div>

                <div class="col-md-4">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    Sender Name
                  </label>
                  <input type="text" class="form-control" id="s-sms-sender" value="${esc(s.smsSenderName || '')}" placeholder="BHIS">
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Registered alphanumeric sender identifier.
                  </span>
                </div>
              </div>
            </div>

            <!-- 4. GOOGLE reCAPTCHA v2 SECURITY API -->
            <div class="api-section-card">
              <div class="api-section-header">
                <div class="api-title-group">
                  <div class="api-title-icon" style="background:rgba(59, 130, 246, 0.1); color:#3b82f6;">
                    <i class="ph-bold ph-shield-check"></i>
                  </div>
                  <div>
                    <h3 style="margin:0; font-size:1.05rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:8px;">
                      Google reCAPTCHA v2 Security API
                      <span id="badge-recaptcha-status" class="${isReCaptchaActive ? 'api-badge-active' : 'api-badge-disabled'}">
                        ${isReCaptchaActive ? '● Active' : '● Disabled'}
                      </span>
                    </h3>
                    <p style="margin:2px 0 0; font-size:0.8rem; color:var(--text-muted);">
                      Protects login and password recovery against automated bots and credential stuffing using checkbox challenges.
                    </p>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px;">
                  <span style="font-size:0.82rem; font-weight:600; color:var(--text-secondary);">Enable reCAPTCHA</span>
                  <label class="api-switch">
                    <input type="checkbox" id="s-recaptcha-enabled" ${isReCaptchaActive ? 'checked' : ''} onchange="Pages.toggleApiBadge('badge-recaptcha-status', this.checked)">
                    <span class="api-slider"></span>
                  </label>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    reCAPTCHA v2 Site Key (Client Key)
                  </label>
                  <input
                    type="text"
                    class="form-control"
                    id="s-recaptcha-sitekey"
                    value="${esc(s.reCaptchaSiteKey || '')}"
                    placeholder="e.g. 6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI"
                    oninput="Pages.updateEnvPill('pill-recaptcha-env', this.value, '${esc(cfg.reCaptcha?.envSiteKey || '')}')"
                  >
                  <div id="pill-recaptcha-env" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:6px;">
                    <div>
                      ${(s.reCaptchaSiteKey && s.reCaptchaSiteKey.trim())
                        ? `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom Site Key Active (Overriding .env)</span>`
                        : `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using default from .env: <code>${cfg.reCaptcha?.hasEnvFallback ? esc(cfg.reCaptcha?.envSiteKey || 'Configured in .env') : 'Not set in .env'}</code></span>`}
                    </div>
                    ${(s.reCaptchaSiteKey && s.reCaptchaSiteKey.trim()) ? `
                      <button type="button" class="btn btn-outline btn-sm" onclick="Pages.restoreServiceEnv('recaptcha')" style="padding:3px 10px; font-size:0.75rem; border-color:#cbd5e1; color:#475569;" title="Revert to developer .env default credentials">
                        <i class="ph-bold ph-arrow-counter-clockwise"></i> Revert to Default .env
                      </button>
                    ` : ''}
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Public site key from Google reCAPTCHA v2 Admin Console (or official test key).
                  </span>
                </div>

                <div class="col-md-6">
                  <label style="font-size:0.82rem; font-weight:600; color:var(--text-primary); margin-bottom:5px; display:block;">
                    reCAPTCHA v2 Secret Key (Server Key)
                  </label>
                  <div style="position:relative;">
                    <input
                      type="password"
                      class="form-control"
                      id="s-recaptcha-secretkey"
                      placeholder="${cfg.reCaptcha?.hasSecretKey ? '•••••••••••••••• (Configured — leave blank to keep unchanged)' : 'Enter reCAPTCHA secret key'}"
                      style="padding-right:40px;"
                    >
                    <button
                      type="button"
                      onclick="const p = document.getElementById('s-recaptcha-secretkey'); const i = this.querySelector('i'); if (p.type==='password'){ p.type='text'; i.classList.replace('ph-eye-slash','ph-eye'); }else{ p.type='password'; i.classList.replace('ph-eye','ph-eye-slash'); }"
                      style="position:absolute; right:10px; top:50%; transform:translateY(-50%); background:none; border:none; color:var(--text-muted); cursor:pointer;"
                    >
                      <i class="ph-bold ph-eye-slash"></i>
                    </button>
                  </div>
                  <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:4px;">
                    Secret key kept confidential on the backend to verify challenge tokens with Google.
                  </span>
                </div>
              </div>
            </div>

            <!-- SUBMIT & RESTORE BUTTONS -->
            <div style="margin-top:24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
              <button type="button" class="btn btn-outline" onclick="Pages.restoreServiceEnv('all')" style="padding:10px 18px; font-size:0.85rem; display:inline-flex; align-items:center; gap:6px; color:#475569;" title="Clear all custom overrides and restore developer .env credentials">
                <i class="ph-bold ph-arrow-counter-clockwise"></i> Reset All APIs to System Default (.env)
              </button>
              <button type="submit" class="btn btn-dark" style="padding:11px 24px;">
                <i data-lucide="save"></i> Save API Configurations
              </button>
            </div>
          </form>
        </div>

        <!-- TAB 2: GENERAL FACILITY INFO -->
        <div id="tab-pane-general" style="display:${activeTab === 'general' ? 'block' : 'none'};">
          <div class="card profile-card">
            <h3 style="margin-bottom:18px;font-size:1rem;font-weight:700;">🏥 Health Center &amp; Barangay Details</h3>
            <form onsubmit="Pages.saveSettings(event, 'general')" novalidate>
              <div class="form-group"><label>Barangay Name *</label><input type="text" class="form-control" id="s-bgy" value="${esc(s.barangayName || '')}" required></div>
              <div class="form-group"><label>Municipality / City *</label><input type="text" class="form-control" id="s-mun" value="${esc(s.municipality || '')}" required></div>
              <div class="form-group"><label>Health Center Name *</label><input type="text" class="form-control" id="s-hcn" value="${esc(s.healthCenterName || '')}" required></div>
              <div class="divider"></div>
              <h3 style="margin-bottom:18px;font-size:1rem;font-weight:700;">📞 Contact Details</h3>
              <div class="form-group"><label>Address *</label><input type="text" class="form-control" id="s-addr" value="${esc(s.address || '')}" required></div>
              <div class="form-group"><label>Contact Number</label><input type="text" class="form-control" id="s-tel" value="${esc(s.contact || '')}"></div>
              <div style="margin-top:20px; display:flex; justify-content:flex-end;">
                <button type="submit" class="btn btn-dark" style="padding:11px 24px;"><i data-lucide="save"></i> Save Facility Details</button>
              </div>
            </form>
          </div>
        </div>

        <!-- TAB 3: DASHBOARD PREFERENCES -->
        <div id="tab-pane-dash" style="display:${activeTab === 'dash' ? 'block' : 'none'};">
          <div class="card profile-card">
            <h3 style="margin-bottom:6px;font-size:1rem;font-weight:700;">🖥️ Dashboard Preferences</h3>
            <p class="text-muted" style="font-size:0.82rem;margin-bottom:18px;">Choose which stat cards appear on the Admin Dashboard.</p>
            <form onsubmit="Pages.saveDashPrefs(event)" novalidate>
              <div style="display:grid;gap:12px;">
                <label style="display:flex;align-items:center;gap:10px;font-size:0.88rem;cursor:pointer;">
                  <input type="checkbox" id="dp-users" ${p.showUsers ? 'checked' : ''}> Active Users card
                </label>
                <label style="display:flex;align-items:center;gap:10px;font-size:0.88rem;cursor:pointer;">
                  <input type="checkbox" id="dp-prenatal" ${p.showPrenatal ? 'checked' : ''}> Prenatal Patients card
                </label>
                <label style="display:flex;align-items:center;gap:10px;font-size:0.88rem;cursor:pointer;">
                  <input type="checkbox" id="dp-children" ${p.showChildren ? 'checked' : ''}> Registered Children card
                </label>
                <label style="display:flex;align-items:center;gap:10px;font-size:0.88rem;cursor:pointer;">
                  <input type="checkbox" id="dp-alerts" ${p.showAlerts ? 'checked' : ''}> Overdue Vaccine Alerts card
                </label>
              </div>
              <div style="margin-top:20px; display:flex; justify-content:flex-end;">
                <button type="submit" class="btn btn-dark" style="padding:11px 24px;"><i data-lucide="layout-dashboard"></i> Save Dashboard Preferences</button>
              </div>
            </form>
          </div>
        </div>

      </div>`;
    if (window.lucide) lucide.createIcons();
  },

  switchSettingsTab(tabName) {
    document.querySelectorAll('.settings-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('[id^="tab-pane-"]').forEach(p => p.style.display = 'none');

    const pane = document.getElementById(`tab-pane-${tabName}`);
    if (pane) pane.style.display = 'block';

    const activeBtn = Array.from(document.querySelectorAll('.settings-tab-btn')).find(b => b.textContent.toLowerCase().includes(tabName === 'api' ? 'api' : tabName === 'general' ? 'facility' : 'dashboard'));
    if (activeBtn) activeBtn.classList.add('active');

    if (window.lucide) lucide.createIcons();
  },

  toggleApiBadge(badgeId, isChecked) {
    const badge = document.getElementById(badgeId);
    if (!badge) return;
    badge.className = isChecked ? 'api-badge-active' : 'api-badge-disabled';
    badge.textContent = isChecked ? '● Active' : '● Disabled';
  },

  updateEnvPill(pillId, currentVal, envMasked) {
    const el = document.getElementById(pillId);
    if (!el) return;
    if (currentVal && currentVal.trim()) {
      el.innerHTML = `<span class="api-env-pill overridden"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Custom Credential Active (Replaces .env)</span>`;
    } else {
      el.innerHTML = `<span class="api-env-pill fallback"><i data-lucide="info" style="width:13px;height:13px;"></i> Using fallback from .env: <code>${esc(envMasked || 'None')}</code></span>`;
    }
    if (window.lucide) lucide.createIcons();
  },

  async testEmailConnection(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btn-test-smtp');
    const resultEl = document.getElementById('smtp-test-result');

    const host = document.getElementById('s-email-host')?.value.trim();
    const port = document.getElementById('s-email-port')?.value;
    const secure = document.getElementById('s-email-secure')?.checked;
    const user = document.getElementById('s-email-user')?.value.trim();
    const pass = document.getElementById('s-email-pass')?.value;

    if (btn) btn.disabled = true;
    if (resultEl) {
      resultEl.innerHTML = '<span style="color:var(--text-muted);"><span class="spinner-border spinner-border-sm" role="status" style="width:14px;height:14px;"></span> Testing SMTP connection...</span>';
    }

    try {
      const res = await API.post('/settings/test-email', { host, port, secure, user, pass });
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#059669; font-weight:600;"><i class="ph-bold ph-check-circle"></i> ${esc(res.message || 'SMTP Connection Succeeded!')}</span>`;
      }
      UI.toast(res.message || 'SMTP Connection Verified!', 'success');
    } catch (err) {
      if (resultEl) {
        resultEl.innerHTML = `<span style="color:#dc2626; font-weight:600;"><i class="ph-bold ph-x-circle"></i> ${esc(err.message || 'SMTP Connection Failed')}</span>`;
      }
      UI.toast('SMTP Test Failed: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  saveSettings(e, tabSource = 'general') {
    e.preventDefault();
    UI.confirm('System Settings', 'Are you sure you want to save these system settings and API configurations?', async () => {
      const settings = {};

      // General fields
      const bgy = document.getElementById('s-bgy');
      const mun = document.getElementById('s-mun');
      const hcn = document.getElementById('s-hcn');
      const addr = document.getElementById('s-addr');
      const tel = document.getElementById('s-tel');

      if (bgy) settings.barangayName = bgy.value.trim();
      if (mun) settings.municipality = mun.value.trim();
      if (hcn) settings.healthCenterName = hcn.value.trim();
      if (addr) settings.address = addr.value.trim();
      if (tel) settings.contact = tel.value.trim();

      // Google OAuth fields
      const gEnabled = document.getElementById('s-google-enabled');
      const gClientId = document.getElementById('s-google-client-id');
      const gSecret = document.getElementById('s-google-client-secret');

      if (gEnabled) settings.googleAuthEnabled = gEnabled.checked;
      if (gClientId) settings.googleClientId = gClientId.value.trim();
      if (gSecret) settings.googleClientSecret = gSecret.value.trim();

      // Email / SMTP fields
      const eEnabled = document.getElementById('s-email-enabled');
      const eHost = document.getElementById('s-email-host');
      const ePort = document.getElementById('s-email-port');
      const eSecure = document.getElementById('s-email-secure');
      const eUser = document.getElementById('s-email-user');
      const ePass = document.getElementById('s-email-pass');
      const eFrom = document.getElementById('s-email-from');
      const eUrl = document.getElementById('s-app-url');

      if (eEnabled) settings.emailEnabled = eEnabled.checked;
      if (eHost) settings.emailHost = eHost.value.trim();
      if (ePort) settings.emailPort = Number(ePort.value) || 587;
      if (eSecure) settings.emailSecure = eSecure.checked;
      if (eUser) settings.emailUser = eUser.value.trim();
      if (ePass && ePass.value.trim()) settings.emailPass = ePass.value.trim();
      if (eFrom) settings.emailFrom = eFrom.value.trim();
      if (eUrl) settings.appUrl = eUrl.value.trim();

      // SMS fields
      const sEnabled = document.getElementById('s-sms-enabled');
      const sKey = document.getElementById('s-sms-apikey');
      const sSender = document.getElementById('s-sms-sender');

      if (sEnabled) settings.smsEnabled = sEnabled.checked;
      if (sKey && sKey.value.trim()) settings.smsApiKey = sKey.value.trim();
      if (sSender) settings.smsSenderName = sSender.value.trim();

      // reCAPTCHA fields
      const rcEnabled = document.getElementById('s-recaptcha-enabled');
      const rcSiteKey = document.getElementById('s-recaptcha-sitekey');
      const rcSecretKey = document.getElementById('s-recaptcha-secretkey');

      if (rcEnabled) settings.reCaptchaEnabled = rcEnabled.checked;
      if (rcSiteKey) settings.reCaptchaSiteKey = rcSiteKey.value.trim();
      if (rcSecretKey && rcSecretKey.value.trim()) settings.reCaptchaSecretKey = rcSecretKey.value.trim();

      try {
        const res = await API.put('/settings', settings);
        const saved = res.settings || settings;
        State.cache.settings = saved;
        Store.set(STORAGE.SETTINGS, saved);
        if (window.Auth && window.Auth.applyApiFlags) {
          await window.Auth.applyApiFlags();
        }
        UI.toast('Settings and API credentials saved successfully!', 'success');
        const sideEl = document.getElementById('sidebar-barangay');
        if (sideEl && saved.barangayName) sideEl.textContent = saved.barangayName;

        // Refresh settings view
        const mainEl = document.getElementById('main-content') || document.getElementById('page-container');
        if (mainEl) Pages.adminSettings(mainEl, Auth.getSession(), tabSource);
      } catch (err) {
        UI.toast('Failed to save settings: ' + err.message, 'error');
      }
    });
  },

  /**
   * Restore system default (.env) credentials for a specific service or all services
   */
  restoreServiceEnv(service) {
    const labels = {
      google: 'Google OAuth API',
      email: 'Email & SMTP Service',
      sms: 'SMS Gateway API',
      recaptcha: 'Google reCAPTCHA v2 API',
      all: 'all API configurations'
    };
    const sName = labels[service] || service;

    UI.confirm(
      'Restore System Default (.env)',
      `Are you sure you want to revert ${sName} back to your system .env default credentials? Any custom credentials entered will be cleared.`,
      async () => {
        try {
          const res = await API.post('/settings/restore-env', { service });
          UI.toast(res.message || 'System .env default credentials restored!', 'success');
          if (window.Auth && window.Auth.applyApiFlags) {
            await window.Auth.applyApiFlags(true);
          }
          const mainEl = document.getElementById('main-content') || document.getElementById('page-container');
          if (mainEl) Pages.adminSettings(mainEl, Auth.getSession(), 'api');
        } catch (err) {
          UI.toast('Failed to restore defaults: ' + err.message, 'error');
        }
      },
      'warning'
    );
  },

  saveDashPrefs(e) {
    e.preventDefault();
    UI.confirm('Dashboard Preferences', 'Are you sure you want to update your dashboard preferences?', () => {
      const prefs = {
        showUsers: document.getElementById('dp-users').checked,
        showPrenatal: document.getElementById('dp-prenatal').checked,
        showChildren: document.getElementById('dp-children').checked,
        showAlerts: document.getElementById('dp-alerts').checked,
      };
      Store.set(STORAGE.DASH_PREFS, prefs);
      Audit.log('edit', 'Dashboard Preferences', 'Updated admin dashboard stat card visibility');
      UI.toast('Dashboard preferences saved successfully!', 'success');
    });
  },

  // ──────────────────────────────────────────────────────────────
  // PROFILE PAGE (all roles)
  // ──────────────────────────────────────────────────────────────
  profilePage(el, session) {
    const s = Auth.getSession() || session;
    const photoSrc = s.profilePhoto
      ? s.profilePhoto
      : null;
    const avatarContent = photoSrc
      ? `<img src="${photoSrc}" alt="Profile photo" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`
      : `<span class="profile-avatar-initials">${(s.name || 'U').charAt(0).toUpperCase()}</span>`;

    el.innerHTML = `
      <div class="page-header">
        <h1>My Profile</h1>
        <p>Manage your account information, credentials, and profile photo.</p>
      </div>
      <div class="page-content profile-page-layout">

        <!-- LEFT: Profile Card -->
        <div class="profile-left-col">
          <div class="card profile-identity-card">
            <!-- Avatar with upload overlay -->
            <div class="profile-photo-wrap" onclick="Pages.triggerPhotoUpload()">
              <div class="profile-photo-circle" id="profile-photo-circle">
                ${avatarContent}
              </div>
              <div class="profile-photo-overlay">
                <i data-lucide="camera"></i>
                <span>Change Photo</span>
              </div>
            </div>
            <input type="file" id="profile-photo-input" accept="image/*" style="display:none;" onchange="Pages.handlePhotoUpload(event)">

            <div class="profile-identity-info">
              <h2 class="profile-name" id="profile-display-name">${esc(s.name)}</h2>
              <span class="badge badge-${s.role.toLowerCase()} profile-role-badge">${s.role}</span>
            </div>

            <div class="profile-meta-list">
              <div class="profile-meta-item">
                <i data-lucide="user" class="profile-meta-icon"></i>
                <div>
                  <div class="profile-meta-label">Username</div>
                  <div class="profile-meta-value"><code>${esc(s.username)}</code></div>
                </div>
              </div>
              <div class="profile-meta-item">
                <i data-lucide="mail" class="profile-meta-icon"></i>
                <div>
                  <div class="profile-meta-label">Email</div>
                  <div class="profile-meta-value">${esc(s.email || '—')}</div>
                </div>
              </div>
              <div class="profile-meta-item">
                <i data-lucide="phone" class="profile-meta-icon"></i>
                <div>
                  <div class="profile-meta-label">Contact</div>
                  <div class="profile-meta-value">${esc(s.contact || '—')}</div>
                </div>
              </div>
              <div class="profile-meta-item">
                <i data-lucide="clock" class="profile-meta-icon"></i>
                <div>
                  <div class="profile-meta-label">Session Started</div>
                  <div class="profile-meta-value">${fmtDT(s.loginTime)}</div>
                </div>
              </div>
            </div>

            ${photoSrc ? `
            <button class="btn btn-danger btn-sm btn-full" style="margin-top:12px;" onclick="Pages.removePhoto()">
              <i data-lucide="trash-2"></i> Remove Photo
            </button>` : ''}
          </div>
        </div>

        <!-- RIGHT: Settings Forms -->
        <div class="profile-right-col">

          <!-- Change Username -->
          <div class="card profile-form-card">
            <div class="profile-form-header">
              <div class="profile-form-icon" style="background:rgba(58,130,247,0.12);color:var(--primary);">
                <i data-lucide="at-sign"></i>
              </div>
              <div>
                <h3 class="profile-form-title">Change Username</h3>
                <p class="profile-form-desc">Update your login username</p>
              </div>
            </div>
            <form onsubmit="Pages.changeUsername(event)" novalidate>
              <div class="form-group">
                <label>New Username</label>
                <input type="text" class="form-control" id="un-new" required autocomplete="username" placeholder="Enter new username">
              </div>
              <button type="submit" class="btn btn-dark">
                <i data-lucide="check"></i> Update Username
              </button>
            </form>
          </div>

          <!-- Change Email -->
          <div class="card profile-form-card">
            <div class="profile-form-header">
              <div class="profile-form-icon" style="background:rgba(231,76,60,0.12);color:#e74c3c;">
                <i data-lucide="mail"></i>
              </div>
              <div>
                <h3 class="profile-form-title">Update Email</h3>
                <p class="profile-form-desc">Link your Google account email</p>
              </div>
            </div>
            <form onsubmit="Pages.changeEmail(event)" novalidate>
              <div class="form-group">
                <label>New Email Address</label>
                <input type="email" class="form-control" id="em-new" required placeholder="user@gmail.com">
              </div>
              <button type="submit" class="btn btn-dark" style="background:linear-gradient(135deg,#e74c3c,#c0392b);">
                <i data-lucide="check"></i> Update Email
              </button>
            </form>
          </div>

          <!-- Change Password -->
          <div class="card profile-form-card">
            <div class="profile-form-header">
              <div class="profile-form-icon" style="background:rgba(39,174,96,0.12);color:var(--success);">
                <i data-lucide="lock"></i>
              </div>
              <div>
                <h3 class="profile-form-title">Change Password</h3>
                <p class="profile-form-desc">Keep your account secure with a strong password</p>
              </div>
            </div>
            <form onsubmit="Pages.changePw(event)" novalidate>
              <div class="form-group">
                <label>Current Password</label>
                <div class="pw-input-wrap">
                  <input type="password" class="form-control" id="pw-old" required placeholder="Enter current password">
                  <button type="button" class="pw-eye-btn" onclick="Pages.togglePw('pw-old', this)" tabindex="-1">
                    <i data-lucide="eye"></i>
                  </button>
                </div>
              </div>
              <div class="form-group">
                <label>New Password</label>
                <div class="pw-input-wrap">
                  <input type="password" class="form-control" id="pw-new" required minlength="6" placeholder="Minimum 6 characters">
                  <button type="button" class="pw-eye-btn" onclick="Pages.togglePw('pw-new', this)" tabindex="-1">
                    <i data-lucide="eye"></i>
                  </button>
                </div>
              </div>
              <div class="form-group">
                <label>Confirm New Password</label>
                <div class="pw-input-wrap">
                  <input type="password" class="form-control" id="pw-conf" required placeholder="Repeat new password">
                  <button type="button" class="pw-eye-btn" onclick="Pages.togglePw('pw-conf', this)" tabindex="-1">
                    <i data-lucide="eye"></i>
                  </button>
                </div>
              </div>
              <button type="submit" class="btn btn-dark" style="background:linear-gradient(135deg,var(--success),#2ecc71);">
                <i data-lucide="shield-check"></i> Update Password
              </button>
            </form>
          </div>

        </div>
      </div>`;
    if (window.lucide) lucide.createIcons();
  },

  togglePw(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isHidden = inp.type === 'password';
    inp.type = isHidden ? 'text' : 'password';
    // swap icon
    btn.innerHTML = isHidden
      ? '<i data-lucide="eye-off"></i>'
      : '<i data-lucide="eye"></i>';
    if (window.lucide) lucide.createIcons();
  },

  triggerPhotoUpload() {
    document.getElementById('profile-photo-input').click();
  },

  async handlePhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { UI.toast('Please select an image file.', 'error'); return; }
    if (file.size > 1.5 * 1024 * 1024) { UI.toast('Image must be under 1.5MB.', 'error'); return; }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = e.target.result;
      try {
        const result = await API.put('/auth/upload-photo', { photo: base64 });
        // Update session
        const sess = Auth.getSession();
        if (sess) { sess.profilePhoto = base64; Store.set(STORAGE.SESSION, JSON.parse(sessionStorage.getItem(STORAGE.SESSION))); }
        // Update in sessionStorage directly
        const raw = sessionStorage.getItem(STORAGE.SESSION);
        if (raw) {
          const data = JSON.parse(raw);
          data.user.profilePhoto = base64;
          sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
        }
        // Update avatar on page
        const circle = document.getElementById('profile-photo-circle');
        if (circle) {
          circle.innerHTML = `<img src="${base64}" alt="Profile photo" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
        }
        // Update sidebar avatar
        UI.updateSidebarAvatar(base64);
        UI.toast('Profile photo updated!', 'success');
        // Refresh page to show remove button
        setTimeout(() => Router.navigate(window.location.hash.replace('#', '') || 'admin-profile'), 600);
      } catch (err) {
        UI.toast(err.message, 'error');
      }
    };
    reader.readAsDataURL(file);
  },

  async removePhoto() {
    UI.confirm('Remove Photo', 'Are you sure you want to remove your profile photo?', async () => {
      try {
        await API.delete('/auth/remove-photo');
        const raw = sessionStorage.getItem(STORAGE.SESSION);
        if (raw) {
          const data = JSON.parse(raw);
          data.user.profilePhoto = null;
          sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
        }
        UI.updateSidebarAvatar(null);
        UI.toast('Profile photo removed.', 'success');
        setTimeout(() => Router.navigate(window.location.hash.replace('#', '') || 'admin-profile'), 600);
      } catch (err) {
        UI.toast(err.message, 'error');
      }
    }, 'danger');
  },

  async changeUsername(e) {
    e.preventDefault();
    const newUname = document.getElementById('un-new').value.trim().toLowerCase();
    if (!newUname) { UI.toast('Please enter a new username.', 'error'); return; }

    UI.confirm('Change Username', `Are you sure you want to change your username to "${newUname}"?`, async () => {
      try {
        await API.put('/auth/change-username', { newUsername: newUname });
        // Update session locally so UI reflects the change immediately
        const raw = sessionStorage.getItem(STORAGE.SESSION);
        if (raw) {
          const data = JSON.parse(raw);
          data.user.username = newUname;
          sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
        }
        UI.toast('Username updated successfully!', 'success');
        // Reload profile page to show updated info
        setTimeout(() => Router.navigate(window.location.hash.replace('#/', '') || 'admin-profile'), 600);
      } catch (err) {
        UI.toast(err.message, 'error');
      }
    }, 'warning');
  },

  async changeEmail(e) {
    e.preventDefault();
    const newEmail = document.getElementById('em-new').value.trim();
    if (!newEmail) { UI.toast('Please enter a new email address.', 'error'); return; }

    UI.confirm('Update Email', `Are you sure you want to link "${newEmail}" to your account?`, async () => {
      const btn = document.querySelector('#em-new')?.closest('form')?.querySelector('[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = 'Updating...'; }
      try {
        await API.put('/auth/change-email', { email: newEmail });
        // Update session locally
        const raw = sessionStorage.getItem(STORAGE.SESSION);
        if (raw) {
          const data = JSON.parse(raw);
          data.user.email = newEmail;
          sessionStorage.setItem(STORAGE.SESSION, JSON.stringify(data));
        }
        UI.toast('Email updated successfully!', 'success');
        // Reload profile page to show updated info
        setTimeout(() => Router.navigate(window.location.hash.replace('#/', '') || 'admin-profile'), 600);
      } catch (err) {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i data-lucide="check"></i> Update Email'; if (window.lucide) lucide.createIcons(); }
        UI.toast(err.message, 'error');
      }
    }, 'warning');
  },

  async changePw(e) {
    e.preventDefault();
    const old = document.getElementById('pw-old').value;
    const nw = document.getElementById('pw-new').value;
    const conf = document.getElementById('pw-conf').value;
    if (nw !== conf) { UI.toast('Passwords do not match!', 'error'); return; }
    if (nw.length < 6) { UI.toast('Password must be at least 6 characters.', 'error'); return; }

    UI.confirm('Change Password', 'Are you sure you want to update your password?', async () => {
      try {
        await API.put(`/auth/change-password`, { currentPassword: old, newPassword: nw });
        UI.toast('Password updated successfully!', 'success');
        document.getElementById('pw-old').value = '';
        document.getElementById('pw-new').value = '';
        document.getElementById('pw-conf').value = '';
      } catch (err) {
        UI.toast(err.message, 'error');
      }
    });
  },


  archivesPage(el, session, routeKey) {
    State.prenatal.activeTab = 'archives';
    Pages.prenatalPage(el, session, routeKey && routeKey.includes('midwife') ? 'midwife-prenatal' : 'admin-prenatal');
  }
});
