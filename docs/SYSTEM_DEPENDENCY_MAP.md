# SYSTEM_DEPENDENCY_MAP.md
# Barangay Health Information System (BHIS) — System Dependency Map

> **Baseline Documentation** — Generated: 2026-09-28 | Status: Initial Draft

This document maps the inputs, outputs, and database relationships for every component, and describes the **blast radius** — what breaks if a component is modified or removed.

---

## How to Read This Document

Each component entry answers:
1. **Input** — What does this component receive?
2. **Output** — What does this component produce?
3. **Reads from** — Which collections or components does it query?
4. **Writes to** — Which collections or components does it mutate?
5. **Blast Radius** — What breaks if this component is removed or changed?

---

## Infrastructure Components

### `backend/config/db.js`

| | |
|--|--|
| **Input** | `process.env.MONGO_URI` |
| **Output** | Mongoose connection object; `process.exit(1)` on failure |
| **Reads from** | Environment variables only |
| **Writes to** | Nothing (connection setup only) |
| **Consumed by** | `backend/server.js`, `backend/seed.js` |

**Blast Radius if removed/broken:**
- `server.js` crashes immediately on startup — **entire system goes down**
- `seed.js` cannot run

**Blast Radius if MONGO_URI changes:**
- Must update `.env` — all collections will be on the new database; existing data will appear missing

---

### `backend/server.js`

| | |
|--|--|
| **Input** | HTTP requests on port 3000; env vars (PORT) |
| **Output** | HTTP responses (JSON for API, static files for frontend) |
| **Reads from** | All route modules; `db.js`; frontend static files |
| **Writes to** | Nothing directly — delegates to route handlers |
| **Depends on** | `db.js`, all 7 route modules, both middleware modules |

**Blast Radius if removed:**
- **System fully offline** — no API, no frontend served

**Blast Radius if a route module is removed from `server.js`:**
- All endpoints under that route prefix return 404
- Frontend calls to that API group will silently fail or show errors

---

### `backend/.env`

| | |
|--|--|
| **Variables** | PORT, MONGO_URI, JWT_SECRET, JWT_EXPIRES_IN |
| **Consumed by** | `server.js` (PORT), `config/db.js` (MONGO_URI), `routes/auth.js` (JWT_SECRET, JWT_EXPIRES_IN), `middleware/auth.js` (JWT_SECRET) |

**Blast Radius if JWT_SECRET changes:**
- All existing JWT tokens become invalid immediately
- **Every logged-in user is forced to re-login**

**Blast Radius if MONGO_URI changes:**
- All data appears inaccessible (pointing to wrong DB)
- System operational but data-empty until new DB is seeded

**Blast Radius if .env is deleted:**
- MongoDB connection fails → **system crashes on startup**

---

## Middleware Components

### `backend/middleware/auth.js` (protectRoute + requireRole)

| | |
|--|--|
| **Input** | `req.headers.authorization` (Bearer token) |
| **Output** | `req.user` populated; or 401/403 JSON response |
| **Reads from** | `users` collection (User.findById on every protected request) |
| **Writes to** | Nothing |
| **Used by** | All 7 route modules |

**Blast Radius if removed:**
- All protected routes lose authentication — **API becomes fully public**
- `req.user` is undefined — every route handler using `req.user` throws a runtime error

**Blast Radius if `users` collection is inaccessible:**
- Every API call to a protected route returns 401 — **entire app becomes inaccessible**

**Blast Radius if JWT_SECRET changes (env):**
- All in-flight tokens fail verification → every active session is invalidated

---

### `backend/middleware/audit.js` (createAuditLog + auditLog)

| | |
|--|--|
| **Input** | `{ userId, username, role, action, target, details }` |
| **Output** | New document in `auditlogs` collection |
| **Reads from** | Nothing |
| **Writes to** | `auditlogs` collection |
| **Used by** | All 7 route modules (called in every mutation handler) |

**Blast Radius if removed:**
- Routes that call `createAuditLog()` throw a ReferenceError — **server crashes**
- Must remove all `createAuditLog()` calls from route files simultaneously

