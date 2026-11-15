# ARCHITECTURE.md
# Barangay Health Information System (BHIS) — Architecture

> **Baseline Documentation** — Generated: 2026-09-28 | Status: Initial Draft

---

## 1. Architectural Style

**Pattern**: Client-Server SPA with RESTful JSON API

The system is a **monolithic server** (single Node.js process) that:
1. Serves the frontend as static files
2. Exposes a REST API under `/api/`
3. Connects to a single MongoDB database

There is no microservices, no message queues, and no background job system at this time.

---

## 2. Layer Diagram

```
┌─────────────────────────────────────────────────┐
│               CLIENT (Browser)                  │
│                                                 │
│  ┌───────────────┐    ┌──────────────────────┐  │
│  │  index.html   │    │  app.html + app.js   │  │
│  │  (login page) │───>│  (SPA: all dashboards│  │
│  └───────────────┘    │   + offline engine)  │  │
│                       └──────────┬───────────┘  │
│             Bootstrap 5, CSS     │              │
│             jsPDF, SheetJS       │ HTTP/JSON    │
│             IndexedDB (offline)  │              │
└──────────────────────────────────┼──────────────┘
                                   │ REST API (Bearer JWT)
┌──────────────────────────────────▼──────────────┐
│              EXPRESS SERVER (Node.js)            │
│              backend/server.js  :3000            │
│                                                 │
│  ┌────────────────────────────────────────────┐ │
│  │             Global Middleware              │ │
│  │  cors()  |  express.json()  |  req logger  │ │
│  └────────────────────────────────────────────┘ │
│                                                 │
│  ┌──────────┐  ┌─────────┐  ┌────────────────┐  │
│  │  Route   │  │ Auth MW │  │  Audit MW      │  │
│  │  Layer   │  │ JWT     │  │  createAudit   │  │
│  │          │  │ verify  │  │  Log()         │  │
│  └────┬─────┘  └─────────┘  └────────────────┘  │
│       │                                         │
│  /api/auth  /api/users  /api/prenatal           │
│  /api/children  /api/audit  /api/reports        │
│  /api/settings                                  │
└──────────────────────────────────┬──────────────┘
                                   │ Mongoose ODM
┌──────────────────────────────────▼──────────────┐
│               MongoDB (local)                   │
│               Database: bhis                    │
│                                                 │
│  Collections:                                   │
│  users | prenatalpatients | children            │
│  auditlogs | reports | settings                 │
└─────────────────────────────────────────────────┘
```

---

## 3. Request Lifecycle

```
Client                     Express                  MongoDB
  │                           │                        │
  │── HTTP Request ──────────>│                        │
  │                           │── cors() ─────────────>│ (no DB)
  │                           │── express.json() ──────│ (no DB)
  │                           │── debug logger ────────│ (no DB)
  │                           │                        │
  │              [Protected Route]                     │
  │                           │── protectRoute() ─────>│ User.findById
  │                           │<──── user object ──────│
  │                           │                        │
  │              [Role Check (if applicable)]          │
  │                           │── requireRole() ───────│ (no DB)
  │                           │                        │
  │              [Route Handler]                       │
  │                           │── Model.find/create ──>│
  │                           │<── documents ──────────│
  │                           │                        │
  │              [Audit Log (fire-and-forget)]         │
  │                           │── AuditLog.create ────>│
  │                           │                        │
  │<── JSON Response ─────────│                        │
```

---

## 4. Authentication & Authorization

### 4.1 Flow

```
POST /api/auth/login
  ├── Find user by username
  ├── Verify bcrypt password
  ├── Sign JWT (8h expiry) with { id, username, role }
  ├── Log 'login' to AuditLog
  └── Return { token, user }

All protected routes:
  Authorization: Bearer <token>
  │
  └── protectRoute() middleware
        ├── Verify JWT signature
        ├── Fetch live user from DB (checks status=Active)
        └── Attach req.user

Role-gated routes:
  └── requireRole('Admin') / requireRole('Midwife', 'Admin')
        └── Check req.user.role against allowed roles
```

### 4.2 Role Boundaries

| Role | Allowed Routes |
|------|---------------|
| **Admin** | All routes (`/api/users`, `/api/audit`, `/api/settings` write, all data read) |
| **Midwife** | `/api/prenatal` (write), `/api/children` (write), `/api/reports` (write), `/api/settings` (read) |
| **BHW** | `/api/prenatal` (read), `/api/children` (read), `/api/reports` (read), `/api/settings` (read) |
| **All authenticated** | `/api/auth/me`, `/api/auth/change-password`, `/api/auth/logout` |

> Note: BHW write access (offline sync) is handled client-side via IndexedDB — BHW does NOT POST directly to create prenatal or child records through the current API.

### 4.3 Dashboard Persona & Operational Specialization

To eliminate overlap between the Admin and Midwife dashboards while keeping all capabilities intact:

1. **Admin Dashboard (`adminDashboard` in `public/js/modules/dashboard.js`)**:
   - **Persona**: System Administrator & Security Operations Monitor.
   - **Default View (`System & Security Operations`)**:
     - **Telemetry Top Grid**: API Server health status (`200 OK`), active personnel online count, total database volume across collections, and security audit event count.
     - **API Gateway Connectivity Strip**: Status chips for Google OAuth 2.0, SMTP Mailer, Google reCAPTCHA v2, and SMS Gateway with quick navigation to `/admin-settings`.
     - **Live Health Personnel Presence Directory**: Displays registered staff and **prioritizes online users to the very top**. Uses real-time presence tracking (`isOnline`, `lastActive` within 15 mins), animated `.pulse-dot` badges, role identifiers, and relative activity timestamps (`Just now`, `5m ago`, `Yesterday`).
     - **Real-Time Security & Audit Stream**: Live feed of recent administrative and security audit events with action tags, actor identification, and client IP tracking.
     - **Clinical Services Quick Handoff**: Dedicated direct-access cards for Maternal Care (`admin-prenatal`), Child Immunization (`admin-immunization`), Clinic Scheduler (`admin-scheduler`), and Epidemiological Reports (`admin-reports`).
   - **Secondary View (`Clinical Services Overview`)**:
     - Instant client-side tab switcher (`window.switchAdminDashTab`) that reveals the full clinical suite (weekly clinic consultation charts, maternal vitals triage, ECG activity curves, purok census, and DOH immunization coverage donuts) so the Admin retains full clinical execution capabilities.

