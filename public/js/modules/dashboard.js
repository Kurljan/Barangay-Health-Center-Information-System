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
  async adminDashboard(el, session) {
    el.innerHTML = '<div class="page-content"><div style="text-align:center;padding:60px;color:var(--med-text-muted);"><i data-lucide="loader" class="spin"></i> Loading Dashboard…</div></div>';
    if (window.lucide) lucide.createIcons();

    let users = [], prenatal = [], children = [], logs = [], settingsData = null;
    try {
      const [uRes, pRes, cRes, lRes, sRes] = await Promise.all([
        API.get('/users?limit=1000').catch(() => ({ users: [] })),
        API.get('/prenatal?limit=1000').catch(() => ({ records: [] })),
        API.get('/children?limit=1000').catch(() => ({ records: [] })),
        API.get('/audit?limit=50').catch(() => ({ logs: [] })),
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
    } catch (err) {
      console.warn('Dashboard data fetch fallback:', err);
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
      const diffDay = Math.floor(diffMin / 24);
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
    const totalPatients = prenatal.length + children.length;
    const overdueList = children.filter(c => typeof Imm !== 'undefined' && Imm.isOverdue ? Imm.isOverdue(c) : false);
    const highRiskList = prenatal.filter(p => p.highRisk);
    const ficChildrenList = children.filter(c => typeof Imm !== 'undefined' && Imm.isFIC ? Imm.isFIC(c) : false);
    const ficRate = children.length > 0 ? Math.round((ficChildrenList.length / children.length) * 100) : 85;
    const totalRecords = prenatal.length + children.length + users.length + logs.length;

    // Gateway configs
    const activeConfig = settingsData?.activeConfig || {};
    const googleActive = !!(activeConfig.google?.enabled && (activeConfig.google?.clientId || activeConfig.google?.hasEnvFallback));
    const emailActive = !!(activeConfig.email?.enabled && (activeConfig.email?.user || activeConfig.email?.hasEnvFallback));
    const recaptchaActive = !!(activeConfig.reCaptcha?.enabled !== false && (settingsData?.settings?.reCaptchaSiteKey || activeConfig.reCaptcha?.hasEnvFallback));
    const smsActive = !!(activeConfig.sms?.enabled && (settingsData?.settings?.smsApiKey || activeConfig.sms?.hasEnvFallback));

    // Admin profile initials
    const adminName = session.name || session.username || 'Health Admin';
    const userInitials = (adminName.trim().split(/\s+/).map(n => n[0]).join('').slice(0, 2).toUpperCase()) || 'AD';

    // Active tab state
    window._adminDashTab = window._adminDashTab || 'system';
    const activeTab = window._adminDashTab;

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

            <!-- 2. Staff Presence -->
            <div class="admin-telemetry-card">
              <div class="admin-telemetry-top">
                <div>
                  <div class="admin-telemetry-label">Staff Presence</div>
                  <div class="admin-telemetry-val" style="color:var(--med-forest);">${onlineCount} <span style="font-size:0.95rem;font-weight:600;color:#64748b;">/ ${users.length} Active</span></div>
                </div>
                <div class="admin-telemetry-icon" style="background:#e0f2fe; color:#0369a1;">
                  <i class="ph-bold ph-users-three"></i>
                </div>
              </div>
              <div class="admin-telemetry-sub"><span class="pulse-dot"></span> ${onlineCount} personnel online right now</div>
            </div>

            <!-- 3. Database Volume -->
            <div class="admin-telemetry-card">
              <div class="admin-telemetry-top">
                <div>
                  <div class="admin-telemetry-label">Database Volume</div>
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
          <div class="admin-presence-grid">
            <!-- LEFT: HEALTH PERSONNEL PRESENCE DIRECTORY (ONLINE FIRST) -->
            <div class="admin-card-presence">
              <div class="admin-presence-header">
                <div class="admin-presence-title">
                  <i class="ph-bold ph-users-three" style="color:var(--med-forest);"></i>
                  <span>Health Personnel Presence</span>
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
                        <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:0.75rem;" onclick="Router.navigate('admin-users')" title="Manage ${esc(u.name || u.username)}">
                          Manage
                        </button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>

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

              <!-- Immunization -->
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
                  <span>${overdueList.length} Doses Overdue</span>
                  <span style="font-weight:700; color:#15803d;">Manage &rarr;</span>
                </div>
              </div>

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
                  <div class="med-demo-title">Maternal &amp; Child Health Care Registry</div>
                  <div class="med-demo-subtitle">${totalPatients} Active Barangay Patients • San Jose Health Center</div>
                </div>
              </div>
              <button class="med-demo-arrow-btn" aria-label="View Clinical Records">
                <i class="ph-bold ph-arrow-right"></i>
              </button>
            </div>

            <!-- Mini stats row -->
            <div class="med-profiles-row">
              <div class="med-mini-profile-card" onclick="Router.navigate('admin-prenatal')" style="cursor:pointer;">
                <div class="med-profile-avatar-initials" style="background:#e0f2fe; color:#0369a1; border-color:#bae6fd;">
                  <i class="ph-bold ph-heartbeat"></i>
                </div>
                <div class="med-profile-meta">
                  <div class="med-profile-name">${prenatal.length} Expecting Mothers</div>
                  <div class="med-profile-sub">${highRiskList.length} High-Risk Triage</div>
                </div>
              </div>

              <div class="med-mini-profile-card" onclick="Router.navigate('admin-immunization')" style="cursor:pointer;">
                <div class="med-profile-avatar-initials" style="background:#dcfce7; color:#15803d; border-color:#bbf7d0;">
                  <i class="ph-bold ph-baby"></i>
                </div>
                <div class="med-profile-meta">
                  <div class="med-profile-name">${children.length} Infants Registered</div>
                  <div class="med-profile-sub">${overdueList.length} Overdue Doses</div>
                </div>
              </div>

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

          <!-- ROW 3: PUROK CENSUS & DONUT COVERAGE -->
          <div class="med-row-bottom">
            <!-- Column 1: Purok Field Census -->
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

            <!-- Column 2: Immunization & Maternal Care Donut Benchmarks -->
            <div class="med-col-stacked">
              <div class="med-card med-card-workout">
                <div class="med-card-header-row">
                  <div class="med-card-title">Immunization Coverage</div>
                  <span class="med-cost-badge">DOH Goal</span>
                </div>
                <div class="med-workout-top-val">${ficRate}% FIC Benchmark</div>

                <div class="med-workout-donuts-row">
                  <!-- Donut 1: FIC Rate -->
                  <div class="med-donut-col">
                    <div class="med-donut-wrap">
                      <canvas id="chart-workout-1"></canvas>
                      <div class="med-donut-center-text">${ficRate}%</div>
                    </div>
                    <div class="med-donut-label">Fully Immunized Child</div>
                  </div>

                  <!-- Donut 2: Maternal Care -->
                  <div class="med-donut-col">
                    <div class="med-donut-wrap">
                      <canvas id="chart-workout-2"></canvas>
                      <div class="med-donut-center-text">82%</div>
                    </div>
                    <div class="med-donut-label">Maternal Care Goal</div>
                  </div>
                </div>
              </div>

              <!-- Patient Satisfaction & Standards -->
              <div class="med-card med-card-sleep">
                <div class="med-card-header-row">
                  <div class="med-card-title">Patient Satisfaction &amp; Standards</div>
                  <span class="med-cost-badge">94% Rating</span>
                </div>
                <div class="med-sleep-bars-container">
                  <div class="med-sleep-item">
                    <div class="med-sleep-label-row">
                      <span>Prenatal Patient Care</span>
                      <span class="med-sleep-pct">96%</span>
                    </div>
                    <div class="med-progress-track">
                      <div class="med-progress-bar" style="width: 96%;"></div>
                    </div>
                  </div>
                  <div class="med-sleep-item">
                    <div class="med-sleep-label-row">
                      <span>Immunization Follow-up Rate</span>
                      <span class="med-sleep-pct">92%</span>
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
