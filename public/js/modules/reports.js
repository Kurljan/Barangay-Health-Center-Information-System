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

    const now = new Date();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curYear = String(now.getFullYear());

    el.innerHTML = `
      <div class="page-header">
        <h1>Reports</h1>
        <p>Auto-generate, preview, and export FHSIS monthly health reports.</p>
      </div>
      <div class="page-content">
        <div class="tabs">
          <button class="tab-btn ${tab === 'generate' ? 'active' : ''}" onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','generate')">Generate Report</button>
          <button class="tab-btn ${tab === 'history' ? 'active' : ''}"  onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','history')">Report History</button>
          <button class="tab-btn ${tab === 'scanned' ? 'active' : ''}"  onclick="Pages._reportsPage(document.getElementById('main-content'),null,'${routeKey}','scanned')">📷 Scanned Reports</button>
        </div>
        ${tab === 'generate' ? `
          <div style="display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start;">
            <div class="card" style="min-width:300px;max-width:480px;flex:1;">
              <h3 style="margin-bottom:18px;font-size:0.95rem;">Report Parameters</h3>
              <div class="form-row">
                <div class="form-group">
                  <label>Reporting Period / Month</label>
                  <select class="form-control" id="rpt-month">
                    <option value="all">All Records / Cumulative</option>
                    ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => `<option value="${String(i + 1).padStart(2, '0')}" ${String(i + 1).padStart(2, '0') === curMonth ? 'selected' : ''}>${m}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label>Year</label>
                  <select class="form-control" id="rpt-year">
                    ${[parseInt(curYear) - 2, parseInt(curYear) - 1, parseInt(curYear)].map(y => `<option value="${y}" ${String(y) === curYear ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>Report Type</label>
                  <select class="form-control" id="rpt-type">
                    <option value="prenatal">Maternal Care & Prenatal Report</option>
                    <option value="immunization">Child Immunization Report</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Patient Scope</label>
                  <select class="form-control" id="rpt-scope">
                    <option value="all">All Patients (Complete Registry)</option>
                    <option value="active">Active Cases Only</option>
                    <option value="high-risk">High-Risk Cases Only</option>
                    <option value="delivered">Delivered Cases Only</option>
                  </select>
                </div>
              </div>
              <div style="margin-top:6px;">
                <button class="btn btn-dark" onclick="Pages.generateReport('${routeKey}', this)"><i data-lucide="file-bar-chart"></i> Generate & Preview</button>
              </div>
            </div>
            <div id="rpt-preview-area" style="flex:1;min-width:320px;overflow:hidden;"></div>
          </div>
        ` : tab === 'scanned' ? `
          <div class="section-header mb-16">
            <div></div>
            <button class="btn btn-dark" onclick="Pages.showUploadScannedModal('${routeKey}')"><i data-lucide="upload"></i> Upload Scanned Report</button>
          </div>
          ${scanned.length ? `<div class="table-wrapper"><div style="overflow-x:auto;"><table>
            <thead><tr><th>Title / Description</th><th>Type</th><th>Uploaded By</th><th>Date Uploaded</th><th>Actions</th></tr></thead>
            <tbody>
              ${scanned.map(r => `<tr>
                <td><strong>${esc(r.title)}</strong></td>
                <td><span class="badge badge-info">${esc(r.docType || 'Report')}</span></td>
                <td>${esc(r.uploadedBy || r.generatedBy || 'system')}</td>
                <td class="text-muted">${fmtDT(r.createdAt)}</td>
                <td><div style="display:flex;gap:6px;">
                  <button class="btn btn-outline btn-sm" onclick="Pages.viewScannedReport('${r.id}')">View</button>
                  <button class="btn btn-danger btn-sm" onclick="Pages.deleteScannedReport('${r.id}','${routeKey}')">Delete</button>
                </div></td>
              </tr>`).join('')}
            </tbody>
          </table></div></div>` : '<div class="empty-state"><div class="empty-state-icon">📷</div><p>No scanned reports uploaded yet. Upload handwritten or printed reports here.</p></div>'}
        ` : `
          ${reports.length ? `<div class="table-wrapper"><div style="overflow-x:auto;"><table>
            <thead><tr><th>Report Type</th><th>Period</th><th>Generated By</th><th>Date Generated</th><th>Actions</th></tr></thead>
            <tbody>
              ${reports.map(r => `<tr>
                <td><span class="badge badge-${r.program?.toLowerCase() === 'prenatal' ? 'prenatal' : 'immunization'}">${r.program}</span></td>
                <td><strong>${esc(r.title)}</strong></td>
                <td>${esc(r.generatedBy)}</td>
                <td class="text-muted">${fmtDT(r.createdAt)}</td>
                <td><div style="display:flex;gap:6px;">
                  <button class="btn btn-outline btn-sm" onclick="Pages.previewReport('${r.id}')">Preview</button>
                  <button class="btn btn-outline btn-sm" onclick="Pages.exportRptPDF('${r.id}')">PDF</button>
                  <button class="btn btn-outline btn-sm" onclick="Pages.exportRptExcel('${r.id}')">Excel</button>
                </div></td>
              </tr>`).join('')}
            </tbody>
          </table></div></div>` : '<div class="empty-state"><div class="empty-state-icon">📄</div><p>No reports generated yet.</p></div>'}
        `}
      </div>`;
    if (window.lucide) lucide.createIcons();
  },

  async generateReport(routeKey, btn) {
    if (btn) { btn.disabled = true; btn.innerHTML = '<i data-lucide="loader"></i> Generating...'; }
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

        if (month !== 'all') {
          const monthFiltered = subset.filter(p => {
            const regMatch = (p.dateOfRegistration || '').startsWith(prefix) || String(p.createdAt || '').startsWith(prefix);
            const visitMatch = (p.visits || []).some(v => v.date && v.date.startsWith(prefix));
            const ifaMatch = (p.ironFolicAcid || []).some(x => x.date && x.date.startsWith(prefix));
            const ttMatch = (p.immunizations || []).some(x => x.dateGiven && x.dateGiven.startsWith(prefix));
            const delMatch = (p.delivery?.deliveryDate || p.delivery?.dateTerminated || '').startsWith(prefix);
            const ppMatch = (p.postpartumCheckups || []).some(x => x.date && x.date.startsWith(prefix));
            return regMatch || visitMatch || ifaMatch || ttMatch || delMatch || ppMatch;
          });
          if (monthFiltered.length > 0) {
            subset = monthFiltered;
          }
        }

        const { headers, rows } = Pages._buildMaternalReportRows(subset, settings);
        tableHtml = `
          <h2 style="text-align:center;font-size:1.05rem;font-weight:700;margin-bottom:2px;">${esc(settings.healthCenterName || 'Barangay Health Center')}</h2>
          <h3 style="text-align:center;font-size:0.92rem;font-weight:600;color:#0d7377;margin-bottom:4px;">Maternal Care & Prenatal Health Registry Report — ${esc(period)}</h3>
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
                `).join('') : `<tr><td colspan="${headers.length}" style="text-align:center;padding:20px;">No patient records found.</td></tr>`}
              </tbody>
            </table>
          </div>
          <p style="font-size:0.7rem;margin-top:10px;color:#94a3b8;">Generated on: ${new Date().toLocaleString('en-PH')} · System: ${esc(settings.barangayName || 'BHIS')} Health Information System</p>`;
      } else {
        const data = await API.get('/children?limit=2000&archived=false');
        const children = data.records || [];
        const subset = month === 'all'
          ? children
          : children.filter(c => (c.vaccines || []).some(v => v.dateGiven && v.dateGiven.startsWith(prefix)) || (c.dob || '').startsWith(prefix) || String(c.createdAt || '').startsWith(prefix));
        const finalChildren = (subset.length || month === 'all') ? subset : children;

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
                  const vaccines = (c.vaccines || []).map(v => {
                    const s = VACCINE_SCHEDULE.find(x => x.id === v.vaccineId);
                    return `${s?.name || v.vaccineId} D${v.dose}${v.dateGiven ? ' (' + fmtMDY(v.dateGiven) + ')' : ''}`;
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
                }).join('') : `<tr><td colspan="9" style="text-align:center;padding:20px;">No child immunization records found.</td></tr>`}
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

      const res = await API.post('/reports', postData);
      const saved = res.report;
      saved.id = String(saved._id);
      if (!State.cache.reports) State.cache.reports = [];
      State.cache.reports.unshift(saved);

      const area = document.getElementById('rpt-preview-area');
      if (area) {
        area.innerHTML = `
          <div class="card">
            <div class="section-header">
              <span class="section-title">Preview — ${esc(period)}</span>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-outline btn-sm" onclick="Pages.exportRptPDF('${saved.id}')"><i data-lucide="file-text"></i> PDF</button>
                <button class="btn btn-outline btn-sm" onclick="Pages.exportRptExcel('${saved.id}')"><i data-lucide="table-2"></i> Excel</button>
              </div>
            </div>
            <div class="report-preview" style="max-height:60vh;overflow-y:auto;overflow-x:auto;">${tableHtml}</div>
          </div>`;
        if (window.lucide) lucide.createIcons();
      }
      UI.toast('Report generated with all maternal care data!', 'success');
    } catch (err) {
      UI.toast('Error generating report: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i data-lucide="file-bar-chart"></i> Generate & Preview'; }
    }
  },

  previewReport(reportId) {
    const r = State.cache.reports.find(x => x.id === reportId);
    if (!r) return;
    const tableHtml = r.dataSnapshot?.tableHtml || '<p>Report data not available.</p>';
    UI.showModal(`
      <div class="modal-header"><h3>${r.program} Report — ${esc(r.title)}</h3><button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button></div>
      <div class="report-preview" style="max-height:65vh;overflow-y:auto;overflow-x:auto;">${tableHtml}</div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="Pages.exportRptPDF('${r.id}')"><i data-lucide="file-text"></i> Export PDF</button>
        <button class="btn btn-dark" onclick="Pages.exportRptExcel('${r.id}')"><i data-lucide="table-2"></i> Export Excel</button>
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
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(settings.healthCenterName || 'Barangay Health Center', 14, 12);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`${r.program} Care Report — ${r.title}`, 14, 17);
    doc.text(`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`, 14, 22);
    doc.autoTable({
      startY: 26,
      head: [hdr],
      body: bdy,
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
      doc.text(`Page ${i} of ${pageCount} | Generated: ${new Date().toLocaleDateString('en-PH')} | ${settings.barangayName || ''} BHIS`, 14, doc.internal.pageSize.getHeight() - 6);
    }
    const cleanTitle = (r.title || 'report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    doc.save(`bhis-${r.program.toLowerCase()}-${cleanTitle}.pdf`);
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
    UI.toast('Report exported to Excel!', 'success');
  },

  // ──────────────────────────────────────────────────────────────
  // REPORTS: SCANNED / HANDWRITTEN REPORT UPLOAD
  // ──────────────────────────────────────────────────────────────
  showUploadScannedModal(routeKey) {
    UI.showModal(`
      <div class="modal-header"><h3>Upload Scanned / Handwritten Report</h3><button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button></div>
      <p class="text-muted mb-16">Upload a photo or scanned image of a printed or handwritten health report.</p>
      <form onsubmit="Pages.saveScannedReport(event,'${routeKey}')" novalidate>
        <div class="form-group"><label>Title / Description *</label><input type="text" class="form-control" id="sr-title" required placeholder="e.g., January 2025 Prenatal Tally Sheet"></div>
        <div class="form-group">
          <label>Document Type</label>
          <select class="form-control" id="sr-type">
            <option value="Prenatal Report">Prenatal Report</option>
            <option value="Immunization Report">Immunization Report</option>
            <option value="FHSIS Form">FHSIS Form</option>
            <option value="Tally Sheet">Tally Sheet</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <div class="form-group"><label>Image / PDF File *</label><input type="file" class="form-control" id="sr-file" required accept="image/*,application/pdf"></div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary"><i data-lucide="upload"></i> Upload Report</button>
        </div>
      </form>`);
  },

  saveScannedReport(e, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Uploading...'; }
    const title = document.getElementById('sr-title').value.trim();
    const docType = document.getElementById('sr-type').value;
    const file = document.getElementById('sr-file').files[0];
    if (!file) { UI.toast('Please select a file to upload.', 'error'); if (btn) btn.disabled = false; return; }
    if (file.size > 10 * 1024 * 1024) { UI.toast('File is too large. Maximum size is 10 MB.', 'error'); if (btn) btn.disabled = false; return; }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const data = {
        type: 'scanned',
        title,
        docType,
        fileType: file.type,
        fileName: file.name,
        dataUrl: ev.target.result,
      };
      try {
        await API.post('/reports', data);
        UI.closeModal();
        UI.toast(`Report "${title}" uploaded!`, 'success');
        await Pages._reportsPage(document.getElementById('main-content'), Auth.getSession(), routeKey, 'scanned');
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
        if (btn) { btn.disabled = false; btn.textContent = 'Upload Report'; }
      }
    };
    reader.onerror = () => {
      UI.toast('Failed to read file. Please try again.', 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Upload Report'; }
    };
    reader.readAsDataURL(file);
  },

  viewScannedReport(reportId) {
    const r = State.cache.scanned.find(x => x.id === reportId);
    if (!r) return;
    const isImg = r.fileType && r.fileType.startsWith('image/');
    UI.showModal(`
      <div class="modal-header"><h3>${esc(r.title)}</h3><button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button></div>
      <p class="text-muted" style="font-size:0.8rem;margin-bottom:12px;"><span class="badge badge-info">${esc(r.docType)}</span> &nbsp;Uploaded by <strong>${esc(r.generatedBy)}</strong> on ${fmtDT(r.createdAt)}</p>
      ${isImg
        ? `<img src="${r.dataUrl}" alt="${esc(r.title)}" style="width:100%;border-radius:6px;border:1px solid var(--border);">`
        : `<div class="alert alert-info">📄 PDF file: <strong>${esc(r.fileName)}</strong><br><a href="${r.dataUrl}" download="${esc(r.fileName)}" class="btn btn-outline btn-sm" style="margin-top:10px;">Download PDF</a></div>`}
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
  }
});
