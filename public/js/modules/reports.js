'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   reports.js — FHSIS Reporting Engine & Scanned Document Archiving
   ================================================================ */

window.Pages = window.Pages || {};

Object.assign(window.Pages, {
  // ──────────────────────────────────────────────────────────────
  // REPORTS (shared: admin / midwife)
  // ──────────────────────────────────────────────────────────────
  reportsPage(el, session, routeKey) { this._reportsPage(el, session, routeKey, State.reports.tab); },

  _reportsTabHeaderHtml(activeTab, routeKey) {
    return `
      <div class="prenatal-tabs-nav">
        <button type="button" class="prenatal-tab-item ${activeTab === 'generate' ? 'active' : ''}" onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','generate')" title="Generate New Monthly FHSIS Health Report">
          <i class="ph-bold ph-file-plus"></i>
          <span>Generate Health Report</span>
        </button>
        <button type="button" class="prenatal-tab-item ${activeTab === 'history' ? 'active' : ''}" onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','history')" title="Historical Generated Reports &amp; Exports">
          <i class="ph-bold ph-clock-counter-clockwise"></i>
          <span>Report History &amp; Archive</span>
        </button>
        <button type="button" class="prenatal-tab-item ${activeTab === 'scanned' ? 'active' : ''}" onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','scanned')" title="Physical Tally Sheets &amp; Scanned Documents">
          <i class="ph-bold ph-camera"></i>
          <span>Scanned Documents &amp; Uploads</span>
        </button>
      </div>
    `;
  },

  async _reportsPage(el, session, routeKey, tab) {
    State.reports.tab = tab;
    el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:40px;"><i data-lucide="loader"></i> Loading Reports…</div></div>';
    if (window.lucide) lucide.createIcons();

    let reports = [], scanned = [];
    try {
      if (tab === 'history') {
        const data = await API.get('/reports?type=generated');
        reports = (data.reports || []).map(r => ({ ...r, id: String(r._id) }));
      } else if (tab === 'scanned') {
        const data = await API.get('/reports?type=scanned');
        scanned = (data.reports || []).map(r => ({ ...r, id: String(r._id) }));
      }
      State.cache.reports = reports;
      State.cache.scanned = scanned;
    } catch (err) {
      el.innerHTML = `<div class="page-content"><div class="alert alert-danger">Error: ${esc(err.message)}</div></div>`;
      return;
    }

    const curSession = session || (typeof Auth !== 'undefined' ? Auth.getSession() : null);
    const canWriteMed = window.Permissions ? Permissions.has('canWriteMedical', curSession) : (curSession?.role !== 'BHW');

    const now = new Date();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curYear = String(now.getFullYear());

    el.innerHTML = `
      <!-- HERO HEADER -->
      <div class="prenatal-header-wrap">
        <div class="prenatal-header-left">
          <div class="prenatal-hero-badge">
            <i class="ph-bold ph-file-text"></i> DOH Epidemiological &amp; FHSIS Reporting
          </div>
          <h1 class="prenatal-title">Health Reports &amp; Analytics</h1>
          <p class="prenatal-subtitle">Auto-generate, preview, and export FHSIS monthly health summaries, program analytics, and physical scanned records.</p>
        </div>
        <div class="prenatal-header-actions">
          ${tab === 'generate' ? `
            <button class="btn-prenatal-action" onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','history')" title="View Report Archive">
              <i class="ph-bold ph-clock-counter-clockwise"></i> View Archive
            </button>
            ${canWriteMed ? `
              <button class="btn-prenatal-primary" onclick="Pages.showUploadScannedModal('${routeKey}')" title="Upload Scanned Document">
                <i class="ph-bold ph-upload-simple"></i> Upload Scanned Doc
              </button>
            ` : `
              <span class="badge badge-secondary" style="font-size:0.78rem;padding:6px 12px;display:inline-flex;align-items:center;gap:5px;"><i class="ph-bold ph-eye"></i> Read-Only View</span>
            `}
          ` : tab === 'scanned' ? `
            <button class="btn-prenatal-action" onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','generate')" title="Generate New Monthly Report">
              <i class="ph-bold ph-file-plus"></i> Generate Report
            </button>
            ${canWriteMed ? `
              <button class="btn-prenatal-primary" onclick="Pages.showUploadScannedModal('${routeKey}')" title="Upload Scanned Report or Tally Sheet">
                <i class="ph-bold ph-upload-simple"></i> + Upload Scanned Report
              </button>
            ` : `
              <span class="badge badge-secondary" style="font-size:0.78rem;padding:6px 12px;display:inline-flex;align-items:center;gap:5px;"><i class="ph-bold ph-eye"></i> Read-Only View</span>
            `}
          ` : `
            ${canWriteMed ? `
              <button class="btn-prenatal-action" onclick="Pages.showUploadScannedModal('${routeKey}')" title="Upload Scanned Document">
                <i class="ph-bold ph-upload-simple"></i> Upload Scanned Doc
              </button>
            ` : ''}
            <button class="btn-prenatal-primary" onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','generate')" title="Generate New Monthly Report">
              <i class="ph-bold ph-file-plus"></i> ${canWriteMed ? '+ Generate New Report' : 'Preview New Report'}
            </button>
          `}
        </div>
      </div>

      <div class="page-content">
        ${this._reportsTabHeaderHtml(tab, routeKey)}

        ${tab === 'generate' ? `
          <div style="display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start;">
            <!-- PARAMETERS CARD -->
            <div class="rpt-params-card" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:22px;min-width:280px;max-width:480px;flex:1;box-shadow:0 1px 3px rgba(0,0,0,0.04);">
              <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;padding-bottom:14px;border-bottom:1px solid #f1f5f9;">
                <div style="width:40px;height:40px;border-radius:10px;background:#e8f5e9;color:#0d2818;display:flex;align-items:center;justify-content:center;font-size:1.3rem;flex-shrink:0;">
                  <i class="ph-bold ph-sliders-horizontal"></i>
                </div>
                <div>
                  <h3 style="font-size:1rem;font-weight:700;color:#0f172a;margin:0;">Report Parameters</h3>
                  <p style="font-size:0.78rem;color:#64748b;margin:2px 0 0;">Specify period, target clinical registry, and patient scope</p>
                </div>
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:0.83rem;">
                    <i class="ph-bold ph-calendar" style="color:#059669;"></i> Reporting Period / Month
                  </label>
                  <select class="form-control" id="rpt-month">
                    <option value="all">All Records / Cumulative</option>
                    ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => `<option value="${String(i + 1).padStart(2, '0')}" ${String(i + 1).padStart(2, '0') === curMonth ? 'selected' : ''}>${m}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:0.83rem;">
                    <i class="ph-bold ph-calendar-blank" style="color:#059669;"></i> Year
                  </label>
                  <select class="form-control" id="rpt-year">
                    ${[parseInt(curYear) - 2, parseInt(curYear) - 1, parseInt(curYear)].map(y => `<option value="${y}" ${String(y) === curYear ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:0.83rem;">
                    <i class="ph-bold ph-chart-pie-slice" style="color:#059669;"></i> Clinical Program
                  </label>
                  <select class="form-control" id="rpt-type" onchange="Pages.onReportProgramChange(this.value)">
                    <option value="prenatal">Maternal Care &amp; Prenatal Report</option>
                    <option value="immunization">Child Immunization Report</option>
                  </select>
                </div>
                <div class="form-group">
                  <label style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:0.83rem;">
                    <i class="ph-bold ph-users-three" style="color:#059669;"></i> Patient Scope
                  </label>
                  <select class="form-control" id="rpt-scope">
                    <option value="all">All Patients (Complete Registry)</option>
                    <option value="active">Active Cases Only</option>
                    <option value="high-risk">High-Risk Cases Only</option>
                    <option value="delivered">Delivered Cases Only</option>
                  </select>
                </div>
              </div>

              <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin:16px 0;display:flex;gap:10px;align-items:flex-start;">
                <i class="ph-bold ph-info" style="color:#0284c7;font-size:1.1rem;margin-top:2px;"></i>
                <p style="font-size:0.77rem;color:#475569;margin:0;line-height:1.45;">
                  Compiles official Field Health Service Information System (FHSIS) metrics based on active client logs, visits, and vaccination encounters.
                </p>
              </div>

              <div style="margin-top:10px;">
                <button class="btn-prenatal-primary" style="width:100%;justify-content:center;padding:12px;font-size:0.92rem;font-weight:700;" onclick="Pages.generateReport('${routeKey}', this)">
                  <i class="ph-bold ph-chart-bar"></i> Generate &amp; Preview Report
                </button>
              </div>
            </div>

            <!-- PREVIEW AREA -->
            <div id="rpt-preview-area" style="flex:1;min-width:280px;overflow:hidden;">
              <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:48px 24px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,0.04);">
                <div style="width:56px;height:56px;border-radius:12px;background:#f0fdf4;color:#16a34a;display:inline-flex;align-items:center;justify-content:center;font-size:1.8rem;margin-bottom:14px;">
                  <i class="ph-bold ph-file-text"></i>
                </div>
                <h4 style="font-size:1.05rem;font-weight:700;color:#1e293b;margin:0 0 6px;">Live Report Preview</h4>
                <p style="font-size:0.84rem;color:#64748b;max-width:360px;margin:0 auto;line-height:1.5;">
                  Configure your desired parameters on the left and click <strong>Generate &amp; Preview Report</strong> to build and inspect the official FHSIS monthly summary.
                </p>
              </div>
            </div>
          </div>
        ` : tab === 'scanned' ? `
          <!-- SCANNED REPORTS TAB -->
          <div class="prenatal-filter-card" style="margin-bottom:18px;">
            <div class="prenatal-search-input-wrap" style="min-width:280px;flex:1;max-width:460px;">
              <span class="search-icon"><i class="ph-bold ph-magnifying-glass"></i></span>
              <input type="text" class="prenatal-search-input" id="rpt-scanned-search" placeholder="Search scanned report title, type, or uploader…" oninput="Pages._filterScannedReports(this.value)">
            </div>
            <div class="prenatal-filter-actions">
              ${canWriteMed ? `
                <button class="btn-prenatal-primary" onclick="Pages.showUploadScannedModal('${routeKey}')" title="Upload Scanned Report">
                  <i class="ph-bold ph-upload-simple"></i> Upload Scanned Report
                </button>
              ` : ''}
            </div>
          </div>

          ${scanned.length ? `
            <div class="prenatal-table-card">
              <table class="prenatal-table" id="rpt-scanned-table">
                <thead>
                  <tr>
                    <th><i class="ph-bold ph-file-text"></i> Title / Description</th>
                    <th><i class="ph-bold ph-folder"></i> Document Type</th>
                    <th><i class="ph-bold ph-user"></i> Uploaded By</th>
                    <th><i class="ph-bold ph-clock"></i> Date Uploaded</th>
                    <th style="text-align:right;"><i class="ph-bold ph-wrench"></i> Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${scanned.map(r => `
                    <tr data-search="${esc((r.title || '') + ' ' + (r.docType || '') + ' ' + (r.uploadedBy || r.generatedBy || '')).toLowerCase()}">
                      <td>
                        <div style="display:flex;align-items:center;gap:10px;">
                          <div style="width:34px;height:34px;border-radius:8px;background:${(r.fileType && r.fileType.startsWith('image/')) ? '#ecfdf5' : '#fef2f2'};color:${(r.fileType && r.fileType.startsWith('image/')) ? '#059669' : '#dc2626'};display:flex;align-items:center;justify-content:center;font-size:1.15rem;flex-shrink:0;">
                            <i class="ph-bold ph-${(r.fileType && r.fileType.startsWith('image/')) ? 'image' : 'file-pdf'}"></i>
                          </div>
                          <strong style="color:#0f172a;">${esc(r.title)}</strong>
                        </div>
                      </td>
                      <td><span class="badge badge-info" style="font-weight:600;">${esc(r.docType || 'Report')}</span></td>
                      <td><span style="font-size:0.83rem;color:#475569;">${esc(r.uploadedBy || r.generatedBy || 'system')}</span></td>
                      <td><span class="text-muted" style="font-size:0.8rem;">${fmtDT(r.createdAt)}</span></td>
                      <td style="text-align:right;">
                        <div style="display:inline-flex;gap:6px;justify-content:flex-end;">
                          <button class="btn-prenatal-view" onclick="Pages.viewScannedReport('${r.id}')" title="View Document">
                            <i class="ph-bold ph-eye"></i> View
                          </button>
                          ${canWriteMed ? `
                            <button class="btn-prenatal-action" style="color:#dc2626;border-color:#fecaca;" onclick="Pages.deleteScannedReport('${r.id}','${routeKey}')" title="Delete Scanned Document">
                              <i class="ph-bold ph-trash"></i> Delete
                            </button>
                          ` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:56px 20px;text-align:center;">
              <div style="width:60px;height:60px;border-radius:12px;background:#f1f5f9;color:#64748b;display:inline-flex;align-items:center;justify-content:center;font-size:2rem;margin-bottom:14px;">
                <i class="ph-bold ph-camera"></i>
              </div>
              <h3 style="font-size:1.1rem;font-weight:700;color:#1e293b;margin:0 0 6px;">No Scanned Reports Uploaded Yet</h3>
              <p style="font-size:0.85rem;color:#64748b;max-width:400px;margin:0 auto 18px;line-height:1.5;">
                Upload photos or scanned documents of printed DOH forms, physical tally sheets, or handwritten reports to preserve them securely in the system.
              </p>
              ${canWriteMed ? `
                <button class="btn-prenatal-primary" onclick="Pages.showUploadScannedModal('${routeKey}')">
                  <i class="ph-bold ph-upload-simple"></i> Upload Scanned Report
                </button>
              ` : ''}
            </div>
          `}
        ` : `
          <!-- REPORT HISTORY TAB -->
          <div class="prenatal-filter-card" style="margin-bottom:18px;">
            <div class="prenatal-search-input-wrap" style="min-width:280px;flex:1;max-width:460px;">
              <span class="search-icon"><i class="ph-bold ph-magnifying-glass"></i></span>
              <input type="text" class="prenatal-search-input" id="rpt-hist-search" placeholder="Search report title, period, program, or author…" oninput="Pages._filterReportHistory(this.value)">
            </div>
            <div class="prenatal-status-pills" onchange="Pages._filterReportHistProg(event.target.value)">
              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="rpt-prog" id="rp-all" value="all" ${(!window._rptProgFilter || window._rptProgFilter === 'all') ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="rp-all"><i class="ph-bold ph-list-bullets"></i> All Programs</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="rpt-prog" id="rp-prenatal" value="Prenatal" ${window._rptProgFilter === 'Prenatal' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="rp-prenatal"><i class="ph-bold ph-heartbeat"></i> Maternal Care</label>

              <input type="radio" class="prenatal-status-pill-input visually-hidden" name="rpt-prog" id="rp-imm" value="Immunization" ${window._rptProgFilter === 'Immunization' ? 'checked' : ''}>
              <label class="prenatal-status-pill-label" for="rp-imm"><i class="ph-bold ph-baby"></i> Child Immunization</label>
            </div>
          </div>

          ${reports.length ? `
            <div class="prenatal-table-card">
              <table class="prenatal-table" id="rpt-hist-table">
                <thead>
                  <tr>
                    <th><i class="ph-bold ph-tag"></i> Program</th>
                    <th><i class="ph-bold ph-calendar"></i> Reporting Period / Title</th>
                    <th><i class="ph-bold ph-user"></i> Generated By</th>
                    <th><i class="ph-bold ph-clock"></i> Date Generated</th>
                    <th style="text-align:right;"><i class="ph-bold ph-dots-three-outline-vertical"></i> Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${reports.map(r => `
                    <tr data-program="${esc(r.program || '')}" data-search="${esc((r.title || '') + ' ' + (r.program || '') + ' ' + (r.generatedBy || '')).toLowerCase()}">
                      <td>
                        <span class="badge badge-${r.program?.toLowerCase() === 'prenatal' ? 'prenatal' : 'immunization'}" style="font-weight:700;">
                          <i class="ph-bold ph-${r.program?.toLowerCase() === 'prenatal' ? 'heartbeat' : 'baby'}"></i> ${esc(r.program)}
                        </span>
                      </td>
                      <td><strong>${esc(r.title)}</strong></td>
                      <td><span style="font-size:0.83rem;color:#475569;">${esc(r.generatedBy || 'System')}</span></td>
                      <td><span class="text-muted" style="font-size:0.8rem;">${fmtDT(r.createdAt)}</span></td>
                      <td style="text-align:right;">
                        <div style="display:inline-flex;gap:6px;justify-content:flex-end;">
                          <button class="btn-prenatal-view" onclick="Pages.previewReport('${r.id}')" title="Preview Report">
                            <i class="ph-bold ph-eye"></i> View
                          </button>
                          <button class="btn-prenatal-action" onclick="Pages.exportRptPDF('${r.id}')" title="Export PDF">
                            <i class="ph-bold ph-file-pdf"></i> PDF
                          </button>
                          <button class="btn-prenatal-action" onclick="Pages.exportRptExcel('${r.id}')" title="Export Excel">
                            <i class="ph-bold ph-file-xls"></i> Excel
                          </button>
                          <button class="btn-prenatal-action" onclick="Pages.exportRptCSV('${r.id}')" title="Export CSV">
                            <i class="ph-bold ph-file-csv"></i> CSV
                          </button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:56px 20px;text-align:center;">
              <div style="width:60px;height:60px;border-radius:12px;background:#f1f5f9;color:#64748b;display:inline-flex;align-items:center;justify-content:center;font-size:2rem;margin-bottom:14px;">
                <i class="ph-bold ph-file-dashed"></i>
              </div>
              <h3 style="font-size:1.1rem;font-weight:700;color:#1e293b;margin:0 0 6px;">No Generated Reports Yet</h3>
              <p style="font-size:0.85rem;color:#64748b;max-width:380px;margin:0 auto 18px;line-height:1.5;">
                FHSIS monthly health reports generated from Maternal Care or Child Immunization will be archived here.
              </p>
              <button class="btn-prenatal-primary" onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','generate')">
                <i class="ph-bold ph-file-plus"></i> Generate First Report
              </button>
            </div>
          `}
        `}
      </div>`;
    if (window.lucide) lucide.createIcons();
  },

  _filterReportHistory(val) {
    const q = (val || '').trim().toLowerCase();
    const rows = document.querySelectorAll('#rpt-hist-table tbody tr');
    rows.forEach(r => {
      const s = r.dataset.search || '';
      const matchSearch = !q || s.includes(q);
      const matchProg = !window._rptProgFilter || window._rptProgFilter === 'all' || r.dataset.program === window._rptProgFilter;
      r.style.display = (matchSearch && matchProg) ? '' : 'none';
    });
  },

  _filterReportHistProg(prog) {
    window._rptProgFilter = prog || 'all';
    const q = (document.getElementById('rpt-hist-search')?.value || '').trim().toLowerCase();
    const rows = document.querySelectorAll('#rpt-hist-table tbody tr');
    rows.forEach(r => {
      const s = r.dataset.search || '';
      const matchSearch = !q || s.includes(q);
      const matchProg = window._rptProgFilter === 'all' || r.dataset.program === window._rptProgFilter;
      r.style.display = (matchSearch && matchProg) ? '' : 'none';
    });
  },

  _filterScannedReports(val) {
    const q = (val || '').trim().toLowerCase();
    const rows = document.querySelectorAll('#rpt-scanned-table tbody tr');
    rows.forEach(r => {
      const s = r.dataset.search || '';
      r.style.display = (!q || s.includes(q)) ? '' : 'none';
    });
  },

  onReportProgramChange(prog) {
    const scopeEl = document.getElementById('rpt-scope');
    if (!scopeEl) return;
    if (prog === 'immunization') {
      scopeEl.innerHTML = `
        <option value="all">All Enrolled Children (Complete Registry)</option>
        <option value="fic">Fully Immunized Children (FIC) Only</option>
        <option value="overdue">Overdue / Defaulter Children Only</option>
        <option value="pending">In-Progress / Incomplete Only</option>
      `;
    } else {
      scopeEl.innerHTML = `
        <option value="all">All Patients (Complete Registry)</option>
        <option value="active">Active Cases Only</option>
        <option value="high-risk">High-Risk Cases Only</option>
        <option value="delivered">Delivered Cases Only</option>
      `;
    }
  },

  async generateReport(routeKey, btn) {
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ph-bold ph-spinner ph-spin"></i> Generating...'; }
    const month = document.getElementById('rpt-month').value;
    const year = document.getElementById('rpt-year').value;
    const type = document.getElementById('rpt-type').value;
    const scope = document.getElementById('rpt-scope')?.value || 'all';
    const settings = await Pages.getSettings();
    const period = month === 'all' ? `All Records — Year ${year}` : `${monthName(parseInt(month))} ${year}`;
    const prefix = `${year}-${month}`;

    let tableHtml = '';
    try {
      if (type === 'prenatal') {
        const data = await API.get('/prenatal?limit=2000&archived=false');
        const patients = (data.records || []).map(r => ({ ...r, id: String(r._id) }));
        let subset = patients;

        if (scope === 'active') {
          subset = subset.filter(r => r.status === 'Active' && !!r.lmp);
        } else if (scope === 'delivered') {
          subset = subset.filter(r => r.status === 'Delivered');
        } else if (scope === 'high-risk') {
          subset = subset.filter(r => r.highRisk || r.status === 'High-Risk');
        }

        const datePrefix = month !== 'all' ? prefix : String(year);
        if (datePrefix) {
          subset = subset.filter(p => {
            const regMatch = (p.dateOfRegistration || '').startsWith(datePrefix) || String(p.createdAt || '').startsWith(datePrefix);
            const visitMatch = (p.visits || []).some(v => v.date && v.date.startsWith(datePrefix));
            const ifaMatch = (p.ironFolicAcid || []).some(x => x.date && x.date.startsWith(datePrefix));
            const ttMatch = (p.immunizations || []).some(x => x.dateGiven && x.dateGiven.startsWith(datePrefix));
            const delMatch = (p.delivery?.deliveryDate || p.delivery?.dateTerminated || '').startsWith(datePrefix);
            const ppMatch = (p.postpartumCheckups || []).some(x => x.date && x.date.startsWith(datePrefix));
            return regMatch || visitMatch || ifaMatch || ttMatch || delMatch || ppMatch;
          });
        }

        const { headers, rows } = Pages._buildMaternalReportRows(subset, settings);
        tableHtml = `
          <h2 style="text-align:center;font-size:1.05rem;font-weight:700;margin-bottom:2px;">${esc(settings.healthCenterName || 'Barangay Health Center')}</h2>
          <h3 style="text-align:center;font-size:0.92rem;font-weight:600;color:#0d7377;margin-bottom:4px;">Maternal Care &amp; Prenatal Health Registry Report — ${esc(period)}</h3>
          <p style="text-align:center;font-size:0.78rem;margin-bottom:12px;color:#64748b;">Barangay: <strong>${esc(settings.barangayName || '')}</strong>${settings.municipality ? ', ' + esc(settings.municipality) : ''} · Contact: ${esc(settings.contact || '')} · Total Records: <strong>${subset.length}</strong></p>
          <div style="overflow-x:auto;">
            <table class="report-table" style="width:100%;font-size:0.75rem;border-collapse:collapse;">
              <thead>
                <tr style="background:#0f172a;color:#fff;">
                  ${headers.map(h => `<th style="padding:6px 8px;text-align:left;white-space:nowrap;">${esc(h)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${rows.length ? rows.map((r, rIdx) => `
                  <tr style="background:${rIdx % 2 === 0 ? '#fff' : '#f8fafc'};border-bottom:1px solid #e2e8f0;">
                    ${r.map(c => `<td style="padding:5px 8px;white-space:nowrap;">${esc(String(c))}</td>`).join('')}
                  </tr>
                `).join('') : `<tr><td colspan="${headers.length}" style="text-align:center;padding:20px;">No patient records found for ${esc(period)}.</td></tr>`}
              </tbody>
            </table>
          </div>
          <p style="font-size:0.7rem;margin-top:10px;color:#94a3b8;">Generated on: ${new Date().toLocaleString('en-PH')} · System: ${esc(settings.barangayName || 'BHIS')} Health Information System</p>`;
      } else {
        const data = await API.get('/children?limit=2000&archived=false');
        const children = data.records || [];
        let subset = children;
        if (scope === 'fic') {
          subset = subset.filter(c => Imm.isFIC(c));
        } else if (scope === 'overdue') {
          subset = subset.filter(c => Imm.isOverdue(c));
        } else if (scope === 'pending') {
          subset = subset.filter(c => !Imm.isFIC(c));
        }
        const datePrefix = month !== 'all' ? prefix : String(year);
        if (datePrefix) {
          subset = subset.filter(c => (c.vaccines || []).some(v => (v.date || v.dateGiven || '').startsWith(datePrefix)) || (c.dob || '').startsWith(datePrefix) || String(c.createdAt || '').startsWith(datePrefix));
        }
        const finalChildren = subset;

        tableHtml = `
          <h2 style="text-align:center;font-size:1.05rem;font-weight:700;margin-bottom:2px;">${esc(settings.healthCenterName || 'Barangay Health Center')}</h2>
          <h3 style="text-align:center;font-size:0.92rem;font-weight:600;color:#0d7377;margin-bottom:4px;">Child Immunization Health Report — ${esc(period)}</h3>
          <p style="text-align:center;font-size:0.78rem;margin-bottom:12px;color:#64748b;">Barangay: <strong>${esc(settings.barangayName || '')}</strong>${settings.municipality ? ', ' + esc(settings.municipality) : ''} · Contact: ${esc(settings.contact || '')} · Total Children: <strong>${finalChildren.length}</strong></p>
          <div style="overflow-x:auto;">
            <table class="report-table" style="width:100%;font-size:0.75rem;border-collapse:collapse;">
              <thead>
                <tr style="background:#0f172a;color:#fff;">
                  <th style="padding:6px 8px;text-align:left;white-space:nowrap;">#</th>
                  <th style="padding:6px 8px;text-align:left;white-space:nowrap;">Child Name</th>
                  <th style="padding:6px 8px;text-align:left;white-space:nowrap;">Sex</th>
                  <th style="padding:6px 8px;text-align:left;white-space:nowrap;">DOB</th>
                  <th style="padding:6px 8px;text-align:left;white-space:nowrap;">Mother's Name</th>
                  <th style="padding:6px 8px;text-align:left;white-space:nowrap;">Address / Purok</th>
                  <th style="padding:6px 8px;text-align:left;white-space:nowrap;">Barangay</th>
                  <th style="padding:6px 8px;text-align:left;white-space:nowrap;">Vaccines Given</th>
                  <th style="padding:6px 8px;text-align:left;white-space:nowrap;">Completion %</th>
                </tr>
              </thead>
              <tbody>
                ${finalChildren.length ? finalChildren.map((c, i) => {
                  const vaccines = (c.vaccines || [])
                    .filter(v => v.status === 'Given' || !v.status)
                    .map(v => {
                      const s = VACCINE_SCHEDULE.find(x => typeof Imm !== 'undefined' && Imm.isMatch ? Imm.isMatch(v.vaccineId, x) : (x.id === v.vaccineId || x.code === v.vaccineId));
                      const dDate = v.dateGiven || v.date || '';
                      return `${s?.name || v.vaccineId} D${v.dose ?? v.doseNumber}${dDate ? ' (' + fmtMDY(dDate) + ')' : ''}`;
                    }).join(', ') || 'None';
                  return `
                    <tr style="background:${i % 2 === 0 ? '#fff' : '#f8fafc'};border-bottom:1px solid #e2e8f0;">
                      <td style="padding:5px 8px;">${i + 1}</td>
                      <td style="padding:5px 8px;font-weight:600;">${esc(c.name)}</td>
                      <td style="padding:5px 8px;">${esc(c.sex || '—')}</td>
                      <td style="padding:5px 8px;">${fmtDate(c.dob)}</td>
                      <td style="padding:5px 8px;">${esc(c.motherName)}</td>
                      <td style="padding:5px 8px;">${esc(c.address || c.purok || '—')}</td>
                      <td style="padding:5px 8px;">${esc(settings.barangayName || '')}</td>
                      <td style="padding:5px 8px;">${esc(vaccines)}</td>
                      <td style="padding:5px 8px;">${Imm.completion(c)}%</td>
                    </tr>`;
                }).join('') : `<tr><td colspan="9" style="text-align:center;padding:20px;">No child immunization records found for ${esc(period)}.</td></tr>`}
              </tbody>
            </table>
          </div>
          <p style="font-size:0.7rem;margin-top:10px;color:#94a3b8;">Generated on: ${new Date().toLocaleString('en-PH')} · System: ${esc(settings.barangayName || 'BHIS')} Health Information System</p>`;
      }

      const postData = {
        type: 'generated',
        title: period,
        program: type === 'prenatal' ? 'Prenatal' : 'Immunization',
        month: month === 'all' ? 0 : parseInt(month),
        year: parseInt(year),
        dataSnapshot: { tableHtml }
      };

      const curSession = typeof Auth !== 'undefined' ? Auth.getSession() : null;
      const canWriteMed = window.Permissions ? Permissions.has('canWriteMedical', curSession) : (curSession?.role !== 'BHW');
      let saved;
      if (canWriteMed) {
        const res = await API.post('/reports', postData);
        saved = res.report;
        saved.id = String(saved._id);
      } else {
        saved = { ...postData, id: 'preview-' + Date.now(), createdAt: new Date().toISOString() };
      }
      if (!State.cache.reports) State.cache.reports = [];
      State.cache.reports.unshift(saved);

      const area = document.getElementById('rpt-preview-area');
      if (area) {
        area.innerHTML = `
          <div class="prenatal-table-card" style="box-shadow:0 4px 14px rgba(0,0,0,0.06);border:1px solid #cbd5e1;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:14px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="badge badge-prenatal" style="font-weight:700;">OFFICIAL PREVIEW</span>
                <strong style="font-size:0.95rem;color:#0f172a;">${esc(period)}</strong>
              </div>
              <div style="display:flex;gap:8px;align-items:center;">
                <button class="btn-prenatal-action" onclick="Pages.exportRptPDF('${saved.id}')" title="Export as PDF Document">
                  <i class="ph-bold ph-file-pdf"></i> PDF
                </button>
                <button class="btn-prenatal-action" onclick="Pages.exportRptExcel('${saved.id}')" title="Export as Excel Spreadsheet">
                  <i class="ph-bold ph-file-xls"></i> Excel
                </button>
                <button class="btn-prenatal-action" onclick="Pages.exportRptCSV('${saved.id}')" title="Export as CSV Document">
                  <i class="ph-bold ph-file-csv"></i> CSV
                </button>
              </div>
            </div>
            <div class="report-preview" style="max-height:60vh;overflow-y:auto;overflow-x:auto;padding:18px;">${tableHtml}</div>
          </div>`;
        if (window.lucide) lucide.createIcons();
      }
      UI.toast(canWriteMed ? 'Report generated with all registry data!' : 'Report preview generated (Read-Only mode — not saved to archive).', 'success');
    } catch (err) {
      UI.toast('Error generating report: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph-bold ph-chart-bar"></i> Generate &amp; Preview Report'; }
    }
  },

  previewReport(reportId) {
    const r = State.cache.reports.find(x => x.id === reportId);
    if (!r) return;
    const tableHtml = r.dataSnapshot?.tableHtml || '<p>Report data not available.</p>';
    UI.showModal(`
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:36px;height:36px;border-radius:8px;background:#e8f5e9;color:#0d2818;display:flex;align-items:center;justify-content:center;font-size:1.2rem;">
            <i class="ph-bold ph-file-text"></i>
          </div>
          <div>
            <h3 style="margin:0;font-size:1.05rem;">${r.program} Report — ${esc(r.title)}</h3>
            <p style="margin:2px 0 0;font-size:0.75rem;color:#64748b;">FHSIS Summary Document Preview</p>
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i></button>
      </div>
      <div class="report-preview" style="max-height:65vh;overflow-y:auto;overflow-x:auto;padding:14px;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">${tableHtml}</div>
      <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;flex-wrap:wrap;">
        <button class="btn-prenatal-action" onclick="Pages.exportRptPDF('${r.id}')"><i class="ph-bold ph-file-pdf"></i> Export PDF</button>
        <button class="btn-prenatal-primary" onclick="Pages.exportRptExcel('${r.id}')"><i class="ph-bold ph-file-xls"></i> Export Excel</button>
        <button class="btn-prenatal-action" onclick="Pages.exportRptCSV('${r.id}')"><i class="ph-bold ph-file-csv"></i> Export CSV</button>
        <button class="btn-prenatal-action" onclick="Pages.syncReportToGoogleDrive('${r.id}')" style="color:#ea4335;border-color:#fecaca;background:#fff5f5;" title="Archive copy to Barangay Google Drive folder">
          <i class="ph-bold ph-cloud-arrow-up"></i> Save to Drive
        </button>
      </div>`, { size: 'xl' });
  },

  _parseReportTable(html) {
    const d = new DOMParser().parseFromString(html, 'text/html');
    const hdr = [...d.querySelectorAll('thead th')].map(t => t.textContent.trim());
    const bdy = [...d.querySelectorAll('tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent.trim())).filter(row => row.length > 0 && row.some(cell => cell.length > 0));
    return { hdr, bdy };
  },

  async exportRptPDF(reportId) {
    const r = State.cache.reports.find(x => x.id === reportId);
    if (!r) return;
    if (!window.jspdf) { UI.toast('PDF library not loaded.', 'error'); return; }
    const settings = await Pages.getSettings();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', format: 'a4' });
    const tableHtml = r.dataSnapshot?.tableHtml || '';
    const { hdr, bdy } = Pages._parseReportTable(tableHtml);

    // Sanitize non-standard unicode characters that corrupt in standard jsPDF WinAnsi encoding
    const cleanCell = (v) => String(v || '').replace(/—/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/½/g, '1/2');
    const cleanHdr = hdr.map(cleanCell);
    const cleanBdy = bdy.map(row => row.map(cleanCell));

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(cleanCell(settings.healthCenterName || 'Barangay Health Center'), 14, 12);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`${r.program} Care Report - ${cleanCell(r.title)}`, 14, 17);
    doc.text(`Barangay: ${cleanCell(settings.barangayName || '')}${settings.municipality ? ', ' + cleanCell(settings.municipality) : ''}`, 14, 22);
    doc.autoTable({
      startY: 26,
      head: [cleanHdr],
      body: cleanBdy,
      theme: 'grid',
      styles: { fontSize: 6.5, cellPadding: 1.5, lineColor: [226, 232, 240], lineWidth: 0.1 },
      headStyles: { fillColor: [13, 115, 119], textColor: [255, 255, 255], fontStyle: 'bold' },
      horizontalPageBreak: true,
    });
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(7.5);
      doc.setTextColor(140);
      doc.text(`Page ${i} of ${pageCount} | Generated: ${new Date().toLocaleDateString('en-PH')} | ${cleanCell(settings.barangayName || '')} BHIS`, 14, doc.internal.pageSize.getHeight() - 6);
    }
    const cleanTitle = (r.title || 'report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    doc.save(`bhis-${r.program.toLowerCase()}-${cleanTitle}.pdf`);
    if (typeof Audit !== 'undefined' && Audit.log) {
      Audit.log('export', `Report: ${r.program}`, `Exported ${r.title} to PDF`);
    }
    UI.toast('Report exported to PDF!', 'success');
  },

  async exportRptExcel(reportId) {
    const r = State.cache.reports.find(x => x.id === reportId);
    if (!r) return;
    if (!window.XLSX) { UI.toast('Excel library not loaded.', 'error'); return; }
    const settings = await Pages.getSettings();
    const tableHtml = r.dataSnapshot?.tableHtml || '';
    const { hdr, bdy } = Pages._parseReportTable(tableHtml);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      [`${settings.healthCenterName || 'Barangay Health Center'} — ${r.program} Report`],
      [`Period: ${r.title}`],
      [`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`],
      [`Contact: ${settings.contact || ''}`],
      [],
      hdr,
      ...bdy,
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    const cleanTitle = (r.title || 'report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    XLSX.writeFile(wb, `bhis-${r.program.toLowerCase()}-${cleanTitle}.xlsx`);
    if (typeof Audit !== 'undefined' && Audit.log) {
      Audit.log('export', `Report: ${r.program}`, `Exported ${r.title} to Excel`);
    }
    UI.toast('Report exported to Excel!', 'success');
  },

  async exportRptCSV(reportId) {
    const r = State.cache.reports.find(x => x.id === reportId);
    if (!r) return;
    const settings = await Pages.getSettings();
    const tableHtml = r.dataSnapshot?.tableHtml || '';
    const { hdr, bdy } = Pages._parseReportTable(tableHtml);
    const rows = [
      [`${settings.healthCenterName || 'Barangay Health Center'} — ${r.program} Report`],
      [`Period: ${r.title}`],
      [`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`],
      [`Contact: ${settings.contact || ''}`],
      [],
      hdr,
      ...bdy
    ];
    const csvContent = '\uFEFF' + rows.map(row =>
      row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
    ).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const cleanTitle = (r.title || 'report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    link.setAttribute('href', url);
    link.setAttribute('download', `bhis-${r.program.toLowerCase()}-${cleanTitle}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    UI.toast('Report exported to CSV!', 'success');
  },

  async autoGenerateAndExport(format, routeKey) {
    try {
      const fmt = (format || 'pdf').toLowerCase() === 'exel' ? 'excel' : (format || 'pdf').toLowerCase();
      UI.toast(`Auto-generating report for ${fmt.toUpperCase()} export...`, 'info');

      const btn = document.querySelector('#main-content button.btn-prenatal-primary') || null;
      await Pages.generateReport(routeKey, btn);

      const latest = State.cache.reports && State.cache.reports[0];
      if (!latest) {
        UI.toast('Could not generate report for export.', 'error');
        return;
      }

      if (fmt === 'pdf') {
        await Pages.exportRptPDF(latest.id);
      } else if (fmt === 'excel') {
        await Pages.exportRptExcel(latest.id);
      } else if (fmt === 'csv') {
        await Pages.exportRptCSV(latest.id);
      }
    } catch (err) {
      console.error('Auto-generate error:', err);
      UI.toast('Report generation failed: ' + err.message, 'error');
    }
  },

  // ──────────────────────────────────────────────────────────────
  // REPORTS: SCANNED / HANDWRITTEN REPORT UPLOAD
  // ──────────────────────────────────────────────────────────────
  showUploadScannedModal(routeKey) {
    UI.showModal(`
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:36px;height:36px;border-radius:8px;background:#e8f5e9;color:#0d2818;display:flex;align-items:center;justify-content:center;font-size:1.2rem;">
            <i class="ph-bold ph-upload-simple"></i>
          </div>
          <div>
            <h3 style="margin:0;font-size:1.05rem;">Upload Scanned Report</h3>
            <p style="margin:2px 0 0;font-size:0.75rem;color:#64748b;">Physical tally sheet or paper form archiving</p>
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i></button>
      </div>
      <p class="text-muted" style="font-size:0.82rem;margin-bottom:16px;">Upload a clear photo or scanned PDF of a physical paper health report, DOH tally sheet, or handwritten log.</p>
      <form onsubmit="Pages.saveScannedReport(event,'${routeKey}')" novalidate>
        <div id="sr-error-box" style="display:none;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;border-radius:10px;padding:10px 14px;font-size:0.82rem;font-weight:600;margin-bottom:14px;display:none;align-items:flex-start;gap:8px;">
          <i class="ph-bold ph-warning-circle" style="font-size:1.05rem;flex-shrink:0;margin-top:1px;"></i>
          <span id="sr-error-text"></span>
        </div>
        <div class="form-group">
          <label style="font-weight:600;font-size:0.83rem;">Title / Description *</label>
          <input type="text" class="form-control" id="sr-title" maxlength="120" required placeholder="e.g., January 2026 Prenatal Tally Sheet">
        </div>
        <div class="form-group">
          <label style="font-weight:600;font-size:0.83rem;">Document Type</label>
          <select class="form-control" id="sr-type">
            <option value="Prenatal Report">Prenatal Report</option>
            <option value="Immunization Report">Immunization Report</option>
            <option value="FHSIS Form">FHSIS Form</option>
            <option value="Tally Sheet">Tally Sheet</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <div class="form-group">
          <label style="font-weight:600;font-size:0.83rem;">Image / PDF File *</label>
          <input type="file" class="form-control" id="sr-file" required accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf">
          <span style="font-size:0.74rem;color:#64748b;display:block;margin-top:4px;">Allowed formats: JPG, PNG, WEBP, or PDF only (max 10 MB). Scripts and executable files are blocked.</span>
        </div>
        <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;margin-top:20px;">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn-prenatal-primary"><i class="ph-bold ph-upload-simple"></i> Upload Report</button>
        </div>
      </form>`);
  },

  saveScannedReport(e, routeKey) {
    e.preventDefault();
    const errBox = document.getElementById('sr-error-box');
    const errText = document.getElementById('sr-error-text');
    const showErr = (msg) => {
      if (errBox && errText) {
        errText.textContent = msg;
        errBox.style.display = 'flex';
      }
      UI.toast(msg, 'error');
    };
    if (errBox) errBox.style.display = 'none';

    const title = document.getElementById('sr-title').value.trim();
    const docType = document.getElementById('sr-type').value;
    const file = document.getElementById('sr-file').files[0];

    if (!title) { showErr('Please enter a Title / Description for this report.'); return; }
    if (title.length > 120) { showErr('Title / Description must be 120 characters or fewer.'); return; }
    if (/[<>]|javascript:|data\s*:|on[a-z]+\s*=/i.test(title)) {
      showErr('Invalid Title / Description: HTML tags and scripts are not allowed.');
      return;
    }
    if (!file) { showErr('Please select a JPG, PNG, WEBP, or PDF file to upload.'); return; }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    const allowedExts = /\.(jpe?g|png|webp|pdf)$/i;
    if (!allowedMimes.includes(file.type) || !allowedExts.test(file.name || '')) {
      showErr('Invalid file type. Only JPG, PNG, WEBP images and PDF documents are allowed (scripts, HTML, SVG, and executables are blocked).');
      return;
    }
    if (/[<>]|javascript:|on[a-z]+\s*=/i.test(file.name || '')) {
      showErr('Invalid file name: HTML tags and scripts are not allowed.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) { showErr('File is too large. Maximum size is 10 MB.'); return; }

    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Uploading...'; }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = String(ev.target.result || '');
      if (!/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
        showErr('Invalid or corrupted file encoding. Please upload a valid JPG, PNG, WEBP, or PDF file.');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph-bold ph-upload-simple"></i> Upload Report'; }
        return;
      }
      const data = {
        type: 'scanned',
        title,
        docType,
        fileType: file.type,
        fileName: file.name,
        dataUrl,
      };
      try {
        await API.post('/reports', data);
        UI.closeModal();
        UI.toast(`Report "${title}" uploaded!`, 'success');
        await Pages._reportsPage(document.getElementById('main-content'), Auth.getSession(), routeKey, 'scanned');
      } catch (err) {
        showErr(err.message || 'Upload failed. Please check the file and try again.');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph-bold ph-upload-simple"></i> Upload Report'; }
      }
    };
    reader.onerror = () => {
      showErr('Failed to read file. Please try again.');
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph-bold ph-upload-simple"></i> Upload Report'; }
    };
    reader.readAsDataURL(file);
  },

  viewScannedReport(reportId) {
    const r = State.cache.scanned.find(x => x.id === reportId);
    if (!r) return;
    const safeDataUrl = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(String(r.dataUrl || '')) ? r.dataUrl : '';
    const isImg = safeDataUrl.startsWith('data:image/');
    UI.showModal(`
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:36px;height:36px;border-radius:8px;background:#e8f5e9;color:#0d2818;display:flex;align-items:center;justify-content:center;font-size:1.2rem;">
            <i class="ph-bold ph-${isImg ? 'image' : 'file-pdf'}"></i>
          </div>
          <div>
            <h3 style="margin:0;font-size:1.05rem;">${esc(r.title)}</h3>
            <p style="margin:2px 0 0;font-size:0.75rem;color:#64748b;">${esc(r.docType)} &middot; Uploaded by ${esc(r.generatedBy || r.uploadedBy || 'System')} on ${fmtDT(r.createdAt)}</p>
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i class="ph-bold ph-x"></i></button>
      </div>
      ${!safeDataUrl
        ? `<div class="alert alert-danger">This attachment failed security validation and cannot be previewed.</div>`
        : isImg
        ? `<div style="text-align:center;background:#0f172a;padding:12px;border-radius:8px;"><img src="${safeDataUrl}" alt="${esc(r.title)}" style="max-width:100%;max-height:70vh;border-radius:4px;object-fit:contain;"></div>`
        : `<div class="alert alert-info" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
            <div>
              <i class="ph-bold ph-file-pdf" style="font-size:1.4rem;color:#dc2626;vertical-align:middle;margin-right:6px;"></i>
              <strong>${esc(r.fileName || 'Scanned Document.pdf')}</strong>
            </div>
            <a href="${safeDataUrl}" download="${esc(r.fileName || 'report.pdf')}" class="btn-prenatal-primary" style="padding:6px 14px;font-size:0.82rem;">
              <i class="ph-bold ph-download-simple"></i> Download PDF
            </a>
          </div>`}
    `, { size: 'lg' });
  },

  deleteScannedReport(reportId, routeKey) {
    const r = State.cache.scanned.find(x => x.id === reportId);
    if (!r) return;
    UI.confirm('Delete Scanned Report', `Delete "${r.title}"? This cannot be undone.`, async () => {
      try {
        await API.delete('/reports/' + reportId);
        UI.toast(`"${r.title}" deleted.`, 'success');
        await Pages._reportsPage(document.getElementById('main-content'), Auth.getSession(), routeKey, 'scanned');
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      }
    });
  },

  async syncReportToGoogleDrive(reportId) {
    const r = State.cache.reports.find(x => x.id === reportId);
    if (!r) return;

    UI.confirm('Google Drive Archiving', `Archive an official copy of "${r.title}" to your Barangay Google Drive cloud folder?`, async () => {
      try {
        UI.toast('Uploading report backup to Google Drive…', 'info');
        const res = await API.post('/settings/backup-to-drive', {});
        const linkHtml = res.webViewLink
          ? ` (<a href="${res.webViewLink}" target="_blank" style="color:#fff;text-decoration:underline;">View on Drive</a>)`
          : '';
        UI.toast('Report successfully archived to Google Drive!' + (res.webViewLink ? ' Check Drive folder.' : ''), 'success');
      } catch (err) {
        UI.toast('Google Drive Archiving Failed: ' + err.message, 'error');
      }
    });
  }
});
