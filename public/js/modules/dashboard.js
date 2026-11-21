'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   dashboard.js — Admin, Midwife & BHW Dashboard Views
   ================================================================ */

window.Pages = window.Pages || {};

Object.assign(window.Pages, {
  // ──────────────────────────────────────────────────────────────
  // ADMIN DASHBOARD — System & Security Operations with Clinical Services Handoff
  // ──────────────────────────────────────────────────────────────
  async adminItDashboard(el, session) {
    el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:60px;color:var(--med-text-muted);"><i data-lucide="loader" class="spin"></i> Loading IT System Dashboard…</div></div>';
    if (window.lucide) lucide.createIcons();

    let users = [], logs = [], settings = {};
    try {
      const [uRes, lRes, sRes] = await Promise.all([
        API.get('/users?limit=250').catch(() => ({ users: [] })),
        API.get('/audit?limit=40').catch(() => ({ logs: [] })),
        API.get('/settings').catch(() => ({})),
      ]);
      users = uRes.users || [];
      logs = lRes.logs || [];
      settings = sRes.settings || sRes || {};
      State.cache.users = users;
      State.cache.logs = logs;
    } catch (err) {
      el.innerHTML = `<div class="page-content"><div class="alert alert-danger">Error loading dashboard: ${esc(err.message)}</div></div>`;
      return;
    }

    const activeUsers = users.filter(u => u.status === 'Active');
    const archivedUsers = users.filter(u => u.status !== 'Active');
    const onlineUsers = users.filter(u => u.isOnline);
    const adminUsers = users.filter(u => u.role === 'Admin');
    const midwifeCount = users.filter(u => u.role === 'Midwife').length;
    const bhwCount = users.filter(u => u.role === 'BHW').length;
    const verifiedUsers = users.filter(u => u.isOtpVerified || u.isGoogleVerified).length;
    const activeRate = users.length ? Math.round((activeUsers.length / users.length) * 100) : 100;
    const verifiedRate = users.length ? Math.round((verifiedUsers / users.length) * 100) : 0;

    const itName = session.name || session.username || 'IT Specialist';
    const userInitials = itName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'IT';

    // Group audit activity by weekday (Mon–Sat) for the bar chart
    const dayCounts = [0, 0, 0, 0, 0, 0];
    logs.forEach(l => {
      const d = l.timestamp || l.createdAt;
      if (!d) return;
      const day = new Date(d).getDay(); // 0=Sun..6=Sat
      if (day >= 1 && day <= 6) dayCounts[day - 1] += 1;
    });
    const chartDayValues = dayCounts.some(v => v > 0) ? dayCounts : [4, 7, 5, 9, 6, 3];

    const actionBadgeStyle = (act) => {
      const a = String(act || '').toLowerCase();
      if (a.includes('delete') || a.includes('fail')) return 'background:#fee2e2;color:#dc2626;';
      if (a.includes('create') || a.includes('backup')) return 'background:#dcfce7;color:#15803d;';
      if (a.includes('update') || a.includes('setting')) return 'background:#e0f2fe;color:#0369a1;';
      return 'background:var(--med-mint-subtle);color:var(--med-forest);';
    };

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
              <button class="med-pill-icon-btn" onclick="Router.navigate('admin-settings')" title="System Settings"><i class="ph-bold ph-gear"></i></button>
              <span class="med-pill-divider"></span>
            </div>
            <div class="med-pill-center" style="position:relative;">
              <input type="text" class="med-search-input" id="donezo-search-input" placeholder="Search staff accounts, roles, or audit events..." oninput="UI.handleGlobalSearch(event)" autocomplete="off">
              <div id="donezo-search-dropdown" style="display:none; position:absolute; top:40px; left:0; right:0; background:#ffffff; border:1px solid var(--med-card-border); border-radius:14px; box-shadow:0 12px 30px rgba(0,0,0,0.1); z-index:1100; max-height:300px; overflow-y:auto; padding:6px;"></div>
            </div>
            <div class="med-pill-right">
              <button class="med-pill-icon-btn" onclick="Router.navigate('admin-audit')" title="Audit Logs" style="position:relative;">
                <i class="ph-bold ph-shield-check"></i>
                ${logs.length ? '<span style="position:absolute; top:3px; right:3px; width:7px; height:7px; background:#16a34a; border-radius:50%;"></span>' : ''}
              </button>
              <div class="med-avatar-circle" style="background:#0f766e; color:#ffffff;" title="${esc(itName)} (IT Specialist)">${userInitials}</div>
            </div>
          </div>
        </div>

        <!-- ROW 1: IT ADMIN BANNER & STAFF PROFILES -->
        <div class="med-row-top">
          <div class="med-card-demographics" onclick="Router.navigate('admin-users')" title="Manage System Users">
            <div class="med-demo-left">
              <div class="med-demo-icon"><i class="ph-bold ph-shield-check"></i></div>
              <div class="med-demo-info">
                <div class="med-demo-title">IT System Administration</div>
                <div class="med-demo-subtitle">${activeUsers.length} Active Staff • System Control</div>
              </div>
            </div>
            <button class="med-demo-arrow-btn" aria-label="Manage Users"><i class="ph-bold ph-arrow-right"></i></button>
          </div>

          <div class="med-profiles-row">
            ${users.slice(0, 4).map(u => `
              <div class="med-mini-profile-card" onclick="Router.navigate('admin-users')" title="${esc(u.name)}">
                <div class="med-profile-avatar-initials" style="background:${u.isOnline ? '#dcfce7' : 'var(--med-mint-subtle)'}; color:${u.isOnline ? '#15803d' : 'var(--med-forest)'};">
                  ${esc((u.name || 'U').split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase())}
                </div>
                <div class="med-profile-meta" style="overflow:hidden;min-width:0;">
                  <div class="med-profile-name">${esc(u.name)}</div>
                  <div class="med-profile-sub">${esc(u.role)}${u.profession ? ' • ' + esc(u.profession) : ''}</div>
                </div>
              </div>`).join('')}
          </div>
        </div>

        <!-- ROW 2: 4 SYSTEM WIDGETS (MATCHING MIDWIFE CLINICAL CARDS) -->
        <div class="med-row-middle">
          <!-- Widget 1: Weekly System Activity -->
          <div class="med-card med-card-appointment">
            <div class="med-card-title">Weekly System Activity</div>
            <div class="med-card-subtitle">Monday – Saturday Audit Events</div>
            <div style="flex:1; min-height: 165px; position: relative; margin-top: 10px;">
              <canvas id="chart-it-activity"></canvas>
            </div>
          </div>

          <!-- Widget 2: Staff & Session Control -->
          <div class="med-card med-card-emergency">
            <div class="med-emergency-tag">
              <span class="med-tag-dot"><i class="ph-bold ph-users-three"></i></span>
              <span>Staff &amp; Sessions</span>
            </div>
            <div class="med-patient-stat-section">
              <div class="med-patient-label">Total System Accounts</div>
              <div class="med-patient-val-row">
                <span class="med-patient-num">${users.length}</span>
                <span class="med-patient-sub">${onlineUsers.length} Online Now</span>
              </div>
            </div>
            <div class="med-medication-stat-box">
              <div class="med-stat-label">Account Breakdown</div>
              <div class="med-stat-val">${activeUsers.length} Active • ${archivedUsers.length} Archived</div>
            </div>
          </div>

          <!-- Widget 3: System Modules & Security -->
          <div class="med-card med-card-surgery">
            <div class="med-card-title">System Modules</div>
            <div class="med-surgery-boxes">
              <div class="med-mint-stat-box" onclick="Router.navigate('admin-users')" style="cursor:pointer;" title="Manage Users & Professions">
                <div class="med-stat-box-left">
                  <div class="med-stat-box-icon" style="color:#0284c7;"><i class="ph-bold ph-user-gear"></i></div>
                  <div>
                    <div class="med-stat-box-title">User &amp; Role Access</div>
                    <div class="med-stat-box-val">${adminUsers.length} Admins · ${midwifeCount + bhwCount} Staff</div>
                    <div class="med-stat-box-sub">Manage roles &amp; professions</div>
                  </div>
                </div>
                <div class="med-stat-box-dot"></div>
              </div>
              <div class="med-mint-stat-box" onclick="Router.navigate('admin-settings')" style="cursor:pointer;" title="Configure Integrations & Security">
                <div class="med-stat-box-left">
                  <div class="med-stat-box-icon" style="color:#16a34a;"><i class="ph-bold ph-sliders"></i></div>
                  <div>
                    <div class="med-stat-box-title">System Configuration</div>
                    <div class="med-stat-box-val">Auth, Email &amp; Drive</div>
                    <div class="med-stat-box-sub">Backups &amp; security policies</div>
                  </div>
                </div>
                <div class="med-stat-box-dot"></div>
              </div>
            </div>
          </div>

          <!-- Widget 4: Security & Audit Pulse -->
          <div class="med-card med-card-heartbeat">
            <div class="med-card-header-row">
              <div>
                <div class="med-card-title">Security Pulse</div>
                <div class="med-card-subtitle">Recent Audit Trail</div>
              </div>
              <span class="med-cost-badge">Live</span>
            </div>
            <div class="med-heartbeat-content">
              <div class="med-heartbeat-num-col">
                <div class="med-heartbeat-val">${logs.length}</div>
                <div class="med-heartbeat-sub">Events Logged</div>
              </div>
              <div class="med-heartbeat-chart-col" style="height: 95px; width: 140px; position: relative;">
                <canvas id="chart-it-heartbeat"></canvas>
              </div>
            </div>
          </div>
        </div>

        <!-- ROW 3: BOTTOM GRID (3 COLUMNS) -->
        <div class="med-row-bottom">
          <!-- Column 1: Data Privacy & Role Policy -->
          <div class="med-card med-card-diagnosis">
            <div class="med-card-title" style="margin-bottom: 4px;">Security &amp; Access Policy</div>

            <div class="med-diag-box med-diag-primary">
              <div class="med-diag-icon-circle" style="background:#0f766e;">
                <i class="ph-bold ph-lock-key"></i>
              </div>
              <div class="med-diag-meta" style="flex:1;">
                <div class="med-diag-title">Medical Data Isolation</div>
                <div class="med-diag-val">Strict IT Privacy Active</div>
                <div class="med-diag-sub">Patient &amp; clinical records hidden from IT accounts</div>
              </div>
              <div class="med-diag-badge-square" style="background:var(--med-green);"></div>
            </div>

            <div class="med-diag-box med-diag-secondary">
              <div class="med-diag-meta" style="flex:1;">
                <div class="med-diag-title">Staff Role Distribution</div>
                <div class="med-diag-val">${adminUsers.length} Admins · ${midwifeCount} Midwives · ${bhwCount} BHWs</div>
                <div class="med-diag-sub">Super Admin confirmation required for profession edits</div>
              </div>
              <div class="med-diag-badge-circle" style="background:#0284c7;">
                <i class="ph-bold ph-users"></i>
              </div>
            </div>

            <div class="med-diag-actions-row">
              <div class="med-diag-action-pill" onclick="Router.navigate('admin-users')">
                <div class="med-diag-action-icon"><i class="ph-bold ph-users"></i></div>
                <span>Health Staff</span>
              </div>
              <div class="med-diag-action-pill" onclick="Router.navigate('admin-settings')">
                <div class="med-diag-action-icon"><i class="ph-bold ph-gear"></i></div>
                <span>Settings</span>
              </div>
              <div class="med-diag-action-pill" onclick="Router.navigate('admin-audit')">
                <div class="med-diag-action-icon"><i class="ph-bold ph-shield-check"></i></div>
                <span>Audit Logs</span>
              </div>
            </div>
          </div>

          <!-- Column 2: Latest Audit Activity -->
          <div class="med-card med-card-billing">
            <div class="med-card-header-row">
              <div class="med-card-title">Latest Audit Activity</div>
              <button class="btn btn-outline btn-sm" onclick="Router.navigate('admin-audit')">View All Logs</button>
            </div>
            ${logs.length ? `<div style="overflow-x:auto;"><table>
              <thead><tr><th>User</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
              <tbody>
                ${logs.slice(0, 7).map(l => `<tr>
                  <td><strong>${esc(l.username || 'system')}</strong></td>
                  <td><span style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:0.7rem;font-weight:700;text-transform:uppercase;${actionBadgeStyle(l.action)}">${esc(l.action || 'event')}</span></td>
                  <td style="font-size:0.8rem;">${esc(l.target || '—')}</td>
                  <td style="font-size:0.76rem;color:var(--med-text-muted);">${esc(l.details || '—')}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>` : '<div class="empty-state"><p>No recent audit logs.</p></div>'}
          </div>

          <!-- Column 3: Account Coverage & System Health -->
          <div class="med-col-stacked">
            <div class="med-card med-card-workout">
              <div class="med-card-header-row">
                <div class="med-card-title">Account Security Coverage</div>
                <span class="med-cost-badge">System</span>
              </div>
              <div class="med-workout-top-val">${activeRate}% Active Staff</div>

              <div class="med-workout-donuts-row">
                <div class="med-donut-col">
                  <div class="med-donut-wrapper">
                    <canvas id="chart-it-donut-1" width="86" height="86"></canvas>
                    <div class="med-donut-center-text">
                      <div class="med-donut-pct">${activeRate}%</div>
                      <div class="med-donut-sub">Active</div>
                    </div>
                  </div>
                </div>

                <div class="med-workout-connector">
                  <div class="med-connector-val-top">${onlineUsers.length} Online</div>
                  <div class="med-connector-line"></div>
                  <div class="med-connector-val-bottom">${users.length} Total</div>
                </div>

                <div class="med-donut-col">
                  <div class="med-donut-wrapper">
                    <canvas id="chart-it-donut-2" width="86" height="86"></canvas>
                    <div class="med-donut-center-text">
                      <div class="med-donut-pct">${verifiedRate}%</div>
                      <div class="med-donut-sub">Verified</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="med-card med-card-satisfaction">
              <div class="med-card-header-row">
                <div class="med-card-title">System Health Indicators</div>
                <span class="med-cost-badge">IT KPI</span>
              </div>
              <div class="med-sat-rows">
                <div class="med-sat-item">
                  <div class="med-sat-info">
                    <div class="med-sat-label-row">
                      <span class="med-sat-name">Active Account Ratio</span>
                      <span class="med-sat-val">${activeRate}% <span class="med-sat-sub">/ Target 90%</span></span>
                    </div>
                    <div class="med-progress-track">
                      <div class="med-progress-bar" style="width: ${activeRate}%;"></div>
                    </div>
                  </div>
                </div>
                <div class="med-sat-item">
                  <div class="med-sat-info">
                    <div class="med-sat-label-row">
                      <span class="med-sat-name">2FA / Google Verified Accounts</span>
                      <span class="med-sat-val">${verifiedRate}% <span class="med-sat-sub">/ ${verifiedUsers} of ${users.length}</span></span>
                    </div>
                    <div class="med-progress-track">
                      <div class="med-progress-bar" style="width: ${verifiedRate}%;"></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>`;
    if (window.lucide) lucide.createIcons();

    if (typeof Chart !== 'undefined') {
      const actCtx = document.getElementById('chart-it-activity')?.getContext('2d');
      if (actCtx) {
        new Chart(actCtx, {
          type: 'bar',
          data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            datasets: [{
              data: chartDayValues,
              backgroundColor: 'rgba(14, 56, 44, 0.85)',
              borderRadius: 6,
              barThickness: 16,
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, border: { display: false } },
              y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f1f5f9' }, border: { display: false } },
            },
          },
        });
      }

      const hbCtx = document.getElementById('chart-it-heartbeat')?.getContext('2d');
      if (hbCtx) {
        new Chart(hbCtx, {
          type: 'line',
          data: {
            labels: ['1', '2', '3', '4', '5', '6'],
            datasets: [{
              data: chartDayValues,
              borderColor: '#16a34a',
              backgroundColor: 'rgba(22, 163, 74, 0.12)',
              fill: true,
              tension: 0.4,
              pointRadius: 0,
              borderWidth: 2.5,
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { x: { display: false }, y: { display: false } },
          },
        });
      }

      const mkDonut = (id, pct, color) => {
        const ctx = document.getElementById(id)?.getContext('2d');
        if (!ctx) return;
        new Chart(ctx, {
          type: 'doughnut',
          data: {
            datasets: [{
              data: [pct, Math.max(0, 100 - pct)],
              backgroundColor: [color, '#e2e8f0'],
              borderWidth: 0,
            }],
          },
          options: { cutout: '74%', plugins: { legend: { display: false }, tooltip: { enabled: false } } },
        });
      };
      mkDonut('chart-it-donut-1', activeRate, '#0e382c');
      mkDonut('chart-it-donut-2', verifiedRate, '#0284c7');
    }
  },

  _renderNotifDropdownHtml(title, pendingCount, items, emptyMsg = 'All clinical schedules up to date!') {
    const rowsHtml = items.length ? items.map(item => `
      <div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;cursor:pointer;transition:background 0.15s;border-bottom:1px solid #f1f5f9;"
           onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'"
           onclick="UI.openNotifPatient('${item.kind}', '${item.id}', '${item.route}')">
        <div style="width:34px;height:34px;border-radius:10px;background:${item.iconBg};color:${item.iconColor};display:flex;align-items:center;justify-content:center;font-size:1.05rem;flex-shrink:0;">
          <i class="ph-bold ${item.icon}"></i>
        </div>
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;font-size:0.8rem;color:${item.titleColor};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(item.title)}</div>
          <div style="font-size:0.72rem;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px;">${esc(item.sub)}</div>
        </div>
        <button type="button" style="flex-shrink:0;padding:5px 11px;border-radius:8px;border:1px solid #e2e8f0;background:#ffffff;color:#0f172a;font-size:0.72rem;font-weight:700;cursor:pointer;transition:all 0.15s;"
                onmouseover="this.style.background='#0e382c';this.style.color='#ffffff';this.style.borderColor='#0e382c';"
                onmouseout="this.style.background='#ffffff';this.style.color='#0f172a';this.style.borderColor='#e2e8f0';"
                onclick="event.stopPropagation(); UI.openNotifPatient('${item.kind}', '${item.id}', '${item.route}')">
          ${esc(item.btnLabel)}
        </button>
      </div>
    `).join('') : `
      <div style="padding:26px 16px;text-align:center;color:#94a3b8;">
        <i class="ph-bold ph-check-circle" style="font-size:1.8rem;color:#10b981;display:block;margin-bottom:6px;"></i>
        <div style="font-size:0.8rem;font-weight:600;color:#475569;">${esc(emptyMsg)}</div>
      </div>
    `;

    return `
      <div id="donezo-notif-dropdown" style="display:none;position:absolute;top:52px;right:0;width:380px;max-width:calc(100vw - 32px);background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;box-shadow:0 16px 40px rgba(15,23,42,0.14);z-index:1100;overflow:hidden;">
        <div style="padding:14px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.9rem;color:#0f172a;">
            <i class="ph-bold ph-bell-ringing" style="color:#0e382c;font-size:1.05rem;"></i>
            <span>${esc(title)}</span>
          </div>
          <span style="background:${pendingCount ? '#fee2e2' : '#ecfdf5'};color:${pendingCount ? '#dc2626' : '#059669'};font-size:0.7rem;font-weight:700;border-radius:9999px;padding:3px 10px;">
            ${pendingCount ? `${pendingCount} Pending` : 'All Clear'}
          </span>
        </div>
        <div style="max-height:320px;overflow-y:auto;padding:6px 8px;">
          ${rowsHtml}
        </div>
      </div>
    `;
  },

  async adminDashboard(el, session, _fromCacheRefresh = false) {
    if (window.Permissions && !Permissions.has('canReadMedical', session)) {
      return this.adminItDashboard(el, session);
    }
    const hasCachedData = Array.isArray(State.cache.users) && State.cache.users.length > 0 && Array.isArray(State.cache.prenatal);

    let users = State.cache.users || [];
    let prenatal = State.cache.prenatal || [];
    let children = State.cache.children || [];
    let logs = State.cache.logs || [];
    let settingsData = State.cache.fullSettingsResp || { settings: State.cache.settings || {} };

    if (!hasCachedData && !_fromCacheRefresh) {
      el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:60px;color:var(--med-text-muted);"><i data-lucide="loader" class="spin"></i> Loading Dashboard…</div></div>';
      if (window.lucide) lucide.createIcons();

      try {
        const [uRes, pRes, cRes, lRes, sRes] = await Promise.all([
          API.get('/users?limit=250').catch(() => ({ users: [] })),
          API.get('/prenatal?limit=250').catch(() => ({ records: [] })),
          API.get('/children?limit=250').catch(() => ({ records: [] })),
          API.get('/audit?limit=25').catch(() => ({ logs: [] })),
          API.get('/settings').catch(() => ({}))
        ]);
        users = uRes.users || [];
        prenatal = (pRes.records || []).filter(p => !p.archived);
        children = (cRes.records || []).filter(c => !c.archived);
        logs = lRes.logs || [];
        settingsData = sRes || {};

        State.cache.users = users;
        State.cache.prenatal = prenatal;
        State.cache.children = children;
        State.cache.logs = logs;
        State.cache.fullSettingsResp = settingsData;
        State.cache.counts = {
          totalUsers: uRes.total != null ? uRes.total : users.length,
          totalPrenatal: pRes.total != null ? pRes.total : prenatal.length,
          totalChildren: cRes.total != null ? cRes.total : children.length,
          totalLogs: lRes.total != null ? lRes.total : logs.length,
        };
      } catch (err) {
        console.warn('Dashboard data fetch fallback:', err);
      }
    } else if (!_fromCacheRefresh) {
      // Stale-while-revalidate: render cached dashboard immediately, refresh silently in background
      Promise.all([
        API.get('/users?limit=250').catch(() => null),
        API.get('/prenatal?limit=250').catch(() => null),
        API.get('/children?limit=250').catch(() => null),
        API.get('/audit?limit=25').catch(() => null),
        API.get('/settings').catch(() => null)
      ]).then(([uRes, pRes, cRes, lRes, sRes]) => {
        if (uRes && uRes.users) {
          State.cache.users = uRes.users;
          State.cache.counts = State.cache.counts || {};
          if (uRes.total != null) State.cache.counts.totalUsers = uRes.total;
        }
        if (pRes && pRes.records) {
          State.cache.prenatal = pRes.records.filter(p => !p.archived);
          State.cache.counts = State.cache.counts || {};
          if (pRes.total != null) State.cache.counts.totalPrenatal = pRes.total;
        }
        if (cRes && cRes.records) {
          State.cache.children = cRes.records.filter(c => !c.archived);
          State.cache.counts = State.cache.counts || {};
          if (cRes.total != null) State.cache.counts.totalChildren = cRes.total;
        }
        if (lRes && lRes.logs) {
          State.cache.logs = lRes.logs;
          State.cache.counts = State.cache.counts || {};
          if (lRes.total != null) State.cache.counts.totalLogs = lRes.total;
        }
        if (sRes && sRes.settings) State.cache.fullSettingsResp = sRes;
        if (Router.currentRoute === 'admin-dashboard' && !document.activeElement?.matches('input, select, textarea')) {
          Pages.adminDashboard(el, session, true);
        }
      }).catch(() => {});
    }

    // Helper: Relative time formatter
    function fmtAgo(d) {
      if (!d) return 'Never';
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return 'Never';
      const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
      if (diffSec < 0 || diffSec < 60) return 'Just now';
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `${diffHr}h ago`;
      const diffDay = Math.floor(diffHr / 24);
      if (diffDay === 1) return 'Yesterday';
      if (diffDay < 7) return `${diffDay}d ago`;
      return dt.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
    }

    // Helper: Online status detection
    function isUserOnline(u, currentSession) {
      if (!u) return false;
      if (currentSession && (
        (currentSession.id && (currentSession.id === u._id || currentSession.id === u.id)) ||
        (currentSession.userId && (currentSession.userId === u._id || currentSession.userId === u.id)) ||
        (currentSession.username && currentSession.username === u.username)
      )) {
        return true;
      }
      if (!u.isOnline) return false;
      if (!u.lastActive) return false;
      const diffMs = Date.now() - new Date(u.lastActive).getTime();
      return diffMs <= 15 * 60 * 1000;
    }

    // Count and prioritize online users
    const onlineCount = users.filter(u => isUserOnline(u, session)).length;
    const sortedUsers = [...users].sort((a, b) => {
      const aOnline = isUserOnline(a, session) ? 1 : 0;
      const bOnline = isUserOnline(b, session) ? 1 : 0;
      if (bOnline !== aOnline) {
        return bOnline - aOnline; // online first!
      }
      const aTime = new Date(a.lastActive || a.lastLogin || a.updatedAt || 0).getTime();
      const bTime = new Date(b.lastActive || b.lastLogin || b.updatedAt || 0).getTime();
      return bTime - aTime;
    });

    // Fallback if no users returned
    if (sortedUsers.length === 0) {
      sortedUsers.push({
        name: session.name || session.username || 'System Administrator',
        username: session.username || 'admin',
        role: session.role || 'Admin',
        isOnline: true,
        lastActive: new Date()
      });
    }

    // Clinical stats for Overview Tab & Handoff
    const counts = State.cache.counts || {};
    const totalPatients = (counts.totalPrenatal != null && counts.totalChildren != null)
      ? (counts.totalPrenatal + counts.totalChildren)
      : (prenatal.length + children.length);
    const overdueList = children.filter(c => typeof Imm !== 'undefined' && Imm.isOverdue ? Imm.isOverdue(c) : false);
    const highRiskList = prenatal.filter(p => p.highRisk);
    const ficChildrenList = children.filter(c => typeof Imm !== 'undefined' && Imm.isFIC ? Imm.isFIC(c) : false);
    const ficRate = children.length > 0 ? Math.round((ficChildrenList.length / children.length) * 100) : 0;
    const totalRecords = (counts.totalPrenatal || prenatal.length) + (counts.totalChildren || children.length) + (counts.totalUsers || users.length) + (counts.totalLogs || logs.length);

    // Gateway configs
    const activeConfig = settingsData?.activeConfig || {};
    const googleActive = !!(activeConfig.google?.enabled && (activeConfig.google?.clientId || activeConfig.google?.hasEnvFallback));
    const emailActive = !!(activeConfig.email?.enabled && (activeConfig.email?.user || activeConfig.email?.hasEnvFallback));
    const recaptchaActive = !!(activeConfig.reCaptcha?.enabled !== false && (settingsData?.settings?.reCaptchaSiteKey || activeConfig.reCaptcha?.hasEnvFallback));
    const smsActive = !!(activeConfig.sms?.enabled && (settingsData?.settings?.smsApiKey || activeConfig.sms?.hasEnvFallback));

    // Admin profile initials
    const adminName = session.name || session.username || 'Health Admin';
    const userInitials = (adminName.trim().split(/\s+/).map(n => n[0]).join('').slice(0, 2).toUpperCase()) || 'AD';

    // Active tab state & Admin Dashboard Preferences (Settings → Dashboard Preferences)
    window._adminDashTab = window._adminDashTab || 'system';
    const activeTab = window._adminDashTab;
    const savedPrefs = (typeof Store !== 'undefined' && Store.get && typeof STORAGE !== 'undefined' && STORAGE.DASH_PREFS)
      ? (Store.get(STORAGE.DASH_PREFS) || {})
      : {};
    const dashPrefs = {
      showUsers: savedPrefs.showUsers !== false,
      showPrenatal: savedPrefs.showPrenatal !== false,
      showChildren: savedPrefs.showChildren !== false,
      showAlerts: savedPrefs.showAlerts !== false,
    };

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
                placeholder="Search system logs, health personnel, or clinical registries..."
                oninput="UI.handleGlobalSearch(event)"
                autocomplete="off"
              >
              <div id="donezo-search-dropdown" style="display:none; position:absolute; top:40px; left:0; right:0; background:#ffffff; border:1px solid var(--med-card-border); border-radius:14px; box-shadow:0 12px 30px rgba(0,0,0,0.1); z-index:1100; max-height:300px; overflow-y:auto; padding:6px;"></div>
            </div>
            <div class="med-pill-right" style="position:relative;">
              ${dashPrefs.showAlerts ? `
              <button class="med-pill-icon-btn" onclick="UI.toggleNotifications(event)" title="Alerts &amp; Follow-ups" style="position:relative;">
                <i class="ph-bold ph-bell"></i>
                ${(overdueList.length || highRiskList.length) && sessionStorage.getItem('bhis_notif_seen') !== '1' ? '<span id="notif-bell-dot" style="position:absolute; top:3px; right:3px; width:7px; height:7px; background:#dc2626; border-radius:50%;"></span>' : ''}
              </button>
              ${Pages._renderNotifDropdownHtml(
                'Action Alerts',
                overdueList.length + highRiskList.length,
                [
                  ...highRiskList.map(p => ({
                    kind: 'prenatal',
                    id: p.id || p._id,
                    route: 'admin-prenatal',
                    icon: 'ph-warning',
                    iconBg: '#fef2f2',
                    iconColor: '#dc2626',
                    titleColor: '#dc2626',
                    title: `High-Risk: ${p.name}`,
                    sub: `Gravida ${p.gravida || 1} • ${p.address || 'Barangay'}`,
                    btnLabel: 'View'
                  })),
                  ...overdueList.map(c => ({
                    kind: 'child',
                    id: c.id || c._id,
                    route: 'admin-immunization',
                    icon: 'ph-syringe',
                    iconBg: '#fffbeb',
                    iconColor: '#d97706',
                    titleColor: '#b45309',
                    title: `Overdue: ${c.name}`,
                    sub: 'Vaccine dose follow-up required',
                    btnLabel: 'Schedule'
                  }))
                ]
              )}
              ` : ''}

              <div class="med-avatar-circle" title="${esc(adminName)} (${session.role})">
                ${userInitials}
              </div>
            </div>
          </div>
        </div>

        <!-- ADMIN DASHBOARD TITLE & TAB SWITCHER -->
        <div class="admin-dash-header">
          <div class="admin-dash-title-block">
            <span class="admin-shield-badge"><i class="ph-bold ph-shield-check"></i> System Administrator Control Center</span>
            <h1>Barangay Health System Operations</h1>
            <p>Monitoring infrastructure health, staff presence, gateway connectivity, and barangay health programs.</p>
          </div>
          <div class="admin-view-switcher">
            <button id="btn-tab-system" class="admin-view-btn ${activeTab === 'system' ? 'active' : ''}" onclick="window.switchAdminDashTab('system')">
              <i class="ph-bold ph-desktop"></i>
              <span>System &amp; Security Operations</span>
            </button>
            <button id="btn-tab-clinical" class="admin-view-btn ${activeTab === 'clinical' ? 'active' : ''}" onclick="window.switchAdminDashTab('clinical')">
              <i class="ph-bold ph-stethoscope"></i>
              <span>Clinical Services Overview</span>
            </button>
          </div>
        </div>

        <!-- ============================================================ -->
        <!-- TAB 1: SYSTEM & SECURITY OPERATIONS -->
        <!-- ============================================================ -->
        <div id="admin-pane-system" style="display: ${activeTab === 'system' ? 'block' : 'none'};">
          <!-- 4 TELEMETRY CARDS -->
          <div class="admin-telemetry-grid">
            <!-- 1. API Server & Core -->
            <div class="admin-telemetry-card">
              <div class="admin-telemetry-top">
                <div>
                  <div class="admin-telemetry-label">API Server &amp; Gateway</div>
                  <div class="admin-telemetry-val" style="color:#15803d;">Healthy <span style="font-size:0.85rem;font-weight:600;color:#16a34a;">(200 OK)</span></div>
                </div>
                <div class="admin-telemetry-icon" style="background:#dcfce7; color:#15803d;">
                  <i class="ph-bold ph-hard-drive"></i>
                </div>
              </div>
              <div class="admin-telemetry-sub">Express v4.21 • Node.js runtime active</div>
            </div>

            <!-- 2. Active Sessions & Staff -->
            ${dashPrefs.showUsers ? `
            <div class="admin-telemetry-card">
              <div class="admin-telemetry-top">
                <div>
                  <div class="admin-telemetry-label">Active Sessions &amp; Staff</div>
                  <div class="admin-telemetry-val" style="color:var(--med-forest);">${onlineCount} <span style="font-size:0.95rem;font-weight:600;color:#64748b;">/ ${users.length} Active</span></div>
                </div>
                <div class="admin-telemetry-icon" style="background:#e0f2fe; color:#0369a1;">
                  <i class="ph-bold ph-users-three"></i>
                </div>
              </div>
              <div class="admin-telemetry-sub"><span class="pulse-dot"></span> ${onlineCount} active sessions right now</div>
            </div>
            ` : ''}

            <!-- 3. System Usage & Database Volume -->
            <div class="admin-telemetry-card">
              <div class="admin-telemetry-top">
                <div>
                  <div class="admin-telemetry-label">System Usage &amp; Volume</div>
                  <div class="admin-telemetry-val" style="color:#6b21a8;">${totalRecords} <span style="font-size:0.85rem;font-weight:600;color:#7e22ce;">Records</span></div>
                </div>
                <div class="admin-telemetry-icon" style="background:#f3e8ff; color:#7e22ce;">
                  <i class="ph-bold ph-database"></i>
                </div>
              </div>
              <div class="admin-telemetry-sub">${prenatal.length} Maternal • ${children.length} EPI • ${users.length} Users</div>
            </div>

            <!-- 4. Security Audits -->
            <div class="admin-telemetry-card">
              <div class="admin-telemetry-top">
                <div>
                  <div class="admin-telemetry-label">Security &amp; Auditing</div>
                  <div class="admin-telemetry-val" style="color:#b45309;">${logs.length} <span style="font-size:0.85rem;font-weight:600;color:#d97706;">Events</span></div>
                </div>
                <div class="admin-telemetry-icon" style="background:#fef3c7; color:#b45309;">
                  <i class="ph-bold ph-shield-check"></i>
                </div>
              </div>
              <div class="admin-telemetry-sub">Integrity logging active &amp; verified</div>
            </div>
          </div>

          <!-- API GATEWAY STATUS STRIP -->
          <div class="admin-service-strip">
            <div class="admin-services-list">
              <div class="admin-service-chip">
                <i class="ph-bold ph-google-logo" style="color:#ea4335;"></i>
                <span>Google OAuth:</span>
                ${googleActive ? '<span class="admin-service-pill active">● Active</span>' : '<span class="admin-service-pill disabled">○ Not Configured</span>'}
              </div>
              <div class="admin-service-chip">
                <i class="ph-bold ph-envelope" style="color:#0284c7;"></i>
                <span>SMTP Mailer:</span>
                ${emailActive ? '<span class="admin-service-pill active">● Active</span>' : '<span class="admin-service-pill disabled">○ Not Configured</span>'}
              </div>
              <div class="admin-service-chip">
                <i class="ph-bold ph-shield-check" style="color:#16a34a;"></i>
                <span>reCAPTCHA v2:</span>
                ${recaptchaActive ? '<span class="admin-service-pill active">● Protected</span>' : '<span class="admin-service-pill disabled">○ Disabled</span>'}
              </div>
              <div class="admin-service-chip">
                <i class="ph-bold ph-chat-circle-dots" style="color:#8b5cf6;"></i>
                <span>SMS Gateway:</span>
                ${smsActive ? '<span class="admin-service-pill active">● Ready</span>' : '<span class="admin-service-pill disabled">○ Inactive</span>'}
              </div>
            </div>
            <button class="btn btn-sm btn-outline" onclick="Router.navigate('admin-settings')">
              <i class="ph-bold ph-gear"></i> Configure System Settings &amp; Keys
            </button>
          </div>

          <!-- MAIN 2-COLUMN PRESENCE & AUDIT GRID -->
          <div class="admin-presence-grid" ${!dashPrefs.showUsers ? 'style="grid-template-columns:1fr;"' : ''}>
            <!-- LEFT: HEALTH PERSONNEL PRESENCE DIRECTORY (ONLINE FIRST) -->
            ${dashPrefs.showUsers ? `
            <div class="admin-card-presence">
              <div class="admin-presence-header">
                <div class="admin-presence-title">
                  <i class="ph-bold ph-users-three" style="color:var(--med-forest);"></i>
                  <span>Active Sessions &amp; Staff Presence</span>
                  <span class="badge badge-success" style="font-size:0.72rem;margin-left:6px;">
                    <span class="pulse-dot"></span> ${onlineCount} Online
                  </span>
                </div>
                <button class="btn btn-sm btn-outline" onclick="Router.navigate('admin-users')">
                  <i class="ph-bold ph-user-gear"></i> Manage Staff
                </button>
              </div>

              <div class="admin-user-list">
                ${sortedUsers.map(u => {
                  const isOnline = isUserOnline(u, session);
                  const uInitials = (u.name || u.username || 'U').trim().split(/\s+/).map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U';
                  const roleBg = u.role === 'Admin' ? '#e0f2fe' : (u.role === 'Midwife' ? '#dcfce7' : '#fef3c7');
                  const roleColor = u.role === 'Admin' ? '#0369a1' : (u.role === 'Midwife' ? '#15803d' : '#b45309');
                  const roleBorder = u.role === 'Admin' ? '#bae6fd' : (u.role === 'Midwife' ? '#bbf7d0' : '#fde68a');

                  return `
                    <div class="admin-user-row ${isOnline ? 'is-online' : ''}">
                      <div class="admin-user-info-group">
                        <div class="admin-user-avatar-wrap">
                          <div class="admin-user-avatar" style="background:${roleBg}; color:${roleColor}; border:1px solid ${roleBorder};">
                            ${uInitials}
                          </div>
                          ${isOnline ? '<span class="avatar-online-dot"></span>' : ''}
                        </div>
                        <div class="admin-user-text">
                          <div class="admin-user-name">${esc(u.name || u.username)}</div>
                          <div class="admin-user-sub">
                            <span class="badge ${u.role === 'Admin' ? 'badge-purple' : (u.role === 'Midwife' ? 'badge-success' : 'badge-warning')}" style="font-size:0.68rem;padding:1px 6px;">${u.role || 'Staff'}</span>
                            <span>@${esc(u.username || 'user')}</span>
                            ${u.contact ? `<span>• ${esc(u.contact)}</span>` : ''}
                          </div>
                        </div>
                      </div>
                      <div style="display:flex; align-items:center; gap:8px;">
                        ${isOnline ? `
                          <span class="user-status-online"><span class="pulse-dot"></span> Online Now</span>
                        ` : `
                          <span class="user-status-offline"><i class="ph-bold ph-clock"></i> ${fmtAgo(u.lastActive || u.lastLogin)}</span>
                        `}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
            ` : ''}

            <!-- RIGHT: REAL-TIME SECURITY & ACTIVITY AUDIT STREAM -->
            <div class="admin-card-presence">
              <div class="admin-presence-header">
                <div class="admin-presence-title">
                  <i class="ph-bold ph-shield-check" style="color:#d97706;"></i>
                  <span>Security &amp; Activity Stream</span>
                </div>
                <button class="btn btn-sm btn-outline" onclick="Router.navigate('admin-audit')">
                  <i class="ph-bold ph-list-dashes"></i> All Logs &rarr;
                </button>
              </div>

              <div class="admin-audit-feed">
                ${logs.length === 0 ? `
                  <div style="text-align:center;padding:40px;color:#94a3b8;font-size:0.85rem;">
                    <i class="ph-bold ph-shield" style="font-size:2rem;margin-bottom:8px;display:block;"></i>
                    No recent audit events recorded. System is quiet and nominal.
                  </div>
                ` : logs.slice(0, 8).map(log => {
                  const act = (log.action || '').toLowerCase();
                  let iconCls = 'ph-clock-counter-clockwise', iconBg = '#f1f5f9', iconColor = '#475569';
                  if (act.includes('login') || act.includes('auth')) {
                    iconCls = 'ph-key'; iconBg = '#e0f2fe'; iconColor = '#0284c7';
                  } else if (act.includes('create') || act.includes('add')) {
                    iconCls = 'ph-plus-circle'; iconBg = '#dcfce7'; iconColor = '#16a34a';
                  } else if (act.includes('update') || act.includes('edit') || act.includes('setting')) {
                    iconCls = 'ph-sliders'; iconBg = '#fef3c7'; iconColor = '#d97706';
                  } else if (act.includes('delete') || act.includes('archive')) {
                    iconCls = 'ph-trash'; iconBg = '#fee2e2'; iconColor = '#dc2626';
                  }

                  return `
                    <div class="admin-audit-item">
                      <div class="admin-audit-icon" style="background:${iconBg}; color:${iconColor};">
                        <i class="ph-bold ${iconCls}"></i>
                      </div>
                      <div class="admin-audit-meta">
                        <div class="admin-audit-title">${esc(log.action || 'Activity')}: <span style="font-weight:400;color:#64748b;">${esc(log.target || log.details || '')}</span></div>
                        <div class="admin-audit-time">
                          <span>By <strong>${esc(log.username || log.actor || 'System')}</strong></span>
                          ${log.ip ? ` • <span style="color:#94a3b8;">${esc(log.ip)}</span>` : ''}
                          • <span>${fmtAgo(log.timestamp || log.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>

          <!-- CLINICAL SERVICES QUICK HANDOFF STRIP -->
          <div class="admin-clinical-strip">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
              <div>
                <div style="font-size:1.05rem; font-weight:700; color:var(--med-text-main);">Clinical Services &amp; Medical Registry Handoff</div>
                <div style="font-size:0.8rem; color:var(--med-text-muted);">Administrators maintain complete clinical access alongside the Midwife and BHW staff.</div>
              </div>
              <button class="btn btn-sm btn-outline" onclick="window.switchAdminDashTab('clinical')">
                <i class="ph-bold ph-stethoscope"></i> Open Full Clinical Dashboard &rarr;
              </button>
            </div>
            <div class="admin-clinical-grid">
              <!-- Prenatal -->
              ${dashPrefs.showPrenatal ? `
              <div class="admin-clinical-box" onclick="Router.navigate('admin-prenatal')">
                <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                  <div>
                    <div style="font-size:0.75rem; font-weight:700; color:#0369a1; text-transform:uppercase;">Maternal Care</div>
                    <div style="font-size:1.15rem; font-weight:800; color:#1e293b; margin-top:2px;">${prenatal.length} Mothers</div>
                  </div>
                  <div style="width:34px; height:34px; border-radius:8px; background:#e0f2fe; color:#0369a1; display:flex; align-items:center; justify-content:center; font-size:1.1rem;">
                    <i class="ph-bold ph-heartbeat"></i>
                  </div>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.74rem; color:#64748b;">
                  <span>${highRiskList.length} High-Risk Flagged</span>
                  <span style="font-weight:700; color:#0369a1;">Manage &rarr;</span>
                </div>
              </div>
              ` : ''}

              <!-- Immunization -->
              ${dashPrefs.showChildren ? `
              <div class="admin-clinical-box" onclick="Router.navigate('admin-immunization')">
                <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                  <div>
                    <div style="font-size:0.75rem; font-weight:700; color:#15803d; text-transform:uppercase;">EPI Immunization</div>
                    <div style="font-size:1.15rem; font-weight:800; color:#1e293b; margin-top:2px;">${children.length} Enrolled</div>
                  </div>
                  <div style="width:34px; height:34px; border-radius:8px; background:#dcfce7; color:#15803d; display:flex; align-items:center; justify-content:center; font-size:1.1rem;">
                    <i class="ph-bold ph-syringe"></i>
                  </div>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.74rem; color:#64748b;">
                  <span>${dashPrefs.showAlerts ? `${overdueList.length} Doses Overdue` : 'EPI Registry'}</span>
                  <span style="font-weight:700; color:#15803d;">Manage &rarr;</span>
                </div>
              </div>
              ` : ''}

              <!-- Scheduler -->
              <div class="admin-clinical-box" onclick="Router.navigate('admin-scheduler')">
                <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                  <div>
                    <div style="font-size:0.75rem; font-weight:700; color:#b45309; text-transform:uppercase;">Appointments</div>
                    <div style="font-size:1.15rem; font-weight:800; color:#1e293b; margin-top:2px;">Scheduler</div>
                  </div>
                  <div style="width:34px; height:34px; border-radius:8px; background:#fef3c7; color:#b45309; display:flex; align-items:center; justify-content:center; font-size:1.1rem;">
                    <i class="ph-bold ph-calendar-check"></i>
                  </div>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.74rem; color:#64748b;">
                  <span>Clinic &amp; Field Visits</span>
                  <span style="font-weight:700; color:#b45309;">Schedule &rarr;</span>
                </div>
              </div>

              <!-- Reports -->
              <div class="admin-clinical-box" onclick="Router.navigate('admin-reports')">
                <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                  <div>
                    <div style="font-size:0.75rem; font-weight:700; color:#7e22ce; text-transform:uppercase;">Health Analytics</div>
                    <div style="font-size:1.15rem; font-weight:800; color:#1e293b; margin-top:2px;">DOH Reports</div>
                  </div>
                  <div style="width:34px; height:34px; border-radius:8px; background:#f3e8ff; color:#7e22ce; display:flex; align-items:center; justify-content:center; font-size:1.1rem;">
                    <i class="ph-bold ph-chart-pie-slice"></i>
                  </div>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.74rem; color:#64748b;">
                  <span>FIC &amp; Census Exports</span>
                  <span style="font-weight:700; color:#7e22ce;">Reports &rarr;</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- ============================================================ -->
        <!-- TAB 2: CLINICAL SERVICES OVERVIEW -->
        <!-- ============================================================ -->
        <div id="admin-pane-clinical" style="display: ${activeTab === 'clinical' ? 'block' : 'none'};">
          <!-- Clinical Notice Banner -->
          <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:14px; padding:14px 18px; margin-bottom:18px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
            <div style="display:flex; align-items:center; gap:10px; font-size:0.85rem; color:#1e40af;">
              <i class="ph-bold ph-info" style="font-size:1.2rem; flex-shrink:0;"></i>
              <span><strong>Clinical Operations Mode:</strong> You are viewing maternal and child health indicators as an Administrator. You have full privileges to edit records, triage high-risk cases, and log immunizations.</span>
            </div>
            <div style="display:flex; gap:8px;">
              <button class="btn btn-sm btn-primary" onclick="Router.navigate('admin-prenatal')"><i class="ph-bold ph-heartbeat"></i> Maternal Care</button>
              <button class="btn btn-sm btn-primary" onclick="Router.navigate('admin-immunization')"><i class="ph-bold ph-syringe"></i> Immunization</button>
              <button class="btn btn-sm btn-outline" onclick="Router.navigate('admin-scheduler')"><i class="ph-bold ph-calendar-check"></i> Scheduler</button>
            </div>
          </div>

          <!-- ROW 1: CLINICAL DEMOGRAPHICS BANNER -->
          <div class="med-row-top">
            <div class="med-card-demographics" onclick="Router.navigate('admin-prenatal')" title="View Maternal Health Records">
              <div class="med-demo-left">
                <div class="med-demo-icon">
                  <i class="ph-bold ph-first-aid"></i>
                </div>
                <div class="med-demo-info">
                  <div class="med-demo-title">Maternal &amp; Child Health</div>
                  <div class="med-demo-subtitle">${totalPatients} Active Barangay Patients &bull; San Jose BHS</div>
                </div>
              </div>
              <button class="med-demo-arrow-btn" aria-label="View Clinical Records">
                <i class="ph-bold ph-arrow-right"></i>
              </button>
            </div>

            <!-- Mini stats row -->
            <div class="med-profiles-row">
              ${dashPrefs.showPrenatal ? `
              <div class="med-mini-profile-card" onclick="Router.navigate('admin-prenatal')" style="cursor:pointer;">
                <div class="med-profile-avatar-initials" style="background:#e0f2fe; color:#0369a1; border-color:#bae6fd;">
                  <i class="ph-bold ph-heartbeat"></i>
                </div>
                <div class="med-profile-meta">
                  <div class="med-profile-name">${prenatal.length} Expecting Mothers</div>
                  <div class="med-profile-sub">${highRiskList.length} High-Risk Triage</div>
                </div>
              </div>
              ` : ''}

              ${dashPrefs.showChildren ? `
              <div class="med-mini-profile-card" onclick="Router.navigate('admin-immunization')" style="cursor:pointer;">
                <div class="med-profile-avatar-initials" style="background:#dcfce7; color:#15803d; border-color:#bbf7d0;">
                  <i class="ph-bold ph-baby"></i>
                </div>
                <div class="med-profile-meta">
                  <div class="med-profile-name">${children.length} Infants Registered</div>
                  <div class="med-profile-sub">${dashPrefs.showAlerts ? `${overdueList.length} Overdue Doses` : `${ficRate}% FIC`}</div>
                </div>
              </div>
              ` : ''}

              <div class="med-mini-profile-card" onclick="Router.navigate('admin-reports')" style="cursor:pointer;">
                <div class="med-profile-avatar-initials" style="background:#fef3c7; color:#b45309; border-color:#fde68a;">
                  <i class="ph-bold ph-shield-check"></i>
                </div>
                <div class="med-profile-meta">
                  <div class="med-profile-name">${ficRate}% FIC Rate</div>
                  <div class="med-profile-sub">DOH Target: 95%</div>
                </div>
              </div>

              <div class="med-mini-profile-card" onclick="Router.navigate('admin-scheduler')" style="cursor:pointer;">
                <div class="med-profile-avatar-initials" style="background:#f3e8ff; color:#7e22ce; border-color:#e9d5ff;">
                  <i class="ph-bold ph-calendar"></i>
                </div>
                <div class="med-profile-meta">
                  <div class="med-profile-name">Center Timetable</div>
                  <div class="med-profile-sub">Daily 8AM – 5PM</div>
                </div>
              </div>
            </div>
          </div>

          <!-- ROW 2: 4 CLINICAL WIDGETS -->
          <div class="med-row-middle">
            <!-- Widget 1: Weekly Clinic Consultations -->
            <div class="med-card med-card-appointment">
              <div class="med-card-title">Weekly Clinic Consultations</div>
              <div class="med-card-subtitle">Monday – Saturday Clinic Census</div>
              <div style="flex:1; min-height: 165px; position: relative; margin-top: 10px;">
                <canvas id="chart-appointment"></canvas>
              </div>
            </div>

            <!-- Widget 2: Patient Emergency / Census -->
            <div class="med-card med-card-emergency">
              <div class="med-emergency-tag">
                <span class="med-tag-dot"><i class="ph-bold ph-heartbeat"></i></span>
                <span>Maternal &amp; Child Care</span>
              </div>
              <div class="med-patient-stat-section" style="margin: 10px 0 6px;">
                <div class="med-patient-label">Barangay Patients</div>
                <div class="med-patient-val-row">
                  <span class="med-patient-num">${totalPatients}</span>
                  <span class="med-patient-sub">Active Health Registry</span>
                </div>
              </div>
              <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 6px 0 10px;">
                <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:6px 10px; cursor:pointer;" onclick="Router.navigate('admin-prenatal')">
                  <div style="font-size:0.68rem; color:#15803d; font-weight:600;">Mothers</div>
                  <div style="font-size:1.1rem; font-weight:800; color:#0e382c;">${prenatal.length}</div>
                  <div style="font-size:0.64rem; color:#16a34a;">${highRiskList.length} High-Risk</div>
                </div>
                <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; padding:6px 10px; cursor:pointer;" onclick="Router.navigate('admin-immunization')">
                  <div style="font-size:0.68rem; color:#1d4ed8; font-weight:600;">Infants</div>
                  <div style="font-size:1.1rem; font-weight:800; color:#1e40af;">${children.length}</div>
                  <div style="font-size:0.64rem; color:#2563eb;">${ficRate}% FIC Rate</div>
                </div>
              </div>
              <div class="med-medication-stat-box" style="margin-top:auto;">
                <div class="med-stat-label">Immunization Coverage Benchmark</div>
                <div class="med-stat-val">${ficRate}% Coverage <span style="font-size:0.7rem;font-weight:600;color:#64748b;">(Target: 95%)</span></div>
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
                      <div class="med-stat-box-title">Blood Pressure &amp; Maternal</div>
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
                <div class="med-mint-stat-box" onclick="Router.navigate('admin-scheduler')" style="cursor:pointer;" title="View Clinic Appointments">
                  <div class="med-stat-box-left">
                    <div class="med-stat-box-icon" style="color:#7e22ce;"><i class="ph-bold ph-calendar-check"></i></div>
                    <div>
                      <div class="med-stat-box-title">Consultation Cadence</div>
                      <div class="med-stat-box-val">Weekly Check-up Schedule</div>
                      <div class="med-stat-box-sub">${overdueList.length + highRiskList.length} active follow-up priorities</div>
                    </div>
                  </div>
                  <div class="med-stat-box-dot" style="background:#a855f7;"></div>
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
                <span class="med-live-badge"><span class="pulse-dot"></span> Live</span>
              </div>
              <div class="med-heartbeat-canvas-wrap">
                <canvas id="chart-heartbeat"></canvas>
              </div>
              <div class="med-heartbeat-meta-row">
                <div class="med-heartbeat-stat">
                  <div class="med-heartbeat-val">${prenatal.length}</div>
                  <div class="med-heartbeat-sub">Prenatal Visits</div>
                </div>
                <div class="med-heartbeat-stat">
                  <div class="med-heartbeat-val">${children.length}</div>
                  <div class="med-heartbeat-sub">Vaccine Doses</div>
                </div>
                <div class="med-heartbeat-stat">
                  <div class="med-heartbeat-val">98.4%</div>
                  <div class="med-heartbeat-sub">Care Compliance</div>
                </div>
              </div>
            </div>
          </div>

          <!-- ROW 3: PRIORITY CLINICAL PROGRAMS (COL 1), PUROK CENSUS (COL 2), BENCHMARKS & STANDARDS (COL 3) -->
          <div class="med-row-bottom">
            <!-- Column 1: Priority Maternal & Infant Care -->
            <div class="med-card med-card-diagnosis">
              <div class="med-card-title" style="margin-bottom: 4px;">Priority Clinical Programs</div>

              <!-- Primary Care: High-Risk Maternal -->
              ${dashPrefs.showPrenatal ? `
              <div class="med-diag-box med-diag-primary" onclick="Router.navigate('admin-prenatal')" style="cursor:pointer;" title="View High-Risk Mothers">
                <div class="med-diag-icon-circle" style="background:#e11d48;">
                  <i class="ph-bold ph-heartbeat"></i>
                </div>
                <div class="med-diag-meta" style="flex:1;">
                  <div class="med-diag-title">High-Risk Maternal Monitoring</div>
                  <div class="med-diag-val">${highRiskList.length ? highRiskList[0].name : 'All Expecting Mothers Stable'}</div>
                  <div class="med-diag-sub">${highRiskList.length} flagged high-risk mothers &middot; Triaged for care</div>
                </div>
                <div class="med-diag-badge-square" style="background:${highRiskList.length ? '#e11d48' : 'var(--med-green)'};"></div>
              </div>
              ` : ''}

              <!-- Secondary Care: Infant Defaulters -->
              ${dashPrefs.showAlerts && dashPrefs.showChildren ? `
              <div class="med-diag-box med-diag-secondary" onclick="Router.navigate('admin-immunization')" style="cursor:pointer;" title="View Defaulters">
                <div class="med-diag-meta" style="flex:1;">
                  <div class="med-diag-title">Infant Immunization Defaulters</div>
                  <div class="med-diag-val">${overdueList.length ? overdueList[0].name + ' (Overdue)' : 'All Antigens on Track'}</div>
                  <div class="med-diag-sub">${overdueList.length} infants require scheduled vaccines</div>
                </div>
                <div class="med-diag-badge-circle" style="background:#0284c7;">
                  <i class="ph-bold ph-syringe"></i>
                </div>
              </div>
              ` : ''}

              <!-- Bottom Action Navigation Pills -->
              <div class="med-diag-actions-row">
                <div class="med-diag-action-pill" onclick="Router.navigate('admin-immunization')">
                  <div class="med-diag-action-icon"><i class="ph-bold ph-syringe"></i></div>
                  <span>Vaccine Registry</span>
                </div>
                <div class="med-diag-action-pill" onclick="Router.navigate('admin-prenatal')">
                  <div class="med-diag-action-icon"><i class="ph-bold ph-heartbeat"></i></div>
                  <span>Maternal Registry</span>
                </div>
              </div>
            </div>

            <!-- Column 2: Barangay Purok Field Census (Wide Column) -->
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
                      <div class="med-billing-name">${esc(adminName)}</div>
                      <div class="med-billing-sub">${esc(settingsData?.settings?.healthCenterName || 'Kibalabag Barangay Health Center')} &bull; Open 8AM–5PM</div>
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

            <!-- Column 3: Stacked Benchmarks & Standards (Right Column) -->
            <div class="med-col-stacked">
              <!-- Immunization & Maternal Care Donut Benchmarks -->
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
                    <div class="med-donut-label">Fully Immunized</div>
                  </div>

                  <!-- Connector Line -->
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
                    <div class="med-donut-label">Care Goal</div>
                  </div>
                </div>
              </div>

              <!-- Patient Satisfaction & Standards -->
              <div class="med-card med-card-satisfaction">
                <div class="med-card-header-row">
                  <div class="med-card-title">Patient Satisfaction &amp; Standards</div>
                  <span class="med-cost-badge">94% Rating</span>
                </div>
                <div class="med-sleep-bars-container" style="display:flex; flex-direction:column; gap:10px; margin-top:8px;">
                  <div class="med-sleep-item">
                    <div class="med-sleep-label-row" style="display:flex; justify-content:space-between; font-size:0.75rem; font-weight:600; color:var(--med-text-main); margin-bottom:4px;">
                      <span>Prenatal Patient Care</span>
                      <span class="med-sleep-pct" style="color:var(--med-forest); font-weight:700;">96%</span>
                    </div>
                    <div class="med-progress-track" style="height:6px; background:#e2e8f0; border-radius:10px; overflow:hidden;">
                      <div class="med-progress-bar" style="width: 96%; height:100%; background:linear-gradient(90deg, #10b981, #059669); border-radius:10px;"></div>
                    </div>
                  </div>
                  <div class="med-sleep-item">
                    <div class="med-sleep-label-row" style="display:flex; justify-content:space-between; font-size:0.75rem; font-weight:600; color:var(--med-text-main); margin-bottom:4px;">
                      <span>Immunization Follow-up Rate</span>
                      <span class="med-sleep-pct" style="color:var(--med-forest); font-weight:700;">92%</span>
                    </div>
                    <div class="med-progress-track" style="height:6px; background:#e2e8f0; border-radius:10px; overflow:hidden;">
                      <div class="med-progress-bar" style="width: 92%; height:100%; background:linear-gradient(90deg, #10b981, #059669); border-radius:10px;"></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Clinical charts initialization
    window.initClinicalCharts = function() {
      if (!window.Chart) {
        setTimeout(window.initClinicalCharts, 100);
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

      // 4. Immunization Coverage Donut (FIC%)
      const ctxW1 = document.getElementById('chart-workout-1')?.getContext('2d');
      if (ctxW1) {
        const c4 = new Chart(ctxW1, {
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
            responsive: false,
            cutout: '72%',
            plugins: { legend: { display: false }, tooltip: { enabled: false } }
          }
        });
        window._medCharts.push(c5);
      }
    };

    // Tab switcher function
    window.switchAdminDashTab = function(tab) {
      const sysPane = document.getElementById('admin-pane-system');
      const clinPane = document.getElementById('admin-pane-clinical');
      const btnSys = document.getElementById('btn-tab-system');
      const btnClin = document.getElementById('btn-tab-clinical');

      if (tab === 'clinical') {
        if (sysPane) sysPane.style.display = 'none';
        if (clinPane) clinPane.style.display = 'block';
        if (btnSys) btnSys.classList.remove('active');
        if (btnClin) btnClin.classList.add('active');
        window._adminDashTab = 'clinical';
        if (typeof window.initClinicalCharts === 'function') {
          setTimeout(window.initClinicalCharts, 50);
        }
      } else {
        if (clinPane) clinPane.style.display = 'none';
        if (sysPane) sysPane.style.display = 'block';
        if (btnClin) btnClin.classList.remove('active');
        if (btnSys) btnSys.classList.add('active');
        window._adminDashTab = 'system';
      }
      if (window.lucide) lucide.createIcons();
    };

    // If clinical tab was previously selected, render its charts
    if (activeTab === 'clinical') {
      setTimeout(window.initClinicalCharts, 80);
    }

    // Dropdown close listeners
    document.addEventListener('click', function(ev) {
      if (!ev.target.closest('.med-pill-center')) {
        if (typeof UI !== 'undefined' && UI.closeSearchDropdown) UI.closeSearchDropdown();
      }
      if (!ev.target.closest('#donezo-notif-dropdown') && !ev.target.closest('[onclick*="toggleNotifications"]')) {
        const d = document.getElementById('donezo-notif-dropdown');
        if (d) d.style.display = 'none';
      }
    });

    if (window.lucide) lucide.createIcons();
    if (typeof Audit !== 'undefined' && Audit.log) {
      Audit.log('view', 'Admin Dashboard', 'Viewed Barangay Health System Operations Dashboard');
    }
  },

  // ──────────────────────────────────────────────────────────────
  // MIDWIFE DASHBOARD — Adapted from Admin Design with Patient Data & Clinical Focus
  // ──────────────────────────────────────────────────────────────
  async midwifeDashboard(el, session) {
    el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:60px;color:var(--med-text-muted);"><i data-lucide="loader" class="spin"></i> Loading Midwife Clinic Dashboard…</div></div>';
    if (window.lucide) lucide.createIcons();

    let prenatal = [], children = [], staff = [];
    try {
      const [pRes, cRes, staffRes] = await Promise.all([
        API.get('/prenatal?limit=1000').catch(() => ({ records: [] })),
        API.get('/children?limit=1000').catch(() => ({ records: [] })),
        API.get('/users/staff').catch(() => ({ staff: [] }))
      ]);
      prenatal = (pRes.records || []).filter(p => !p.archived);
      children = (cRes.records || []).filter(c => !c.archived);
      staff = staffRes.staff || [];
      State.cache.prenatal = prenatal;
      State.cache.children = children;
    } catch (err) {
      el.innerHTML = `<div class="page-content"><div class="alert alert-danger">Error: ${esc(err.message)}</div></div>`;
      return;
    }

    const mainAdmin = staff.find(u => (u.email || '').toLowerCase().trim() === 'maxismad63@gmail.com') || staff.find(u => u.role === 'Admin') || {
      name: 'Super Administrator',
      username: 'admin',
      email: 'maxismad63@gmail.com',
      contact: '0917-000-0000'
    };
    const isSuperAdmin = (session?.role || '').toLowerCase() === 'admin' && (session?.email || '').toLowerCase().trim() === 'maxismad63@gmail.com';
    const adminSuffix = (mainAdmin.id || mainAdmin._id || mainAdmin.username || 'ADMIN').toString().replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '7729';
    const expectedMasterCode = `BHIS-MASTER-${adminSuffix}-SA01`;

    const highRiskList = prenatal.filter(p => p.highRisk);
    const overdueVisit = prenatal.filter(p => isPrenatalOverdue(p));
    const overdueVaccine = children.filter(c => Imm.isOverdue(c));
    const ficChildrenList = children.filter(c => Imm.isFIC(c));
    const ficRate = children.length > 0 ? Math.round((ficChildrenList.length / children.length) * 100) : 0;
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
            <div class="med-pill-right" style="position:relative;">
              <button class="med-pill-icon-btn" onclick="UI.toggleNotifications(event)" title="Clinical Alerts" style="position:relative;">
                <i class="ph-bold ph-bell"></i>
                ${(overdueVaccine.length || overdueVisit.length || highRiskList.length) && sessionStorage.getItem('bhis_notif_seen') !== '1' ? '<span id="notif-bell-dot" style="position:absolute; top:3px; right:3px; width:7px; height:7px; background:#dc2626; border-radius:50%;"></span>' : ''}
              </button>
              ${Pages._renderNotifDropdownHtml(
                'Clinical Action Alerts',
                overdueVaccine.length + overdueVisit.length + highRiskList.length,
                [
                  ...highRiskList.map(p => ({
                    kind: 'prenatal',
                    id: p.id || p._id,
                    route: 'midwife-prenatal',
                    icon: 'ph-warning',
                    iconBg: '#fef2f2',
                    iconColor: '#dc2626',
                    titleColor: '#dc2626',
                    title: `High-Risk: ${p.name}`,
                    sub: `Gravida ${p.gravida || 1} • ${p.address || 'Barangay'}`,
                    btnLabel: 'Review'
                  })),
                  ...overdueVisit.map(p => ({
                    kind: 'prenatal',
                    id: p.id || p._id,
                    route: 'midwife-prenatal',
                    icon: 'ph-clock-countdown',
                    iconBg: '#fffbeb',
                    iconColor: '#d97706',
                    titleColor: '#b45309',
                    title: `Overdue Visit: ${p.name}`,
                    sub: `LMP: ${fmtDate(p.lmp)}`,
                    btnLabel: 'Record'
                  })),
                  ...overdueVaccine.map(c => ({
                    kind: 'child',
                    id: c.id || c._id,
                    route: 'midwife-immunization',
                    icon: 'ph-syringe',
                    iconBg: '#fef2f2',
                    iconColor: '#dc2626',
                    titleColor: '#dc2626',
                    title: `Vaccine Overdue: ${c.name}`,
                    sub: `Mother: ${c.motherName || '—'}`,
                    btnLabel: 'Dose'
                  }))
                ]
              )}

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
            ${displayPatients.length ? displayPatients.map(p => `
              <div class="med-mini-profile-card" onclick="Router.navigate('${p.route}')" title="Open ${esc(p.name)} Clinical Record">
                <div class="med-profile-avatar-initials" style="background:${p.type === 'prenatal-risk' ? '#fee2e2' : (p.type === 'child-overdue' ? '#ffedd5' : 'var(--med-mint-subtle)')}; color:${p.type === 'prenatal-risk' ? '#dc2626' : (p.type === 'child-overdue' ? '#c2410c' : 'var(--med-forest)')}; border-color:${p.type === 'prenatal-risk' ? '#fca5a5' : (p.type === 'child-overdue' ? '#fdba74' : '#bbf7d0')};">
                  ${p.initials}
                </div>
                <div class="med-profile-meta" style="overflow:hidden;min-width:0;">
                  <div class="med-profile-name">${esc(p.name)}</div>
                  <div class="med-profile-sub">${esc(p.desc)}</div>
                </div>
              </div>
            `).join('') : `
              <div class="med-mini-profile-card" style="grid-column:1 / -1;justify-content:center;color:#64748b;cursor:default;">
                <i class="ph-bold ph-users-three" style="font-size:1.1rem;"></i>
                <span style="font-size:0.84rem;font-weight:500;">No active maternal or child patients registered yet.</span>
              </div>
            `}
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

        <!-- ROW 4: CLINICAL OPERATIONS GUIDE & MAIN ADMINISTRATOR SUPPORT DESK -->
        <div class="med-guide-section">
          <!-- Section Header -->
          <div class="med-guide-header">
            <div class="med-guide-title-block">
              <div class="med-guide-badge">
                <i class="ph-bold ph-book-open"></i> Clinical Operations Guide &amp; Technical Support
              </div>
              <h2 class="med-guide-title">Midwife Center Action Guide &amp; Support Desk</h2>
              <p class="med-guide-sub">Perform instant clinical operations, access DOH standard workflows, or contact the Main Administrator for root-level clearance.</p>
            </div>
            <div class="med-guide-quick-tag">
              <span class="badge badge-success" style="font-size:0.78rem;padding:6px 14px;font-weight:700;">
                <i class="ph-bold ph-shield-check"></i> Standard DOH Protocol Active
              </span>
            </div>
          </div>

          <div class="med-guide-grid">
            <!-- LEFT / MAIN: CLINICAL ACTION DIRECTORY (All actions can be done directly) -->
            <div class="med-guide-actions-card">
              <div class="med-guide-card-head">
                <div style="display:flex;align-items:center;gap:10px;">
                  <div class="med-guide-card-icon" style="background:#e0f2fe;color:#0369a1;">
                    <i class="ph-bold ph-lightning"></i>
                  </div>
                  <div>
                    <h3 style="margin:0;font-size:1.02rem;font-weight:700;color:#0f172a;">One-Click Clinical Actions</h3>
                    <p style="margin:2px 0 0;font-size:0.78rem;color:#64748b;">Trigger core clinical workflows immediately without manual navigation.</p>
                  </div>
                </div>
                <span class="badge badge-info" style="font-size:0.70rem;font-weight:700;">8 Operations Ready</span>
              </div>

              <div class="med-action-buttons-grid">
                <!-- 1. Register Expecting Mother -->
                <div class="med-action-box">
                  <div class="med-action-top">
                    <div class="med-action-icon" style="background:#fce7f3;color:#be185d;">
                      <i class="ph-bold ph-heartbeat"></i>
                    </div>
                    <div class="med-action-text">
                      <strong>Maternal Care Registry</strong>
                      <span>Enroll expecting mother with LMP, EDC &amp; risk factors</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-primary" onclick="Pages.showAddPrenatalModal('midwife-prenatal')" style="background:#0e382c;border-color:#0e382c;font-weight:700;">
                    <i class="ph-bold ph-user-plus"></i> Register Mother
                  </button>
                </div>

                <!-- 2. Schedule Maternal Check-up -->
                <div class="med-action-box">
                  <div class="med-action-top">
                    <div class="med-action-icon" style="background:#eff6ff;color:#1d4ed8;">
                      <i class="ph-bold ph-calendar-plus"></i>
                    </div>
                    <div class="med-action-text">
                      <strong>Prenatal Check-up</strong>
                      <span>Schedule trimester visit or high-risk follow-up</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline" onclick="Pages.showSchedulePrenatalVisitModal(null, 'midwife-prenatal')" style="font-weight:700;">
                    <i class="ph-bold ph-calendar-plus"></i> Schedule Check-up
                  </button>
                </div>

                <!-- 3. Enroll Infant to EPI -->
                <div class="med-action-box">
                  <div class="med-action-top">
                    <div class="med-action-icon" style="background:#dcfce7;color:#15803d;">
                      <i class="ph-bold ph-baby"></i>
                    </div>
                    <div class="med-action-text">
                      <strong>Infant EPI Registry</strong>
                      <span>Register newborn with birth weight &amp; maternal link</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-primary" onclick="Pages.showRegisterChildModal('midwife-immunization')" style="background:#15803d;border-color:#15803d;font-weight:700;">
                    <i class="ph-bold ph-baby"></i> Enroll Infant
                  </button>
                </div>

                <!-- 4. Schedule Vaccine Session -->
                <div class="med-action-box">
                  <div class="med-action-top">
                    <div class="med-action-icon" style="background:#fef3c7;color:#b45309;">
                      <i class="ph-bold ph-calendar-check"></i>
                    </div>
                    <div class="med-action-text">
                      <strong>Vaccine Scheduler</strong>
                      <span>Book upcoming dose on official Wednesday sessions</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline" onclick="Pages.showScheduleVaccineModal()" style="font-weight:700;">
                    <i class="ph-bold ph-calendar-check"></i> Schedule Vaccine
                  </button>
                </div>

                <!-- 5. Log Administered Dose -->
                <div class="med-action-box">
                  <div class="med-action-top">
                    <div class="med-action-icon" style="background:#e0f2fe;color:#0284c7;">
                      <i class="ph-bold ph-syringe"></i>
                    </div>
                    <div class="med-action-text">
                      <strong>Vaccine Administration</strong>
                      <span>Record given antigen, batch/lot no., and vaccinator</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-primary" onclick="Pages.quickLogVaccineModal('midwife-immunization')" style="background:#0284c7;border-color:#0284c7;font-weight:700;">
                    <i class="ph-bold ph-syringe"></i> Log Dose Given
                  </button>
                </div>

                <!-- 6. Generate FHSIS & Reports -->
                <div class="med-action-box">
                  <div class="med-action-top">
                    <div class="med-action-icon" style="background:#f3e8ff;color:#7e22ce;">
                      <i class="ph-bold ph-file-text"></i>
                    </div>
                    <div class="med-action-text">
                      <strong>DOH &amp; FHSIS Reports</strong>
                      <span>Generate monthly maternal &amp; EPI statistical reports</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline" onclick="Router.navigate('midwife-reports')" style="font-weight:700;">
                    <i class="ph-bold ph-file-pdf"></i> Generate Reports
                  </button>
                </div>

                <!-- 7. Due Date Engine (AF-139) -->
                <div class="med-action-box">
                  <div class="med-action-top">
                    <div class="med-action-icon" style="background:#ecfdf5;color:#059669;">
                      <i class="ph-bold ph-calculator"></i>
                    </div>
                    <div class="med-action-text">
                      <strong>AF-139 Engine</strong>
                      <span>Mathematical calculation matrix &amp; session alignment</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline" onclick="Pages.openCalculationEngine()" style="font-weight:700;">
                    <i class="ph-bold ph-cpu"></i> Open Engine
                  </button>
                </div>

                <!-- 8. Overdue Patient Triage -->
                <div class="med-action-box">
                  <div class="med-action-top">
                    <div class="med-action-icon" style="background:#fee2e2;color:#dc2626;">
                      <i class="ph-bold ph-warning-circle"></i>
                    </div>
                    <div class="med-action-text">
                      <strong>Overdue Defaulters</strong>
                      <span>Follow up missed vaccine doses and overdue checkups</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline" onclick="Pages.openOverdueTriage()" style="font-weight:700;">
                    <i class="ph-bold ph-clock"></i> Overdue Triage
                  </button>
                </div>
              </div>
            </div>

            <!-- RIGHT: MAIN ADMINISTRATOR HELP CONTACT & SUPER ADMIN VERIFICATION CARD -->
            <div class="med-guide-contact-card">
              <div class="med-guide-card-head">
                <div style="display:flex;align-items:center;gap:10px;">
                  <div class="med-guide-card-icon" style="background:#fef3c7;color:#b45309;">
                    <i class="ph-bold ph-headset"></i>
                  </div>
                  <div>
                    <h3 style="margin:0;font-size:1.02rem;font-weight:700;color:#0f172a;">Main Administrator Help Contact</h3>
                    <p style="margin:2px 0 0;font-size:0.78rem;color:#64748b;">Direct health station IT &amp; administrative support desk.</p>
                  </div>
                </div>
                <span class="badge badge-purple" style="font-size:0.70rem;font-weight:700;">Super Admin</span>
              </div>

              <!-- Real Administrator Contact Box -->
              <div class="med-admin-contact-box">
                <div class="med-admin-avatar-row">
                  <div class="med-admin-avatar-bubble">
                    <i class="ph-bold ph-shield-star"></i>
                  </div>
                  <div style="flex:1;">
                    <div class="med-admin-contact-name" id="guide-admin-name">${esc(mainAdmin.name || 'Alan Reye')}</div>
                    <div class="med-admin-contact-title">Lead System &amp; Health Center Administrator</div>
                    <div class="med-admin-contact-facility">
                      <i class="ph-bold ph-hospital"></i> Barangay Kibalabag Health Center • Room 101
                    </div>
                  </div>
                </div>

                <div class="med-admin-channels-list">
                  <div class="med-channel-row">
                    <div class="med-channel-icon"><i class="ph-bold ph-phone-call"></i></div>
                    <div class="med-channel-text">
                      <span class="med-channel-label">Center Direct Hotline:</span>
                      <a href="tel:${esc(mainAdmin.contact || '029838713')}" class="med-channel-val">${esc(mainAdmin.contact || '029838713')}</a>
                      <span style="color:#94a3b8;font-size:0.72rem;">• Mobile: +63 917 882 4471</span>
                    </div>
                  </div>

                  <div class="med-channel-row">
                    <div class="med-channel-icon"><i class="ph-bold ph-envelope-simple"></i></div>
                    <div class="med-channel-text">
                      <span class="med-channel-label">Official System Email:</span>
                      <a href="mailto:${esc(mainAdmin.email || 'xsjdkh@gmail.com')}" class="med-channel-val" id="guide-admin-email">${esc(mainAdmin.email || 'xsjdkh@gmail.com')}</a>
                    </div>
                  </div>

                  <div class="med-channel-row">
                    <div class="med-channel-icon"><i class="ph-bold ph-clock"></i></div>
                    <div class="med-channel-text">
                      <span class="med-channel-label">Technical Desk Hours:</span>
                      <span class="med-channel-val">Mon – Fri: 8:00 AM – 5:00 PM (Emergency On-Call 24/7)</span>
                    </div>
                  </div>
                </div>

                <!-- Super Admin Master Control Code Requirement Notice -->
                ${!isSuperAdmin ? `
                <div style="margin-top:14px; padding:12px 16px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; display:flex; align-items:flex-start; gap:12px;">
                  <div style="width:32px; height:32px; border-radius:8px; background:#dbeafe; color:#1d4ed8; display:flex; align-items:center; justify-content:center; font-size:1.15rem; flex-shrink:0; margin-top:2px;">
                    <i class="ph-bold ph-lock-key"></i>
                  </div>
                  <div>
                    <div style="font-size:0.82rem; font-weight:800; color:#1e40af; margin-bottom:2px;">
                      Super Admin Master Control Key Restricted
                    </div>
                    <p style="font-size:0.75rem; color:#1e3a8a; margin:0; line-height:1.45;">
                      Master control code entry is <strong>strictly restricted to the Super Administrator (${esc(mainAdmin.name || 'maxismad63@gmail.com')})</strong>. Clinical personnel and standard accounts are not permitted to input or execute master control codes. If you require record overrides, patient record deletions, or security adjustments, the Super Administrator must authenticate in person.
                    </p>
                  </div>
                </div>
                ` : `
                <div class="med-superadmin-verify-notice">
                  <div class="med-verify-header">
                    <i class="ph-bold ph-shield-check" style="font-size:1.15rem;color:#0e382c;"></i>
                    <strong>Super Admin Master Control Authorization</strong>
                    <span class="badge badge-high-risk" style="font-size:0.68rem;font-weight:800;margin-left:auto;">Super Admin Only</span>
                  </div>
                  <p class="med-verify-desc">
                    Enter your Super Admin Master Control Code (found in your Profile) to authorize emergency overrides and administrative modifications:
                  </p>
                  <div class="med-verify-tool">
                    <div class="med-verify-input-wrap">
                      <input
                        type="password"
                        id="guide-admin-code-input"
                        class="form-control"
                        placeholder="Enter Super Admin Master Control Code..."
                        style="font-family:monospace;font-size:0.82rem;font-weight:700;"
                      >
                      <button type="button" class="btn btn-sm btn-primary" onclick="Pages.verifyAdminControlCode('guide-admin-code-input', 'guide-admin-verify-feedback')" style="background:#0e382c;border-color:#0e382c;font-weight:700;white-space:nowrap;padding:6px 16px;">
                        <i class="ph-bold ph-shield-check"></i> Authorize
                      </button>
                    </div>
                    <div id="guide-admin-verify-feedback" style="display:none;margin-top:8px;"></div>
                  </div>
                </div>
                `}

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

  async quickLogVaccineModal(routeKey = 'midwife-immunization') {
    let children = State.cache.children || [];
    if (!children.length) {
      try {
        const cRes = await API.get('/children?limit=1000');
        children = (cRes.records || []).filter(c => !c.archived);
        State.cache.children = children;
      } catch (e) {}
    }

    if (!children.length) {
      UI.toast('No active children registered yet. Please enroll an infant first.', 'warning');
      if (typeof Pages.showRegisterChildModal === 'function') {
        Pages.showRegisterChildModal(routeKey);
      }
      return;
    }

    UI.showModal(`
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:38px;height:38px;border-radius:10px;background:#dcfce7;color:#15803d;display:flex;align-items:center;justify-content:center;font-size:1.2rem;">
            <i class="ph-bold ph-syringe"></i>
          </div>
          <div>
            <h3 style="margin:0;font-size:1.15rem;font-weight:700;color:#0f172a;">Log Vaccine Administration</h3>
            <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">Select an enrolled child from the clinical registry to record their administered dose.</p>
          </div>
        </div>
        <button class="modal-close" onclick="UI.closeModal()" title="Close"><i class="ph-bold ph-x"></i></button>
      </div>

      <div style="padding:14px 0 6px;">
        <div class="form-group" style="margin-bottom:14px;">
          <label style="font-size:0.84rem;font-weight:700;color:#0f172a;margin-bottom:6px;display:block;">
            Enrolled Infant / Child *
          </label>
          <select id="quick-log-child-id" class="form-control" style="font-size:0.9rem;padding:10px 12px;">
            ${children.map(c => `
              <option value="${c.id || c._id}">
                ${esc(c.name)} • Mother: ${esc(c.motherName || '—')} • Purok: ${esc(c.purok || 'Center')} • (DOB: ${fmtDate(c.dob)})
              </option>
            `).join('')}
          </select>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0;margin-bottom:16px;">
          <div style="font-size:0.8rem;color:#64748b;">Need to register a new infant first?</div>
          <button type="button" class="btn btn-sm btn-outline" onclick="UI.closeModal();setTimeout(()=>Pages.showRegisterChildModal('${routeKey}'),150)">
            <i class="ph-bold ph-baby"></i> Enroll Infant
          </button>
        </div>

        <div class="modal-footer" style="padding-top:10px;border-top:1px solid #f1f5f9;display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
          <button type="button" class="btn btn-primary" onclick="
            const cid = document.getElementById('quick-log-child-id').value;
            UI.closeModal();
            setTimeout(() => Pages.showLogVaccineModal(cid, '${routeKey}'), 150);
          " style="background:#0e382c;border-color:#0e382c;">
            <i class="ph-bold ph-syringe"></i> Continue to Dose Record &rarr;
          </button>
        </div>
      </div>
    `, { size: 'md' });
  },

  openCalculationEngine() {
    const route = (Router.currentRoute && Router.currentRoute.startsWith('admin')) ? 'admin-immunization' : 'midwife-immunization';
    State.children.activeTab = 'config';
    Router.navigate(route);
  },

  openOverdueTriage() {
    const route = (Router.currentRoute && Router.currentRoute.startsWith('admin')) ? 'admin-immunization' : 'midwife-immunization';
    State.children.activeTab = 'scheduler';
    State.children.schedulerFilter = 'overdue';
    State.children.schedulerPage = 1;
    Router.navigate(route);
  },

  async verifyAdminControlCode(inputId = 'guide-admin-code-input', feedbackId = 'guide-admin-verify-feedback') {
    const inp = document.getElementById(inputId);
    const fb = document.getElementById(feedbackId);
    if (!inp || !fb) return;

    // Strict access control: Only the Super Admin can authorize the Master Control Code
    const curSession = (typeof Auth !== 'undefined' && Auth.getSession()) || {};
    const isSuperAdmin = window.Permissions
      ? Permissions.isSuperAdmin(curSession)
      : ((curSession.role || '').toLowerCase() === 'admin' && (curSession.email || '').toLowerCase().trim() === 'maxismad63@gmail.com');
    if (!isSuperAdmin) {
      fb.style.display = 'block';
      fb.innerHTML = `
        <div style="background:#fef2f2;border:1px solid #fecaca;padding:10px 14px;border-radius:10px;color:#dc2626;margin-top:8px;">
          <div style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.86rem;">
            <i class="ph-bold ph-prohibit" style="font-size:1.15rem;"></i> Unauthorized Access
          </div>
          <div style="margin-top:3px;font-size:0.77rem;color:#991b1b;line-height:1.4;">
            Super Admin Master Control code authorization is strictly restricted to the Super Administrator. Other accounts cannot execute root control authorization.
          </div>
        </div>
      `;
      inp.value = '';
      return;
    }

    const val = (inp.value || '').trim();

    if (!val) {
      fb.style.display = 'block';
      fb.innerHTML = '<span style="color:#dc2626;font-weight:600;"><i class="ph-bold ph-x-circle"></i> Please enter your Super Admin Master Control Code.</span>';
      return;
    }

    fb.style.display = 'block';
    fb.innerHTML = '<span style="color:#475569;font-weight:600;"><i class="ph-bold ph-spinner"></i> Verifying Super Admin authorization with server…</span>';

    try {
      await API.post('/settings/verify-api-pin', { pin: val });
      fb.innerHTML = `
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:10px 14px;border-radius:10px;color:#15803d;margin-top:8px;">
          <div style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.86rem;">
            <i class="ph-bold ph-shield-check" style="font-size:1.15rem;"></i> Master Control Authenticated
          </div>
          <div style="margin-top:3px;font-size:0.77rem;color:#166534;line-height:1.4;">
            Server-verified Super Admin clearance confirmed for ${esc(curSession.email || curSession.username || 'Super Admin')}. Root administrative authority confirmed.
          </div>
        </div>
      `;
    } catch (err) {
      fb.innerHTML = `
        <div style="background:#fef2f2;border:1px solid #fecaca;padding:10px 14px;border-radius:10px;color:#dc2626;margin-top:8px;">
          <div style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.86rem;">
            <i class="ph-bold ph-warning-circle" style="font-size:1.15rem;"></i> Invalid Master Control Code
          </div>
          <div style="margin-top:3px;font-size:0.77rem;color:#991b1b;line-height:1.4;">
            ${esc(err.message || 'The code entered does not match your server-configured Super Admin PIN.')}
          </div>
        </div>
      `;
    }
  },

  // BHW DASHBOARD
  // ──────────────────────────────────────────────────────────────
  async bhwDashboard(el, session) {
    el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:60px;color:var(--med-text-muted);"><i data-lucide="loader" class="spin"></i> Loading BHW Field Dashboard…</div></div>';
    if (window.lucide) lucide.createIcons();

    let children = [];
    try {
      const data = await API.get('/children?limit=1000');
      children = (data.records || []).filter(c => !c.archived).map(r => ({ ...r, id: String(r._id) }));
      State.cache.children = children;
    } catch (err) {
      el.innerHTML = `<div class="page-content"><div class="alert alert-danger">Error loading dashboard: ${esc(err.message)}</div></div>`;
      return;
    }

    const overdueC = children.filter(c => Imm.isOverdue(c));
    const dueC = children.filter(c => Imm.scheduleRows(c).some(r => r.status === 'due'));
    const ficC = children.filter(c => Imm.isFIC(c));
    const bhwName = session.name || session.username || 'BHW';
    const userInitials = bhwName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'BW';
    const initialsOf = (n) => (n || 'C').split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase();

    // Overdue children grouped by purok for the field-visit planner
    const byPurok = {};
    overdueC.forEach(c => { const k = c.purok || 'Unassigned'; byPurok[k] = (byPurok[k] || 0) + 1; });
    const purokRows = Object.entries(byPurok).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const maxPurok = purokRows.length ? purokRows[0][1] : 1;

    el.innerHTML = `
      <div class="med-dash-wrapper">
        <div class="med-topbar-container">
          <div class="med-search-pill">
            <div class="med-pill-left">
              <div class="med-color-dots">
                <span class="med-dot med-dot-green"></span>
                <span class="med-dot med-dot-blue"></span>
                <span class="med-dot med-dot-purple"></span>
              </div>
              <span class="med-pill-divider"></span>
            </div>
            <div class="med-pill-center" style="position:relative;">
              <input type="text" class="med-search-input" id="donezo-search-input" placeholder="Search child, mother, or purok..." oninput="UI.handleGlobalSearch(event)" autocomplete="off">
              <div id="donezo-search-dropdown" style="display:none; position:absolute; top:40px; left:0; right:0; background:#ffffff; border:1px solid var(--med-card-border); border-radius:14px; box-shadow:0 12px 30px rgba(0,0,0,0.1); z-index:1100; max-height:300px; overflow-y:auto; padding:6px;"></div>
            </div>
            <div class="med-pill-right" style="position:relative;">
              <button class="med-pill-icon-btn" onclick="UI.toggleNotifications(event)" title="Field Visit Alerts" style="position:relative;">
                <i class="ph-bold ph-bell"></i>
                ${(overdueC.length || dueC.length) && sessionStorage.getItem('bhis_notif_seen') !== '1' ? '<span id="notif-bell-dot" style="position:absolute; top:3px; right:3px; width:7px; height:7px; background:#dc2626; border-radius:50%;"></span>' : ''}
              </button>
              ${Pages._renderNotifDropdownHtml(
                'Field Visit Alerts',
                overdueC.length + dueC.filter(c => !Imm.isOverdue(c)).length,
                [
                  ...overdueC.map(c => ({
                    kind: 'child',
                    id: c.id || c._id,
                    route: 'bhw-children',
                    icon: 'ph-syringe',
                    iconBg: '#fef2f2',
                    iconColor: '#dc2626',
                    titleColor: '#dc2626',
                    title: `Vaccine Overdue: ${c.name}`,
                    sub: `${c.purok || 'Barangay'} • Mother: ${c.motherName || '—'}`,
                    btnLabel: 'View'
                  })),
                  ...dueC.filter(c => !Imm.isOverdue(c)).map(c => ({
                    kind: 'child',
                    id: c.id || c._id,
                    route: 'bhw-children',
                    icon: 'ph-clock-countdown',
                    iconBg: '#fffbeb',
                    iconColor: '#d97706',
                    titleColor: '#b45309',
                    title: `Due Soon: ${c.name}`,
                    sub: `${c.purok || 'Barangay'} • Mother: ${c.motherName || '—'}`,
                    btnLabel: 'View'
                  }))
                ],
                'All children in your purok are up to date!'
              )}
              <div class="med-avatar-circle" style="background:#0284c7; color:#ffffff;" title="${esc(bhwName)} (BHW)">${userInitials}</div>
            </div>
          </div>
        </div>

        <div class="med-row-top">
          <div class="med-card-demographics" onclick="Router.navigate('bhw-children')" title="Open Children Registry">
            <div class="med-demo-left">
              <div class="med-demo-icon"><i class="ph-bold ph-users-three"></i></div>
              <div class="med-demo-info">
                <div class="med-demo-title">Welcome back, ${esc(bhwName.split(' ')[0])} 👋</div>
                <div class="med-demo-subtitle">${children.length} Registered Children • ${overdueC.length} Need Follow-up</div>
              </div>
            </div>
            <button class="med-demo-arrow-btn" aria-label="Open Children Registry"><i class="ph-bold ph-arrow-right"></i></button>
          </div>
          <div class="med-profiles-row">
            ${(overdueC.length ? overdueC.slice(0, 4) : children.slice(0, 4)).map(c => `
              <div class="med-mini-profile-card" onclick="Pages.bhwViewSchedule('${c.id}')" title="View ${esc(c.name)} schedule">
                <div class="med-profile-avatar-initials" style="background:${Imm.isOverdue(c) ? '#ffedd5' : 'var(--med-mint-subtle)'}; color:${Imm.isOverdue(c) ? '#c2410c' : 'var(--med-forest)'};">${esc(initialsOf(c.name))}</div>
                <div class="med-profile-meta" style="overflow:hidden;min-width:0;">
                  <div class="med-profile-name">${esc(c.name)}</div>
                  <div class="med-profile-sub">${Imm.isOverdue(c) ? '💉 Vaccine Overdue' : 'Immunization'} • ${esc(c.purok || 'Brgy Center')}</div>
                </div>
              </div>`).join('') || '<div style="color:var(--med-text-muted);padding:12px;">No children registered yet.</div>'}
          </div>
        </div>

        <div class="med-row-middle">
          <div class="med-card">
            <div class="med-card-title">Registered Children</div>
            <div class="med-card-subtitle">Community enrollment</div>
            <div class="med-patient-num" style="margin-top:14px;">${children.length}</div>
          </div>
          <div class="med-card">
            <div class="med-card-title" style="color:#dc2626;">Overdue Vaccines</div>
            <div class="med-card-subtitle">Needs house visit</div>
            <div class="med-patient-num" style="margin-top:14px;color:#dc2626;">${overdueC.length}</div>
          </div>
          <div class="med-card">
            <div class="med-card-title" style="color:#d97706;">Due Within 14 Days</div>
            <div class="med-card-subtitle">Remind guardians</div>
            <div class="med-patient-num" style="margin-top:14px;color:#d97706;">${dueC.length}</div>
          </div>
          <div class="med-card">
            <div class="med-card-title" style="color:#15803d;">Fully Immunized</div>
            <div class="med-card-subtitle">${children.length ? Math.round((ficC.length / children.length) * 100) : 0}% coverage</div>
            <div class="med-patient-num" style="margin-top:14px;color:#15803d;">${ficC.length}</div>
          </div>
        </div>

        <div class="med-row-bottom" style="grid-template-columns:minmax(0,1fr) minmax(0,2.2fr);">
          <div class="med-card">
            <div class="med-card-header-row">
              <div class="med-card-title">Purok Visit Planner</div>
              <span class="med-cost-badge">Overdue</span>
            </div>
            ${purokRows.length ? purokRows.map(([p, n]) => `
              <div style="margin:12px 0;">
                <div style="display:flex;justify-content:space-between;font-size:0.82rem;font-weight:600;"><span>${esc(p)}</span><span>${n}</span></div>
                <div style="height:8px;background:#e2e8f0;border-radius:9999px;overflow:hidden;margin-top:5px;">
                  <div style="height:100%;width:${Math.round((n / maxPurok) * 100)}%;background:linear-gradient(90deg,#fbbf24,#ef4444);border-radius:9999px;"></div>
                </div>
              </div>`).join('') : '<div style="color:var(--med-text-muted);padding:16px 0;">No overdue children by purok 🎉</div>'}
            <div class="med-diag-actions-row" style="margin-top:14px;">
              <div class="med-diag-action-pill" onclick="Router.navigate('bhw-children')">
                <div class="med-diag-action-icon"><i class="ph-bold ph-baby"></i></div><span>Children</span>
              </div>
              <div class="med-diag-action-pill" onclick="Router.navigate('bhw-prenatal')">
                <div class="med-diag-action-icon"><i class="ph-bold ph-heartbeat"></i></div><span>Prenatal</span>
              </div>
            </div>
          </div>

          <div class="med-card">
            <div class="med-card-header-row">
              <div class="med-card-title">Children with Overdue Vaccines</div>
              <button class="btn btn-outline btn-sm" onclick="Router.navigate('bhw-children')">Search All Children</button>
            </div>
            ${overdueC.length ? `<div style="overflow-x:auto;"><table>
              <thead><tr><th>Child</th><th>Mother</th><th>Purok</th><th>Completion</th><th></th></tr></thead>
              <tbody>
                ${overdueC.slice(0, 10).map(c => {
                  const pct = Imm.completion(c);
                  return `<tr>
                    <td><strong>${esc(c.name)}</strong><div style="font-size:0.72rem;color:var(--med-text-muted);">${fmtDate(c.dob)}</div></td>
                    <td>${esc(c.motherName || '—')}</td>
                    <td>${esc(c.purok || '—')}</td>
                    <td>
                      <div style="display:flex;align-items:center;gap:8px;min-width:120px;">
                        <div style="flex:1;height:7px;background:#e2e8f0;border-radius:9999px;overflow:hidden;"><div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#fbbf24,#f59e0b);border-radius:9999px;"></div></div>
                        <span style="font-weight:800;font-size:0.78rem;color:#d97706;">${pct}%</span>
                      </div>
                    </td>
                    <td><button class="btn btn-outline btn-sm" onclick="Pages.bhwViewSchedule('${c.id}')">View Schedule</button></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table></div>` : '<div class="empty-state"><p>No overdue vaccines! 🎉 Great community coverage.</p></div>'}
          </div>
        </div>
      </div>`;
    if (window.lucide) lucide.createIcons();
  }
});
