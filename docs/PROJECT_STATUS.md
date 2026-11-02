# PROJECT_STATUS.md
# Barangay Health Information System (BHIS)

> **Baseline Status Snapshot** — Generated: 2026-09-28 | Status: Initial Draft

Legend: ✅ Complete | 🔄 In Progress / Partial | ❌ Not Started | ⚠️ Needs Review

---

## Backend — Core Infrastructure

| Component | File | Status | Notes |
|-----------|------|--------|-------|
| Express server setup | `backend/server.js` | ✅ Complete | CORS, JSON body parser, static file serving, SPA fallback |
| MongoDB connection | `backend/config/db.js` | ✅ Complete | Mongoose connect with error handling |
| JWT auth middleware | `backend/middleware/auth.js` | ✅ Complete | `protectRoute` + `requireRole` factory |
| Audit middleware | `backend/middleware/audit.js` | ✅ Complete | `createAuditLog` helper + `auditLog` Express middleware factory |
| Environment config | `backend/.env` | ✅ Complete | PORT, MONGO_URI, JWT_SECRET, JWT_EXPIRES_IN |
| Database seeding | `backend/seed.js` | ✅ Complete | Seeds Users, Prenatal, Children, Settings, clears all collections |

---

## FR-1: Authentication (All Roles)

| Requirement | Status | Location |
|-------------|--------|----------|
| FR-1.1 Login | ✅ Complete | `POST /api/auth/login` |
| FR-1.2 Role-Based Redirect | 🔄 Frontend | Handled in `app.js` routing logic |
| FR-1.3 Logout | ✅ Complete | `POST /api/auth/logout` (JWT fire-and-forget + audit log) |
| FR-1.4 Session Management | ✅ Complete | JWT 8h expiry; `GET /api/auth/me` for session restore |
| FR-1.5 Invalid Login Handling | ✅ Complete | 401/403 responses with error messages |
| FR-1.6 Password Change | ✅ Complete | `PUT /api/auth/change-password` |
| Change Username | ✅ Complete | `PUT /api/auth/change-username` (bonus feature) |

---

## FR-2: Admin — User Management

| Requirement | Status | Location |
|-------------|--------|----------|
| FR-2.1 Create User | ✅ Complete | `POST /api/users` |
| FR-2.2 View Users | ✅ Complete | `GET /api/users` (paginated, search, role, status filters) |
| FR-2.3 Update User | ✅ Complete | `PUT /api/users/:id` |
| FR-2.4 Delete User | ✅ Complete | `DELETE /api/users/:id` (permanent, self-delete guard) |
| FR-2.5 Search Users | ✅ Complete | `?search=` param on `GET /api/users` |
| FR-2.6 Filter by Role | ✅ Complete | `?role=` param on `GET /api/users` |
| FR-2.7 Assign/Change Role | ✅ Complete | Via `PUT /api/users/:id` (role field) |
| FR-2.8 Reset Password | ✅ Complete | `PUT /api/users/:id/reset-password` |
| FR-2.9 User Status Toggle | ✅ Complete | `PUT /api/users/:id/status` (Active/Archived toggle) |

---

## FR-3: Admin — Audit Logging

| Requirement | Status | Location |
|-------------|--------|----------|
| FR-3.1 Auto-Log Actions | ✅ Complete | `createAuditLog()` called in every route handler |
| FR-3.2 View Audit Log | ✅ Complete | `GET /api/audit` (paginated, sorted by timestamp desc) |
| FR-3.3 Search Audit Log | ✅ Complete | `?search=` searches username, target, details |
| FR-3.4 Filter Audit Log | ✅ Complete | `?action=` and `?dateFrom=` / `?dateTo=` filters |
| FR-3.5 Export Audit Log (PDF/CSV) | ❌ Not Started | No backend export endpoint; assumed frontend responsibility |
| FR-3.6 Clear Old Logs | ✅ Complete | `DELETE /api/audit/clear` with `beforeDate` body param |

---

## FR-4: Admin — System Settings

| Requirement | Status | Location |
|-------------|--------|----------|
| FR-4.1 Edit Barangay Info | ✅ Complete | `PUT /api/settings` |
| FR-4.2 Edit Contact Details | ✅ Complete | `PUT /api/settings` (same endpoint, all fields) |
| FR-4.3 Dashboard Summary Cards & System Monitoring | ✅ Complete | `public/js/modules/dashboard.js` (`adminDashboard`): System telemetry, staff presence (prioritizing online users), gateway status, security logs & clinical tab switcher |

---

## FR-5: Midwife — Prenatal Care