**Blast Radius if `auditlogs` collection is unavailable:**
- `createAuditLog()` catches its own error silently — **mutations still succeed**
- Audit trail becomes incomplete — compliance risk

---

## Model Components

### `backend/models/User.js`

| | |
|--|--|
| **Collection** | `users` |
| **Fields** | name, username, passwordHash, role, contact, status, lastLogin |
| **Reads from** | Self |
| **Writes to** | Self |
| **Read by** | `middleware/auth.js` (every API request), `routes/auth.js`, `routes/users.js` |
| **Referenced by** | `models/AuditLog.js` (userId — nullable weak ref) |

**Blast Radius if model is changed:**

| Change | Impact |
|--------|--------|
| Remove `username` field | `auth.js` login breaks; `middleware/auth.js` protectRoute breaks |
| Remove `passwordHash` field | Login, password change, reset all break |
| Remove `role` field | `requireRole()` always passes — **security bypass** |
| Remove `status` field | Deactivated users can log in again |
| Change role enum | Any token with an old role value passes through incorrectly |

**Blast Radius if collection is dropped:**
- `middleware/auth.js` finds no user on every request → **all API calls return 401**
- Must re-seed or restore from backup

---

### `backend/models/PrenatalPatient.js`

| | |
|--|--|
| **Collection** | `prenatalpatients` |
| **Fields** | name, age, lmp, edd, gravida, para, address, contact, status, highRisk, highRiskNote, visits[], delivery, createdBy, archived |
| **Reads from** | Self |
| **Writes to** | Self |
| **Read by** | `routes/prenatal.js`, `routes/reports.js` (via dataSnapshot on report save) |
| **Referenced by** | Nothing (no foreign keys pointing at it) |

**Blast Radius if model is changed:**

| Change | Impact |
|--------|--------|
| Remove `visits` array | `/api/prenatal/:id/visits` POST/DELETE routes break |
| Remove `archived` field | Archive route sets field that no longer exists; filter by archived breaks |
| Remove `status` enum | Search filter by status silently returns wrong results |
| Remove `highRisk` / `highRiskNote` | High-risk tagging feature breaks; existing data loses risk flags |
| Change `delivery` schema | Existing delivery sub-documents fail Mongoose validation |

**Blast Radius if collection is dropped:**
- All prenatal data lost
- Midwife dashboard shows zero patients
- Reports that used prenatal data lose their dataSnapshot source

---

### `backend/models/Child.js`

| | |
|--|--|
| **Collection** | `children` |
| **Fields** | name, dob, sex, motherName, address, purok, contact, vaccines[], createdBy, archived |
| **Reads from** | Self |
| **Writes to** | Self |
| **Read by** | `routes/children.js` |
| **Referenced by** | Nothing |

**Blast Radius if model is changed:**

| Change | Impact |
|--------|--------|
| Remove `vaccines` array | `/api/children/:id/vaccines` PUT breaks; completion % calculation loses data |
| Change `vaccineGivenSchema` fields | Existing vaccine records fail validation; frontend schedule rendering breaks |
| Remove `archived` flag | Archive filter query breaks |

**Blast Radius if collection is dropped:**
- All child immunization data lost
- Immunization dashboard empty
- Due/overdue alerts cease to function

---

### `backend/models/AuditLog.js`

| | |
|--|--|
| **Collection** | `auditlogs` |
| **Fields** | userId (nullable ref), username, role, action, target, details, timestamp |
| **Indexes** | timestamp, username, action |
| **Reads from** | Self |
| **Writes to** | Self |
| **Read by** | `routes/audit.js` |
| **Written by** | `middleware/audit.js` (called from all route handlers) |

**Blast Radius if model is changed:**

| Change | Impact |
|--------|--------|
| Change `action` enum | Routes passing unlisted action values throw validation error → mutation succeeds but audit fails silently |
| Remove `timestamp` field | Audit log sort and date-range filter break |
| Remove indexes | Audit log queries become collection scans — performance degrades at scale |

**Blast Radius if collection is dropped:**
- Audit trail completely lost
- System continues operating (audit errors are swallowed)
- Compliance / data privacy violation risk

---

### `backend/models/Report.js`

