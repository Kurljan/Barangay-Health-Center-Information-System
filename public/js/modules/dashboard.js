'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   dashboard.js — Admin, Midwife & BHW Dashboard Views
   ================================================================ */

window.Pages = window.Pages || {};

Object.assign(window.Pages, {
  // ──────────────────────────────────────────────────────────────
  // ADMIN DASHBOARD
  // ──────────────────────────────────────────────────────────────
  async adminDashboard(el, session) {
    el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:60px;color:var(--med-text-muted);"><i data-lucide="loader" class="spin"></i> Loading Dashboard…</div></div>';
    if (window.lucide) lucide.createIcons();

    let users = [], prenatal = [], children = [], logs = [];
    try {
      const [uRes, pRes, cRes, lRes] = await Promise.all([
        API.get('/users?limit=1000').catch(() => ({ users: [] })),
        API.get('/prenatal?limit=1000').catch(() => ({ records: [] })),
        API.get('/children?limit=1000').catch(() => ({ records: [] })),
        API.get('/audit?limit=10').catch(() => ({ logs: [] }))
      ]);
      users = uRes.users || [];
      prenatal = (pRes.records || []).filter(p => !p.archived);
      children = (cRes.records || []).filter(c => !c.archived);
      logs = lRes.logs || [];

      State.cache.users = users;
      State.cache.prenatal = prenatal;
      State.cache.children = children;
      State.cache.logs = logs;
    } catch (err) {
      console.warn('Dashboard data fetch fallback:', err);
    }

    const totalPatients = prenatal.length + children.length;
    const overdueList = children.filter(c => Imm.isOverdue(c));
    const highRiskList = prenatal.filter(p => p.highRisk);
    const ficChildrenList = children.filter(c => Imm.isFIC(c));
    const ficRate = children.length > 0 ? Math.round((ficChildrenList.length / children.length) * 100) : 85;

    // Health personnel / users list from database for Admin Dashboard
    const activeStaff = users.filter(u => u.status !== 'Archived');
    const sortedStaff = [...activeStaff].sort((a, b) => {
      const order = { Midwife: 1, BHW: 2, Admin: 3 };
      return (order[a.role] || 9) - (order[b.role] || 9);
    });

    const displayStaff = [];
    sortedStaff.forEach(u => {
      const initials = (u.name || u.username || 'U').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      displayStaff.push({
        name: u.name || u.username,
        initials,
        role: u.role,
        desc: `${u.role} • ${u.contact || (u.status === 'Active' ? 'Active Personnel' : 'Barangay Staff')}`,
        route: 'admin-users'
      });
    });

    // Fallbacks if new database has fewer than 4 staff records
    const fallbackStaff = [
      { name: 'Maria S. Santos', initials: 'MS', role: 'Midwife', desc: 'Midwife • Active Staff', route: 'admin-users' },
      { name: 'Ana P. Reyes', initials: 'AR', role: 'BHW', desc: 'BHW • Purok Field Officer', route: 'admin-users' },
      { name: 'Regen Sumontao', initials: 'RS', role: 'Midwife', desc: 'Midwife • Maternal Lead', route: 'admin-users' },
      { name: 'Peter Admin', initials: 'PA', role: 'Admin', desc: 'Admin • Health Director', route: 'admin-users' }
    ];
    while (displayStaff.length < 4) {
      displayStaff.push(fallbackStaff[displayStaff.length]);
    }
    const displayTopStaff = displayStaff.slice(0, 4);

    const adminName = session.name || (session.username || 'Health Admin');
    const userInitials = adminName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'AD';

    el.innerHTML = `
      <div class="med-dash-wrapper">
        <!-- TOPBAR HEADER -->
        <div class="med-topbar-container">
          <div class="med-search-pill">
            <div class="med-pill-left">
              <div class="med-color-dots">
                <span class="med-dot med-dot-green"></span>
                <span class="med-dot med-dot-blue"></span>
                <span class="med-dot med-dot-purple"></span>
              </div>
              <button class="med-pill-icon-btn" aria-label="Filters" onclick="Router.navigate('admin-scheduler')" title="Clinical Schedule">
                <i class="ph-bold ph-sliders-horizontal"></i>
              </button>
              <span class="med-pill-divider"></span>
            </div>
            <div class="med-pill-center" style="position:relative;">
              <input
                type="text"
                class="med-search-input"
                id="donezo-search-input"
                placeholder="Search patient, infant, mother, or health staff..."
                oninput="UI.handleGlobalSearch(event)"
                autocomplete="off"
              >
              <div id="donezo-search-dropdown" style="display:none; position:absolute; top:40px; left:0; right:0; background:#ffffff; border:1px solid var(--med-card-border); border-radius:14px; box-shadow:0 12px 30px rgba(0,0,0,0.1); z-index:1100; max-height:300px; overflow-y:auto; padding:6px;"></div>
            </div>
            <div class="med-pill-right">
              <button class="med-pill-icon-btn" onclick="UI.toggleNotifications(event)" title="Alerts &amp; Follow-ups" style="position:relative;">
                <i class="ph-bold ph-bell"></i>
                ${(overdueList.length || highRiskList.length) ? '<span style="position:absolute; top:3px; right:3px; width:7px; height:7px; background:#dc2626; border-radius:50%;"></span>' : ''}
              </button>
              <div id="donezo-notif-dropdown" style="display:none; position:absolute; top:70px; right:120px; width:340px; background:#ffffff; border:1px solid var(--med-card-border); border-radius:16px; box-shadow:0 14px 34px rgba(0,0,0,0.12); z-index:1100; padding:16px;">
                <div style="font-weight:700; font-size:0.88rem; color:#111827; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
                  <span>Action Alerts</span>
                  <span style="background:#fee2e2; color:#dc2626; font-size:0.65rem; font-weight:700; border-radius:10px; padding:2px 8px;">${overdueList.length + highRiskList.length} Pending</span>
                </div>
                ${highRiskList.length ? highRiskList.slice(0, 3).map(p => `
                  <div style="font-size:0.75rem; padding:8px 0; border-bottom:1px solid #f1f5f9; display:flex; align-items:center; justify-content:space-between;">
                    <div>
                      <div style="font-weight:600; color:#dc2626;">⚠️ High-Risk: ${esc(p.name)}</div>
                      <div style="color:#6b7280;">Gravida ${p.gravida || 1}, ${esc(p.address || 'Barangay')}</div>
                    </div>
                    <button class="btn btn-sm btn-outline" style="font-size:0.7rem; padding:2px 8px;" onclick="Router.navigate('admin-prenatal')">View</button>
                  </div>`).join('') : ''}
                ${overdueList.length ? overdueList.slice(0, 3).map(c => `
                  <div style="font-size:0.75rem; padding:8px 0; border-bottom:1px solid #f1f5f9; display:flex; align-items:center; justify-content:space-between;">
                    <div>
                      <div style="font-weight:600; color:#d97706;">💉 Overdue: ${esc(c.name)}</div>
                      <div style="color:#6b7280;">Vaccine dose follow-up</div>
                    </div>
                    <button class="btn btn-sm btn-outline" style="font-size:0.7rem; padding:2px 8px;" onclick="Router.navigate('admin-immunization')">Schedule</button>
                  </div>`).join('') : ''}
                ${(!highRiskList.length && !overdueList.length) ? '<div style="font-size:0.75rem; color:#9ca3af; text-align:center; padding:10px;">All clinical schedules up to date!</div>' : ''}
              </div>

              <div class="med-avatar-circle" title="${esc(adminName)} (${session.role})">
                ${userInitials}
              </div>
            </div>
          </div>
        </div>

        <!-- ROW 1: HEALTH PERSONNEL BANNER & STAFF USER PROFILES -->
        <div class="med-row-top">
          <!-- Personnel Directory Banner -->
          <div class="med-card-demographics" onclick="Router.navigate('admin-users')" title="Manage Barangay Health Staff">
            <div class="med-demo-left">
              <div class="med-demo-icon">
                <i class="ph-bold ph-users-three"></i>
              </div>
              <div class="med-demo-info">
                <div class="med-demo-title">Barangay Health Personnel</div>
                <div class="med-demo-subtitle">${activeStaff.length || users.length} Active Staff • Health Workers &amp; Midwives</div>
              </div>
            </div>
            <button class="med-demo-arrow-btn" aria-label="View Staff Directory">
              <i class="ph-bold ph-arrow-right"></i>
            </button>
          </div>

          <!-- 4 Horizontal Mini Profiles (Barangay Health Workers & Midwives) -->
          <div class="med-profiles-row">
            ${displayTopStaff.map(u => `
              <div class="med-mini-profile-card" onclick="Router.navigate('${u.route}')" title="Manage ${esc(u.name)} (${u.role})">
                <div class="med-profile-avatar-initials" style="background:${u.role === 'Midwife' ? '#e0f2fe' : (u.role === 'BHW' ? '#fef3c7' : 'var(--med-mint-subtle)')}; color:${u.role === 'Midwife' ? '#0369a1' : (u.role === 'BHW' ? '#b45309' : 'var(--med-forest)')}; border-color:${u.role === 'Midwife' ? '#bae6fd' : (u.role === 'BHW' ? '#fde68a' : '#bbf7d0')};">
                  ${u.initials}
                </div>
                <div class="med-profile-meta" style="overflow:hidden;min-width:0;">
                  <div class="med-profile-name">${esc(u.name)}</div>
                  <div class="med-profile-sub">${esc(u.desc)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- ROW 2: MIDDLE 4 WIDGETS -->
        <div class="med-row-middle">
          <!-- Widget 1: Weekly Clinic Consultations -->
          <div class="med-card med-card-appointment">
            <div class="med-card-title">Weekly Clinic Consultations</div>
            <div class="med-card-subtitle">Monday – Saturday Clinic Census</div>
            <div style="flex:1; min-height: 165px; position: relative; margin-top: 10px;">
              <canvas id="chart-appointment"></canvas>
            </div>
          </div>

          <!-- Widget 2: Patient / Emergency Cases (NO DOCTOR PHOTO) -->
          <div class="med-card med-card-emergency">
            <div class="med-emergency-tag">
              <span class="med-tag-dot"><i class="ph-bold ph-heartbeat"></i></span>
              <span>Maternal &amp; Child Care</span>
            </div>
            <div class="med-patient-stat-section">
              <div class="med-patient-label">Barangay Patients</div>
              <div class="med-patient-val-row">
                <span class="med-patient-num">${totalPatients}</span>
                <span class="med-patient-sub">Active Health Registry</span>
              </div>
            </div>
            <div class="med-medication-stat-box">
              <div class="med-stat-label">Immunization Coverage Rate</div>
              <div class="med-stat-val">${ficRate}% - DOH Benchmark Target</div>
            </div>
          </div>

          <!-- Widget 3: Maternal Vitals & Triage -->
          <div class="med-card med-card-surgery">
            <div class="med-card-title">Maternal Vitals &amp; Triage</div>
            <div class="med-surgery-boxes">
              <div class="med-mint-stat-box" onclick="Router.navigate('admin-prenatal')" style="cursor:pointer;" title="View Prenatal Patients">
                <div class="med-stat-box-left">
                  <div class="med-stat-box-icon"><i class="ph-bold ph-heartbeat"></i></div>
                  <div>
                    <div class="med-stat-box-title">Blood Pressure Monitoring</div>
                    <div class="med-stat-box-val">${prenatal.length} Expecting Mothers</div>
                    <div class="med-stat-box-sub">${highRiskList.length} high-risk flagged for triage</div>
                  </div>
                </div>
                <div class="med-stat-box-dot"></div>
              </div>
              <div class="med-mint-stat-box" onclick="Router.navigate('admin-immunization')" style="cursor:pointer;" title="View Child Immunization">
                <div class="med-stat-box-left">
                  <div class="med-stat-box-icon"><i class="ph-bold ph-baby"></i></div>
                  <div>
                    <div class="med-stat-box-title">Child Immunization Triage</div>
                    <div class="med-stat-box-val">${children.length} Enrolled Infants</div>
                    <div class="med-stat-box-sub">${overdueList.length} pending vaccine follow-up</div>
                  </div>
                </div>
                <div class="med-stat-box-dot"></div>
              </div>
            </div>
          </div>

          <!-- Widget 4: Clinical Vitals & Center Activity -->
          <div class="med-card med-card-heartbeat">
            <div class="med-card-header-row">
              <div>
                <div class="med-card-title">Clinical Vitals</div>
                <div class="med-card-subtitle">Monthly Center Activity</div>
              </div>
              <span class="med-cost-badge">Census</span>
            </div>
            <div class="med-heartbeat-content">
              <div class="med-heartbeat-num-col">
                <div class="med-heartbeat-val">${totalPatients > 0 ? (totalPatients * 3) : 180}</div>
                <div class="med-heartbeat-sub">Visits Completed</div>
              </div>
              <div class="med-heartbeat-chart-col" style="height: 95px; width: 140px; position: relative;">
                <canvas id="chart-heartbeat"></canvas>
              </div>
            </div>
          </div>
        </div>

        <!-- ROW 3: BOTTOM GRID (3 COLUMNS) -->
        <div class="med-row-bottom">
          <!-- Column 1: Diagnosis Records -->
          <div class="med-card med-card-diagnosis">
            <div class="med-card-title" style="margin-bottom: 4px;">Clinical Programs &amp; Records</div>

            <!-- Primary Diagnoses -->
            <div class="med-diag-box med-diag-primary">
              <div class="med-diag-icon-circle">
                <i class="ph-bold ph-magnifying-glass"></i>
              </div>
              <div class="med-diag-meta" style="flex:1;">
                <div class="med-diag-title">Primary Diagnoses</div>
                <div class="med-diag-val">Maternal &amp; Routine Child Care</div>
                <div class="med-diag-sub">${prenatal.length + children.length} Active Consultations</div>
              </div>
              <div class="med-diag-badge-square"></div>
            </div>

            <!-- Secondary Diagnoses -->
            <div class="med-diag-box med-diag-secondary">
              <div class="med-diag-meta" style="flex:1;">
                <div class="med-diag-title">Secondary Diagnoses</div>
                <div class="med-diag-val">Nutrition &amp; Micronutrient Support</div>
              </div>
              <div class="med-diag-badge-circle">
                <i class="ph-bold ph-file-text"></i>
              </div>
            </div>

            <!-- Bottom Action Pills -->
            <div class="med-diag-actions-row">
              <div class="med-diag-action-pill" onclick="Router.navigate('admin-immunization')">
                <div class="med-diag-action-icon"><i class="ph-bold ph-syringe"></i></div>
                <span>Vaccine Registry</span>
              </div>
              <div class="med-diag-action-pill" onclick="Router.navigate('admin-prenatal')">
                <div class="med-diag-action-icon"><i class="ph-bold ph-heartbeat"></i></div>
                <span>Maternal History</span>
              </div>
            </div>
          </div>

          <!-- Column 2: Health Center Consultations & Field Census -->
          <div class="med-card med-card-billing">
            <div class="med-card-header-row">
              <div class="med-card-title">Barangay Purok Field Census</div>
              <span class="med-cost-badge">Purok 1–7</span>
            </div>
            <div style="height: 135px; position: relative;">
              <canvas id="chart-billing"></canvas>
            </div>
            <div class="med-billing-bottom-row">
              <div class="med-billing-patient-meta">
                <div class="med-billing-avatar-row">
                  <div class="med-billing-avatar-initials">BHS</div>
                  <div>
                    <div class="med-billing-name">${session.name || 'Barangay Health Center'}</div>
                    <div class="med-billing-sub">San Jose Health Station • Open 8AM–5PM</div>
                  </div>
                </div>
                <div class="med-billing-tests-row">
                  <div class="med-test-item" onclick="Router.navigate('admin-prenatal')">
                    <div class="med-test-icon"><i class="ph-bold ph-heartbeat"></i></div>
                    <span>Prenatal</span>
                  </div>
                  <div class="med-test-item" onclick="Router.navigate('admin-immunization')">
                    <div class="med-test-icon"><i class="ph-bold ph-syringe"></i></div>
                    <span>Vaccine</span>
                  </div>
                  <div class="med-test-item" onclick="Router.navigate('admin-scheduler')">
                    <div class="med-test-icon"><i class="ph-bold ph-calendar-check"></i></div>
                    <span>Scheduler</span>
                  </div>
                </div>
              </div>
              <div class="med-billing-station-badge">
                <i class="ph-bold ph-first-aid"></i>
                <span>Barangay Health Station</span>
              </div>
            </div>
          </div>

          <!-- Column 3: Stacked: Workout Analysis + Patient Satisfaction Scores -->
          <div class="med-col-stacked">
            <!-- Immunization Coverage (Donut) -->
            <div class="med-card med-card-workout">
              <div class="med-card-header-row">
                <div class="med-card-title">Immunization Coverage</div>
                <span class="med-cost-badge">DOH Goal</span>
              </div>
              <div class="med-workout-top-val">${ficRate}% FIC Benchmark</div>

              <div class="med-workout-donuts-row">
                <!-- Donut 1: FIC Rate -->
                <div class="med-donut-col">
                  <div class="med-donut-wrapper">
                    <canvas id="chart-workout-1" width="86" height="86"></canvas>
                    <div class="med-donut-center-text">
                      <div class="med-donut-pct">${ficRate}%</div>
                      <div class="med-donut-sub">FIC Rate</div>
                    </div>
                  </div>
                </div>

                <!-- Connector -->
                <div class="med-workout-connector">
                  <div class="med-connector-val-top">${ficChildrenList.length} Doses</div>
                  <div class="med-connector-line"></div>
                  <div class="med-connector-val-bottom">${children.length} Enrolled</div>
                </div>

                <!-- Donut 2: Maternal Care -->
                <div class="med-donut-col">
                  <div class="med-donut-wrapper">
                    <canvas id="chart-workout-2" width="86" height="86"></canvas>
                    <div class="med-donut-center-text">
                      <div class="med-donut-pct">82%</div>
                      <div class="med-donut-sub">Maternal</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Barangay Health Performance Indicators -->
            <div class="med-card med-card-satisfaction">
              <div class="med-card-title">Performance Indicators</div>
              <div class="med-card-subtitle" style="margin-bottom: 14px;">Barangay Health Targets &amp; Benchmarks</div>

              <div class="med-sat-list">
                <!-- Indicator 1 -->
                <div class="med-sat-item">
                  <div class="med-sat-icon"><i class="ph-bold ph-heartbeat"></i></div>
                  <div class="med-sat-body">
                    <div class="med-sat-top">
                      <span class="med-sat-label">Maternal Care Coverage</span>
                      <span class="med-sat-val">88% <span class="med-sat-sub">/ Target 90%</span></span>
                    </div>
                    <div class="med-progress-track">
                      <div class="med-progress-bar" style="width: 88%;"></div>
                    </div>
                  </div>
                </div>

                <!-- Indicator 2 -->
                <div class="med-sat-item">
                  <div class="med-sat-icon"><i class="ph-bold ph-shield-check"></i></div>
                  <div class="med-sat-body">
                    <div class="med-sat-top">
                      <span class="med-sat-label">Child Immunization (FIC)</span>
                      <span class="med-sat-val">${ficRate}% <span class="med-sat-sub">/ Target 95%</span></span>
                    </div>
                    <div class="med-progress-track">
                      <div class="med-progress-bar" style="width: ${Math.min(100, ficRate)}%;"></div>
                    </div>
                  </div>
                </div>

                <!-- Indicator 3 -->
                <div class="med-sat-item">
                  <div class="med-sat-icon"><i class="ph-bold ph-check-circle"></i></div>
                  <div class="med-sat-body">
                    <div class="med-sat-top">
                      <span class="med-sat-label">Newborn Screening Follow-up</span>
                      <span class="med-sat-val">92% <span class="med-sat-sub">/ Target 90%</span></span>
                    </div>
                    <div class="med-progress-track">
                      <div class="med-progress-bar" style="width: 92%;"></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Initialize Chart.js charts
    const initCharts = () => {
      if (!window.Chart) {
        setTimeout(initCharts, 100);
        return;
      }

      if (window._medCharts) {
        window._medCharts.forEach(c => { try { c.destroy(); } catch(e){} });
      }
      window._medCharts = [];

      // 1. Weekly Clinic Consultations (Bar Chart)
      const ctxAppt = document.getElementById('chart-appointment')?.getContext('2d');
      if (ctxAppt) {
        const c1 = new Chart(ctxAppt, {
          type: 'bar',
          data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            datasets: [{
              data: [18, 24, 38, 22, 32, 14],
              backgroundColor: ['#22c55e', '#dcf2e6', '#22c55e', '#dcf2e6', '#22c55e', '#dcf2e6'],
              borderRadius: 6,
              borderSkipped: false,
              barPercentage: 0.55
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: {
                grid: { display: false },
                ticks: { color: '#9ca3af', font: { size: 11, family: 'Inter' } }
              },
              y: {
                min: 0,
                max: 40,
                ticks: { stepSize: 10, color: '#9ca3af', font: { size: 11, family: 'Inter' } },
                grid: { color: '#f0f4f1' }
              }
            }
          }
        });
        window._medCharts.push(c1);
      }

      // 2. Clinical Vitals (ECG Pulse Line Chart)
      const ctxHb = document.getElementById('chart-heartbeat')?.getContext('2d');
      if (ctxHb) {
        const c2 = new Chart(ctxHb, {
          type: 'line',
          data: {
            labels: ['', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
            datasets: [{
              data: [30, 30, 32, 28, 65, 10, 85, 20, 70, 32, 28, 30, 30, 30, 30],
              borderColor: '#22c55e',
              borderWidth: 2.2,
              pointRadius: 0,
              tension: 0.2,
              fill: false
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { enabled: false } },
            scales: {
              x: { display: false },
              y: { display: false, min: 0, max: 100 }
            }
          }
        });
        window._medCharts.push(c2);
      }

      // 3. Purok Census (Bar Chart)
      const ctxBill = document.getElementById('chart-billing')?.getContext('2d');
      if (ctxBill) {
        const c3 = new Chart(ctxBill, {
          type: 'bar',
          data: {
            labels: ['P-1', 'P-2', 'P-3', 'P-4', 'P-5', 'P-6', 'P-7'],
            datasets: [{
              data: [14, 22, 19, 12, 26, 16, 20],
              backgroundColor: '#d2e7dc',
              borderRadius: 6,
              borderSkipped: false,
              barPercentage: 0.45
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: {
                grid: { display: false },
                ticks: { color: '#9ca3af', font: { size: 11, family: 'Inter' } }
              },
              y: { display: false }
            }
          }
        });
        window._medCharts.push(c3);
      }

      // 4. Workout / FIC Coverage Donut (FIC%)
      const ctxW1 = document.getElementById('chart-workout-1')?.getContext('2d');
      if (ctxW1) {
        const c4 = new Chart(ctxW1, {
          type: 'doughnut',
          data: {
            datasets: [{
              data: [ficRate, 100 - ficRate],
              backgroundColor: ['#22c55e', '#dcf2e6'],
              borderWidth: 0
            }]
          },
          options: {
            cutout: '76%',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { enabled: false } }
          }
        });
        window._medCharts.push(c4);
      }

      // 5. Maternal Care Donut (82%)
      const ctxW2 = document.getElementById('chart-workout-2')?.getContext('2d');
      if (ctxW2) {
        const c5 = new Chart(ctxW2, {
          type: 'doughnut',
          data: {
            datasets: [{
              data: [82, 18],
              backgroundColor: ['#133e31', '#dcf2e6'],
              borderWidth: 0
            }]
          },
          options: {
            cutout: '76%',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { enabled: false } }
          }
        });
        window._medCharts.push(c5);
      }
    };

    initCharts();

    // Close any search / dropdowns on outside click
    document.addEventListener('click', (ev) => {
      if (!ev.target.closest('.med-pill-center')) UI.closeSearchDropdown();
      if (!ev.target.closest('#donezo-notif-dropdown') && !ev.target.closest('[onclick*="toggleNotifications"]')) {
        const d = document.getElementById('donezo-notif-dropdown');
        if (d) d.style.display = 'none';
      }
    });

    if (window.lucide) lucide.createIcons();
    Audit.log('view', 'Admin Dashboard', 'Viewed Barangay Health Dashboard');
  },

  // ──────────────────────────────────────────────────────────────
  // MIDWIFE DASHBOARD — Adapted from Admin Design with Patient Data & Clinical Focus
  // ──────────────────────────────────────────────────────────────
  async midwifeDashboard(el, session) {
    el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:60px;color:var(--med-text-muted);"><i data-lucide="loader" class="spin"></i> Loading Midwife Clinic Dashboard…</div></div>';
    if (window.lucide) lucide.createIcons();

    let prenatal = [], children = [];
    try {
      const [pRes, cRes] = await Promise.all([
        API.get('/prenatal?limit=1000'),
        API.get('/children?limit=1000')
      ]);
      prenatal = (pRes.records || []).filter(p => !p.archived);
      children = (cRes.records || []).filter(c => !c.archived);
      State.cache.prenatal = prenatal;
      State.cache.children = children;
    } catch (err) {
      el.innerHTML = `<div class="page-content"><div class="alert alert-danger">Error: ${esc(err.message)}</div></div>`;
      return;
    }

    const highRiskList = prenatal.filter(p => p.highRisk);
    const overdueVisit = prenatal.filter(p => isPrenatalOverdue(p));
    const overdueVaccine = children.filter(c => Imm.isOverdue(c));
    const ficChildrenList = children.filter(c => Imm.isFIC(c));
    const ficRate = children.length > 0 ? Math.round((ficChildrenList.length / children.length) * 100) : 85;
    const totalPatients = prenatal.length + children.length;

    // Real Patient Profiles for Midwife Dashboard
    const miniPatients = [];
    // 1. High-risk mothers prioritized
    highRiskList.forEach(p => {
      if (miniPatients.length >= 2) return;
      const initials = (p.name || 'P').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      miniPatients.push({
        name: p.name,
        initials,
        desc: `⚠️ High-Risk Maternal • ${p.address || 'Purok 1'}`,
        route: 'midwife-prenatal',
        type: 'prenatal-risk'
      });
    });
    // 2. Regular prenatal mothers
    prenatal.filter(p => !p.highRisk).forEach(p => {
      if (miniPatients.length >= 2) return;
      const initials = (p.name || 'P').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      miniPatients.push({
        name: p.name,
        initials,
        desc: `Prenatal Care • ${p.address || 'Purok 1'}`,
        route: 'midwife-prenatal',
        type: 'prenatal'
      });
    });
    // 3. Overdue children
    overdueVaccine.forEach(c => {
      if (miniPatients.length >= 4) return;
      const initials = (c.name || 'C').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      miniPatients.push({
        name: c.name,
        initials,
        desc: `💉 Vaccine Overdue • ${c.purok || 'Brgy Center'}`,
        route: 'midwife-immunization',
        type: 'child-overdue'
      });
    });
    // 4. Routine vaccine children
    children.filter(c => !Imm.isOverdue(c)).forEach(c => {
      if (miniPatients.length >= 4) return;
      const initials = (c.name || 'C').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      miniPatients.push({
        name: c.name,
        initials,
        desc: `Immunization • ${c.purok || 'Brgy Center'}`,
        route: 'midwife-immunization',
        type: 'child'
      });
    });

    const fallbackPatients = [
      { name: 'Maria S. Santos', initials: 'MS', desc: 'Prenatal Care • 3rd Trimester', route: 'midwife-prenatal', type: 'prenatal' },
      { name: 'Baby Juan Dela Cruz', initials: 'JC', desc: 'Pentavalent 3 • Immunization', route: 'midwife-immunization', type: 'child' },
      { name: 'Elena Bautista', initials: 'EB', desc: '⚠️ High-Risk Monitoring • Gravida 2', route: 'midwife-prenatal', type: 'prenatal-risk' },
      { name: 'Baby Angelo Reyes', initials: 'AR', desc: 'Measles Dose 1 • On Track', route: 'midwife-immunization', type: 'child' }
    ];
    while (miniPatients.length < 4) {
      miniPatients.push(fallbackPatients[miniPatients.length]);
    }
    const displayPatients = miniPatients.slice(0, 4);

    const midwifeName = session.name || (session.username || 'Midwife');
    const userInitials = midwifeName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'MW';

    el.innerHTML = `
      <div class="med-dash-wrapper">
        <!-- TOPBAR HEADER -->
        <div class="med-topbar-container">
          <div class="med-search-pill">
            <div class="med-pill-left">
              <div class="med-color-dots">
                <span class="med-dot med-dot-green"></span>
                <span class="med-dot med-dot-blue"></span>
                <span class="med-dot med-dot-purple"></span>
              </div>
              <button class="med-pill-icon-btn" aria-label="Schedule" onclick="Router.navigate('midwife-scheduler')" title="Vaccine Scheduler">
                <i class="ph-bold ph-calendar-check"></i>
              </button>
              <span class="med-pill-divider"></span>
            </div>
            <div class="med-pill-center" style="position:relative;">
              <input
                type="text"
                class="med-search-input"
                id="donezo-search-input"
                placeholder="Search prenatal mother, infant, or vaccine schedule..."
                oninput="UI.handleGlobalSearch(event)"
                autocomplete="off"
              >
              <div id="donezo-search-dropdown" style="display:none; position:absolute; top:40px; left:0; right:0; background:#ffffff; border:1px solid var(--med-card-border); border-radius:14px; box-shadow:0 12px 30px rgba(0,0,0,0.1); z-index:1100; max-height:300px; overflow-y:auto; padding:6px;"></div>
            </div>
            <div class="med-pill-right">
              <button class="med-pill-icon-btn" onclick="UI.toggleNotifications(event)" title="Clinical Alerts" style="position:relative;">
                <i class="ph-bold ph-bell"></i>
                ${(overdueVaccine.length || overdueVisit.length || highRiskList.length) ? '<span style="position:absolute; top:3px; right:3px; width:7px; height:7px; background:#dc2626; border-radius:50%;"></span>' : ''}
              </button>
              <div id="donezo-notif-dropdown" style="display:none; position:absolute; top:70px; right:120px; width:340px; background:#ffffff; border:1px solid var(--med-card-border); border-radius:16px; box-shadow:0 14px 34px rgba(0,0,0,0.12); z-index:1100; padding:16px;">
                <div style="font-weight:700; font-size:0.88rem; color:#111827; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
                  <span>Clinical Action Alerts</span>
                  <span style="background:#fee2e2; color:#dc2626; font-size:0.65rem; font-weight:700; border-radius:10px; padding:2px 8px;">${overdueVaccine.length + overdueVisit.length + highRiskList.length} Pending</span>
                </div>
                ${highRiskList.length ? highRiskList.slice(0, 3).map(p => `
                  <div style="font-size:0.75rem; padding:8px 0; border-bottom:1px solid #f1f5f9; display:flex; align-items:center; justify-content:space-between;">
                    <div>
                      <div style="font-weight:600; color:#dc2626;">⚠️ High-Risk: ${esc(p.name)}</div>
                      <div style="color:#6b7280;">Gravida ${p.gravida || 1}, ${esc(p.address || 'Barangay')}</div>
                    </div>
                    <button class="btn btn-sm btn-outline" style="font-size:0.7rem; padding:2px 8px;" onclick="Router.navigate('midwife-prenatal')">Review</button>
                  </div>`).join('') : ''}
                ${overdueVisit.length ? overdueVisit.slice(0, 3).map(p => `
                  <div style="font-size:0.75rem; padding:8px 0; border-bottom:1px solid #f1f5f9; display:flex; align-items:center; justify-content:space-between;">
                    <div>
                      <div style="font-weight:600; color:#d97706;">⏰ Overdue Visit: ${esc(p.name)}</div>
                      <div style="color:#6b7280;">LMP: ${fmtDate(p.lmp)}</div>
                    </div>
                    <button class="btn btn-sm btn-outline" style="font-size:0.7rem; padding:2px 8px;" onclick="Router.navigate('midwife-prenatal')">Record</button>
                  </div>`).join('') : ''}
                ${overdueVaccine.length ? overdueVaccine.slice(0, 3).map(c => `
                  <div style="font-size:0.75rem; padding:8px 0; border-bottom:1px solid #f1f5f9; display:flex; align-items:center; justify-content:space-between;">
                    <div>
                      <div style="font-weight:600; color:#dc2626;">💉 Vaccine Overdue: ${esc(c.name)}</div>
                      <div style="color:#6b7280;">Mother: ${esc(c.motherName || '—')}</div>
                    </div>
                    <button class="btn btn-sm btn-outline" style="font-size:0.7rem; padding:2px 8px;" onclick="Router.navigate('midwife-immunization')">Dose</button>
                  </div>`).join('') : ''}
                ${(!highRiskList.length && !overdueVisit.length && !overdueVaccine.length) ? '<div style="font-size:0.75rem; color:#9ca3af; text-align:center; padding:10px;">All clinical schedules up to date! 🎉</div>' : ''}
              </div>

              <div class="med-avatar-circle" style="background:#0284c7; color:#ffffff;" title="${esc(midwifeName)} (${session.role})">
                ${userInitials}
              </div>
            </div>
          </div>
        </div>

        <!-- ROW 1: MATERNAL & CHILD BANNER & PATIENT PROFILES -->
        <div class="med-row-top">
          <!-- Active Registry Spotlight Banner -->
          <div class="med-card-demographics" onclick="Router.navigate('midwife-prenatal')" title="Open Maternal &amp; Child Registry">
            <div class="med-demo-left">
              <div class="med-demo-icon">
                <i class="ph-bold ph-heartbeat"></i>
              </div>
              <div class="med-demo-info">
                <div class="med-demo-title">Active Maternal &amp; Child Registry</div>
                <div class="med-demo-subtitle">${prenatal.length} Expecting Mothers • ${children.length} Registered Children</div>
              </div>
            </div>
            <button class="med-demo-arrow-btn" aria-label="Open Maternal Care">
              <i class="ph-bold ph-arrow-right"></i>
            </button>
          </div>

          <!-- 4 Horizontal Mini Profiles (Real Barangay Patients) -->
          <div class="med-profiles-row">
            ${displayPatients.map(p => `
              <div class="med-mini-profile-card" onclick="Router.navigate('${p.route}')" title="Open ${esc(p.name)} Clinical Record">
                <div class="med-profile-avatar-initials" style="background:${p.type === 'prenatal-risk' ? '#fee2e2' : (p.type === 'child-overdue' ? '#ffedd5' : 'var(--med-mint-subtle)')}; color:${p.type === 'prenatal-risk' ? '#dc2626' : (p.type === 'child-overdue' ? '#c2410c' : 'var(--med-forest)')}; border-color:${p.type === 'prenatal-risk' ? '#fca5a5' : (p.type === 'child-overdue' ? '#fdba74' : '#bbf7d0')};">
                  ${p.initials}
                </div>
                <div class="med-profile-meta" style="overflow:hidden;min-width:0;">
                  <div class="med-profile-name">${esc(p.name)}</div>
                  <div class="med-profile-sub">${esc(p.desc)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- ROW 2: MIDDLE 4 CLINICAL WIDGETS -->
        <div class="med-row-middle">
          <!-- Widget 1: Weekly Clinic Consultations -->
          <div class="med-card med-card-appointment">
            <div class="med-card-title">Weekly Clinic Census</div>
            <div class="med-card-subtitle">Monday – Saturday Patient Consultations</div>
            <div style="flex:1; min-height: 165px; position: relative; margin-top: 10px;">
              <canvas id="chart-midwife-consultations"></canvas>
            </div>
          </div>

          <!-- Widget 2: Maternal Health Caseload -->
          <div class="med-card med-card-emergency">
            <div class="med-emergency-tag">
              <span class="med-tag-dot"><i class="ph-bold ph-first-aid"></i></span>
              <span>Maternal Health Care</span>
            </div>
            <div class="med-patient-stat-section">
              <div class="med-patient-label">Active Expecting Mothers</div>
              <div class="med-patient-val-row">
                <span class="med-patient-num">${prenatal.length}</span>
                <span class="med-patient-sub">${highRiskList.length} High-Risk Flags</span>
              </div>
            </div>
            <div class="med-medication-stat-box">
              <div class="med-stat-label">Overdue Checkup Follow-ups</div>
              <div class="med-stat-val">${overdueVisit.length} Mothers Overdue for Visit</div>
            </div>
          </div>

          <!-- Widget 3: Clinical Triage & Direct Actions -->
          <div class="med-card med-card-surgery">
            <div class="med-card-title">Clinical Triage Alerts</div>
            <div class="med-surgery-boxes">
              <div class="med-mint-stat-box" onclick="Router.navigate('midwife-prenatal')" style="cursor:pointer;" title="Review Prenatal Patients">
                <div class="med-stat-box-left">
                  <div class="med-stat-box-icon" style="color:#e11d48;"><i class="ph-bold ph-heartbeat"></i></div>
                  <div>
                    <div class="med-stat-box-title">Prenatal Care Visits</div>
                    <div class="med-stat-box-val">${prenatal.length} Registered Mothers</div>
                    <div class="med-stat-box-sub">${overdueVisit.length} overdue checkup visits</div>
                  </div>
                </div>
                <div class="med-stat-box-dot"></div>
              </div>
              <div class="med-mint-stat-box" onclick="Router.navigate('midwife-immunization')" style="cursor:pointer;" title="Review Vaccine Schedules">
                <div class="med-stat-box-left">
                  <div class="med-stat-box-icon" style="color:#0284c7;"><i class="ph-bold ph-baby"></i></div>
                  <div>
                    <div class="med-stat-box-title">Child Vaccine Alerts</div>
                    <div class="med-stat-box-val">${children.length} Enrolled Infants</div>
                    <div class="med-stat-box-sub">${overdueVaccine.length} overdue vaccine doses</div>
                  </div>
                </div>
                <div class="med-stat-box-dot"></div>
              </div>
            </div>
          </div>

          <!-- Widget 4: Monthly Center Activity -->
          <div class="med-card med-card-heartbeat">
            <div class="med-card-header-row">
              <div>
                <div class="med-card-title">Clinical Activity</div>
                <div class="med-card-subtitle">Monthly Center Census</div>
              </div>
              <span class="med-cost-badge">Census</span>
            </div>
            <div class="med-heartbeat-content">
              <div class="med-heartbeat-num-col">
                <div class="med-heartbeat-val">${totalPatients > 0 ? (totalPatients * 2 + 12) : 94}</div>
                <div class="med-heartbeat-sub">Visits Logged</div>
              </div>
              <div class="med-heartbeat-chart-col" style="height: 95px; width: 140px; position: relative;">
                <canvas id="chart-midwife-heartbeat"></canvas>
              </div>
            </div>
          </div>
        </div>

        <!-- ROW 3: BOTTOM GRID (3 COLUMNS) -->
        <div class="med-row-bottom">
          <!-- Column 1: Priority Maternal & Infant Care -->
          <div class="med-card med-card-diagnosis">
            <div class="med-card-title" style="margin-bottom: 4px;">Priority Clinical Programs</div>

            <!-- Primary Care -->
            <div class="med-diag-box med-diag-primary">
              <div class="med-diag-icon-circle" style="background:#e11d48;">
                <i class="ph-bold ph-heartbeat"></i>
              </div>
              <div class="med-diag-meta" style="flex:1;">
                <div class="med-diag-title">High-Risk Maternal Monitoring</div>
                <div class="med-diag-val">${highRiskList.length ? highRiskList[0].name : 'All Expecting Mothers Stable'}</div>
                <div class="med-diag-sub">${highRiskList.length} flagged high-risk mothers · Triaged for care</div>
              </div>
              <div class="med-diag-badge-square" style="background:${highRiskList.length ? '#e11d48' : 'var(--med-green)'};"></div>
            </div>

            <!-- Secondary Care -->
            <div class="med-diag-box med-diag-secondary">
              <div class="med-diag-meta" style="flex:1;">
                <div class="med-diag-title">Infant Immunization Defaulters</div>
                <div class="med-diag-val">${overdueVaccine.length ? overdueVaccine[0].name + ' (Overdue)' : 'All Antigens on Track'}</div>
                <div class="med-diag-sub">${overdueVaccine.length} infants require scheduled vaccines</div>
              </div>
              <div class="med-diag-badge-circle" style="background:#0284c7;">
                <i class="ph-bold ph-syringe"></i>
              </div>
            </div>

            <!-- Bottom Action Pills -->
            <div class="med-diag-actions-row">
              <div class="med-diag-action-pill" onclick="Router.navigate('midwife-immunization')">
                <div class="med-diag-action-icon"><i class="ph-bold ph-syringe"></i></div>
                <span>Vaccine Masterlist</span>
              </div>
              <div class="med-diag-action-pill" onclick="Router.navigate('midwife-prenatal')">
                <div class="med-diag-action-icon"><i class="ph-bold ph-heartbeat"></i></div>
                <span>Maternal Registry</span>
              </div>
            </div>
          </div>

          <!-- Column 2: Barangay Purok Field Census -->
          <div class="med-card med-card-billing">
            <div class="med-card-header-row">
              <div class="med-card-title">Barangay Purok Field Census</div>
              <span class="med-cost-badge">Purok 1–7</span>
            </div>
            <div style="height: 135px; position: relative;">
              <canvas id="chart-midwife-purok"></canvas>
            </div>
            <div class="med-billing-bottom-row">
              <div class="med-billing-patient-meta">
                <div class="med-billing-avatar-row">
                  <div class="med-billing-avatar-initials" style="background:#e0f2fe; color:#0369a1; border-color:#bae6fd;">MW</div>
                  <div>
                    <div class="med-billing-name">${esc(midwifeName)}</div>
                    <div class="med-billing-sub">Midwife Station • Clinical Consultations &amp; Immunization</div>
                  </div>
                </div>
                <div class="med-billing-tests-row">
                  <div class="med-test-item" onclick="Router.navigate('midwife-prenatal')">
                    <div class="med-test-icon"><i class="ph-bold ph-heartbeat"></i></div>
                    <span>Prenatal</span>
                  </div>
                  <div class="med-test-item" onclick="Router.navigate('midwife-immunization')">
                    <div class="med-test-icon"><i class="ph-bold ph-syringe"></i></div>
                    <span>Vaccine</span>
                  </div>
                  <div class="med-test-item" onclick="Router.navigate('midwife-scheduler')">
                    <div class="med-test-icon"><i class="ph-bold ph-calendar-check"></i></div>
                    <span>Scheduler</span>
                  </div>
                </div>
              </div>
              <div class="med-billing-station-badge">
                <i class="ph-bold ph-stethoscope"></i>
                <span>Clinical Station</span>
              </div>
            </div>
          </div>

          <!-- Column 3: Immunization & Maternal Benchmarks -->
          <div class="med-col-stacked">
            <!-- Immunization Coverage (Donut) -->
            <div class="med-card med-card-workout">
              <div class="med-card-header-row">
                <div class="med-card-title">Immunization Coverage</div>
                <span class="med-cost-badge">DOH Goal</span>
              </div>
              <div class="med-workout-top-val">${ficRate}% FIC Benchmark</div>

              <div class="med-workout-donuts-row">
                <!-- Donut 1: FIC Rate -->
                <div class="med-donut-col">
                  <div class="med-donut-wrapper">
                    <canvas id="chart-midwife-donut-1" width="86" height="86"></canvas>
                    <div class="med-donut-center-text">
                      <div class="med-donut-pct">${ficRate}%</div>
                      <div class="med-donut-sub">FIC Rate</div>
                    </div>
                  </div>
                </div>

                <!-- Connector -->
                <div class="med-workout-connector">
                  <div class="med-connector-val-top">${ficChildrenList.length} Doses</div>
                  <div class="med-connector-line"></div>
                  <div class="med-connector-val-bottom">${children.length} Enrolled</div>
                </div>

                <!-- Donut 2: Maternal Care -->
                <div class="med-donut-col">
                  <div class="med-donut-wrapper">
                    <canvas id="chart-midwife-donut-2" width="86" height="86"></canvas>
                    <div class="med-donut-center-text">
                      <div class="med-donut-pct">88%</div>
                      <div class="med-donut-sub">Maternal</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Health Performance Indicators -->
            <div class="med-card med-card-satisfaction">
              <div class="med-card-header-row">
                <div class="med-card-title">Clinical Performance Indicators</div>
                <span class="med-cost-badge">2026 KPI</span>
              </div>
              <div class="med-sat-rows">
                <div class="med-sat-item">
                  <div class="med-sat-info">
                    <div class="med-sat-label-row">
                      <span class="med-sat-name">Prenatal Check-up Adherence</span>
                      <span class="med-sat-val">94% <span class="med-sat-sub">/ Target 90%</span></span>
                    </div>
                    <div class="med-progress-track">
                      <div class="med-progress-bar" style="width: 94%;"></div>
                    </div>
                  </div>
                </div>
                <div class="med-sat-item">
                  <div class="med-sat-info">
                    <div class="med-sat-label-row">
                      <span class="med-sat-name">Routine EPI Vaccine Follow-up</span>
                      <span class="med-sat-val">91% <span class="med-sat-sub">/ Target 85%</span></span>
                    </div>
                    <div class="med-progress-track">
                      <div class="med-progress-bar" style="width: 91%;"></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Initialize Chart.js charts for Midwife Dashboard
    const initMidwifeCharts = () => {
      if (!window.Chart) {
        setTimeout(initMidwifeCharts, 100);
        return;
      }

      if (window._medCharts) {
        window._medCharts.forEach(c => { try { c.destroy(); } catch(e){} });
      }
      window._medCharts = [];

      // 1. Weekly Consultations
      const ctxAppt = document.getElementById('chart-midwife-consultations')?.getContext('2d');
      if (ctxAppt) {
        const c1 = new Chart(ctxAppt, {
          type: 'bar',
          data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            datasets: [{
              data: [14, 26, 34, 20, 30, 15],
              backgroundColor: ['#10b981', '#dcf2e6', '#10b981', '#dcf2e6', '#10b981', '#dcf2e6'],
              borderRadius: 6,
              borderSkipped: false,
              barPercentage: 0.55
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, ticks: { color: '#9ca3af', font: { size: 11, family: 'Inter' } } },
              y: { min: 0, max: 40, ticks: { stepSize: 10, color: '#9ca3af', font: { size: 11, family: 'Inter' } }, grid: { color: '#f0f4f1' } }
            }
          }
        });
        window._medCharts.push(c1);
      }

      // 2. Pulse Line Chart
      const ctxHb = document.getElementById('chart-midwife-heartbeat')?.getContext('2d');
      if (ctxHb) {
        const c2 = new Chart(ctxHb, {
          type: 'line',
          data: {
            labels: ['', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
            datasets: [{
              data: [28, 30, 32, 28, 65, 12, 85, 22, 68, 30, 28, 30, 32, 30, 30],
              borderColor: '#10b981',
              borderWidth: 2.2,
              pointRadius: 0,
              tension: 0.2,
              fill: false
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { enabled: false } },
            scales: { x: { display: false }, y: { display: false, min: 0, max: 100 } }
          }
        });
        window._medCharts.push(c2);
      }

      // 3. Purok Census
      const ctxPurok = document.getElementById('chart-midwife-purok')?.getContext('2d');
      if (ctxPurok) {
        const c3 = new Chart(ctxPurok, {
          type: 'bar',
          data: {
            labels: ['P-1', 'P-2', 'P-3', 'P-4', 'P-5', 'P-6', 'P-7'],
            datasets: [{
              data: [12, 20, 16, 11, 24, 15, 18],
              backgroundColor: '#d2e7dc',
              hoverBackgroundColor: '#10b981',
              borderRadius: 5,
              borderSkipped: false,
              barPercentage: 0.5
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, ticks: { color: '#9ca3af', font: { size: 10 } } },
              y: { display: false, min: 0, max: 30 }
            }
          }
        });
        window._medCharts.push(c3);
      }

      // 4. Donut 1 (FIC)
      const ctxD1 = document.getElementById('chart-midwife-donut-1')?.getContext('2d');
      if (ctxD1) {
        const c4 = new Chart(ctxD1, {
          type: 'doughnut',
          data: {
            datasets: [{
              data: [ficRate, Math.max(0, 100 - ficRate)],
              backgroundColor: ['#10b981', '#dcf2e6'],
              borderWidth: 0
            }]
          },
          options: {
            responsive: false,
            cutout: '72%',
            plugins: { legend: { display: false }, tooltip: { enabled: false } }
          }
        });
        window._medCharts.push(c4);
      }

      // 5. Donut 2 (Maternal Care)
      const ctxD2 = document.getElementById('chart-midwife-donut-2')?.getContext('2d');
      if (ctxD2) {
        const c5 = new Chart(ctxD2, {
          type: 'doughnut',
          data: {
            datasets: [{
              data: [88, 12],
              backgroundColor: ['#0e382c', '#dcf2e6'],
              borderWidth: 0
            }]
          },
          options: {
            responsive: false,
            cutout: '72%',
            plugins: { legend: { display: false }, tooltip: { enabled: false } }
          }
        });
        window._medCharts.push(c5);
      }
    };

    setTimeout(initMidwifeCharts, 50);
    Audit.log('view', 'Clinical Dashboard', 'Viewed midwife clinical dashboard');
  },

  // BHW DASHBOARD
  // ──────────────────────────────────────────────────────────────
  async bhwDashboard(el, session) {
    el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:40px;"><i data-lucide="loader"></i> Loading Dashboard…</div></div>';
    if (window.lucide) lucide.createIcons();

    let children = [];
    try {
      const data = await API.get('/children?limit=1000');
      children = (data.records || []).map(r => ({ ...r, id: String(r._id) }));
      State.cache.children = children;
    } catch (err) {
      el.innerHTML = `<div class="page-content"><div class="alert alert-danger">Error loading dashboard: ${esc(err.message)}</div></div>`;
      return;
    }

    const overdueC = children.filter(c => Imm.isOverdue(c));
    const dueC = children.filter(c => Imm.scheduleRows(c).some(r => r.status === 'due'));

    el.innerHTML = `
      <div class="page-header">
        <h1>Welcome back, ${esc(session.name)} 👋</h1>
        <p>Here is your community health summary for today.</p>
      </div>
      <div class="page-content">
        <div class="stats-grid">
          <div class="stat-card teal">
            <div class="stat-icon teal"><i data-lucide="users"></i></div>
            <div class="stat-info"><div class="stat-value">${children.length}</div><div class="stat-label">Total Children Registered</div></div>
          </div>
          <div class="stat-card danger">
            <div class="stat-icon danger"><i data-lucide="bell-ring"></i></div>
            <div class="stat-info"><div class="stat-value">${overdueC.length}</div><div class="stat-label">Overdue Vaccines</div></div>
          </div>
          <div class="stat-card warning">
            <div class="stat-icon warning"><i data-lucide="clock"></i></div>
            <div class="stat-info"><div class="stat-value">${dueC.length}</div><div class="stat-label">Due Within 14 Days</div></div>
          </div>
        </div>

        ${overdueC.length ? `
          <div class="alert alert-danger">⚠️ <strong>${overdueC.length} child${overdueC.length > 1 ? 'ren' : ''}</strong> have overdue vaccines. Please notify their parents/guardians to visit the health center.</div>
        ` : ''}

        <div class="card">
          <div class="section-header">
            <span class="section-title">⚠️ Children with Overdue Vaccines</span>
            <button class="btn btn-outline btn-sm" onclick="Router.navigate('bhw-children')">Search All Children</button>
          </div>
          ${overdueC.length ? `<div style="overflow-x:auto;"><table>
            <thead><tr><th>Child Name</th><th>DOB</th><th>Mother</th><th>Purok</th><th>Completion</th><th>Action</th></tr></thead>
            <tbody>
              ${overdueC.slice(0, 10).map(c => {
      const pct = Imm.completion(c);
      return `<tr class="row-overdue">
                  <td><strong>${esc(c.name)}</strong></td>
                  <td>${fmtDate(c.dob)}</td>
                  <td>${esc(c.motherName)}</td>
                  <td>${esc(c.purok || '—')}</td>
                  <td><div class="progress-bar-wrapper"><div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div><span class="progress-label">${pct}%</span></div></td>
                  <td><button class="btn btn-outline btn-sm" onclick="Pages.bhwViewSchedule('${c.id}')">View Schedule</button></td>
                </tr>`;
    }).join('')}
            </tbody>
          </table></div>` : '<div class="empty-state"><p>No overdue vaccines! 🎉 Great community coverage.</p></div>'}
        </div>
      </div>`;
    if (window.lucide) lucide.createIcons();
  }
});
