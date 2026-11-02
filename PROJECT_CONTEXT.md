# PROJECT_CONTEXT.md
# Barangay Health Information System (BHIS)

> **Baseline Documentation** — Generated: 2026-09-28 | Status: Initial Draft

---

## 1. Problem Being Solved

Barangay-level health centers in the Philippines manage health programs using paper-based records and manual tracking. This creates:

- **Lost or incomplete prenatal records** — no structured tracking of visit schedules, overdue alerts, or delivery outcomes.
- **Missed immunization schedules** — no automated system to flag overdue vaccine doses for children.
- **No data accountability trail** — no audit record of who created, edited, or deleted health records.
- **Report generation bottleneck** — FHSIS (Field Health Service Information System) and MHO (Municipal Health Officer) monthly reports are prepared manually.
- **BHW field data loss** — Barangay Health Workers who collect data in the field have no structured offline mechanism to capture records without connectivity.

The BHIS replaces this manual workflow with a role-based digital system that tracks health records, generates compliant government reports, and supports offline field use.

---

## 2. System Scope

### 2.1 In Scope

| Domain | What the system covers |
|--------|----------------------|
| **Authentication** | Login, logout, JWT session management, role-based redirects, password change |
| **User Management** | Admin-only CRUD for user accounts; role assignment; status toggle (Active/Archived); admin-initiated password reset |
| **Audit Logging** | Automatic capture of all mutations; admin-only read/filter/clear access |
| **System Settings** | Singleton barangay configuration — Admin-writable |
| **Prenatal Care** | Patient registration, multi-visit logging, delivery outcome recording, high-risk tagging, archive/restore, overdue detection |
| **Child Immunization** | Child registration, vaccine dose logging, schedule tracking, completion percentage calculation |
| **Report Engine** | Generating monthly program reports; storing scanned uploaded reports; report history |
| **PDF/Excel Export** | Client-side generation via jsPDF + SheetJS (CDN-loaded in the frontend) |
| **BHW Offline Mode** | IndexedDB-backed offline data entry with auto-sync when connectivity is restored |
| **Application Security** | Anti-clickjacking & security headers, sliding-window rate limiting, OTP brute-force limits, ReDoS protection, bcrypt 10 rounds, secret masking |
| **Admin Operations & Presence** | Real-time system monitoring, staff presence directory prioritizing online users, live security audit stream, API gateway health, separate tab management for clinical services handoff |

### 2.2 Out of Scope (Current Version)

| Feature | Status |
|---------|--------|
| Senior Citizen / Chronic Disease Management (FR-7) | **Not implemented** — defined in requirements, no backend model or routes exist |
| Pamilya (Household) Folder / Resident Profiles (FR-9, FR-10) | **Not implemented** — no model, routes, or frontend module exists |
| SMS or email notifications | Not defined in requirements |
| Multi-barangay / multi-health-center support | Not designed for |
| Pagination on the reports list endpoint | Returns all records — no pagination |

---

## 3. Technology Requirements

### 3.1 Backend (Confirmed)

| Component | Technology | Version |
|-----------|-----------|---------|
| Runtime | Node.js | >= 18 (assumed) |
| Framework | Express.js | ^4.19.2 |
| ODM | Mongoose | ^8.4.3 |
| Database | MongoDB | Local: mongodb://localhost:27017/bhis |
| Authentication | JWT (jsonwebtoken) | ^9.0.2 |
| Password Hashing | bcryptjs | ^2.4.3 |
| CORS | cors | ^2.8.5 |
| Environment | dotenv | ^16.4.5 |
| Dev (hot-reload) | nodemon | ^3.1.4 |

### 3.2 Frontend (Confirmed)

| Component | Technology | Source |
|-----------|-----------|--------|
| Shell | Vanilla HTML + Vanilla JS (SPA routing) | app.html + app.js |
| Login Page | Separate index.html redirects to app.html | |
| Styling | Vanilla CSS | style.css |
| UI Components | Bootstrap 5.3.8 | bootstrap-5.3.8-dist/ (local copy) |
| PDF Export | jsPDF | CDN |
| Excel Export | SheetJS (xlsx) | CDN |
| Offline Storage | IndexedDB | Browser native |
| Fonts | Google Fonts: Outfit + Inter | CDN |