| | |
|--|--|
| **Collection** | `reports` |
| **Fields** | type, title, program, month, year, dataSnapshot, fileType, fileName, dataUrl (base64), docType, generatedBy |
| **Reads from** | Self |
| **Writes to** | Self |
| **Read by** | `routes/reports.js` |
| **Referenced by** | Nothing |

**Blast Radius if model is changed:**

| Change | Impact |
|--------|--------|
| Remove `dataSnapshot` | Previously generated reports lose re-print source data |
| Remove `dataUrl` | Scanned report uploads lose file content |
| Remove `type` enum | Report type filter breaks; GET route returns wrong data set |
| Remove `program` / `month` / `year` | Report history filtering breaks |

**Blast Radius if collection is dropped:**
- All report history lost
- System continues operating (reports can be regenerated from source data)

---

### `backend/models/Settings.js`

| | |
|--|--|
| **Collection** | `settings` |
| **Fields** | barangayName, municipality, healthCenterName, address, contact |
| **Reads from** | Self (singleton findOne) |
| **Writes to** | Self |
| **Read by** | `routes/settings.js`; indirectly by frontend for PDF header population |
| **Referenced by** | Nothing |

**Blast Radius if model is changed:**

| Change | Impact |
|--------|--------|
| Remove any field | PUT request silently ignores missing field; frontend shows empty value |

**Blast Radius if collection is dropped:**
- `GET /api/settings` auto-creates a new document with defaults — **self-healing**
- Previously configured barangay name will be reset to defaults

---

## Route Module Dependencies

### `backend/routes/auth.js`

| Dependency | Used For |
|------------|----------|
| `User` model | Login lookup, password compare, username update |
| `middleware/auth.js` → `protectRoute` | Protect logout, change-password, change-username |
| `middleware/audit.js` → `createAuditLog` | Log login, logout, password change events |
| `jsonwebtoken` | Sign JWT on login; verify not needed here (done in protectRoute) |
| `bcryptjs` | Direct bcrypt compare in login (before user method available) |
| `process.env.JWT_SECRET` | JWT signing |
| `process.env.JWT_EXPIRES_IN` | JWT expiry |

**Blast Radius if removed from server.js:**
- Login endpoint returns 404 → **nobody can log in**
- Logout and password change unavailable

---

### `backend/routes/users.js`

| Dependency | Used For |
|------------|----------|
| `User` model | All CRUD operations |
| `middleware/auth.js` → `protectRoute` + `requireRole('Admin')` | All routes Admin-only |
| `middleware/audit.js` → `createAuditLog` | Log all user mutations |

**Blast Radius if removed from server.js:**
- Admin cannot manage users — CRUD, status toggle, password reset all return 404

---

### `backend/routes/prenatal.js`

| Dependency | Used For |
|------------|----------|
| `PrenatalPatient` model | All CRUD + visit/archive operations |
| `middleware/auth.js` → `protectRoute` + `requireRole` | Write restricted to Midwife+Admin |
| `middleware/audit.js` → `createAuditLog` | Log all mutations |

**Blast Radius if removed from server.js:**
- Prenatal tracking completely unavailable — all frontend calls to `/api/prenatal` return 404

---

### `backend/routes/children.js`

| Dependency | Used For |
|------------|----------|
| `Child` model | All CRUD + vaccine sync |
| `middleware/auth.js` → `protectRoute` + `requireRole` | Write restricted to Midwife+Admin |
| `middleware/audit.js` → `createAuditLog` | Log all mutations |

**Blast Radius if removed from server.js:**
- Child immunization tracking completely unavailable

---

### `backend/routes/audit.js`

| Dependency | Used For |
|------------|----------|
| `AuditLog` model | Read + bulk delete |
| `middleware/auth.js` → `protectRoute` + `requireRole('Admin')` | Admin-only access |
| `middleware/audit.js` → `createAuditLog` | Logs the clear-log action itself |

**Blast Radius if removed from server.js:**
- Admin cannot view or clear audit logs — compliance feature unavailable

---

### `backend/routes/reports.js`

