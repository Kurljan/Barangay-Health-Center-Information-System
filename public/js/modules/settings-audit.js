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
  async adminSettings(el, session) {
    const s = await Pages.getSettings();
    const p = Store.get(STORAGE.DASH_PREFS) || { showUsers: true, showPrenatal: true, showChildren: true, showAlerts: true };
    el.innerHTML = `
      <div class="page-header">
        <h1>System Settings</h1>
        <p>Configure barangay and health center information used in all generated reports.</p>
      </div>
      <div class="page-content">
        <div class="card profile-card">
          <h3 style="margin-bottom:18px;font-size:1rem;">🏥 Health Center Information</h3>
          <form onsubmit="Pages.saveSettings(event)" novalidate>
            <div class="form-group"><label>Barangay Name *</label><input type="text" class="form-control" id="s-bgy" value="${esc(s.barangayName || '')}" required></div>
            <div class="form-group"><label>Municipality / City *</label><input type="text" class="form-control" id="s-mun" value="${esc(s.municipality || '')}" required></div>
            <div class="form-group"><label>Health Center Name *</label><input type="text" class="form-control" id="s-hcn" value="${esc(s.healthCenterName || '')}" required></div>
            <div class="divider"></div>
            <h3 style="margin-bottom:18px;font-size:1rem;">📞 Contact Details</h3>
            <div class="form-group"><label>Address *</label><input type="text" class="form-control" id="s-addr" value="${esc(s.address || '')}" required></div>
            <div class="form-group"><label>Contact Number</label><input type="text" class="form-control" id="s-tel" value="${esc(s.contact || '')}"></div>
            <div style="margin-top:20px;">
              <button type="submit" class="btn btn-dark"><i data-lucide="save"></i> Save Settings</button>
            </div>
          </form>
        </div>

        <div class="card profile-card" style="margin-top:20px;">
          <h3 style="margin-bottom:6px;font-size:1rem;">🖥️ Dashboard Preferences</h3>
          <p class="text-muted" style="font-size:0.82rem;margin-bottom:18px;">Choose which stat cards appear on the Admin Dashboard.</p>
          <form onsubmit="Pages.saveDashPrefs(event)" novalidate>
            <div style="display:grid;gap:10px;">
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
            <div style="margin-top:20px;">
              <button type="submit" class="btn btn-dark"><i data-lucide="layout-dashboard"></i> Save Dashboard Preferences</button>
            </div>
          </form>
        </div>
      </div>`;
    if (window.lucide) lucide.createIcons();
  },

  saveSettings(e) {
    e.preventDefault();
    UI.confirm('System Settings', 'Are you sure you want to save these system settings?', async () => {
      const settings = {
        barangayName: document.getElementById('s-bgy').value.trim(),
        municipality: document.getElementById('s-mun').value.trim(),
        healthCenterName: document.getElementById('s-hcn').value.trim(),
        address: document.getElementById('s-addr').value.trim(),
        contact: document.getElementById('s-tel').value.trim(),
      };
      try {
        const res = await API.put('/settings', settings);
        const saved = res.settings || settings;
        State.cache.settings = saved;
        Store.set(STORAGE.SETTINGS, saved);
        UI.toast('Settings saved successfully to database!', 'success');
        const sideEl = document.getElementById('sidebar-barangay');
        if (sideEl) sideEl.textContent = saved.barangayName;
      } catch (err) {
        UI.toast('Failed to save settings: ' + err.message, 'error');
      }
    });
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
    el.innerHTML = `<div class="page-header"><h1>Data Archives</h1><p>Manage archived children and prenatal records.</p></div>
    <div class="page-content">
      <div class="tab-menu" style="margin-bottom:20px;">
        <button class="tab-btn active" onclick="this.parentElement.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');Pages._archivesList(document.getElementById('archives-content'), Auth.getSession(), '${routeKey}', 'children')">Children</button>
        <button class="tab-btn" onclick="this.parentElement.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');Pages._archivesList(document.getElementById('archives-content'), Auth.getSession(), '${routeKey}', 'prenatal')">Prenatal</button>
      </div>
      <div id="archives-content"><div style="text-align:center;padding:40px;"><i data-lucide="loader"></i> Loading...</div></div>
    </div>`;
    if (window.lucide) lucide.createIcons();
    this._archivesList(document.getElementById('archives-content'), session, routeKey, 'children');
  },

  async _archivesList(el, session, routeKey, type) {
    el.innerHTML = `<div style="text-align:center;padding:40px;"><i data-lucide="loader"></i> Loading...</div>`;
    try {
      if (type === 'children') {
        const data = await API.get('/children?limit=1000&archived=true');
        const items = data.records || [];
        el.innerHTML = `<div class="table-wrapper">
          <table>
            <thead><tr><th>Name</th><th>DOB</th><th>Mother</th><th>Archived On</th><th>Actions</th></tr></thead>
            <tbody>
              ${items.length === 0 ? '<tr><td colspan="5" style="text-align:center;padding:20px;">No archived children.</td></tr>' : ''}
              ${items.map(c => `<tr>
                <td><strong>${esc(c.name)}</strong></td>
                <td>${fmtDate(c.dob)}</td>
                <td>${esc(c.motherName)}</td>
                <td>${fmtDate(c.updatedAt)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" onclick="Pages.restoreChild('${c._id}', '${routeKey}', 'children')">Restore</button>
                  <button class="btn btn-danger btn-sm" onclick="Pages.deleteChild('${c._id}', '${routeKey}', 'children')">Delete Perm</button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
      } else {
        const data = await API.get('/prenatal?limit=1000&archived=true');
        const items = data.records || [];
        el.innerHTML = `<div class="table-wrapper">
          <table>
            <thead><tr><th>Name</th><th>Age</th><th>EDD</th><th>Archived On</th><th>Actions</th></tr></thead>
            <tbody>
              ${items.length === 0 ? '<tr><td colspan="5" style="text-align:center;padding:20px;">No archived prenatal patients.</td></tr>' : ''}
              ${items.map(p => `<tr>
                <td><strong>${esc(p.name)}</strong></td>
                <td>${p.age}</td>
                <td>${fmtDate(p.edd)}</td>
                <td>${fmtDate(p.updatedAt)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" onclick="Pages.restorePrenatal('${p._id}', '${routeKey}', 'prenatal')">Restore</button>
                  <button class="btn btn-danger btn-sm" onclick="Pages.deletePrenatal('${p._id}', '${routeKey}', 'prenatal')">Delete Perm</button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
      }
    } catch (err) {
      el.innerHTML = `<div class="alert alert-danger">Error: ${esc(err.message)}</div>`;
    }
  },

  restoreChild(id, routeKey, type) {
    UI.confirm('Restore Child', 'Restore this record to the active list?', async () => {
      try {
        await API.put('/children/' + id, { archived: false });
        UI.toast('Child restored.');
        this._archivesList(document.getElementById('archives-content'), Auth.getSession(), routeKey, type);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  },

  deleteChild(id, routeKey, type) {
    UI.confirm('Delete Permanently', 'Permanently delete this child record? This cannot be undone.', async () => {
      try {
        await API.req('/children/' + id, 'DELETE');
        UI.toast('Child permanently deleted.');
        this._archivesList(document.getElementById('archives-content'), Auth.getSession(), routeKey, type);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  },

  restorePrenatal(id, routeKey, type) {
    UI.confirm('Restore Patient', 'Restore this patient to the active list?', async () => {
      try {
        await API.put('/prenatal/' + id, { archived: false, status: 'Active' });
        UI.toast('Patient restored.');
        this._archivesList(document.getElementById('archives-content'), Auth.getSession(), routeKey, type);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  },

  deletePrenatal(id, routeKey, type) {
    UI.confirm('Delete Permanently', 'Permanently delete this patient record? This cannot be undone.', async () => {
      try {
        await API.req('/prenatal/' + id, 'DELETE');
        UI.toast('Patient permanently deleted.');
        this._archivesList(document.getElementById('archives-content'), Auth.getSession(), routeKey, type);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  }
});