### 3.3 Environment Variables (.env)

| Variable | Value | Notes |
|----------|-------|-------|
| PORT | 3000 | HTTP server port |
| MONGO_URI | mongodb://localhost:27017/bhis | Local MongoDB only |
| JWT_SECRET | [hardcoded in repo] | NEEDS HUMAN DECISION — rotate before production |
| JWT_EXPIRES_IN | 8h | Token lifetime |

---

## 4. Known Limitations & Open Questions

### 4.1 Confirmed Gaps (Requires Implementation)

| ID | Gap | Classification |
|----|-----|----------------|
| G-1 | FR-7 (Senior/Chronic Disease) — requirements exist, zero backend code exists | Not Started |
| G-2 | FR-9 / FR-10 (Resident Profiles + Household Folders) — requirements exist, zero backend code | Not Started |
| G-3 | FR-3.5 (Export audit log to PDF/CSV) — no export logic in backend | Assumed: delegated to frontend |
| G-4 | FR-11 (BHW Offline Sync) — IndexedDB logic in app.js; no backend sync endpoint | Assumed: handled in frontend JS |
| G-5 | app_original.js (275 KB) vs app.js (148 KB) — unclear which is authoritative | NEEDS HUMAN DECISION |
| G-6 | refactor.js and refactor1.js in /backend — purpose unknown; unused by server | NEEDS HUMAN DECISION |
| G-7 | component-diagram.html / component-diagram.css — documentation artifact or live feature? | NEEDS HUMAN DECISION |

### 4.2 Security Observations

| ID | Observation | Classification |
|----|-------------|----------------|
| S-1 | JWT_SECRET is committed to the .env file in the repository | NEEDS HUMAN DECISION — rotate before production |
| S-2 | NFR-2.1 states "passwords hashed in localStorage" — backend correctly uses bcrypt | Assumed: legacy statement; backend is authoritative |
| S-3 | bcrypt salt rounds set to 4 (very low) in User.js pre-save hook | Recommend 10-12 for production |
| S-4 | CORS configured with no origin restriction (open) | NEEDS HUMAN DECISION — restrict in production |

### 4.3 Architecture Discrepancy

The original design (per implementation_plan.md) was a fully frontend-only SPA using localStorage. The current state is a split architecture:

- Backend: Express + MongoDB + JWT (fully implemented)
- Frontend: Vanilla JS SPA that calls the backend API (not localStorage) — migration appears to be in progress

NEEDS HUMAN DECISION: Is index.html still the active login page, or has app.html taken over as the full SPA entry point? The server's fallback route sends all non-API requests to app.html, suggesting app.html is the canonical entry.

---

## 5. Assumed Items (Requires Confirmation)

| # | Assumption | Based On |
|---|-----------|----------|
| A-1 | MongoDB runs locally on the developer machine — no cloud DB configured | .env file |
| A-2 | The active frontend entry point is app.html, not index.html | server.js SPA fallback |
| A-3 | app.js is the current working frontend; app_original.js is an archived version | Size regression suggests refactor in progress |
| A-4 | refactor.js / refactor1.js are migration scripts, not application code | Not mounted in server.js |
| A-5 | BHW offline sync submits to the standard API endpoints when reconnected | No /api/sync route found |
| A-6 | The system is for a single barangay (San Jose, San Pedro, Laguna) | seed.js and Settings model defaults |

---

## 6. Needs Human Decision — Priority Queue

| Priority | Decision |
|----------|----------|
| HIGH | G-5: Which is the authoritative frontend file — app.js or app_original.js? |
| HIGH | S-1: Rotate JWT_SECRET and exclude .env from version control before any deployment |for next sprint |
| MEDIUM | G-6: Are refactor.js / refactor1.js safe to delete? |
| MEDIUM | S-3: Increase bcrypt salt rounds from 4 to 10+ before production |
| LOW | S-4: Restrict CORS origin whitelist for production deployment |
| LOW | G-7: Clarify purpose of component-diagram.html |