| Requirement | Status | Location |
|-------------|--------|----------|
| FR-5.1 Register Prenatal Patient | ✅ Complete | `POST /api/prenatal` (Midwife + Admin) |
| FR-5.2 View Prenatal Records | ✅ Complete | `GET /api/prenatal` (paginated, search, status, archived) |
| FR-5.3 Update Prenatal Record | ✅ Complete | `PUT /api/prenatal/:id` |
| FR-5.4 Delete / Archive Record | ✅ Complete | `PUT /api/prenatal/:id/archive` (soft delete via archived flag) |
| FR-5.5 Log Prenatal Visit | ✅ Complete | `POST /api/prenatal/:id/visits` (appends to visits array) |
| FR-5.6 Track Delivery | ✅ Complete | Via `PUT /api/prenatal/:id` (delivery sub-document) |
| FR-5.7 Search Prenatal Patients | ✅ Complete | `?search=` on name and address |
| FR-5.8 Overdue Visit Alerts | 🔄 Frontend | No backend alert endpoint; detection logic in `app.js` |
| FR-5.9 High-Risk Tagging | ✅ Complete | `highRisk` + `highRiskNote` fields; status enum includes `High-Risk` |
| Delete individual visit | ✅ Complete | `DELETE /api/prenatal/:id/visits/:visitId` |

---

## FR-6: Midwife — Child Immunization

| Requirement | Status | Location |
|-------------|--------|----------|
| FR-6.1 Register Child | ✅ Complete | `POST /api/children` (Midwife + Admin) |
| FR-6.2 View Immunization Records | ✅ Complete | `GET /api/children` (paginated, search, archived) |
| FR-6.3 Update Child Record | ✅ Complete | `PUT /api/children/:id` |
| FR-6.4 Delete Child Record | ✅ Complete | `DELETE /api/children/:id` (hard delete) |
| FR-6.5 Log Vaccine Administered | ✅ Complete | `PUT /api/children/:id/vaccines` (full vaccine array sync) |
| FR-6.6 View Vaccine Schedule | 🔄 Frontend | Schedule rendering logic in `app.js`; data from Child.vaccines |
| FR-6.7 Search Children | ✅ Complete | `?search=` on name, motherName, address |
| FR-6.8 Due/Overdue Vaccine Alerts | 🔄 Frontend | Logic in `app.js` |
| FR-6.9 Completion Status | 🔄 Frontend | Calculated in `app.js` from vaccines array |

---

## FR-7: Midwife — Senior Citizen / Chronic Disease

| Requirement | Status | Notes |
|-------------|--------|-------|
| FR-7.1 Register Patient | ❌ Not Started | No model, no route |
| FR-7.2 View Patient List | ❌ Not Started | |
| FR-7.3 Update Patient Record | ❌ Not Started | |
| FR-7.4 Delete Patient Record | ❌ Not Started | |
| FR-7.5 Log Consultation Visit | ❌ Not Started | |
| FR-7.6 Follow-Up Scheduling | ❌ Not Started | |
| FR-7.7 Search Patients | ❌ Not Started | |
| FR-7.8 Overdue Follow-Up Alerts | ❌ Not Started | |
| FR-7.9 Medication Tracking | ❌ Not Started | |

---

## FR-8: Midwife — FHSIS & MHO Reporting

| Requirement | Status | Location |
|-------------|--------|----------|
| FR-8.1 Generate Monthly Report | 🔄 Partial | `POST /api/reports` saves report record; PDF generation in frontend |
| FR-8.2 Preview Report | 🔄 Frontend | Rendered in `app.js` before saving |
| FR-8.3 Export to PDF | 🔄 Frontend | jsPDF (CDN) in `app.js` |
| FR-8.4 Export to Excel | 🔄 Frontend | SheetJS (CDN) in `app.js` |
| FR-8.5 Report History | ✅ Complete | `GET /api/reports?type=generated` |
| FR-8.6 Reprint/Re-export | 🔄 Frontend | Data loaded from stored `dataSnapshot` field |
| FR-8.7 Dashboard Summary Cards | 🔄 Frontend | Count API calls in `app.js` |
| Scanned report upload | ✅ Complete | `POST /api/reports` with `type: 'scanned'` + base64 dataUrl |

---

## FR-9: BHW — Digital Resident Profiles

| Requirement | Status | Notes |
|-------------|--------|-------|
| FR-9.1 Add Resident | ❌ Not Started | No model, no route |
| FR-9.2 View Resident List | ❌ Not Started | |
| FR-9.3 View Resident Profile | ❌ Not Started | |
| FR-9.4 Update Resident | ❌ Not Started | |
| FR-9.5 Delete Resident | ❌ Not Started | |
| FR-9.6 Search Residents | ❌ Not Started | |
| FR-9.7 Filter Residents | ❌ Not Started | |
| FR-9.8 Health Tags | ❌ Not Started | |

---

## FR-10: BHW — Pamilya (Household) Folder