2. **Midwife Dashboard (`midwifeDashboard`)**:
   - **Persona**: Lead Clinic Practitioner & Maternal-Child Health Specialist.
   - Strictly focuses on clinical patient care, expecting mothers' blood pressure triage, overdue infant vaccine follow-ups, and clinic appointment volumes.

---

## 5. Data Layer (MongoDB Collections)

### 5.1 Collection Overview

| Collection | Mongoose Model | Description |
|------------|---------------|-------------|
| `users` | `User` | System user accounts (Admin/Midwife/BHW) |
| `prenatalpatients` | `PrenatalPatient` | Prenatal patient records with embedded visits + delivery |
| `children` | `Child` | Child immunization records with embedded vaccine doses |
| `auditlogs` | `AuditLog` | Immutable audit trail (indexed on timestamp, username, action) |
| `reports` | `Report` | Generated + scanned report records (stores data snapshot + base64) |
| `settings` | `Settings` | Singleton barangay configuration document |

### 5.2 Embedding vs. Referencing

| Data Relationship | Pattern | Rationale |
|-------------------|---------|-----------|
| Prenatal → Visits | **Embedded array** | Visits are always accessed with the parent patient; never queried independently |
| Prenatal → Delivery | **Embedded sub-doc** | Single delivery per patient; always co-loaded |
| Child → Vaccines | **Embedded array** | Entire vaccine log synced atomically via PUT |
| AuditLog → User | **Weak reference** (`userId` ObjectId, nullable) | Audit must persist even if user is deleted |
| Report → User | **Username string** (`generatedBy`) | Denormalized — no JOIN needed for report history |

---

## 6. Cross-Cutting Concerns

### 6.1 Audit Logging

All write operations (create, update, delete, archive, restore, reset_password, export, upload, login, logout) are logged to `AuditLog` collection via `createAuditLog()`.

Audit logs are:
- **Fire-and-forget** on login (non-blocking)
- **Awaited** on all other mutations (before response is sent)
- **Admin-only** readable (`GET /api/audit`)
- **Deletable** in bulk by date range (`DELETE /api/audit/clear`)

### 6.2 Error Handling

- Route-level try/catch on all async handlers
- Global error handler in `server.js` catches unhandled errors
- Audit log failures are swallowed (logged to console only — never crash the request)

### 6.3 Soft vs. Hard Delete

| Entity | Delete Type | Mechanism |
|--------|-------------|-----------|
| Users | Soft (status toggle) or Hard (DELETE endpoint) | `status: 'Archived'` or `deleteOne()` |
| Prenatal Patients | Soft | `archived: true`, `status: 'Archived'` |
| Children | Hard | `findByIdAndDelete` |
| Reports | Hard | `findByIdAndDelete` |
| Audit Logs | Bulk date-range hard delete | `deleteMany` by timestamp |
| Settings | Never deleted | Singleton, upserted on GET if missing |

---

## 7. Frontend SPA Boundaries

The frontend (`app.html` + `app.js`) is responsible for:

| Concern | Handled In |
|---------|-----------|
| Client-side routing (role-based views) | `app.js` |
| JWT storage and injection into API calls | `app.js` |
| Dashboard summary card aggregation | `app.js` (multiple API calls) |
| Overdue prenatal / vaccine alert detection | `app.js` (date math on fetched data) |
| PDF generation (jsPDF) | `app.js` |
| Excel generation (SheetJS) | `app.js` |
| Offline mode (IndexedDB read/write) | `app.js` |
| Sync queue flushing on reconnect | `app.js` |
| Form validation (UI-level) | `app.js` |
| Toast notifications / confirm dialogs | `app.js` |
| Bootstrap component initialization | `app.js` |

---

## 8. What Is NOT Yet Architected

| Feature | Missing Architecture |
|---------|---------------------|
| FR-7: Senior/Chronic Disease | No model, no routes, no frontend module |
| FR-9: Resident Profiles | No model, no routes, no frontend module |
| FR-10: Household Folders | No model, no routes; relationship to Residents undefined |
| Resident ↔ Household relationship | Model design not decided — FK vs embedding TBD |
| BHW sync endpoint | No `/api/sync` — how offline records are POST'd to backend on reconnect is undefined |
| Audit log export (PDF/CSV) | No backend export endpoint defined |
| Report preview rendering | Fully in frontend — architecture not documented |
| File storage for scanned reports | Base64 in MongoDB — will not scale; no GridFS or file server plan |

---

## 9. Deployment Topology (Current / Assumed)

```
Developer Machine
├── Node.js process  (backend/server.js on port 3000)
│     ├── Serves frontend static files from c:\Combined\
│     └── Exposes REST API at http://localhost:3000/api/
└── MongoDB  (local, port 27017, database: bhis)
```

> No production deployment, containerization (Docker), reverse proxy (nginx), or cloud hosting has been defined.
> **Needs Human Decision**: Define production deployment target before any go-live.