| Dependency | Used For |
|------------|----------|
| `Report` model | Read, create, delete |
| `middleware/auth.js` → `protectRoute` + `requireRole` | Write restricted to Midwife+Admin |
| `middleware/audit.js` → `createAuditLog` | Log report save/delete |

**Blast Radius if removed from server.js:**
- Report history unavailable; saving reports (generated + scanned) fails

---

### `backend/routes/settings.js`

| Dependency | Used For |
|------------|----------|
| `Settings` model | Singleton read + write |
| `middleware/auth.js` → `protectRoute` + `requireRole('Admin')` | Write restricted to Admin |
| `middleware/audit.js` → `createAuditLog` | Log settings changes |

**Blast Radius if removed from server.js:**
- Frontend cannot fetch barangay name → PDF headers show empty/default values
- Admin cannot update health center info

---

## Frontend Dependency on API

The frontend `app.js` has a **hard dependency on the entire API being available** for online mode. Key coupling points:

| Frontend Feature | Backend Dependency | Break Scenario |
|-----------------|-------------------|----------------|
| Login | `POST /api/auth/login` | Login form returns error; app unusable online |
| Session restore | `GET /api/auth/me` | App forces re-login on every page refresh |
| All dashboard data | Multiple GET endpoints | Dashboards show empty/error state |
| PDF header (barangay name) | `GET /api/settings` | PDF exports show blank header |
| Offline sync queue | `POST /api/prenatal` or `POST /api/children` | Pending records fail to sync; data stuck in IndexedDB |

**Offline resilience:** BHW dashboard uses IndexedDB as primary data store; only sync operations require the API.

---

## Dependency Graph Summary

```
server.js
  ├── config/db.js ──────────────────────── MongoDB
  ├── middleware/auth.js ─────────────────── models/User.js → users collection
  ├── middleware/audit.js ────────────────── models/AuditLog.js → auditlogs collection
  ├── routes/auth.js
  │     ├── models/User.js
  │     ├── middleware/auth.js
  │     └── middleware/audit.js
  ├── routes/users.js
  │     ├── models/User.js
  │     ├── middleware/auth.js
  │     └── middleware/audit.js
  ├── routes/prenatal.js
  │     ├── models/PrenatalPatient.js
  │     ├── middleware/auth.js
  │     └── middleware/audit.js
  ├── routes/children.js
  │     ├── models/Child.js
  │     ├── middleware/auth.js
  │     └── middleware/audit.js
  ├── routes/audit.js
  │     ├── models/AuditLog.js
  │     ├── middleware/auth.js
  │     └── middleware/audit.js
  ├── routes/reports.js
  │     ├── models/Report.js
  │     ├── middleware/auth.js
  │     └── middleware/audit.js
  └── routes/settings.js
        ├── models/Settings.js
        ├── middleware/auth.js
        └── middleware/audit.js

Frontend (app.js) ─── HTTP ──────────────── server.js (all /api/* routes)
                   └── IndexedDB ─────────── Browser (offline only)
```

---

## High-Risk Single Points of Failure

| Component | Risk Level | Why |
|-----------|-----------|-----|
| `middleware/auth.js` | 🔴 CRITICAL | Every API request passes through it; a bug here takes down all protected routes |
| `config/db.js` / MongoDB | 🔴 CRITICAL | Server crashes on startup if connection fails |
| `JWT_SECRET` in `.env` | 🔴 CRITICAL | Changing it invalidates all active user sessions simultaneously |
| `middleware/audit.js` | 🟡 HIGH | Its `createAuditLog` is called in every route; if it throws uncaught, routes break |
| `models/User.js` | 🟡 HIGH | `protectRoute` queries it on every request; collection downtime = full lockout |
| `models/AuditLog.js` | 🟢 LOW | Errors are swallowed; system continues without audit trail |
| `models/Settings.js` | 🟢 LOW | Self-heals with defaults if collection is dropped |

### `backend/models/Vaccine.js`
| | |
|--|--|
| **Collection** | `vaccines` |
| **Fields** | name, description, isActive |
| **Read by** | `routes/vaccines.js` |

**Blast Radius if model is changed:**
- UI fails to populate vaccine dropdowns