| Requirement | Status | Notes |
|-------------|--------|-------|
| FR-10.1 Create Household | ❌ Not Started | No model, no route |
| FR-10.2 View All Households | ❌ Not Started | |
| FR-10.3 View Household Details | ❌ Not Started | |
| FR-10.4 Update Household | ❌ Not Started | |
| FR-10.5 Delete Household | ❌ Not Started | |
| FR-10.6 Add Member to Household | ❌ Not Started | |
| FR-10.7 Remove Member from Household | ❌ Not Started | |
| FR-10.8 Search Households | ❌ Not Started | |
| FR-10.9 Household Health Summary | ❌ Not Started | |

---

## FR-11: BHW — Offline Data Entry with Auto-Sync

| Requirement | Status | Notes |
|-------------|--------|-------|
| FR-11.1 Offline Mode Detection | 🔄 Frontend | `navigator.onLine` + event listeners in `app.js` |
| FR-11.2 Offline Data Entry (IndexedDB) | 🔄 Frontend | IndexedDB writes in `app.js` |
| FR-11.3 Pending Sync Indicator | 🔄 Frontend | Badge in `app.js` UI |
| FR-11.4 Auto-Sync on Reconnect | 🔄 Frontend | Sync queue flushed in `app.js` on `online` event |
| FR-11.5 Manual Sync Button | 🔄 Frontend | UI trigger in `app.js` |
| FR-11.6 Sync Status Log | 🔄 Frontend | Displayed in `app.js` |
| FR-11.7 BHW Dashboard Summary | 🔄 Frontend | Count cards in `app.js` |

---

## Non-Functional Requirements

| NFR | Description | Status | Notes |
|-----|-------------|--------|-------|
| NFR-1.1 | Pages load within 2 seconds | ⚠️ Needs Review | Not measured; large app.js (148KB) may affect first load |
| NFR-1.2 | Search results within 500ms | ⚠️ Needs Review | MongoDB regex queries not indexed on search fields |
| NFR-1.3 | Report generation within 5 seconds | ⚠️ Needs Review | Client-side jsPDF — not benchmarked |
| NFR-1.4 | Handles 5,000 resident records | ⚠️ Needs Review | Pagination implemented; indexes on AuditLog only |
| NFR-2.1 | Passwords never in plain text | ✅ Complete | bcrypt hash (salt=4 — low, needs increase) |
| NFR-2.2 | Role-restricted access | ✅ Complete | `requireRole()` middleware enforced on all write routes |
| NFR-2.3 | Unauthorized URL redirect to login | 🔄 Frontend | Handled in `app.js` routing |
| NFR-2.4 | All sensitive actions logged | ✅ Complete | `createAuditLog()` on every mutation route |
| NFR-2.5 | Session cleared on logout | ✅ Complete | JWT not stored server-side; client clears token |
| NFR-3.1 | Input validation | 🔄 Partial | Required field checks in routes; Mongoose schema validation |
| NFR-3.2 | Confirmation dialogs for delete | 🔄 Frontend | Handled in `app.js` |
| NFR-3.3 | Toast notifications | 🔄 Frontend | Handled in `app.js` |
| NFR-3.4 | Pagination (10-20 rows) | ✅ Complete | `page` + `limit` params on all list endpoints |
| NFR-3.5 | Date picker inputs | 🔄 Frontend | HTML date inputs in `app.html` |
| NFR-3.6 | Search bar + filter dropdown | ✅ Complete | All list endpoints support search + filter params |
| NFR-3.7 | Responsive UI | 🔄 Frontend | Bootstrap 5 + custom CSS in `style.css` |
| NFR-3.8 | Active sidebar highlight | 🔄 Frontend | Routing state in `app.js` |
| NFR-4.1 | BHW offline operation | 🔄 Frontend | IndexedDB in `app.js` |
| NFR-4.2 | IndexedDB persistence | 🔄 Frontend | Implemented in `app.js` |
| NFR-4.3 | Offline/online status banner | 🔄 Frontend | UI in `app.js` |
| NFR-5.1 | PDF includes barangay name / date | 🔄 Frontend | Settings fetched from API, injected into jsPDF |
| NFR-5.2 | Excel proper headers | 🔄 Frontend | SheetJS formatting in `app.js` |
| NFR-5.3 | Reports filtered by month/year | ✅ Complete | `month` + `year` fields on Report model; filter by `dataSnapshot` |
| NFR-6.1 | Data persists in localStorage/IndexedDB | ⚠️ Needs Review | Backend uses MongoDB; original spec said localStorage only |
| NFR-6.2 | Pre-loaded demo data | ✅ Complete | `seed.js` seeds all collections |
| NFR-6.3 | CSV export for residents | ❌ Not Started | Residents not implemented yet |

---

## Summary Counts

| Status | Count |
|--------|-------|
| ✅ Complete (backend) | ~40 items |
| 🔄 In Progress / Frontend-only | ~25 items |
| ❌ Not Started | ~20 items (FR-7, FR-9, FR-10, FR-3.5, NFR-6.3) |
| ⚠️ Needs Review | ~6 items |
