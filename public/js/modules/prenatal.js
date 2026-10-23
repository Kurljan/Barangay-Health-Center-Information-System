'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   prenatal.js — Maternal Care, 7-Section Clinical Form, & Visits
   ================================================================ */

window.Pages = window.Pages || {};

Object.assign(window.Pages, {
  // ──────────────────────────────────────────────────────────────
  // PRENATAL CARE (shared: admin-prenatal / midwife-prenatal)
  // ──────────────────────────────────────────────────────────────
  prenatalPage(el, session, routeKey) { this._prenatalList(el, session, routeKey, 1); },

  async _prenatalList(el, session, routeKey, page) {
    State.prenatal.page = page;
    const params = new URLSearchParams({ page, limit: 20 });
    if (State.prenatal.search) params.set('search', State.prenatal.search);
    if (State.prenatal.filter !== 'all') params.set('status', State.prenatal.filter);

    const tbody = el.querySelector('#prenatal-tbody');
    const footer = el.querySelector('#prenatal-footer');
    const isRefresh = !!(tbody && footer);

    if (!isRefresh) {
      el.innerHTML = `<div class="page-header"><h1>Prenatal Care</h1><p>Register and track prenatal patients, log check-up visits, and record deliveries.</p></div><div class="page-content"><div class="section-header mb-16"><div></div><button class="btn btn-dark" onclick="Pages.showAddPrenatalModal('${routeKey}')"><i data-lucide="plus"></i> Register Patient</button></div><div style="text-align:center;padding:40px;color:var(--text-secondary);"><i data-lucide="loader"></i> Loading…</div></div>`;
      if (window.lucide) lucide.createIcons();
    }

    State.prenatal._seq = (State.prenatal._seq || 0) + 1;
    const currentSeq = State.prenatal._seq;

    let items = [], total = 0, pg = page, totalPages = 1;
    try {
      const data = await API.get('/prenatal?' + params);
      if (currentSeq !== State.prenatal._seq) return;
      items = (data.records || []).map(r => ({ ...r, id: String(r._id) }));
      if (State.prenatal.filter === 'Active') {
        items = items.filter(r => r.status === 'Active' && !!r.lmp);
      } else if (State.prenatal.filter === 'Pending') {
        items = items.filter(r => r.status !== 'Delivered' && !r.lmp);
      }
      total = data.total || 0;
      pg = data.page || page;
      totalPages = data.pages || 1;
      State.cache.prenatal = items;
    } catch (err) {
      if (currentSeq !== State.prenatal._seq) return;
      el.innerHTML = `<div class="page-header"><h1>Prenatal Care</h1></div><div class="page-content"><div class="alert alert-danger">⚠️ Failed to load records: ${esc(err.message)}</div></div>`;
      return;
    }

    const rowsHtml = items.length ? items.map(p => {
      const hasMaternalInfo = !!p.lmp;
      const overdue = isPrenatalOverdue(p);
      const lastV = p.visits && p.visits.length ? [...p.visits].sort((a, b) => new Date(b.date) - new Date(a.date))[0] : null;
      let statusBadge = overdue
        ? `<span class="badge badge-overdue">Overdue</span>`
        : `<span class="badge badge-${p.status === 'Active' ? 'active' : p.status === 'Delivered' ? 'delivered' : 'high-risk'}">${p.status}</span>`;
      if (!hasMaternalInfo && p.status !== 'Delivered') {
        statusBadge = `<span class="badge badge-warning" title="Client information registered; maternal record pending">Pending Info</span>`;
      }
      const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? ' ' + p.middleInitial + '.' : ''} ${p.lastName || ''}`.trim() || 'Unnamed';
      return `<tr class="${overdue ? 'row-overdue' : p.highRisk ? 'row-highrisk' : ''}">
                    <td>
                      <div style="font-weight:600;font-size:0.92rem;">${esc(displayName)}</div>
                      <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:2px;">
                        ${p.socioEconomicStatus ? `<span class="badge badge-info" style="font-size:0.65rem;">${esc(p.socioEconomicStatus)}</span>` : ''}
                        ${!hasMaternalInfo ? `<span class="badge badge-warning" style="font-size:0.65rem;">Maternal Info Pending</span>` : ''}
                        ${p.highRisk ? `<span class="badge badge-high-risk" style="font-size:0.65rem;">⚠ High-Risk</span>` : ''}
                        ${p.fimStatus === 'Check' ? `<span class="badge badge-active" style="font-size:0.65rem;" title="Fully Immunized Mother">✓ FIM</span>` : ''}
                      </div>
                    </td>
                    <td><span style="font-family:monospace;font-size:0.85rem;">${esc(p.familySerialNo || '—')}</span></td>
                    <td>
                      <div>${p.ageCategory ? esc(p.ageCategory) : (p.age ? p.age + ' y/o' : '—')}</div>
                      ${p.ageCategory && p.age ? `<div class="text-muted" style="font-size:0.75rem;">${p.age} years old</div>` : ''}
                    </td>
                    <td>${fmtMDY(p.lmp)}</td>
                    <td>${fmtMDY(p.edc || p.edd)}</td>
                    <td>${hasMaternalInfo ? `G${p.gravida || 1}P${p.para || 0}` : '—'}</td>
                    <td>${statusBadge}</td>
                    <td class="text-muted">${lastV ? fmtMDY(lastV.date) : 'None'}</td>
                    <td>
                      <div style="display:flex;gap:4px;flex-wrap:wrap;">
                        ${!hasMaternalInfo ? `<button class="btn btn-dark btn-sm" onclick="Pages.showEditPrenatalModal('${p.id}','${routeKey}', 2)" title="Complete maternal & obstetric info">+ Maternal Info</button>` : ''}
                        <button class="btn btn-outline btn-sm" onclick="Pages.showPrenatalDetail('${p.id}','${routeKey}')" title="View complete 7-section record">View</button>
                        <button class="btn btn-outline btn-sm" onclick="Pages.showEditPrenatalModal('${p.id}','${routeKey}', 1)" title="Edit record">Edit</button>
                        <button class="btn btn-danger btn-sm" onclick="Pages.archivePrenatal('${p.id}','${routeKey}')" title="Archive record">Archive</button>
                      </div>
                    </td>
                  </tr>`;
    }).join('') : `<tr><td colspan="9"><div class="empty-state"><div class="empty-state-icon">🤰</div><p>No maternal care records found</p></div></td></tr>`;

    const footerHtml = `
      <span class="table-info">Showing ${items.length} of ${total} patients</span>
      ${UI.paginationHtml(pg, totalPages, '_PPg')}
    `;

    const curTbody = el.querySelector('#prenatal-tbody');
    const curFooter = el.querySelector('#prenatal-footer');
    if (isRefresh && curTbody && curFooter) {
      curTbody.innerHTML = rowsHtml;
      curFooter.innerHTML = footerHtml;
      window._PPg = p => Pages._prenatalList(el, session, routeKey, p);
      if (window.lucide) lucide.createIcons();
      return;
    }

    const activeEl = document.activeElement;
    const wasSearchFocused = activeEl && activeEl.classList.contains('search-input');
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    el.innerHTML = `
      <div class="page-header">
        <h1>Prenatal Care</h1>
        <p>Register and track prenatal patients, log check-up visits, and record deliveries.</p>
      </div>
      <div class="page-content">
        <div class="section-header mb-16">
          <div></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline" onclick="Pages.showMaternalReportModal('${routeKey}')"><i data-lucide="file-bar-chart"></i> Generate Report</button>
            <button class="btn btn-dark" onclick="Pages.showAddPrenatalModal('${routeKey}')"><i data-lucide="plus"></i> Register Patient</button>
          </div>
        </div>
        <div class="table-wrapper">
          <div class="table-toolbar" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;flex:1;">
              <div class="search-input-wrapper" style="min-width:220px;">
                <span class="search-icon"><i data-lucide="search"></i></span>
                <input type="text" class="search-input" placeholder="Search by name or address…" value="${esc(State.prenatal.search)}"
                  oninput="State.prenatal.search=this.value; clearTimeout(window._prenatalTmr); window._prenatalTmr=setTimeout(()=>Pages._prenatalList(document.getElementById('main-content'),Auth.getSession(),'${routeKey}',1), 300);"
                  onkeydown="if(event.key==='Enter'){clearTimeout(window._prenatalTmr);Pages._prenatalList(document.getElementById('main-content'),Auth.getSession(),'${routeKey}',1);}">
              </div>
              <div class="radio-pills" onchange="State.prenatal.filter=event.target.value;Pages._prenatalList(document.getElementById('main-content'),Auth.getSession(),'${routeKey}',1)">
                <input type="radio" name="pf-filter" id="pf-all" value="all" ${State.prenatal.filter === 'all' ? 'checked' : ''}><label for="pf-all">All</label>
                <input type="radio" name="pf-filter" id="pf-active" value="Active" ${State.prenatal.filter === 'Active' ? 'checked' : ''}><label for="pf-active">Active</label>
                <input type="radio" name="pf-filter" id="pf-pending" value="Pending" ${State.prenatal.filter === 'Pending' ? 'checked' : ''}><label for="pf-pending">Pending Info</label>
                <input type="radio" name="pf-filter" id="pf-hr" value="High-Risk" ${State.prenatal.filter === 'High-Risk' ? 'checked' : ''}><label for="pf-hr">High-Risk</label>
                <input type="radio" name="pf-filter" id="pf-del" value="Delivered" ${State.prenatal.filter === 'Delivered' ? 'checked' : ''}><label for="pf-del">Delivered</label>
              </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <span class="text-muted" style="font-size:0.78rem;font-weight:500;">Export:</span>
              <button class="btn btn-outline btn-sm" onclick="Pages.exportCurrentMaternal('excel')" title="Export current filtered list to Excel (.xlsx)"><i data-lucide="sheet"></i> Excel</button>
              <button class="btn btn-outline btn-sm" onclick="Pages.exportCurrentMaternal('csv')" title="Export current filtered list to CSV (.csv)"><i data-lucide="file-spreadsheet"></i> CSV</button>
              <button class="btn btn-outline btn-sm" onclick="Pages.exportCurrentMaternal('pdf')" title="Export current filtered list to PDF (.pdf)"><i data-lucide="file-text"></i> PDF</button>
            </div>
          </div>
          <div style="overflow-x:auto;">
            <table>
              <thead>
                <tr>
                  <th>Patient Name</th>
                  <th>Family Serial No.</th>
                  <th>Age / Category</th>
                  <th>LMP (mm/dd/yy)</th>
                  <th>EDC (mm/dd/yy)</th>
                  <th>G/P</th>
                  <th>Status</th>
                  <th>Last Visit</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="prenatal-tbody">
                ${rowsHtml}
              </tbody>
            </table>
          </div>
          <div class="table-footer" id="prenatal-footer">
            ${footerHtml}
          </div>
        </div>
      </div>`;
    window._PPg = p => Pages._prenatalList(el, session, routeKey, p);
    if (window.lucide) lucide.createIcons();

    if (wasSearchFocused) {
      const newSearch = el.querySelector('.search-input');
      if (newSearch) {
        newSearch.focus();
        try { newSearch.setSelectionRange(selStart, selEnd); } catch (e) { }
      }
    }
  },

  // ──────────────────────────────────────────────────────────────
  // MATERNAL CARE TAB NAVIGATION HELPERS
  // ──────────────────────────────────────────────────────────────
  switchMaternalTab(idx, btn, prefix = 'ap') {
    const modal = btn ? btn.closest('.modal') : document.querySelector('.modal');
    if (!modal) return;
    modal.querySelectorAll(`.${prefix}-tab-btn`).forEach(b => b.classList.remove('active'));
    let activeBtn = btn;
    if (btn) {
      btn.classList.add('active');
    } else {
      const targetBtn = modal.querySelector(`.${prefix}-tab-btn[data-tab="${idx}"]`);
      if (targetBtn) {
        targetBtn.classList.add('active');
        activeBtn = targetBtn;
      }
    }
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }

    modal.querySelectorAll(`.${prefix}-tab-pane`).forEach(p => p.style.display = 'none');
    const targetPane = modal.querySelector(`#${prefix}-tab-${idx}`);
    if (targetPane) targetPane.style.display = 'block';

    const prevBtn = modal.querySelector(`#${prefix}-prev-btn`);
    const nextBtn = modal.querySelector(`#${prefix}-next-btn`);
    if (prevBtn) prevBtn.style.display = idx > 1 ? 'inline-flex' : 'none';
    if (nextBtn) nextBtn.style.display = idx < 7 ? 'inline-flex' : 'none';

    window._maternalActiveTab = window._maternalActiveTab || {};
    window._maternalActiveTab[prefix] = idx;
    if (window.lucide) lucide.createIcons();
  },

  nextMaternalTab(prefix = 'ap') {
    window._maternalActiveTab = window._maternalActiveTab || {};
    const cur = window._maternalActiveTab[prefix] || 1;
    if (cur < 7) {
      Pages.switchMaternalTab(cur + 1, null, prefix);
    }
  },

  prevMaternalTab(prefix = 'ap') {
    window._maternalActiveTab = window._maternalActiveTab || {};
    const cur = window._maternalActiveTab[prefix] || 1;
    if (cur > 1) {
      Pages.switchMaternalTab(cur - 1, null, prefix);
    }
  },

  toggleMiddleInitialNA(cb, inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;
    if (cb.checked) {
      input.dataset.prevVal = input.value;
      input.value = 'N/A';
      input.disabled = true;
      input.style.opacity = '0.6';
      input.style.backgroundColor = '#f1f5f9';
    } else {
      input.disabled = false;
      input.style.opacity = '1';
      input.style.backgroundColor = '';
      input.value = input.dataset.prevVal && input.dataset.prevVal !== 'N/A' ? input.dataset.prevVal : '';
      input.focus();
    }
  },

  _autoEDD(prefix = 'ap') {
    const lmp = document.getElementById(`${prefix}-lmp`);
    const edc = document.getElementById(`${prefix}-edc`);
    if (lmp && edc && lmp.value) {
      edc.value = calcEDD(lmp.value);
    }
  },

  // ──────────────────────────────────────────────────────────────
  // REGISTER PRENATAL PATIENT / MATERNAL CARE
  // ──────────────────────────────────────────────────────────────
  showAddPrenatalModal(routeKey) {
    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>Register Patient — Client Information</h3>
          <p class="text-muted" style="font-size:0.8rem;margin:2px 0 0;">Step 1: Patient Details &amp; Registration (Maternal Care record can be added immediately after)</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>

      <form onsubmit="Pages.addPrenatal(event,'${routeKey}')" novalidate>
        
        <!-- SECTION 1: Client Information & Registration -->
        <div class="form-section-header">
          <span class="badge badge-admin" style="font-size:0.75rem;">Section 1</span> Client Information &amp; Registration
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Date of Registration (Format: mm/dd/yy) *</label>
            <input type="date" class="form-control" id="ap-reg-date" value="${todayStr()}" required>
          </div>
          <div class="form-group">
            <label>Family Serial No.</label>
            <input type="text" class="form-control" id="ap-family-no" placeholder="e.g., FSN-2026-001">
          </div>
        </div>

        <div class="form-row-name">
          <div class="form-group">
            <label>First Name *</label>
            <input type="text" class="form-control" id="ap-fname" required placeholder="e.g., Maria">
          </div>
          <div class="form-group">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <label style="margin:0;">Middle Initial</label>
              <label style="display:inline-flex;align-items:center;gap:4px;font-size:0.75rem;cursor:pointer;margin:0;color:var(--text-secondary);user-select:none;font-weight:500;">
                <input type="checkbox" id="ap-mi-na" onchange="Pages.toggleMiddleInitialNA(this, 'ap-mi')"> N/A
              </label>
            </div>
            <input type="text" class="form-control" id="ap-mi" maxlength="4" placeholder="e.g., A">
          </div>
          <div class="form-group">
            <label>Last Name *</label>
            <input type="text" class="form-control" id="ap-lname" required placeholder="e.g., Dela Cruz">
          </div>
        </div>

        <div class="form-group">
          <label>Address / Purok *</label>
          <input type="text" class="form-control" id="ap-address" required placeholder="e.g., Purok 1, Purok 2">
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label>Socio-Economic Status</label>
            <select class="form-control" id="ap-ses">
              <option value="">Select Socio-Economic Status…</option>
              <option value="NHTS">NHTS</option>
              <option value="Non-NHTS">Non-NHTS</option>
            </select>
          </div>
          <div class="form-group">
            <label>Age Category *</label>
            <select class="form-control" id="ap-age-cat" required>
              <option value="">Select Age Category…</option>
              <option value="10-14 y/o">10-14 y/o</option>
              <option value="15-19 y/o">15-19 y/o</option>
              <option value="20-49 y/o" selected>20-49 y/o</option>
            </select>
          </div>
          <div class="form-group">
            <label>Age (years)</label>
            <input type="number" class="form-control" id="ap-age" min="10" max="65" placeholder="e.g., 25">
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-dark"><i data-lucide="check"></i> Register Patient</button>
        </div>
      </form>`, { size: 'lg' });
  },

  // ──────────────────────────────────────────────────────────────
  // SAVE / REGISTER CLIENT INFORMATION
  // ──────────────────────────────────────────────────────────────
  async addPrenatal(e, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Registering…'; }

    const miNA = document.getElementById('ap-mi-na');
    let mi = (document.getElementById('ap-mi')?.value || '').trim();
    if (miNA && miNA.checked) {
      mi = 'N/A';
    } else if (!mi) {
      mi = 'N/A';
    }

    const firstName = document.getElementById('ap-fname')?.value.trim() || '';
    const lastName = document.getElementById('ap-lname')?.value.trim() || '';
    const address = document.getElementById('ap-address')?.value.trim() || '';
    const midText = mi && mi !== 'N/A' ? ` ${mi}.` : '';
    const fullName = `${firstName}${midText} ${lastName}`.trim();

    if (!firstName || !lastName) {
      UI.toast('Please provide First Name and Last Name.', 'error');
      if (!firstName) document.getElementById('ap-fname')?.focus();
      else document.getElementById('ap-lname')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Register Patient'; }
      return;
    }
    if (!address) {
      UI.toast('Please provide Address / Purok.', 'error');
      document.getElementById('ap-address')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Register Patient'; }
      return;
    }

    const ageCat = document.getElementById('ap-age-cat')?.value || '';
    let age = parseInt(document.getElementById('ap-age')?.value) || 0;
    if (!age) {
      if (ageCat === '10-14 y/o') age = 14;
      else if (ageCat === '15-19 y/o') age = 18;
      else if (ageCat === '20-49 y/o') age = 28;
    }

    const data = {
      dateOfRegistration: document.getElementById('ap-reg-date')?.value || todayStr(),
      familySerialNo: document.getElementById('ap-family-no')?.value.trim() || '',
      firstName,
      middleInitial: mi,
      lastName,
      name: fullName,
      address,
      socioEconomicStatus: document.getElementById('ap-ses')?.value || '',
      ageCategory: ageCat,
      age,
      status: 'Active',
    };

    try {
      const res = await API.post('/prenatal', data);
      UI.closeModal();
      UI.toast(`"${fullName}" registered successfully!`, 'success');
      await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, 1);

      const newId = res?.record?._id || res?.record?.id || res?.patient?._id || res?.patient?.id;
      if (newId) {
        Pages.showPostRegistrationPrompt(String(newId), fullName, routeKey);
      }
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Register Patient'; }
    }
  },

  // ──────────────────────────────────────────────────────────────
  // POST-REGISTRATION PROMPT (Option for Maternal Record)
  // ──────────────────────────────────────────────────────────────
  showPostRegistrationPrompt(patientId, patientName, routeKey) {
    UI.showModal(`
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:34px;height:34px;border-radius:50%;background:rgba(16,185,129,0.15);color:#059669;display:flex;align-items:center;justify-content:center;font-size:1.1rem;font-weight:bold;">
            ✓
          </div>
          <div>
            <h3 style="margin:0;">Patient Registered</h3>
            <p class="text-muted" style="font-size:0.8rem;margin:2px 0 0;">Client information saved successfully</p>
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>

      <div style="padding:14px 0 8px;">
        <p style="font-size:0.92rem;margin-bottom:12px;color:var(--text-primary);">
          <strong>${esc(patientName)}</strong> is now registered in the system.
        </p>
        <div style="background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:14px;margin-bottom:14px;">
          <div style="font-weight:600;font-size:0.86rem;margin-bottom:4px;color:var(--text-primary);display:flex;align-items:center;gap:6px;">
            <span>🤰</span> Would you like to add Maternal Clinical Details now?
          </div>
          <p style="font-size:0.82rem;color:var(--text-secondary);margin:0;line-height:1.5;">
            You can enter Obstetric History (LMP, EDC, Gravida/Para), Prenatal Care &amp; Micronutrients, Immunizations, and Laboratory screening now, or complete them later at any time from the patient list.
          </p>
        </div>
      </div>

      <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;">
        <button type="button" class="btn btn-outline" onclick="UI.closeModal()">
          Do Later / Return to List
        </button>
        <button type="button" class="btn btn-dark" onclick="UI.closeModal(); setTimeout(()=>Pages.showEditPrenatalModal('${patientId}','${routeKey}', 2), 150);">
          Complete Maternal Record Now →
        </button>
      </div>
    `, { size: 'md' });
    if (window.lucide) lucide.createIcons();
  },

  // ──────────────────────────────────────────────────────────────
  // EXTRACT MATERNAL FORM DATA HELPER
  // ──────────────────────────────────────────────────────────────
  _extractMaternalFormData(pfx) {
    const miNA = document.getElementById(`${pfx}-mi-na`);
    let mi = (document.getElementById(`${pfx}-mi`)?.value || '').trim();
    if (miNA && miNA.checked) {
      mi = 'N/A';
    } else if (!mi) {
      mi = 'N/A';
    }

    const firstName = document.getElementById(`${pfx}-fname`)?.value.trim() || '';
    const lastName = document.getElementById(`${pfx}-lname`)?.value.trim() || '';
    const midText = mi && mi !== 'N/A' ? ` ${mi}.` : '';
    const fullName = `${firstName}${midText} ${lastName}`.trim();

    const ageCat = document.getElementById(`${pfx}-age-cat`)?.value || '';
    let age = parseInt(document.getElementById(`${pfx}-age`)?.value) || 0;
    if (!age) {
      if (ageCat === '10-14 y/o') age = 14;
      else if (ageCat === '15-19 y/o') age = 18;
      else if (ageCat === '20-49 y/o') age = 28;
    }

    // Section 3: Iron + Folic visits 1-4
    const ironFolicAcid = [];
    for (let i = 1; i <= 4; i++) {
      const d = document.getElementById(`${pfx}-iron-d${i}`)?.value || '';
      const t = parseInt(document.getElementById(`${pfx}-iron-t${i}`)?.value) || 0;
      if (d || t) {
        ironFolicAcid.push({ visitLabel: `${i}${i===1?'st':i===2?'nd':i===3?'rd':'th'}`, date: d, tabletsGiven: t });
      }
    }

    // Section 3: Calcium Carbonate visits 2-4
    const calciumCarbonate = [];
    for (let i = 2; i <= 4; i++) {
      const d = document.getElementById(`${pfx}-calc-d${i}`)?.value || '';
      const t = parseInt(document.getElementById(`${pfx}-calc-t${i}`)?.value) || 0;
      if (d || t) {
        calciumCarbonate.push({ visitLabel: `${i}${i===2?'nd':i===3?'rd':'th'}`, date: d, tabletsGiven: t });
      }
    }

    // Section 4: Immunizations Td1-Td5
    const immunizations = [];
    for (let i = 1; i <= 5; i++) {
      const d = document.getElementById(`${pfx}-imm-td${i}`)?.value || '';
      if (d) {
        immunizations.push({ doseLabel: `Td${i}/TT${i}`, dateGiven: d });
      }
    }

    // Section 6: Delivery
    const delTermDate = document.getElementById(`${pfx}-del-term-d`)?.value || '';
    const delOutcome = document.getElementById(`${pfx}-del-outcome`)?.value || '';
    const delSex = document.getElementById(`${pfx}-del-sex`)?.value || '';
    const delType = document.getElementById(`${pfx}-del-type`)?.value || '';
    const delBw = document.getElementById(`${pfx}-del-bw`)?.value || '';
    const delDate = document.getElementById(`${pfx}-del-date`)?.value || '';
    const delTime = document.getElementById(`${pfx}-del-time`)?.value || '';
    let delivery = null;
    if (delTermDate || delOutcome || delSex || delType || delBw || delDate || delTime) {
      delivery = {
        dateTerminated: delTermDate,
        outcome: delOutcome,
        sex: delSex,
        deliveryType: delType,
        birthWeight: delBw,
        deliveryDate: delDate,
        deliveryTime: delTime,
        date: delDate || delTermDate,
        type: delType,
      };
    }

    // Section 7: Postpartum
    const ppCheckups = [];
    const pp24 = document.getElementById(`${pfx}-pp-check-24h`)?.value || '';
    if (pp24) ppCheckups.push({ label: 'Within 24 hours', date: pp24 });
    const pp7d = document.getElementById(`${pfx}-pp-check-7d`)?.value || '';
    if (pp7d) ppCheckups.push({ label: 'Within 7 days', date: pp7d });

    const postpartumIronFolicAcid = [];
    for (let i = 1; i <= 3; i++) {
      const d = document.getElementById(`${pfx}-pp-iron-d${i}`)?.value || '';
      const t = parseInt(document.getElementById(`${pfx}-pp-iron-t${i}`)?.value) || 0;
      if (d || t) {
        postpartumIronFolicAcid.push({ monthLabel: `${i}${i===1?'st':i===2?'nd':'rd'}`, date: d, tabletsGiven: t });
      }
    }

    const lmp = document.getElementById(`${pfx}-lmp`)?.value || '';
    const edc = document.getElementById(`${pfx}-edc`)?.value || calcEDD(lmp);

    return {
      // 1. Client Information & Registration
      dateOfRegistration: document.getElementById(`${pfx}-reg-date`)?.value || todayStr(),
      familySerialNo: document.getElementById(`${pfx}-family-no`)?.value.trim() || '',
      firstName,
      middleInitial: mi,
      lastName,
      name: fullName,
      address: document.getElementById(`${pfx}-address`)?.value.trim() || '',
      socioEconomicStatus: document.getElementById(`${pfx}-ses`)?.value || '',
      ageCategory: ageCat,
      age,

      // 2. Obstetric History
      lmp,
      edc,
      edd: edc,
      gravida: parseInt(document.getElementById(`${pfx}-gravida`)?.value) || 1,
      para: parseInt(document.getElementById(`${pfx}-para`)?.value) || 0,

      // 3. Prenatal Care & Supplementation
      nutritionalAssessmentBMI: document.getElementById(`${pfx}-bmi`)?.value || '',
      ironFolicAcid,
      calciumCarbonate,
      iodineCapsuleDate: document.getElementById(`${pfx}-iodine-date`)?.value || '',
      dewormingTabletDate: document.getElementById(`${pfx}-deworming-date`)?.value || '',

      // 4. Immunization & Infectious Disease Surveillance
      immunizations,
      fimStatus: document.getElementById(`${pfx}-fim`)?.value || '',
      syphilisScreeningDate: document.getElementById(`${pfx}-syph-d`)?.value || '',
      syphilisResult: document.getElementById(`${pfx}-syph-r`)?.value || '',
      hepatitisBScreeningDate: document.getElementById(`${pfx}-hepb-d`)?.value || '',
      hepatitisBResult: document.getElementById(`${pfx}-hepb-r`)?.value || '',
      hivScreeningDate: document.getElementById(`${pfx}-hiv-d`)?.value || '',

      // 5. Laboratory Screening
      gestationalDiabetesDate: document.getElementById(`${pfx}-gdm-d`)?.value || '',
      gestationalDiabetesResult: document.getElementById(`${pfx}-gdm-r`)?.value || '',
      cbcHgbHctDate: document.getElementById(`${pfx}-cbc-d`)?.value || '',
      cbcHgbHctResult: document.getElementById(`${pfx}-cbc-r`)?.value || '',
      givenIron: document.getElementById(`${pfx}-cbc-iron`)?.value.trim() || '',

      // 6. Delivery & Pregnancy Outcome
      delivery,
      ...(delivery && delOutcome ? { status: 'Delivered' } : {}),

      // 7. Postpartum Care
      postpartumCheckups: ppCheckups,
      postpartumIronFolicAcid,
      vitaminADate: document.getElementById(`${pfx}-pp-vita-d`)?.value || '',
      remarks: document.getElementById(`${pfx}-remarks`)?.value.trim() || '',
    };
  },

  // ──────────────────────────────────────────────────────────────
  // VIEW COMPLETE 7-SECTION MATERNAL CARE RECORD
  // ──────────────────────────────────────────────────────────────
  showPrenatalDetail(patientId, routeKey) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) { UI.toast('Patient not found.', 'error'); return; }
    const visits = p.visits && p.visits.length ? [...p.visits].sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
    const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? ' ' + p.middleInitial + '.' : ''} ${p.lastName || ''}`.trim() || 'Patient Record';

    // Helper to find iron visit
    const getIron = (lbl) => (p.ironFolicAcid || []).find(x => x.visitLabel === lbl) || {};
    const getCalc = (lbl) => (p.calciumCarbonate || []).find(x => x.visitLabel === lbl) || {};
    const getImm = (lbl) => (p.immunizations || []).find(x => x.doseLabel === lbl) || {};
    const getPpIron = (lbl) => (p.postpartumIronFolicAcid || []).find(x => x.monthLabel === lbl) || {};
    const getPpChk = (lbl) => (p.postpartumCheckups || []).find(x => x.label === lbl) || {};

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>${esc(displayName)}</h3>
          <div style="display:flex;gap:6px;align-items:center;margin-top:4px;flex-wrap:wrap;">
            <span class="badge badge-info">${esc(p.familySerialNo ? 'FSN: ' + p.familySerialNo : 'No FSN')}</span>
            <span class="badge badge-${p.status === 'Active' ? 'active' : p.status === 'Delivered' ? 'delivered' : 'high-risk'}">${p.status}</span>
            ${p.socioEconomicStatus ? `<span class="badge badge-outline">${esc(p.socioEconomicStatus)}</span>` : ''}
            ${p.ageCategory ? `<span class="badge badge-outline">${esc(p.ageCategory)}</span>` : ''}
            ${p.fimStatus === 'Check' ? `<span class="badge badge-active">✓ Fully Immunized Mother</span>` : p.fimStatus === 'Cross' ? `<span class="badge badge-warning">✗ Not FIM</span>` : ''}
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>

      ${p.highRisk ? `<div class="alert alert-danger" style="margin-bottom:14px;">⚠ <strong>High-Risk Case:</strong> ${esc(p.highRiskNote || 'Marked as high risk')}</div>` : ''}
      ${isPrenatalOverdue(p) && p.status !== 'Delivered' ? `<div class="alert alert-warning" style="margin-bottom:14px;">⏰ This patient is <strong>overdue</strong> for a prenatal check-up visit.</div>` : ''}

      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:16px;">
        <button class="btn btn-outline btn-sm" onclick="Pages.exportPatientMaternalPDF('${p.id}')" title="Export individual patient clinical card"><i data-lucide="download"></i> Patient Card (PDF)</button>
        ${!p.lmp ? `<button class="btn btn-dark btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showEditPrenatalModal('${p.id}','${routeKey}', 2),150)"><i data-lucide="plus"></i> Complete Maternal Record</button>` : ''}
        ${p.lmp && p.status !== 'Delivered' ? `<button class="btn btn-dark btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showLogVisitModal('${p.id}','${routeKey}'),150)"><i data-lucide="plus"></i> Log Check-up Visit</button>` : ''}
        ${p.lmp && p.status !== 'Delivered' ? `<button class="btn btn-outline btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showDeliveryModal('${p.id}','${routeKey}'),150)">Record Delivery</button>` : ''}
        <button class="btn btn-outline btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showEditPrenatalModal('${p.id}','${routeKey}', 1),150)"><i data-lucide="edit-3"></i> Edit Full Record</button>
        <button class="btn btn-${p.highRisk ? 'danger' : 'outline'} btn-sm" onclick="Pages.handleHighRisk('${p.id}','${routeKey}')">${p.highRisk ? '✓ High-Risk (Remove)' : 'Mark High-Risk'}</button>
      </div>

      <div style="max-height:65vh;overflow-y:auto;padding-right:4px;">
        
        <!-- 1. Client Information -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">1</span> Client Information &amp; Registration</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;font-size:0.83rem;">
            <div><span class="text-muted">Registration Date:</span> <strong>${fmtMDY(p.dateOfRegistration || p.createdAt)}</strong></div>
            <div><span class="text-muted">Family Serial No.:</span> <strong>${esc(p.familySerialNo || '—')}</strong></div>
            <div><span class="text-muted">First Name:</span> <strong>${esc(p.firstName || '—')}</strong></div>
            <div><span class="text-muted">Middle Initial:</span> <strong>${esc(p.middleInitial || 'N/A')}</strong></div>
            <div><span class="text-muted">Last Name:</span> <strong>${esc(p.lastName || '—')}</strong></div>
            <div><span class="text-muted">Address / Purok:</span> <strong>${esc(p.address || '—')}</strong></div>
            <div><span class="text-muted">Socio-Economic Status:</span> <strong>${esc(p.socioEconomicStatus || '—')}</strong></div>
            <div><span class="text-muted">Age Category:</span> <strong>${esc(p.ageCategory || (p.age ? p.age + ' y/o' : '—'))}</strong></div>
          </div>
        </div>

        <!-- 2. Obstetric History -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">2</span> Obstetric History</div>
          ${!p.lmp ? `
            <div style="padding:10px;background:#fff8e6;border:1px solid #ffd591;border-radius:6px;font-size:0.83rem;color:#873800;display:flex;justify-content:space-between;align-items:center;">
              <div><span>⚠ Obstetric history not yet recorded.</span></div>
              <button class="btn btn-dark btn-sm" onclick="UI.closeModal();setTimeout(()=>Pages.showEditPrenatalModal('${p.id}','${routeKey}', 2),150)">+ Enter Obstetric Info</button>
            </div>
          ` : `
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;font-size:0.83rem;">
            <div><span class="text-muted">LMP:</span> <strong>${fmtMDY(p.lmp)}</strong></div>
            <div><span class="text-muted">EDC / EDD:</span> <strong>${fmtMDY(p.edc || p.edd)}</strong></div>
            <div><span class="text-muted">Current AOG:</span> <strong>${p.status !== 'Delivered' ? calcAOG(p.lmp) + ' weeks' : 'Delivered'}</strong></div>
            <div><span class="text-muted">Gravida / Para (G-P):</span> <strong>G${p.gravida || 1} P${p.para || 0}</strong></div>
          </div>
          `}
        </div>

        <!-- 3. Prenatal Care & Supplementation -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">3</span> Prenatal Care &amp; Supplementation</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:10px;font-size:0.83rem;margin-bottom:12px;">
            <div><span class="text-muted">Nutritional Assessment (BMI 1st Trim):</span> <strong>${esc(p.nutritionalAssessmentBMI || '—')}</strong></div>
            <div><span class="text-muted">Iodine Capsules (1st Visit):</span> <strong>${p.iodineCapsuleDate ? fmtMDY(p.iodineCapsuleDate) + ' (2 caps)' : '—'}</strong></div>
            <div><span class="text-muted">Deworming Tablet (2nd/3rd Trim):</span> <strong>${p.dewormingTabletDate ? fmtMDY(p.dewormingTabletDate) : '—'}</strong></div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
            <div style="background:rgba(255,255,255,0.03);padding:10px;border-radius:6px;border:1px solid var(--border);">
              <div style="font-weight:600;font-size:0.8rem;margin-bottom:6px;">Iron sulfate w/ Folic Acid</div>
              <div style="font-size:0.78rem;line-height:1.6;">
                <div>1st Visit: <strong>${getIron('1st').date ? fmtMDY(getIron('1st').date) + ' (' + (getIron('1st').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>2nd Visit: <strong>${getIron('2nd').date ? fmtMDY(getIron('2nd').date) + ' (' + (getIron('2nd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>3rd Visit: <strong>${getIron('3rd').date ? fmtMDY(getIron('3rd').date) + ' (' + (getIron('3rd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>4th Visit: <strong>${getIron('4th').date ? fmtMDY(getIron('4th').date) + ' (' + (getIron('4th').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
              </div>
            </div>
            <div style="background:rgba(255,255,255,0.03);padding:10px;border-radius:6px;border:1px solid var(--border);">
              <div style="font-weight:600;font-size:0.8rem;margin-bottom:6px;">Calcium Carbonate</div>
              <div style="font-size:0.78rem;line-height:1.6;">
                <div>2nd Visit: <strong>${getCalc('2nd').date ? fmtMDY(getCalc('2nd').date) + ' (' + (getCalc('2nd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>3rd Visit: <strong>${getCalc('3rd').date ? fmtMDY(getCalc('3rd').date) + ' (' + (getCalc('3rd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
                <div>4th Visit: <strong>${getCalc('4th').date ? fmtMDY(getCalc('4th').date) + ' (' + (getCalc('4th').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
              </div>
            </div>
          </div>

          <div style="font-weight:600;font-size:0.82rem;margin-bottom:6px;">Prenatal Check-up Visits History (${visits.length})</div>
          ${visits.length ? `
            <div style="overflow-x:auto;">
              <table style="font-size:0.8rem;width:100%;">
                <thead><tr><th>Date</th><th>Trimester</th><th>AOG</th><th>BP</th><th>Weight</th><th>FH</th><th>FHR</th><th>Remarks</th></tr></thead>
                <tbody>${visits.map(v => `<tr>
                  <td>${fmtMDY(v.date)}</td>
                  <td>${v.trimester ? v.trimester + ' Trim' : '—'}</td>
                  <td>${v.aog ? v.aog + ' wks' : '—'}</td>
                  <td>${v.bp || '—'}</td>
                  <td>${v.weight ? v.weight + ' kg' : '—'}</td>
                  <td>${v.fundalHeight ? v.fundalHeight + ' cm' : '—'}</td>
                  <td>${v.fhr ? v.fhr + ' bpm' : '—'}</td>
                  <td class="text-muted">${esc(v.remarks || '—')}</td>
                </tr>`).join('')}</tbody>
              </table>
            </div>` : '<p class="text-muted" style="font-size:0.8rem;">No check-up visits logged yet.</p>'}
        </div>

        <!-- 4. Immunization & Surveillance -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">4</span> Immunization &amp; Infectious Disease Surveillance</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:8px;font-size:0.8rem;margin-bottom:12px;">
            <div>Td1/TT1: <strong>${getImm('Td1/TT1').dateGiven ? fmtMDY(getImm('Td1/TT1').dateGiven) : '—'}</strong></div>
            <div>Td2/TT2: <strong>${getImm('Td2/TT2').dateGiven ? fmtMDY(getImm('Td2/TT2').dateGiven) : '—'}</strong></div>
            <div>Td3/TT3: <strong>${getImm('Td3/TT3').dateGiven ? fmtMDY(getImm('Td3/TT3').dateGiven) : '—'}</strong></div>
            <div>Td4/TT4: <strong>${getImm('Td4/TT4').dateGiven ? fmtMDY(getImm('Td4/TT4').dateGiven) : '—'}</strong></div>
            <div>Td5/TT5: <strong>${getImm('Td5/TT5').dateGiven ? fmtMDY(getImm('Td5/TT5').dateGiven) : '—'}</strong></div>
            <div>FIM Status: <strong>${p.fimStatus === 'Check' ? '✓ Check (FIM)' : p.fimStatus === 'Cross' ? '✗ Cross' : '—'}</strong></div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;">
            <div>Syphilis Screening: <strong>${p.syphilisScreeningDate ? fmtMDY(p.syphilisScreeningDate) + ' — ' + (p.syphilisResult || 'Pending') : '—'}</strong></div>
            <div>Hepatitis B (HBsAg): <strong>${p.hepatitisBScreeningDate ? fmtMDY(p.hepatitisBScreeningDate) + ' — ' + (p.hepatitisBResult || 'Pending') : '—'}</strong></div>
            <div>HIV Screening: <strong>${p.hivScreeningDate ? fmtMDY(p.hivScreeningDate) : '—'}</strong></div>
          </div>
        </div>

        <!-- 5. Laboratory Screening -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">5</span> Laboratory Screening</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;">
            <div>Gestational Diabetes: <strong>${p.gestationalDiabetesDate ? fmtMDY(p.gestationalDiabetesDate) + ' — ' + (p.gestationalDiabetesResult || 'Pending') : '—'}</strong></div>
            <div>CBC / Hgb &amp; Hct: <strong>${p.cbcHgbHctDate ? fmtMDY(p.cbcHgbHctDate) + ' — ' + (p.cbcHgbHctResult || '—') : '—'}</strong></div>
            <div>Given Iron: <strong>${esc(p.givenIron || '—')}</strong></div>
          </div>
        </div>

        <!-- 6. Delivery & Pregnancy Outcome -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">6</span> Delivery &amp; Pregnancy Outcome</div>
          ${p.delivery ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:8px;font-size:0.83rem;">
              <div>Date Terminated: <strong>${fmtMDY(p.delivery.dateTerminated || p.delivery.date)}</strong></div>
              <div>Outcome: <strong>${esc(p.delivery.outcome || '—')}</strong></div>
              <div>Sex: <strong>${esc(p.delivery.sex || '—')}</strong></div>
              <div>Type of Delivery: <strong>${esc(p.delivery.deliveryType || p.delivery.type || '—')}</strong></div>
              <div>Birth Weight: <strong>${esc(p.delivery.birthWeight || '—')}</strong></div>
              <div>Delivery Date &amp; Time: <strong>${fmtMDY(p.delivery.deliveryDate || p.delivery.date)} ${p.delivery.deliveryTime || ''}</strong></div>
            </div>
          ` : '<p class="text-muted" style="font-size:0.8rem;">No delivery or termination recorded yet.</p>'}
        </div>

        <!-- 7. Postpartum Care -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">7</span> Postpartum Care</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;margin-bottom:10px;">
            <div>Check-up (Within 24 hours): <strong>${getPpChk('Within 24 hours').date ? fmtMDY(getPpChk('Within 24 hours').date) : '—'}</strong></div>
            <div>Check-up (Within 7 days): <strong>${getPpChk('Within 7 days').date ? fmtMDY(getPpChk('Within 7 days').date) : '—'}</strong></div>
            <div>Vitamin A: <strong>${p.vitaminADate ? fmtMDY(p.vitaminADate) : '—'}</strong></div>
          </div>
          <div style="font-size:0.8rem;line-height:1.6;margin-bottom:10px;">
            <div>Iron w/ Folic Acid 1st Month: <strong>${getPpIron('1st').date ? fmtMDY(getPpIron('1st').date) + ' (' + (getPpIron('1st').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
            <div>Iron w/ Folic Acid 2nd Month: <strong>${getPpIron('2nd').date ? fmtMDY(getPpIron('2nd').date) + ' (' + (getPpIron('2nd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
            <div>Iron w/ Folic Acid 3rd Month: <strong>${getPpIron('3rd').date ? fmtMDY(getPpIron('3rd').date) + ' (' + (getPpIron('3rd').tabletsGiven || 0) + ' tabs)' : '—'}</strong></div>
          </div>
          ${p.remarks ? `<div style="font-size:0.8rem;"><strong>Remarks:</strong> ${esc(p.remarks)}</div>` : ''}
        </div>

      </div>
    `, { size: 'xl' });
  },

  // ──────────────────────────────────────────────────────────────
  // EDIT MATERNAL CARE RECORD (ALL 7 SECTIONS)
  // ──────────────────────────────────────────────────────────────
  showEditPrenatalModal(patientId, routeKey, startTab = 1) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    window._maternalActiveTab = { ep: startTab };

    const getIron = (lbl) => (p.ironFolicAcid || []).find(x => x.visitLabel === lbl) || {};
    const getCalc = (lbl) => (p.calciumCarbonate || []).find(x => x.visitLabel === lbl) || {};
    const getImm = (lbl) => (p.immunizations || []).find(x => x.doseLabel === lbl) || {};
    const getPpIron = (lbl) => (p.postpartumIronFolicAcid || []).find(x => x.monthLabel === lbl) || {};
    const getPpChk = (lbl) => (p.postpartumCheckups || []).find(x => x.label === lbl) || {};
    const del = p.delivery || {};

    const isMiNA = !p.middleInitial || p.middleInitial === 'N/A';

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>Edit Maternal Record — ${esc(p.name)}</h3>
          <p class="text-muted" style="font-size:0.8rem;margin:2px 0 0;">Update any of the 7 sections of the patient's record</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>

      <!-- Navigation Tabs -->
      <div class="maternal-tabs-bar">
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 1 ? 'active' : ''}" data-tab="1" onclick="Pages.switchMaternalTab(1, this, 'ep')">1. Client Info</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 2 ? 'active' : ''}" data-tab="2" onclick="Pages.switchMaternalTab(2, this, 'ep')">2. Obstetric History</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 3 ? 'active' : ''}" data-tab="3" onclick="Pages.switchMaternalTab(3, this, 'ep')">3. Prenatal Care</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 4 ? 'active' : ''}" data-tab="4" onclick="Pages.switchMaternalTab(4, this, 'ep')">4. Immunization &amp; Surveillance</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 5 ? 'active' : ''}" data-tab="5" onclick="Pages.switchMaternalTab(5, this, 'ep')">5. Lab Screening</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 6 ? 'active' : ''}" data-tab="6" onclick="Pages.switchMaternalTab(6, this, 'ep')">6. Delivery Outcome</button>
        <button type="button" class="maternal-tab-btn ep-tab-btn ${startTab === 7 ? 'active' : ''}" data-tab="7" onclick="Pages.switchMaternalTab(7, this, 'ep')">7. Postpartum Care</button>
      </div>

      <form onsubmit="Pages.updatePrenatal(event,'${p.id}','${routeKey}')" novalidate>
        
        <!-- SECTION 1 -->
        <div id="ep-tab-1" class="ep-tab-pane" style="${startTab === 1 ? '' : 'display:none;'}">
          <div class="form-section-header"><span class="badge badge-admin">Section 1</span> Client Information &amp; Registration</div>
          <div class="form-row">
            <div class="form-group">
              <label>Date of Registration (Format: mm/dd/yy)</label>
              <input type="date" class="form-control" id="ep-reg-date" value="${p.dateOfRegistration || (p.createdAt ? p.createdAt.split('T')[0] : '')}">
            </div>
            <div class="form-group">
              <label>Family Serial No.</label>
              <input type="text" class="form-control" id="ep-family-no" value="${esc(p.familySerialNo || '')}" placeholder="e.g., FSN-2026-001">
            </div>
          </div>
          <div class="form-row-name">
            <div class="form-group">
              <label>First Name *</label>
              <input type="text" class="form-control" id="ep-fname" value="${esc(p.firstName || p.name || '')}" required placeholder="e.g., Maria">
            </div>
            <div class="form-group">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <label style="margin:0;">Middle Initial</label>
                <label style="display:inline-flex;align-items:center;gap:4px;font-size:0.75rem;cursor:pointer;margin:0;color:var(--text-secondary);user-select:none;font-weight:500;">
                  <input type="checkbox" id="ep-mi-na" ${isMiNA ? 'checked' : ''} onchange="Pages.toggleMiddleInitialNA(this, 'ep-mi')"> N/A
                </label>
              </div>
              <input type="text" class="form-control" id="ep-mi" maxlength="4" value="${esc(isMiNA ? 'N/A' : p.middleInitial || '')}" ${isMiNA ? 'disabled style="opacity:0.6;background-color:#f1f5f9;"' : ''} placeholder="e.g., A">
            </div>
            <div class="form-group">
              <label>Last Name *</label>
              <input type="text" class="form-control" id="ep-lname" value="${esc(p.lastName || '')}" required placeholder="e.g., Dela Cruz">
            </div>
          </div>
          <div class="form-group">
            <label>Address / Purok *</label>
            <input type="text" class="form-control" id="ep-address" value="${esc(p.address || '')}" required placeholder="e.g., Purok 1, Purok 2">
          </div>
          <div class="form-row-3">
            <div class="form-group">
              <label>Socio-Economic Status</label>
              <select class="form-control" id="ep-ses">
                <option value="">Select Socio-Economic Status…</option>
                <option value="NHTS" ${p.socioEconomicStatus === 'NHTS' ? 'selected' : ''}>NHTS</option>
                <option value="Non-NHTS" ${p.socioEconomicStatus === 'Non-NHTS' ? 'selected' : ''}>Non-NHTS</option>
              </select>
            </div>
            <div class="form-group">
              <label>Age Category *</label>
              <select class="form-control" id="ep-age-cat" required>
                <option value="">Select Age Category…</option>
                <option value="10-14 y/o" ${p.ageCategory === '10-14 y/o' ? 'selected' : ''}>10-14 y/o</option>
                <option value="15-19 y/o" ${p.ageCategory === '15-19 y/o' ? 'selected' : ''}>15-19 y/o</option>
                <option value="20-49 y/o" ${p.ageCategory === '20-49 y/o' || (!p.ageCategory && p.age >= 20) ? 'selected' : ''}>20-49 y/o</option>
              </select>
            </div>
            <div class="form-group">
              <label>Age (years)</label>
              <input type="number" class="form-control" id="ep-age" min="10" max="65" value="${p.age || ''}" placeholder="e.g., 25">
            </div>
          </div>
          <div class="form-group">
            <label>Patient Status</label>
            <select class="form-control" id="ep-status">
              <option value="Active"    ${p.status === 'Active' ? 'selected' : ''}>Active</option>
              <option value="High-Risk" ${p.status === 'High-Risk' ? 'selected' : ''}>High-Risk</option>
              <option value="Delivered" ${p.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
            </select>
          </div>
        </div>

        <!-- SECTION 2 -->
        <div id="ep-tab-2" class="ep-tab-pane" style="${startTab === 2 ? '' : 'display:none;'}">
          <div class="form-section-header"><span class="badge badge-admin">Section 2</span> Obstetric History</div>
          <div class="form-row">
            <div class="form-group">
              <label>LMP (Last Menstrual Period)</label>
              <input type="date" class="form-control" id="ep-lmp" value="${p.lmp || ''}" onchange="Pages._autoEDD('ep')">
            </div>
            <div class="form-group">
              <label>EDC (Estimated Date of Confinement)</label>
              <input type="date" class="form-control" id="ep-edc" value="${p.edc || p.edd || ''}" title="Auto-calculated from LMP (+280 days), can be manually adjusted">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Gravida (G) — Pregnancies *</label>
              <input type="number" class="form-control" id="ep-gravida" value="${p.gravida || 1}" required min="1" max="25">
            </div>
            <div class="form-group">
              <label>Para (P) — Viable Births *</label>
              <input type="number" class="form-control" id="ep-para" value="${p.para || 0}" required min="0" max="25">
            </div>
          </div>
        </div>

        <!-- SECTION 3 -->
        <div id="ep-tab-3" class="ep-tab-pane" style="display:none;">
          <div class="form-section-header"><span class="badge badge-admin">Section 3</span> Prenatal Care &amp; Supplementation</div>
          <div class="form-row-3 mb-16">
            <div class="form-group">
              <label>Nutritional Assessment (BMI 1st Trim)</label>
              <select class="form-control" id="ep-bmi">
                <option value="">Select BMI Category…</option>
                <option value="Low <18.5" ${p.nutritionalAssessmentBMI === 'Low <18.5' ? 'selected' : ''}>Low &lt;18.5</option>
                <option value="Normal 18.5-22.9" ${p.nutritionalAssessmentBMI === 'Normal 18.5-22.9' ? 'selected' : ''}>Normal 18.5-22.9</option>
                <option value="High ≥23.0" ${p.nutritionalAssessmentBMI === 'High ≥23.0' ? 'selected' : ''}>High &ge;23.0</option>
              </select>
            </div>
            <div class="form-group">
              <label>Iodine Capsules (1st Visit Date)</label>
              <input type="date" class="form-control" id="ep-iodine-date" value="${p.iodineCapsuleDate || ''}">
            </div>
            <div class="form-group">
              <label>Deworming Tablet Date</label>
              <input type="date" class="form-control" id="ep-deworming-date" value="${p.dewormingTabletDate || ''}">
            </div>
          </div>

          <div class="form-section-card">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:8px;">Iron sulfate with Folic Acid</div>
            <div style="overflow-x:auto;">
              <table style="width:100%;font-size:0.82rem;">
                <thead><tr><th>Visit</th><th>Date Given</th><th>Number of Tablets</th></tr></thead>
                <tbody>
                  <tr><td>1st Visit</td><td><input type="date" class="form-control form-control-sm" id="ep-iron-d1" value="${getIron('1st').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-iron-t1" value="${getIron('1st').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                  <tr><td>2nd Visit</td><td><input type="date" class="form-control form-control-sm" id="ep-iron-d2" value="${getIron('2nd').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-iron-t2" value="${getIron('2nd').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                  <tr><td>3rd Visit</td><td><input type="date" class="form-control form-control-sm" id="ep-iron-d3" value="${getIron('3rd').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-iron-t3" value="${getIron('3rd').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                  <tr><td>4th Visit</td><td><input type="date" class="form-control form-control-sm" id="ep-iron-d4" value="${getIron('4th').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-iron-t4" value="${getIron('4th').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="form-section-card">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:8px;">Calcium Carbonate</div>
            <div style="overflow-x:auto;">
              <table style="width:100%;font-size:0.82rem;">
                <thead><tr><th>Visit</th><th>Date Given</th><th>Number of Tablets</th></tr></thead>
                <tbody>
                  <tr><td>2nd Visit</td><td><input type="date" class="form-control form-control-sm" id="ep-calc-d2" value="${getCalc('2nd').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-calc-t2" value="${getCalc('2nd').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                  <tr><td>3rd Visit</td><td><input type="date" class="form-control form-control-sm" id="ep-calc-d3" value="${getCalc('3rd').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-calc-t3" value="${getCalc('3rd').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                  <tr><td>4th Visit</td><td><input type="date" class="form-control form-control-sm" id="ep-calc-d4" value="${getCalc('4th').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-calc-t4" value="${getCalc('4th').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- SECTION 4 -->
        <div id="ep-tab-4" class="ep-tab-pane" style="display:none;">
          <div class="form-section-header"><span class="badge badge-admin">Section 4</span> Immunization &amp; Infectious Disease Surveillance</div>
          <div class="form-section-card">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:8px;">Tetanus Toxoid / Td Immunization Status</div>
            <div class="form-row-3" style="margin-bottom:12px;">
              <div class="form-group"><label>Td1 / TT1 Date</label><input type="date" class="form-control" id="ep-imm-td1" value="${getImm('Td1/TT1').dateGiven || ''}"></div>
              <div class="form-group"><label>Td2 / TT2 Date</label><input type="date" class="form-control" id="ep-imm-td2" value="${getImm('Td2/TT2').dateGiven || ''}"></div>
              <div class="form-group"><label>Td3 / TT3 Date</label><input type="date" class="form-control" id="ep-imm-td3" value="${getImm('Td3/TT3').dateGiven || ''}"></div>
            </div>
            <div class="form-row-3">
              <div class="form-group"><label>Td4 / TT4 Date</label><input type="date" class="form-control" id="ep-imm-td4" value="${getImm('Td4/TT4').dateGiven || ''}"></div>
              <div class="form-group"><label>Td5 / TT5 Date</label><input type="date" class="form-control" id="ep-imm-td5" value="${getImm('Td5/TT5').dateGiven || ''}"></div>
              <div class="form-group">
                <label>FIM Status (Mother)</label>
                <select class="form-control" id="ep-fim">
                  <option value="">Select FIM Status…</option>
                  <option value="Check" ${p.fimStatus === 'Check' ? 'selected' : ''}>Check (✓ Fully Immunized)</option>
                  <option value="Cross" ${p.fimStatus === 'Cross' ? 'selected' : ''}>Cross (✗ Not Fully Immunized)</option>
                </select>
              </div>
            </div>
          </div>
          <div class="form-section-card">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:8px;">Infectious Disease Surveillance</div>
            <div class="form-row">
              <div class="form-group"><label>Syphilis Screening Date</label><input type="date" class="form-control" id="ep-syph-d" value="${p.syphilisScreeningDate || ''}"></div>
              <div class="form-group">
                <label>Syphilis Result</label>
                <select class="form-control" id="ep-syph-r">
                  <option value="">Select…</option>
                  <option value="Positive" ${p.syphilisResult === 'Positive' ? 'selected' : ''}>Positive</option>
                  <option value="Negative" ${p.syphilisResult === 'Negative' ? 'selected' : ''}>Negative</option>
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>Hepatitis B Screening Date</label><input type="date" class="form-control" id="ep-hepb-d" value="${p.hepatitisBScreeningDate || ''}"></div>
              <div class="form-group">
                <label>Hepatitis B (HBsAg Test) Result</label>
                <select class="form-control" id="ep-hepb-r">
                  <option value="">Select…</option>
                  <option value="Positive" ${p.hepatitisBResult === 'Positive' ? 'selected' : ''}>Positive</option>
                  <option value="Negative" ${p.hepatitisBResult === 'Negative' ? 'selected' : ''}>Negative</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label>HIV Screening Date</label>
              <input type="date" class="form-control" id="ep-hiv-d" value="${p.hivScreeningDate || ''}">
            </div>
          </div>
        </div>

        <!-- SECTION 5 -->
        <div id="ep-tab-5" class="ep-tab-pane" style="display:none;">
          <div class="form-section-header"><span class="badge badge-admin">Section 5</span> Laboratory Screening</div>
          <div class="form-section-card">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:8px;">Gestational Diabetes</div>
            <div class="form-row">
              <div class="form-group"><label>Date Screened</label><input type="date" class="form-control" id="ep-gdm-d" value="${p.gestationalDiabetesDate || ''}"></div>
              <div class="form-group">
                <label>Result</label>
                <select class="form-control" id="ep-gdm-r">
                  <option value="">Select…</option>
                  <option value="Positive" ${p.gestationalDiabetesResult === 'Positive' ? 'selected' : ''}>Positive</option>
                  <option value="Negative" ${p.gestationalDiabetesResult === 'Negative' ? 'selected' : ''}>Negative</option>
                </select>
              </div>
            </div>
          </div>
          <div class="form-section-card">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:8px;">CBC / Hgb &amp; Hct Count</div>
            <div class="form-row-3">
              <div class="form-group"><label>Date Screened</label><input type="date" class="form-control" id="ep-cbc-d" value="${p.cbcHgbHctDate || ''}"></div>
              <div class="form-group">
                <label>Result</label>
                <select class="form-control" id="ep-cbc-r">
                  <option value="">Select…</option>
                  <option value="w/ anemia" ${p.cbcHgbHctResult === 'w/ anemia' ? 'selected' : ''}>w/ anemia</option>
                  <option value="w/o anemia" ${p.cbcHgbHctResult === 'w/o anemia' ? 'selected' : ''}>w/o anemia</option>
                </select>
              </div>
              <div class="form-group"><label>Given Iron</label><input type="text" class="form-control" id="ep-cbc-iron" value="${esc(p.givenIron || '')}" placeholder="e.g., Yes, 60 tabs"></div>
            </div>
          </div>
        </div>

        <!-- SECTION 6 -->
        <div id="ep-tab-6" class="ep-tab-pane" style="display:none;">
          <div class="form-section-header"><span class="badge badge-admin">Section 6</span> Delivery &amp; Pregnancy Outcome</div>
          <div class="form-row">
            <div class="form-group"><label>Date Terminated (Format: mm/dd/yy)</label><input type="date" class="form-control" id="ep-del-term-d" value="${del.dateTerminated || ''}"></div>
            <div class="form-group">
              <label>Outcome</label>
              <select class="form-control" id="ep-del-outcome">
                <option value="">Select…</option>
                <option value="Full Term" ${del.outcome === 'Full Term' ? 'selected' : ''}>Full Term</option>
                <option value="Pre-term" ${del.outcome === 'Pre-term' ? 'selected' : ''}>Pre-term</option>
                <option value="Fetal Death" ${del.outcome === 'Fetal Death' ? 'selected' : ''}>Fetal Death</option>
                <option value="Abortion/Miscarriage" ${del.outcome === 'Abortion/Miscarriage' ? 'selected' : ''}>Abortion/Miscarriage</option>
              </select>
            </div>
          </div>
          <div class="form-row-3">
            <div class="form-group">
              <label>Sex</label>
              <select class="form-control" id="ep-del-sex">
                <option value="">Select…</option>
                <option value="Male" ${del.sex === 'Male' ? 'selected' : ''}>Male</option>
                <option value="Female" ${del.sex === 'Female' ? 'selected' : ''}>Female</option>
              </select>
            </div>
            <div class="form-group">
              <label>Type of Delivery</label>
              <select class="form-control" id="ep-del-type">
                <option value="">Select…</option>
                <option value="Vaginal Delivery" ${del.deliveryType === 'Vaginal Delivery' || del.type === 'Vaginal Delivery' || del.type === 'Normal Spontaneous Delivery' ? 'selected' : ''}>Vaginal Delivery</option>
                <option value="Caesarian Section" ${del.deliveryType === 'Caesarian Section' || del.type === 'Cesarean Section' ? 'selected' : ''}>Caesarian Section</option>
              </select>
            </div>
            <div class="form-group">
              <label>Birth Weight</label>
              <select class="form-control" id="ep-del-bw">
                <option value="">Select…</option>
                <option value="Low <2,500g" ${del.birthWeight === 'Low <2,500g' ? 'selected' : ''}>Low &lt;2,500g</option>
                <option value="Normal ≥2,500g" ${del.birthWeight === 'Normal ≥2,500g' ? 'selected' : ''}>Normal &ge;2,500g</option>
                <option value="Unknown" ${del.birthWeight === 'Unknown' ? 'selected' : ''}>Unknown</option>
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Date of Delivery</label><input type="date" class="form-control" id="ep-del-date" value="${del.deliveryDate || del.date || ''}"></div>
            <div class="form-group"><label>Time of Delivery</label><input type="time" class="form-control" id="ep-del-time" value="${del.deliveryTime || ''}"></div>
          </div>
        </div>

        <!-- SECTION 7 -->
        <div id="ep-tab-7" class="ep-tab-pane" style="display:none;">
          <div class="form-section-header"><span class="badge badge-admin">Section 7</span> Postpartum Care</div>
          <div class="form-section-card">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:8px;">Post-Partum Check-ups</div>
            <div class="form-row">
              <div class="form-group"><label>Within 24 hours after delivery (Date)</label><input type="date" class="form-control" id="ep-pp-check-24h" value="${getPpChk('Within 24 hours').date || ''}"></div>
              <div class="form-group"><label>Within 7 days after delivery (Date)</label><input type="date" class="form-control" id="ep-pp-check-7d" value="${getPpChk('Within 7 days').date || ''}"></div>
            </div>
          </div>
          <div class="form-section-card">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:8px;">Postpartum Micronutrient Supplementation</div>
            <div style="overflow-x:auto;">
              <table style="width:100%;font-size:0.82rem;margin-bottom:12px;">
                <thead><tr><th>Month Postpartum</th><th>Date Given</th><th>Number of Tablets</th></tr></thead>
                <tbody>
                  <tr><td>1st Month</td><td><input type="date" class="form-control form-control-sm" id="ep-pp-iron-d1" value="${getPpIron('1st').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-pp-iron-t1" value="${getPpIron('1st').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                  <tr><td>2nd Month</td><td><input type="date" class="form-control form-control-sm" id="ep-pp-iron-d2" value="${getPpIron('2nd').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-pp-iron-t2" value="${getPpIron('2nd').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                  <tr><td>3rd Month</td><td><input type="date" class="form-control form-control-sm" id="ep-pp-iron-d3" value="${getPpIron('3rd').date || ''}"></td><td><input type="number" class="form-control form-control-sm" id="ep-pp-iron-t3" value="${getPpIron('3rd').tabletsGiven || ''}" min="0" placeholder="Tablets"></td></tr>
                </tbody>
              </table>
            </div>
            <div class="form-group"><label>Vitamin A (Date Given)</label><input type="date" class="form-control" id="ep-pp-vita-d" value="${p.vitaminADate || ''}"></div>
          </div>
          <div class="form-group">
            <label>Remarks / Notes</label>
            <textarea class="form-control" id="ep-remarks" rows="3" placeholder="Additional observations or notes…">${esc(p.remarks || '')}</textarea>
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-outline" id="ep-prev-btn" style="${startTab > 1 ? 'inline-flex' : 'none'};" onclick="Pages.prevMaternalTab('ep')">← Previous</button>
            <button type="button" class="btn btn-outline" id="ep-next-btn" style="${startTab < 7 ? 'inline-flex' : 'none'};" onclick="Pages.nextMaternalTab('ep')">Next Section →</button>
            <button type="submit" class="btn btn-dark"><i data-lucide="check"></i> Save Changes</button>
          </div>
        </div>
      </form>`, { size: 'xl' });

    if (startTab !== 1) {
      setTimeout(() => {
        const modal = document.querySelector('.modal');
        const activeBtn = modal?.querySelector(`.ep-tab-btn[data-tab="${startTab}"]`);
        if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
          activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
      }, 50);
    }
  },

  // ──────────────────────────────────────────────────────────────
  // UPDATE MATERNAL RECORD
  // ──────────────────────────────────────────────────────────────
  async updatePrenatal(e, patientId, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }

    const data = Pages._extractMaternalFormData('ep');
    const customStatus = document.getElementById('ep-status')?.value;
    if (customStatus) data.status = customStatus;

    if (!data.firstName || !data.lastName) {
      UI.toast('Please provide First Name and Last Name.', 'error');
      Pages.switchMaternalTab(1, null, 'ep');
      if (!data.firstName) document.getElementById('ep-fname')?.focus();
      else document.getElementById('ep-lname')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }
    if (!data.address) {
      UI.toast('Please provide Address / Purok.', 'error');
      Pages.switchMaternalTab(1, null, 'ep');
      document.getElementById('ep-address')?.focus();
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
      return;
    }

    try {
      await API.put('/prenatal/' + patientId, data);
      UI.closeModal();
      UI.toast('Maternal record updated successfully!', 'success');
      await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
    }
  },

  archivePrenatal(patientId, routeKey) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    UI.confirm('Archive Patient', `Archive "${p.name}"? This will remove them from the active list.`, async () => {
      try {
        await API.put('/prenatal/' + patientId + '/archive');
        UI.toast(`"${p.name}" archived.`, 'success');
        await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      }
    });
  },

  // ──────────────────────────────────────────────────────────────
  // LOG PRENATAL CHECK-UP VISIT
  // ──────────────────────────────────────────────────────────────
  showLogVisitModal(patientId, routeKey) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    UI.showModal(`
      <div class="modal-header"><h3>Log Prenatal Visit — ${esc(p.name)}</h3><button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button></div>
      <form onsubmit="Pages.addVisit(event,'${p.id}','${routeKey}')" novalidate>
        <div class="form-row-3">
          <div class="form-group"><label>Visit Date (Format: mm/dd/yy) *</label><input type="date" class="form-control" id="lv-date" value="${todayStr()}" required max="${todayStr()}"></div>
          <div class="form-group"><label>Trimester *</label>
            <select class="form-control" id="lv-trimester" required>
              <option value="1st">1st Trimester</option>
              <option value="2nd">2nd Trimester</option>
              <option value="3rd">3rd Trimester</option>
            </select>
          </div>
          <div class="form-group"><label>AOG (weeks) *</label><input type="number" class="form-control" id="lv-aog" value="${calcAOG(p.lmp)}" required min="0" max="45"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Blood Pressure *</label><input type="text" class="form-control" id="lv-bp" required placeholder="120/80"></div>
          <div class="form-group"><label>Weight (kg) *</label><input type="number" class="form-control" id="lv-weight" required step="0.1" min="30" max="150" placeholder="55.0"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Fundal Height (cm) *</label><input type="number" class="form-control" id="lv-fh" required min="0" max="50" placeholder="20"></div>
          <div class="form-group"><label>Fetal Heart Rate (bpm) *</label><input type="number" class="form-control" id="lv-fhr" required min="80" max="220" placeholder="140"></div>
        </div>
        <div class="form-group"><label>Remarks / Notes</label><textarea class="form-control" id="lv-remarks" rows="2" placeholder="Any clinical observations, advice given…"></textarea></div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-dark">Save Visit Log</button>
        </div>
      </form>`);
  },

  async addVisit(e, patientId, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }

    const visitData = {
      date: document.getElementById('lv-date').value,
      trimester: document.getElementById('lv-trimester').value,
      aog: parseInt(document.getElementById('lv-aog').value),
      bp: document.getElementById('lv-bp').value.trim(),
      weight: parseFloat(document.getElementById('lv-weight').value),
      fundalHeight: parseInt(document.getElementById('lv-fh').value),
      fhr: parseInt(document.getElementById('lv-fhr').value),
      remarks: document.getElementById('lv-remarks').value.trim(),
    };

    try {
      await API.post('/prenatal/' + patientId + '/visits', visitData);
      UI.closeModal();
      UI.toast('Check-up visit logged!', 'success');
      await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Save Visit Log'; }
    }
  },

  // ──────────────────────────────────────────────────────────────
  // RECORD DELIVERY & PREGNANCY OUTCOME (SECTION 6)
  // ──────────────────────────────────────────────────────────────
  showDeliveryModal(patientId, routeKey) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    const del = p.delivery || {};
    UI.showModal(`
      <div class="modal-header"><h3>Record Delivery &amp; Pregnancy Outcome — ${esc(p.name)}</h3><button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button></div>
      <form onsubmit="Pages.recordDelivery(event,'${p.id}','${routeKey}')" novalidate>
        <div class="form-row">
          <div class="form-group"><label>Date Terminated (Format: mm/dd/yy) *</label><input type="date" class="form-control" id="dl-term-date" value="${del.dateTerminated || todayStr()}" required></div>
          <div class="form-group"><label>Outcome *</label>
            <select class="form-control" id="dl-outcome" required>
              <option value="">Select Outcome…</option>
              <option value="Full Term" ${del.outcome === 'Full Term' ? 'selected' : ''}>Full Term</option>
              <option value="Pre-term" ${del.outcome === 'Pre-term' ? 'selected' : ''}>Pre-term</option>
              <option value="Fetal Death" ${del.outcome === 'Fetal Death' ? 'selected' : ''}>Fetal Death</option>
              <option value="Abortion/Miscarriage" ${del.outcome === 'Abortion/Miscarriage' ? 'selected' : ''}>Abortion/Miscarriage</option>
            </select>
          </div>
        </div>
        <div class="form-row-3">
          <div class="form-group"><label>Sex *</label>
            <select class="form-control" id="dl-sex" required>
              <option value="">Select Sex…</option>
              <option value="Male" ${del.sex === 'Male' ? 'selected' : ''}>Male</option>
              <option value="Female" ${del.sex === 'Female' ? 'selected' : ''}>Female</option>
            </select>
          </div>
          <div class="form-group"><label>Type of Delivery *</label>
            <select class="form-control" id="dl-type" required>
              <option value="">Select Type…</option>
              <option value="Vaginal Delivery" ${del.deliveryType === 'Vaginal Delivery' || del.type === 'Vaginal Delivery' ? 'selected' : ''}>Vaginal Delivery</option>
              <option value="Caesarian Section" ${del.deliveryType === 'Caesarian Section' || del.type === 'Cesarean Section' ? 'selected' : ''}>Caesarian Section</option>
            </select>
          </div>
          <div class="form-group"><label>Birth Weight *</label>
            <select class="form-control" id="dl-bw" required>
              <option value="">Select Birth Weight…</option>
              <option value="Low <2,500g" ${del.birthWeight === 'Low <2,500g' ? 'selected' : ''}>Low &lt;2,500g</option>
              <option value="Normal ≥2,500g" ${del.birthWeight === 'Normal ≥2,500g' ? 'selected' : ''}>Normal &ge;2,500g</option>
              <option value="Unknown" ${del.birthWeight === 'Unknown' ? 'selected' : ''}>Unknown</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Date of Delivery (Format: mm/dd/yy) *</label><input type="date" class="form-control" id="dl-date" value="${del.deliveryDate || del.date || todayStr()}" required></div>
          <div class="form-group"><label>Time of Delivery</label><input type="time" class="form-control" id="dl-time" value="${del.deliveryTime || ''}"></div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-dark">Record Delivery</button>
        </div>
      </form>`, { size: 'lg' });
  },

  async recordDelivery(e, patientId, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }

    const delDate = document.getElementById('dl-date').value;
    const termDate = document.getElementById('dl-term-date').value;
    const delType = document.getElementById('dl-type').value;

    const delivery = {
      dateTerminated: termDate,
      outcome: document.getElementById('dl-outcome').value,
      sex: document.getElementById('dl-sex').value,
      deliveryType: delType,
      birthWeight: document.getElementById('dl-bw').value,
      deliveryDate: delDate,
      deliveryTime: document.getElementById('dl-time').value,
      date: delDate || termDate,
      type: delType,
    };

    try {
      await API.put('/prenatal/' + patientId, { delivery, status: 'Delivered' });
      UI.closeModal();
      UI.toast('Delivery & outcome recorded!', 'success');
      await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Record Delivery'; }
    }
  },

  handleHighRisk(patientId, routeKey) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    if (p.highRisk) {
      UI.confirm('Remove High-Risk Tag', `Remove the high-risk classification from "${p.name}"?`, async () => {
        try {
          await API.put('/prenatal/' + patientId, { highRisk: false, highRiskNote: '', status: p.status === 'High-Risk' ? 'Active' : p.status });
          UI.toast('High-risk tag removed.', 'info');
          await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
        } catch (err) {
          UI.toast('Error: ' + err.message, 'error');
        }
      }, 'warning');
    } else {
      UI.showModal(`
        <div class="modal-header"><h3>Mark as High-Risk — ${esc(p.name)}</h3><button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button></div>
        <form onsubmit="Pages.saveHighRisk(event,'${p.id}','${routeKey}')" novalidate>
          <div class="form-group"><label>Reason for High-Risk Classification *</label>
            <textarea class="form-control" id="hr-note" rows="3" required placeholder="e.g., Hypertension, gestational diabetes, advanced maternal age, previous C-section…"></textarea>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
            <button type="submit" class="btn btn-danger">Mark High-Risk</button>
          </div>
        </form>`, { size: 'sm' });
    }
  },

  async saveHighRisk(e, patientId, routeKey) {
    e.preventDefault();
    const btn = e.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }

    try {
      const hrNote = document.getElementById('hr-note').value.trim();
      await API.put('/prenatal/' + patientId, { highRisk: true, highRiskNote: hrNote, status: 'High-Risk' });
      UI.closeModal();
      UI.toast('Patient marked as high-risk.', 'warning');
      await Pages._prenatalList(document.getElementById('main-content'), Auth.getSession(), routeKey, State.prenatal.page);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Mark High-Risk'; }
    }
  },

  // ──────────────────────────────────────────────────────────────
  // MATERNAL CARE REPORT GENERATION & EXPORT (EXCEL, CSV, PDF)
  // ──────────────────────────────────────────────────────────────
  async showMaternalReportModal(routeKey) {
    let settings = State.cache.settings;
    if (!settings) {
      try {
        const sRes = await API.get('/settings');
        settings = sRes.settings || {};
        State.cache.settings = settings;
      } catch (e) {
        settings = {};
      }
    }

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>Maternal Care Reports &amp; Registry Export</h3>
          <p class="text-muted" style="font-size:0.8rem;margin:2px 0 0;">Department of Health · Export clinical records to Excel (.xlsx), CSV, or PDF</p>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>

      <div style="padding:4px 0 12px;">
        <!-- Filter Controls Card -->
        <div class="form-section-card" style="margin-bottom:14px;">
          <div style="font-weight:600;font-size:0.85rem;margin-bottom:10px;color:var(--text-primary);display:flex;align-items:center;gap:6px;">
            <i data-lucide="filter" style="width:16px;height:16px;"></i> Report Parameters &amp; Filter Scope
          </div>
          <div class="form-row-3" style="margin-bottom:8px;">
            <div class="form-group">
              <label style="font-size:0.8rem;">Status Cohort</label>
              <select class="form-control form-control-sm" id="mrpt-status" onchange="Pages.updateMaternalReportPreview()">
                <option value="all">All Patients (Full Registry)</option>
                <option value="Active">Active Pregnancies Only</option>
                <option value="High-Risk">High-Risk Cases Only</option>
                <option value="Delivered">Delivered Outcome Cases</option>
                <option value="pending">Pending Maternal Care Info Only</option>
                <option value="completed">Completed Maternal Record Only</option>
              </select>
            </div>
            <div class="form-group">
              <label style="font-size:0.8rem;">Reporting Period</label>
              <select class="form-control form-control-sm" id="mrpt-period" onchange="Pages.handleMaternalPeriodChange()">
                <option value="all">All Time (Complete History)</option>
                <option value="month">This Month (${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })})</option>
                <option value="last-month">Last Month</option>
                <option value="year">This Year (${new Date().getFullYear()})</option>
                <option value="custom">Custom Date Range…</option>
              </select>
            </div>
            <div class="form-group">
              <label style="font-size:0.8rem;">Socio-Economic (SES)</label>
              <select class="form-control form-control-sm" id="mrpt-ses" onchange="Pages.updateMaternalReportPreview()">
                <option value="all">All Socio-Economic Status</option>
                <option value="NHTS">NHTS Only</option>
                <option value="Non-NHTS">Non-NHTS Only</option>
              </select>
            </div>
          </div>

          <div id="mrpt-custom-dates" class="form-row" style="display:none;margin-top:8px;">
            <div class="form-group">
              <label style="font-size:0.8rem;">From Date</label>
              <input type="date" class="form-control form-control-sm" id="mrpt-date-from" onchange="Pages.updateMaternalReportPreview()">
            </div>
            <div class="form-group">
              <label style="font-size:0.8rem;">To Date</label>
              <input type="date" class="form-control form-control-sm" id="mrpt-date-to" onchange="Pages.updateMaternalReportPreview()">
            </div>
          </div>
        </div>

        <!-- Live Preview & Statistics -->
        <div id="mrpt-preview-area">
          <div style="text-align:center;padding:30px;color:var(--text-secondary);"><i data-lucide="loader"></i> Preparing report preview…</div>
        </div>
      </div>

      <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Close</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline" onclick="Pages.saveMaternalReportToArchive()" title="Save official report snapshot to Reports module"><i data-lucide="archive"></i> Save to System Reports</button>
          <button type="button" class="btn btn-outline" onclick="Pages.runMaternalExport('csv')" title="Download Comma-Separated Values file"><i data-lucide="file-spreadsheet"></i> Export CSV (.csv)</button>
          <button type="button" class="btn btn-outline" onclick="Pages.runMaternalExport('excel')" title="Download formatted Microsoft Excel spreadsheet"><i data-lucide="sheet"></i> Export Excel (.xlsx)</button>
          <button type="button" class="btn btn-dark" onclick="Pages.runMaternalExport('pdf')" title="Download official formatted PDF report"><i data-lucide="file-text"></i> Export PDF (.pdf)</button>
        </div>
      </div>`, { size: 'xl' });

    if (window.lucide) lucide.createIcons();
    setTimeout(() => Pages.updateMaternalReportPreview(), 50);
  },

  handleMaternalPeriodChange() {
    const period = document.getElementById('mrpt-period')?.value || 'all';
    const customDiv = document.getElementById('mrpt-custom-dates');
    if (customDiv) {
      customDiv.style.display = period === 'custom' ? 'grid' : 'none';
    }
    Pages.updateMaternalReportPreview();
  },

  async _fetchMaternalReportData(filterOpts = {}) {
    try {
      const params = new URLSearchParams({ limit: 2000, archived: 'false' });
      if (filterOpts.search) params.set('search', filterOpts.search);
      if (filterOpts.status && filterOpts.status !== 'all' && filterOpts.status !== 'pending' && filterOpts.status !== 'completed') {
        params.set('status', filterOpts.status);
      }

      const res = await API.get('/prenatal?' + params);
      let records = (res.records || []).map(r => ({ ...r, id: String(r._id) }));

      // Status filter special cases
      if (filterOpts.status === 'Active') {
        records = records.filter(r => r.status === 'Active' && !!r.lmp);
      } else if (filterOpts.status === 'pending' || filterOpts.status === 'Pending') {
        records = records.filter(r => !r.lmp && r.status !== 'Delivered');
      } else if (filterOpts.status === 'completed') {
        records = records.filter(r => !!r.lmp);
      } else if (filterOpts.status === 'High-Risk') {
        records = records.filter(r => r.highRisk || r.status === 'High-Risk');
      }

      // SES filter
      if (filterOpts.ses && filterOpts.ses !== 'all') {
        records = records.filter(r => r.socioEconomicStatus === filterOpts.ses);
      }

      // Period filter
      const now = new Date();
      if (filterOpts.period === 'month') {
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const filtered = records.filter(p => {
          const regMatch = (p.dateOfRegistration || '').startsWith(ym) || String(p.createdAt || '').startsWith(ym);
          const visitMatch = (p.visits || []).some(v => v.date && v.date.startsWith(ym));
          const ifaMatch = (p.ironFolicAcid || []).some(x => x.date && x.date.startsWith(ym));
          const ttMatch = (p.immunizations || []).some(x => x.dateGiven && x.dateGiven.startsWith(ym));
          const delMatch = (p.delivery?.deliveryDate || p.delivery?.dateTerminated || '').startsWith(ym);
          const ppMatch = (p.postpartumCheckups || []).some(x => x.date && x.date.startsWith(ym));
          return regMatch || visitMatch || ifaMatch || ttMatch || delMatch || ppMatch;
        });
        if (filtered.length > 0) records = filtered;
      } else if (filterOpts.period === 'last-month') {
        const prevM = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const ym = `${prevM.getFullYear()}-${String(prevM.getMonth() + 1).padStart(2, '0')}`;
        const filtered = records.filter(p => {
          const regMatch = (p.dateOfRegistration || '').startsWith(ym) || String(p.createdAt || '').startsWith(ym);
          const visitMatch = (p.visits || []).some(v => v.date && v.date.startsWith(ym));
          const ifaMatch = (p.ironFolicAcid || []).some(x => x.date && x.date.startsWith(ym));
          const ttMatch = (p.immunizations || []).some(x => x.dateGiven && x.dateGiven.startsWith(ym));
          const delMatch = (p.delivery?.deliveryDate || p.delivery?.dateTerminated || '').startsWith(ym);
          const ppMatch = (p.postpartumCheckups || []).some(x => x.date && x.date.startsWith(ym));
          return regMatch || visitMatch || ifaMatch || ttMatch || delMatch || ppMatch;
        });
        if (filtered.length > 0) records = filtered;
      } else if (filterOpts.period === 'year') {
        const yr = String(now.getFullYear());
        const filtered = records.filter(r => (r.dateOfRegistration || r.createdAt || '').startsWith(yr));
        if (filtered.length > 0) records = filtered;
      } else if (filterOpts.period === 'custom') {
        if (filterOpts.dateFrom) {
          const fromDt = new Date(filterOpts.dateFrom);
          records = records.filter(r => new Date(r.dateOfRegistration || r.createdAt) >= fromDt);
        }
        if (filterOpts.dateTo) {
          const toDt = new Date(filterOpts.dateTo);
          toDt.setHours(23, 59, 59, 999);
          records = records.filter(r => new Date(r.dateOfRegistration || r.createdAt) <= toDt);
        }
      }

      return records;
    } catch (err) {
      console.error('Error in _fetchMaternalReportData:', err);
      return State.cache.prenatal || [];
    }
  },

  async updateMaternalReportPreview() {
    const area = document.getElementById('mrpt-preview-area');
    if (!area) return;

    const status = document.getElementById('mrpt-status')?.value || 'all';
    const period = document.getElementById('mrpt-period')?.value || 'all';
    const ses = document.getElementById('mrpt-ses')?.value || 'all';
    const dateFrom = document.getElementById('mrpt-date-from')?.value || '';
    const dateTo = document.getElementById('mrpt-date-to')?.value || '';

    const records = await Pages._fetchMaternalReportData({ status, period, ses, dateFrom, dateTo });
    window._lastMaternalReportRecords = records;

    const total = records.length;
    const active = records.filter(r => r.status === 'Active' && r.lmp).length;
    const highRisk = records.filter(r => r.highRisk || r.status === 'High-Risk').length;
    const delivered = records.filter(r => r.status === 'Delivered').length;
    const pending = records.filter(r => !r.lmp && r.status !== 'Delivered').length;
    const fim = records.filter(r => r.fimStatus === 'Check').length;

    let periodLabel = 'All Time';
    if (period === 'month') periodLabel = `This Month (${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })})`;
    else if (period === 'last-month') periodLabel = 'Last Month';
    else if (period === 'year') periodLabel = `Year ${new Date().getFullYear()}`;
    else if (period === 'custom') periodLabel = `${dateFrom || 'Start'} to ${dateTo || 'End'}`;

    window._lastMaternalReportTitle = `Maternal-Care-Report-${period}`;
    window._lastMaternalReportOpts = { filterLabel: `${status === 'all' ? 'All Status' : status} · ${periodLabel} · ${ses === 'all' ? 'All SES' : ses}` };

    const settings = await Pages.getSettings();
    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);

    area.innerHTML = `
      <!-- Statistics KPI Cards -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:10px;margin-bottom:14px;">
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Total Records</div>
          <div style="font-size:1.35rem;font-weight:700;color:var(--primary);margin-top:2px;">${total}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Active Cases</div>
          <div style="font-size:1.35rem;font-weight:700;color:#0d7377;margin-top:2px;">${active}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">High-Risk</div>
          <div style="font-size:1.35rem;font-weight:700;color:#dc2626;margin-top:2px;">${highRisk}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Delivered</div>
          <div style="font-size:1.35rem;font-weight:700;color:#2563eb;margin-top:2px;">${delivered}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">Pending Info</div>
          <div style="font-size:1.35rem;font-weight:700;color:#d97706;margin-top:2px;">${pending}</div>
        </div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;text-align:center;">
          <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:600;text-transform:uppercase;">FIM Mothers</div>
          <div style="font-size:1.35rem;font-weight:700;color:#059669;margin-top:2px;">${fim}</div>
        </div>
      </div>

      <!-- Preview Table Container with all 35 columns -->
      <div class="report-preview" style="border:1px solid var(--border);border-radius:6px;background:#fff;padding:8px 12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
          <span style="font-size:0.8rem;font-weight:600;color:var(--text-primary);"><i data-lucide="table"></i> Complete Maternal Registry Preview (All ${records.length} Records · ${headers.length} Columns)</span>
          <span style="font-size:0.75rem;color:var(--text-secondary);background:var(--bg-subtle, #f1f5f9);padding:2px 8px;border-radius:4px;">Barangay: <strong>${esc(settings.barangayName || '')}</strong> · ${periodLabel}</span>
        </div>
        ${rows.length ? `
          <div style="overflow-x:auto;max-height:360px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:4px;">
            <table class="report-table" style="width:100%;font-size:0.74rem;border-collapse:collapse;white-space:nowrap;">
              <thead style="position:sticky;top:0;background:#0f172a;color:#fff;z-index:2;">
                <tr>
                  ${headers.map(h => `<th style="padding:6px 8px;text-align:left;white-space:nowrap;border-bottom:1px solid #334155;">${esc(h)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${rows.map((r, rIdx) => `
                  <tr style="background:${rIdx % 2 === 0 ? '#fff' : '#f8fafc'};border-bottom:1px solid #e2e8f0;">
                    ${r.map(c => `<td style="padding:5px 8px;white-space:nowrap;">${esc(String(c))}</td>`).join('')}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div style="text-align:center;padding:30px;color:var(--text-secondary);">
            <div style="font-size:1.8rem;margin-bottom:6px;">📋</div>
            <p style="margin:0;">No maternal records matching selected filter parameters.</p>
          </div>
        `}
      </div>
    `;

    if (window.lucide) lucide.createIcons();
  },

  async runMaternalExport(format) {
    const records = window._lastMaternalReportRecords || State.cache.prenatal || [];
    if (!records.length) {
      UI.toast('No patient records to export.', 'warning');
      return;
    }
    const formatLabel = format === 'excel' ? 'Excel (.xlsx)' : format === 'csv' ? 'CSV (.csv)' : 'PDF (.pdf)';
    UI.confirm(
      'Download Maternal Report',
      `Are you sure you want to download the maternal care report as a ${formatLabel} file?`,
      async () => {
        const title = window._lastMaternalReportTitle || 'Maternal-Care-Report';
        const opts = window._lastMaternalReportOpts || {};

        if (format === 'excel') {
          await Pages.exportMaternalExcel(records, title);
        } else if (format === 'csv') {
          await Pages.exportMaternalCSV(records, title);
        } else if (format === 'pdf') {
          await Pages.exportMaternalPDF(records, title, opts);
        }
      },
      'download'
    );
  },

  async exportCurrentMaternal(format) {
    const status = State.prenatal.filter || 'all';
    const formatLabel = format === 'excel' ? 'Excel (.xlsx)' : format === 'csv' ? 'CSV (.csv)' : 'PDF (.pdf)';
    const statusLabel = status === 'all' ? 'All Patients' : status === 'Pending' ? 'Pending Info' : status;

    UI.confirm(
      'Download Maternal Report',
      `Are you sure you want to download the current maternal care report (${statusLabel}) as a ${formatLabel} file?`,
      async () => {
        const search = State.prenatal.search || '';
        UI.toast(`Preparing ${format.toUpperCase()} export…`, 'info');
        const records = await Pages._fetchMaternalReportData({ status, search });
        if (!records.length) {
          UI.toast('No patient records found to export.', 'warning');
          return;
        }
        const filterLabel = `Current Filter: ${status === 'all' ? 'All Status' : status}${search ? ' · Search: ' + search : ''}`;

        if (format === 'excel') {
          await Pages.exportMaternalExcel(records, `Maternal-Care-${status}`);
        } else if (format === 'csv') {
          await Pages.exportMaternalCSV(records, `Maternal-Care-${status}`);
        } else if (format === 'pdf') {
          await Pages.exportMaternalPDF(records, `Maternal-Care-${status}`, { filterLabel });
        }
      },
      'download'
    );
  },

  async saveMaternalReportToArchive() {
    const records = window._lastMaternalReportRecords || State.cache.prenatal || [];
    if (!records.length) {
      UI.toast('No records to save.', 'warning');
      return;
    }
    const settings = await Pages.getSettings();
    const now = new Date();
    const periodLabel = document.getElementById('mrpt-period')?.options[document.getElementById('mrpt-period')?.selectedIndex]?.text || 'Monthly';
    const statusLabel = document.getElementById('mrpt-status')?.options[document.getElementById('mrpt-status')?.selectedIndex]?.text || 'All';
    const reportTitle = `Maternal Care Registry (${statusLabel}) — ${now.toLocaleString('en-US', { month: 'short', year: 'numeric' })}`;

    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);
    const tableHtml = `
      <h2 style="text-align:center;font-size:1.05rem;font-weight:700;margin-bottom:2px;">${esc(settings.healthCenterName || 'Barangay Health Center')}</h2>
      <h3 style="text-align:center;font-size:0.92rem;font-weight:600;color:#0d7377;margin-bottom:4px;">${esc(reportTitle)}</h3>
      <p style="text-align:center;font-size:0.78rem;margin-bottom:12px;color:#64748b;">Barangay: <strong>${esc(settings.barangayName || '')}</strong>${settings.municipality ? ', ' + esc(settings.municipality) : ''} · Period: ${esc(periodLabel)} · Total Records: <strong>${records.length}</strong> · Generated: ${now.toLocaleString('en-PH')}</p>
      <div style="overflow-x:auto;">
        <table class="report-table" style="width:100%;font-size:0.75rem;border-collapse:collapse;">
          <thead>
            <tr style="background:#0f172a;color:#fff;">${headers.map(h => `<th style="padding:6px 8px;text-align:left;white-space:nowrap;">${esc(h)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${rows.map((r, rIdx) => `<tr style="background:${rIdx % 2 === 0 ? '#fff' : '#f8fafc'};border-bottom:1px solid #e2e8f0;">${r.map(c => `<td style="padding:5px 8px;white-space:nowrap;">${esc(String(c))}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </div>
      <p style="font-size:0.7rem;margin-top:10px;color:#94a3b8;">Generated on: ${now.toLocaleString('en-PH')} · System: ${esc(settings.barangayName || 'BHIS')} Health Information System</p>
    `;

    try {
      await API.post('/reports', {
        type: 'generated',
        title: reportTitle,
        program: 'Prenatal',
        month: now.getMonth() + 1,
        year: now.getFullYear(),
        dataSnapshot: { tableHtml }
      });
      UI.toast('Official Maternal Care report archived to system reports!', 'success');
    } catch (err) {
      UI.toast('Error saving to reports archive: ' + err.message, 'error');
    }
  },

  _buildMaternalReportRows(records, settings = null) {
    const s = settings || State.cache.settings || Store.get(STORAGE.SETTINGS) || {};
    const bgyName = s.barangayName || '';

    const headers = [
      '#',
      'Family Serial No.',
      'Patient Name',
      'Age',
      'Age Category',
      'Address / Purok',
      'Barangay',
      'Socio-Economic Status',
      'Gravida (G)',
      'Para (P)',
      'LMP (mm/dd/yy)',
      'EDC (mm/dd/yy)',
      'Current AOG (wks)',
      'Status',
      'High-Risk',
      'Nutritional Assessment (BMI)',
      'Iron Folic Acid (Doses/Tabs)',
      'Calcium Carbonate (Tabs)',
      'Iodine Capsule Date',
      'Deworming Tablet Date',
      'Tetanus Toxoid (Td/TT)',
      'FIM Status',
      'Syphilis Screening',
      'Hepatitis B Screening',
      'HIV Screening Date',
      'Gestational Diabetes',
      'CBC / Hgb / Hct',
      'Clinic Visits Count',
      'Last Visit Date',
      'Delivery Date',
      'Delivery Outcome',
      'Delivery Type',
      'Birth Weight',
      'Postpartum Checkups',
      'Date Registered'
    ];

    const rows = records.map((p, idx) => {
      const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? ' ' + p.middleInitial + '.' : ''} ${p.lastName || ''}`.trim() || 'Unnamed';
      const visits = (p.visits || []).filter(v => v && v.date);
      const lastV = visits.length ? [...visits].sort((a, b) => new Date(b.date) - new Date(a.date))[0] : null;
      const del = p.delivery || {};
      const hasLmp = !!p.lmp;

      const ifaSummary = (p.ironFolicAcid || []).length
        ? p.ironFolicAcid.map(x => `${x.visitLabel || 'Visit'}: ${x.tabletsGiven || 0} tabs${x.date ? ' (' + fmtMDY(x.date) + ')' : ''}`).join('; ')
        : '—';

      const calciumSummary = (p.calciumCarbonate || []).length
        ? p.calciumCarbonate.map(x => `${x.visitLabel || 'Visit'}: ${x.tabletsGiven || 0} tabs${x.date ? ' (' + fmtMDY(x.date) + ')' : ''}`).join('; ')
        : '—';

      const ttSummary = (p.immunizations || []).length
        ? p.immunizations.map(x => `${x.doseLabel || 'Dose'}${x.dateGiven ? ' (' + fmtMDY(x.dateGiven) + ')' : ''}`).join('; ')
        : '—';

      const syph = p.syphilisResult ? `${p.syphilisResult}${p.syphilisScreeningDate ? ' (' + fmtMDY(p.syphilisScreeningDate) + ')' : ''}` : (p.syphilisScreeningDate ? fmtMDY(p.syphilisScreeningDate) : '—');
      const hepB = p.hepatitisBResult ? `${p.hepatitisBResult}${p.hepatitisBScreeningDate ? ' (' + fmtMDY(p.hepatitisBScreeningDate) + ')' : ''}` : (p.hepatitisBScreeningDate ? fmtMDY(p.hepatitisBScreeningDate) : '—');
      const hiv = p.hivScreeningDate ? fmtMDY(p.hivScreeningDate) : '—';
      const gd = p.gestationalDiabetesResult ? `${p.gestationalDiabetesResult}${p.gestationalDiabetesDate ? ' (' + fmtMDY(p.gestationalDiabetesDate) + ')' : ''}` : (p.gestationalDiabetesDate ? fmtMDY(p.gestationalDiabetesDate) : '—');
      const cbc = p.cbcHgbHctResult ? `${p.cbcHgbHctResult}${p.cbcHgbHctDate ? ' (' + fmtMDY(p.cbcHgbHctDate) + ')' : ''}` : (p.cbcHgbHctDate ? fmtMDY(p.cbcHgbHctDate) : '—');

      const ppSummary = (p.postpartumCheckups || []).length
        ? p.postpartumCheckups.map(x => `${x.label || 'Checkup'}${x.date ? ' (' + fmtMDY(x.date) + ')' : ''}`).join('; ')
        : '—';

      return [
        idx + 1,
        p.familySerialNo || '—',
        displayName,
        p.age || '—',
        p.ageCategory || '—',
        p.address || '—',
        bgyName,
        p.socioEconomicStatus || '—',
        hasLmp ? (p.gravida || 1) : '—',
        hasLmp ? (p.para || 0) : '—',
        hasLmp ? fmtMDY(p.lmp) : 'Pending',
        hasLmp ? fmtMDY(p.edc || p.edd) : '—',
        hasLmp && p.status !== 'Delivered' ? calcAOG(p.lmp) : (p.status === 'Delivered' ? 'Delivered' : '—'),
        !hasLmp && p.status !== 'Delivered' ? 'Pending Info' : p.status,
        p.highRisk ? 'Yes (High-Risk)' : 'No',
        p.nutritionalAssessmentBMI || '—',
        ifaSummary,
        calciumSummary,
        p.iodineCapsuleDate ? fmtMDY(p.iodineCapsuleDate) : '—',
        p.dewormingTabletDate ? fmtMDY(p.dewormingTabletDate) : '—',
        ttSummary,
        p.fimStatus === 'Check' ? 'Yes (FIM)' : (p.fimStatus === 'Cross' ? 'No' : '—'),
        syph,
        hepB,
        hiv,
        gd,
        cbc,
        visits.length,
        lastV ? fmtMDY(lastV.date) : 'None',
        del.deliveryDate || del.date || del.dateTerminated || '—',
        del.outcome || (p.status === 'Delivered' ? 'Delivered' : '—'),
        del.deliveryType || '—',
        del.birthWeight || '—',
        ppSummary,
        fmtMDY(p.dateOfRegistration || p.createdAt)
      ];
    });

    return { headers, rows };
  },

  async exportMaternalExcel(records, title = 'Maternal-Care-Registry-Report') {
    if (!window.XLSX) { UI.toast('Excel library not loaded.', 'error'); return; }
    const settings = await Pages.getSettings();
    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);

    const wb = XLSX.utils.book_new();
    const wsData = [
      [`${settings.healthCenterName || 'Barangay Health Center'} — Maternal Care Registry`],
      [`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`],
      [`Address: ${settings.address || ''}${settings.contact ? ' · Contact: ' + settings.contact : ''}`],
      [`Generated: ${new Date().toLocaleString('en-PH')} · Total Records: ${records.length}`],
      [],
      headers,
      ...rows
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, 'Maternal Care');

    const cleanTitle = (title || 'bhis-maternal-report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const fileName = `${cleanTitle}-${todayStr()}.xlsx`;
    XLSX.writeFile(wb, fileName);
    UI.toast(`Excel report exported successfully (${records.length} records)!`, 'success');
  },

  async exportMaternalCSV(records, title = 'Maternal-Care-Registry-Report') {
    if (!window.XLSX) { UI.toast('Export library not loaded.', 'error'); return; }
    const settings = await Pages.getSettings();
    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);

    const wb = XLSX.utils.book_new();
    const wsData = [
      [`${settings.healthCenterName || 'Barangay Health Center'} — Maternal Care Registry`],
      [`Barangay: ${settings.barangayName || ''}${settings.municipality ? ', ' + settings.municipality : ''}`],
      [`Address: ${settings.address || ''}${settings.contact ? ' · Contact: ' + settings.contact : ''}`],
      [`Generated: ${new Date().toLocaleString('en-PH')} · Total Records: ${records.length}`],
      [],
      headers,
      ...rows
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, 'Maternal Care');

    const cleanTitle = (title || 'bhis-maternal-report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const fileName = `${cleanTitle}-${todayStr()}.csv`;
    XLSX.writeFile(wb, fileName, { bookType: 'csv' });
    UI.toast(`CSV report exported successfully (${records.length} records)!`, 'success');
  },

  async exportMaternalPDF(records, title = 'Maternal-Care-Registry-Report', opts = {}) {
    if (!window.jspdf) { UI.toast('PDF library not loaded.', 'error'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', format: 'a4' });
    
    const settings = await Pages.getSettings();
    const healthCenter = settings.healthCenterName || 'Barangay Health Center';
    const barangay = settings.barangayName || '';
    const municipality = settings.municipality || '';
    const session = Auth.getSession() || {};

    // Header Branding
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    doc.text('Republic of the Philippines · Department of Health', 14, 12);
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(healthCenter.toUpperCase(), 14, 18);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`${barangay}${municipality ? ', ' + municipality : ''}`, 14, 23);
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(13, 115, 119);
    doc.text('MATERNAL CARE & PRENATAL HEALTH REGISTRY REPORT', 14, 30);
    
    // Metadata row
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    const dateStr = new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    doc.text(`Generated on: ${dateStr} | Filter: ${opts.filterLabel || 'All Records'} | Generated by: ${session.name || session.username || 'Staff'} (${session.role || 'User'})`, 14, 35);

    // Summary Statistics
    const total = records.length;
    const active = records.filter(r => r.status === 'Active' && r.lmp).length;
    const highRisk = records.filter(r => r.highRisk || r.status === 'High-Risk').length;
    const delivered = records.filter(r => r.status === 'Delivered').length;
    const pending = records.filter(r => !r.lmp && r.status !== 'Delivered').length;
    const fim = records.filter(r => r.fimStatus === 'Check').length;

    // Mini stats bar
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 38, 269, 10, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text(`Total: ${total}   |   Active: ${active}   |   High-Risk: ${highRisk}   |   Delivered: ${delivered}   |   Pending Info: ${pending}   |   Fully Immunized (FIM): ${fim}`, 18, 44.5);

    // Complete 35-column Maternal Care Registry Table Data
    const { headers, rows } = Pages._buildMaternalReportRows(records, settings);

    doc.autoTable({
      startY: 51,
      head: [headers],
      body: rows,
      theme: 'grid',
      styles: {
        fontSize: 6,
        cellPadding: 1.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'left',
        fontSize: 6.2,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      horizontalPageBreak: true,
      horizontalPageBreakRepeat: 2,
      margin: { left: 10, right: 10, bottom: 25 },
      didDrawPage: (data) => {
        const pageCount = doc.internal.getNumberOfPages();
        const curPage = data.pageNumber;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(140);
        doc.text(
          `${barangay} Health Information System (BHIS) · Confidential Maternal Health Registry`,
          10,
          doc.internal.pageSize.getHeight() - 8
        );
        doc.text(
          `Page ${curPage} of ${pageCount}`,
          doc.internal.pageSize.getWidth() - 32,
          doc.internal.pageSize.getHeight() - 8
        );
      }
    });

    // Signature section on last page
    const finalY = doc.lastAutoTable.finalY || 150;
    const pageHeight = doc.internal.pageSize.getHeight();
    if (finalY + 35 > pageHeight) {
      doc.addPage();
    }
    const sigY = (finalY + 35 > pageHeight) ? 30 : Math.max(finalY + 15, pageHeight - 32);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(70);
    
    doc.text('Prepared by:', 20, sigY);
    doc.line(20, sigY + 12, 90, sigY + 12);
    doc.setFont('helvetica', 'bold');
    doc.text(`${session.name || session.username || 'Barangay Health Worker'}`, 20, sigY + 16);
    doc.setFont('helvetica', 'normal');
    doc.text(`${session.role || 'Staff'} / Record Keeper`, 20, sigY + 20);

    doc.text('Verified & Approved by:', 190, sigY);
    doc.line(190, sigY + 12, 270, sigY + 12);
    doc.setFont('helvetica', 'bold');
    doc.text('Rural Health Midwife / Nurse', 190, sigY + 16);
    doc.setFont('helvetica', 'normal');
    doc.text(healthCenter, 190, sigY + 20);

    const cleanTitle = (title || 'bhis-maternal-report').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    doc.save(`${cleanTitle}-${todayStr()}.pdf`);
    UI.toast(`PDF report exported successfully (${records.length} records)!`, 'success');
  },

  async exportPatientMaternalPDF(patientId) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) { UI.toast('Patient not found.', 'error'); return; }
    if (!window.jspdf) { UI.toast('PDF library not loaded.', 'error'); return; }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', format: 'a4' });
    const settings = await Pages.getSettings();
    const healthCenter = settings.healthCenterName || 'Barangay Health Center';
    const barangay = settings.barangayName || '';
    const municipality = settings.municipality || '';
    const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? ' ' + p.middleInitial + '.' : ''} ${p.lastName || ''}`.trim() || 'Patient Record';

    // Header
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    doc.text('Republic of the Philippines · Department of Health', 14, 12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(healthCenter.toUpperCase(), 14, 18);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`${barangay}${municipality ? ', ' + municipality : ''}`, 14, 23);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(13, 115, 119);
    doc.text('INDIVIDUAL MATERNAL HEALTH & CLINICAL SUMMARY RECORD', 14, 29);
    doc.line(14, 32, 196, 32);

    // Patient overview card
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, 35, 182, 38, 2, 2, 'F');
    doc.rect(14, 35, 182, 38, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(displayName.toUpperCase(), 18, 42);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Family Serial No.: ${p.familySerialNo || '—'}`, 18, 48);
    doc.text(`Age: ${p.age || '—'} (${p.ageCategory || '—'})`, 18, 53);
    doc.text(`Address / Purok: ${p.address || '—'}`, 18, 58);
    doc.text(`Barangay: ${barangay}`, 18, 63);
    doc.text(`Registration Date: ${fmtMDY(p.dateOfRegistration || p.createdAt)}`, 18, 68);

    doc.text(`Status: ${p.status || 'Active'}`, 110, 48);
    doc.text(`High-Risk Case: ${p.highRisk ? 'YES - ' + (p.highRiskNote || 'Marked') : 'No'}`, 110, 53);
    doc.text(`LMP: ${fmtMDY(p.lmp)}`, 110, 58);
    doc.text(`EDC / EDD: ${fmtMDY(p.edc || p.edd)}`, 110, 63);
    doc.text(`AOG: ${p.status !== 'Delivered' ? (p.lmp ? calcAOG(p.lmp) + ' wks' : '—') : 'Delivered'} | Gravida: ${p.gravida || 1} | Para: ${p.para || 0}`, 110, 68);

    let curY = 78;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('CLINICAL CARE, SUPPLEMENTATION & SCREENING', 14, curY);
    curY += 4;

    const suppData = [
      ['Nutritional BMI (1st Trim)', p.nutritionalAssessmentBMI || '—', 'Iodine Capsules (1st Visit)', p.iodineCapsuleDate ? fmtMDY(p.iodineCapsuleDate) : '—'],
      ['Deworming Tablet Date', p.dewormingTabletDate ? fmtMDY(p.dewormingTabletDate) : '—', 'Fully Immunized Mother (FIM)', p.fimStatus === 'Check' ? 'Yes (✓)' : (p.fimStatus === 'Cross' ? 'No' : '—')],
      ['Syphilis Screening', `${p.syphilisScreeningDate ? fmtMDY(p.syphilisScreeningDate) : '—'} (${p.syphilisResult || '—'})`, 'Hepatitis B Screening', `${p.hepatitisBScreeningDate ? fmtMDY(p.hepatitisBScreeningDate) : '—'} (${p.hepatitisBResult || '—'})`],
      ['Gestational Diabetes Screen', `${p.gestationalDiabetesDate ? fmtMDY(p.gestationalDiabetesDate) : '—'} (${p.gestationalDiabetesResult || '—'})`, 'CBC Hgb & Hct Result', `${p.cbcHgbHctDate ? fmtMDY(p.cbcHgbHctDate) : '—'} (${p.cbcHgbHctResult || '—'})`]
    ];

    doc.autoTable({
      startY: curY,
      body: suppData,
      theme: 'plain',
      styles: { fontSize: 8, cellPadding: 2, textColor: [30, 41, 59] },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 46 },
        1: { cellWidth: 46 },
        2: { fontStyle: 'bold', cellWidth: 46 },
        3: { cellWidth: 44 }
      },
      margin: { left: 14, right: 14 }
    });

    curY = doc.lastAutoTable.finalY + 6;

    const del = p.delivery || {};
    if (p.status === 'Delivered' || del.outcome || del.deliveryDate) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('DELIVERY & POSTPARTUM OUTCOME', 14, curY);
      curY += 4;
      doc.autoTable({
        startY: curY,
        body: [
          ['Date of Delivery', del.deliveryDate || del.date || '—', 'Delivery Outcome', del.outcome || '—'],
          ['Type of Delivery', del.deliveryType || del.type || '—', 'Baby Sex & Birth Weight', `${del.sex || '—'} / ${del.birthWeight || '—'}`]
        ],
        theme: 'plain',
        styles: { fontSize: 8, cellPadding: 2 },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 46 },
          1: { cellWidth: 46 },
          2: { fontStyle: 'bold', cellWidth: 46 },
          3: { cellWidth: 44 }
        },
        margin: { left: 14, right: 14 }
      });
      curY = doc.lastAutoTable.finalY + 6;
    }

    const visits = (p.visits || []).filter(v => v && v.date);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`PRENATAL CHECK-UP VISITS LOG (${visits.length})`, 14, curY);
    curY += 3;

    if (visits.length) {
      const vHeaders = ['#', 'Date', 'Trim', 'AOG (wks)', 'BP', 'Wt (kg)', 'Fundal Ht', 'FHR (bpm)', 'Clinical Remarks'];
      const vRows = visits.map((v, i) => [
        i + 1,
        fmtMDY(v.date),
        v.trimester || '—',
        v.aog || '—',
        v.bp || '—',
        v.weight ? `${v.weight} kg` : '—',
        v.fundalHeight ? `${v.fundalHeight} cm` : '—',
        v.fhr ? `${v.fhr} bpm` : '—',
        v.remarks || '—'
      ]);

      doc.autoTable({
        startY: curY,
        head: [vHeaders],
        body: vRows,
        theme: 'striped',
        styles: { fontSize: 7.5, cellPadding: 2.5 },
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
        margin: { left: 14, right: 14 }
      });
      curY = doc.lastAutoTable.finalY + 8;
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text('No prenatal check-up visits logged yet.', 14, curY + 4);
      curY += 12;
    }

    const pageHeight = doc.internal.pageSize.getHeight();
    const sigY = Math.max(curY + 12, pageHeight - 35);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(80);
    doc.line(14, sigY, 74, sigY);
    doc.text('Attending Midwife / Health Worker', 14, sigY + 4);

    doc.line(130, sigY, 190, sigY);
    doc.text('Patient / Mother Signature', 130, sigY + 4);

    doc.save(`bhis-patient-${p.lastName || 'patient'}-${p.firstName || ''}.pdf`);
    UI.toast('Patient Clinical Record exported to PDF!', 'success');
  },

  // ──────────────────────────────────────────────────────────────
  // BHW: VIEW PRENATAL RECORDS (read-only)
  // ──────────────────────────────────────────────────────────────
  bhwPrenatal(el, session) { this._bhwPrenatalList(el, session, 1); },

  async _bhwPrenatalList(el, session, page) {
    const params = new URLSearchParams({ page, limit: 20 });
    if (State.prenatal.search) params.set('search', State.prenatal.search);

    const tbody = el.querySelector('#bhw-prenatal-tbody');
    const footer = el.querySelector('#bhw-prenatal-footer');
    const isRefresh = !!(tbody && footer);

    if (!isRefresh) {
      el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:40px;"><i data-lucide="loader"></i> Loading Prenatal Records…</div></div>';
      if (window.lucide) lucide.createIcons();
    }

    State.prenatal._bhwSeq = (State.prenatal._bhwSeq || 0) + 1;
    const currentSeq = State.prenatal._bhwSeq;

    let items = [], total = 0, pg = page, totalPages = 1;
    try {
      const data = await API.get('/prenatal?' + params);
      if (currentSeq !== State.prenatal._bhwSeq) return;
      items = (data.records || []).map(r => ({ ...r, id: String(r._id) })).filter(p => p.status !== 'Delivered');
      total = data.total || 0;
      pg = data.page || page;
      totalPages = data.pages || 1;
      State.cache.prenatal = items;
    } catch (err) {
      if (currentSeq !== State.prenatal._bhwSeq) return;
      el.innerHTML = `<div class="page-content"><div class="alert alert-danger">Error: ${esc(err.message)}</div></div>`;
      return;
    }

    const rowsHtml = items.length ? items.map(p => {
      const overdue = isPrenatalOverdue(p);
      const statusBadge = overdue
        ? `<span class="badge badge-overdue">Overdue Visit</span>`
        : `<span class="badge badge-${p.status === 'Active' ? 'active' : 'high-risk'}">${p.status}</span>`;
      const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? ' ' + p.middleInitial + '.' : ''} ${p.lastName || ''}`.trim() || 'Unnamed';
      return `<tr class="${overdue ? 'row-overdue' : p.highRisk ? 'row-highrisk' : ''}">
                    <td>
                      <div style="font-weight:600;">${esc(displayName)}</div>
                      <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:2px;">
                        ${p.socioEconomicStatus ? `<span class="badge badge-info" style="font-size:0.65rem;">${esc(p.socioEconomicStatus)}</span>` : ''}
                        ${p.highRisk ? `<span class="badge badge-high-risk" style="font-size:0.65rem;">⚠ High-Risk</span>` : ''}
                      </div>
                    </td>
                    <td><span style="font-family:monospace;font-size:0.85rem;">${esc(p.familySerialNo || '—')}</span></td>
                    <td>${p.ageCategory ? esc(p.ageCategory) : (p.age ? p.age + ' y/o' : '—')}</td>
                    <td>${fmtMDY(p.lmp)}</td>
                    <td>${fmtMDY(p.edc || p.edd)}</td>
                    <td>G${p.gravida || 1}P${p.para || 0}</td>
                    <td>${statusBadge}</td>
                    <td><button class="btn btn-outline btn-sm" onclick="Pages.bhwViewPrenatalDetail('${p.id}')">View</button></td>
                  </tr>`;
    }).join('') : `<tr><td colspan="8"><div class="empty-state"><div class="empty-state-icon">🤰</div><p>No active prenatal patients found.</p></div></td></tr>`;

    const footerHtml = `
      <span class="table-info">Showing ${items.length} of ${total} patients</span>
      ${UI.paginationHtml(pg, totalPages, '_BPPg')}
    `;

    const curTbody = el.querySelector('#bhw-prenatal-tbody');
    const curFooter = el.querySelector('#bhw-prenatal-footer');
    if (isRefresh && curTbody && curFooter) {
      curTbody.innerHTML = rowsHtml;
      curFooter.innerHTML = footerHtml;
      window._BPPg = p => Pages._bhwPrenatalList(el, session, p);
      if (window.lucide) lucide.createIcons();
      return;
    }

    const activeEl = document.activeElement;
    const wasSearchFocused = activeEl && activeEl.classList.contains('search-input');
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    el.innerHTML = `
      <div class="page-header">
        <h1>Prenatal Records</h1>
        <p>View active prenatal patients in the barangay. <em>Read-only access.</em></p>
      </div>
      <div class="page-content">
        <div class="alert alert-info">ℹ️ You have <strong>read-only</strong> access to prenatal records. To register or update patients, please contact the Midwife.</div>
        <div class="table-wrapper">
          <div class="table-toolbar">
            <div class="search-input-wrapper">
              <span class="search-icon"><i data-lucide="search"></i></span>
              <input type="text" class="search-input" placeholder="Search by patient name or address…" value="${esc(State.prenatal.search || '')}"
                oninput="State.prenatal.search=this.value; clearTimeout(window._bhwPrenatalTmr); window._bhwPrenatalTmr=setTimeout(()=>Pages._bhwPrenatalList(document.getElementById('main-content'),null,1), 300);"
                onkeydown="if(event.key==='Enter'){clearTimeout(window._bhwPrenatalTmr);Pages._bhwPrenatalList(document.getElementById('main-content'),null,1);}">
            </div>
          </div>
          <div style="overflow-x:auto;">
            <table>
              <thead>
                <tr>
                  <th>Patient Name</th>
                  <th>Family Serial No.</th>
                  <th>Age / Category</th>
                  <th>LMP (mm/dd/yy)</th>
                  <th>EDC (mm/dd/yy)</th>
                  <th>G/P</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody id="bhw-prenatal-tbody">
                ${rowsHtml}
              </tbody>
            </table>
          </div>
          <div class="table-footer" id="bhw-prenatal-footer">
            ${footerHtml}
          </div>
        </div>
      </div>`;
    window._BPPg = p => Pages._bhwPrenatalList(el, session, p);
    if (window.lucide) lucide.createIcons();

    if (wasSearchFocused) {
      const newSearch = el.querySelector('.search-input');
      if (newSearch) {
        newSearch.focus();
        try { newSearch.setSelectionRange(selStart, selEnd); } catch (e) { }
      }
    }
  },

  bhwViewPrenatalDetail(patientId) {
    const p = State.cache.prenatal.find(x => x.id === patientId);
    if (!p) return;
    const visits = p.visits && p.visits.length ? [...p.visits].sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
    const displayName = p.name || `${p.firstName || ''}${p.middleInitial && p.middleInitial !== 'N/A' ? ' ' + p.middleInitial + '.' : ''} ${p.lastName || ''}`.trim() || 'Patient Record';

    const getIron = (lbl) => (p.ironFolicAcid || []).find(x => x.visitLabel === lbl) || {};
    const getCalc = (lbl) => (p.calciumCarbonate || []).find(x => x.visitLabel === lbl) || {};
    const getImm = (lbl) => (p.immunizations || []).find(x => x.doseLabel === lbl) || {};
    const getPpIron = (lbl) => (p.postpartumIronFolicAcid || []).find(x => x.monthLabel === lbl) || {};
    const getPpChk = (lbl) => (p.postpartumCheckups || []).find(x => x.label === lbl) || {};

    UI.showModal(`
      <div class="modal-header">
        <div>
          <h3>${esc(displayName)}</h3>
          <div style="display:flex;gap:6px;align-items:center;margin-top:4px;flex-wrap:wrap;">
            <span class="badge badge-info">${esc(p.familySerialNo ? 'FSN: ' + p.familySerialNo : 'No FSN')}</span>
            <span class="badge badge-${p.status === 'Active' ? 'active' : 'high-risk'}">${p.status}</span>
            ${p.socioEconomicStatus ? `<span class="badge badge-outline">${esc(p.socioEconomicStatus)}</span>` : ''}
            ${p.ageCategory ? `<span class="badge badge-outline">${esc(p.ageCategory)}</span>` : ''}
            ${p.fimStatus === 'Check' ? `<span class="badge badge-active">✓ FIM</span>` : ''}
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()"><i data-lucide="x"></i></button>
      </div>

      ${p.highRisk ? `<div class="alert alert-danger" style="margin-bottom:14px;">⚠️ <strong>High-Risk:</strong> ${esc(p.highRiskNote || 'High-risk case')}</div>` : ''}
      ${isPrenatalOverdue(p) ? `<div class="alert alert-warning" style="margin-bottom:14px;">⏰ This patient is <strong>overdue</strong> for a prenatal check-up. Please advise her to visit the health center.</div>` : ''}

      <div style="max-height:65vh;overflow-y:auto;padding-right:4px;">
        <!-- 1. Client Information -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">1</span> Client Information &amp; Registration</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;font-size:0.83rem;">
            <div><span class="text-muted">Registration Date:</span> <strong>${fmtMDY(p.dateOfRegistration || p.createdAt)}</strong></div>
            <div><span class="text-muted">Family Serial No.:</span> <strong>${esc(p.familySerialNo || '—')}</strong></div>
            <div><span class="text-muted">First Name:</span> <strong>${esc(p.firstName || '—')}</strong></div>
            <div><span class="text-muted">Middle Initial:</span> <strong>${esc(p.middleInitial || 'N/A')}</strong></div>
            <div><span class="text-muted">Last Name:</span> <strong>${esc(p.lastName || '—')}</strong></div>
            <div><span class="text-muted">Address / Purok:</span> <strong>${esc(p.address || '—')}</strong></div>
            <div><span class="text-muted">Socio-Economic:</span> <strong>${esc(p.socioEconomicStatus || '—')}</strong></div>
            <div><span class="text-muted">Age Category:</span> <strong>${esc(p.ageCategory || (p.age ? p.age + ' y/o' : '—'))}</strong></div>
          </div>
        </div>

        <!-- 2. Obstetric History -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">2</span> Obstetric History</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;font-size:0.83rem;">
            <div><span class="text-muted">LMP:</span> <strong>${fmtMDY(p.lmp)}</strong></div>
            <div><span class="text-muted">EDC / EDD:</span> <strong>${fmtMDY(p.edc || p.edd)}</strong></div>
            <div><span class="text-muted">Current AOG:</span> <strong>${calcAOG(p.lmp)} weeks</strong></div>
            <div><span class="text-muted">Gravida / Para (G-P):</span> <strong>G${p.gravida || 1} P${p.para || 0}</strong></div>
          </div>
        </div>

        <!-- 3. Prenatal Care & Supplementation -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">3</span> Prenatal Care &amp; Supplementation</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:10px;font-size:0.83rem;margin-bottom:12px;">
            <div><span class="text-muted">Nutritional Assessment (BMI 1st Trim):</span> <strong>${esc(p.nutritionalAssessmentBMI || '—')}</strong></div>
            <div><span class="text-muted">Iodine Capsules (1st Visit):</span> <strong>${p.iodineCapsuleDate ? fmtMDY(p.iodineCapsuleDate) + ' (2 caps)' : '—'}</strong></div>
            <div><span class="text-muted">Deworming Tablet:</span> <strong>${p.dewormingTabletDate ? fmtMDY(p.dewormingTabletDate) : '—'}</strong></div>
          </div>

          <div style="font-weight:600;font-size:0.82rem;margin-bottom:6px;">Check-up Visits (${visits.length})</div>
          ${visits.length ? `
            <div style="overflow-x:auto;">
              <table style="font-size:0.8rem;width:100%;">
                <thead><tr><th>Date</th><th>Trimester</th><th>AOG</th><th>BP</th><th>Weight</th><th>FH</th><th>FHR</th><th>Remarks</th></tr></thead>
                <tbody>${visits.map(v => `<tr>
                  <td>${fmtMDY(v.date)}</td>
                  <td>${v.trimester ? v.trimester + ' Trim' : '—'}</td>
                  <td>${v.aog ? v.aog + ' wks' : '—'}</td>
                  <td>${v.bp || '—'}</td>
                  <td>${v.weight ? v.weight + ' kg' : '—'}</td>
                  <td>${v.fundalHeight ? v.fundalHeight + ' cm' : '—'}</td>
                  <td>${v.fhr ? v.fhr + ' bpm' : '—'}</td>
                  <td class="text-muted">${esc(v.remarks || '—')}</td>
                </tr>`).join('')}</tbody>
              </table>
            </div>` : '<p class="text-muted" style="font-size:0.8rem;">No visits logged yet.</p>'}
        </div>

        <!-- 4. Immunization & Surveillance -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">4</span> Immunization &amp; Infectious Disease Surveillance</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:8px;font-size:0.8rem;margin-bottom:12px;">
            <div>Td1/TT1: <strong>${getImm('Td1/TT1').dateGiven ? fmtMDY(getImm('Td1/TT1').dateGiven) : '—'}</strong></div>
            <div>Td2/TT2: <strong>${getImm('Td2/TT2').dateGiven ? fmtMDY(getImm('Td2/TT2').dateGiven) : '—'}</strong></div>
            <div>Td3/TT3: <strong>${getImm('Td3/TT3').dateGiven ? fmtMDY(getImm('Td3/TT3').dateGiven) : '—'}</strong></div>
            <div>Td4/TT4: <strong>${getImm('Td4/TT4').dateGiven ? fmtMDY(getImm('Td4/TT4').dateGiven) : '—'}</strong></div>
            <div>Td5/TT5: <strong>${getImm('Td5/TT5').dateGiven ? fmtMDY(getImm('Td5/TT5').dateGiven) : '—'}</strong></div>
            <div>FIM Status: <strong>${p.fimStatus === 'Check' ? '✓ Check (FIM)' : p.fimStatus === 'Cross' ? '✗ Cross' : '—'}</strong></div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;">
            <div>Syphilis Screening: <strong>${p.syphilisScreeningDate ? fmtMDY(p.syphilisScreeningDate) + ' — ' + (p.syphilisResult || 'Pending') : '—'}</strong></div>
            <div>Hepatitis B (HBsAg): <strong>${p.hepatitisBScreeningDate ? fmtMDY(p.hepatitisBScreeningDate) + ' — ' + (p.hepatitisBResult || 'Pending') : '—'}</strong></div>
            <div>HIV Screening: <strong>${p.hivScreeningDate ? fmtMDY(p.hivScreeningDate) : '—'}</strong></div>
          </div>
        </div>

        <!-- 5. Laboratory Screening -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">5</span> Laboratory Screening</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;">
            <div>Gestational Diabetes: <strong>${p.gestationalDiabetesDate ? fmtMDY(p.gestationalDiabetesDate) + ' — ' + (p.gestationalDiabetesResult || 'Pending') : '—'}</strong></div>
            <div>CBC / Hgb &amp; Hct: <strong>${p.cbcHgbHctDate ? fmtMDY(p.cbcHgbHctDate) + ' — ' + (p.cbcHgbHctResult || '—') : '—'}</strong></div>
            <div>Given Iron: <strong>${esc(p.givenIron || '—')}</strong></div>
          </div>
        </div>

        <!-- 6. Delivery & Pregnancy Outcome -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">6</span> Delivery &amp; Pregnancy Outcome</div>
          ${p.delivery ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:8px;font-size:0.83rem;">
              <div>Date Terminated: <strong>${fmtMDY(p.delivery.dateTerminated || p.delivery.date)}</strong></div>
              <div>Outcome: <strong>${esc(p.delivery.outcome || '—')}</strong></div>
              <div>Sex: <strong>${esc(p.delivery.sex || '—')}</strong></div>
              <div>Type of Delivery: <strong>${esc(p.delivery.deliveryType || p.delivery.type || '—')}</strong></div>
              <div>Birth Weight: <strong>${esc(p.delivery.birthWeight || '—')}</strong></div>
              <div>Delivery Date &amp; Time: <strong>${fmtMDY(p.delivery.deliveryDate || p.delivery.date)} ${p.delivery.deliveryTime || ''}</strong></div>
            </div>
          ` : '<p class="text-muted" style="font-size:0.8rem;">No delivery or termination recorded yet.</p>'}
        </div>

        <!-- 7. Postpartum Care -->
        <div class="form-section-card">
          <div class="form-section-header"><span class="badge badge-admin">7</span> Postpartum Care</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:8px;font-size:0.8rem;margin-bottom:10px;">
            <div>Check-up (Within 24 hours): <strong>${getPpChk('Within 24 hours').date ? fmtMDY(getPpChk('Within 24 hours').date) : '—'}</strong></div>
            <div>Check-up (Within 7 days): <strong>${getPpChk('Within 7 days').date ? fmtMDY(getPpChk('Within 7 days').date) : '—'}</strong></div>
            <div>Vitamin A: <strong>${p.vitaminADate ? fmtMDY(p.vitaminADate) : '—'}</strong></div>
          </div>
          ${p.remarks ? `<div style="font-size:0.8rem;"><strong>Remarks:</strong> ${esc(p.remarks)}</div>` : ''}
        </div>
      </div>
      <p class="text-muted mt-16" style="font-size:0.78rem;text-align:center;">Read-only view · To update records, contact the Midwife</p>
    `, { size: 'xl' });
  }
});
