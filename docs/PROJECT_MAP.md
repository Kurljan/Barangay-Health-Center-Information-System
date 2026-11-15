# PROJECT_MAP.md
# Barangay Health Information System (BHIS) — Repository Map

> **Baseline Documentation** — Generated: 2026-09-28 | Status: Initial Draft

This document maps every file in the repository to its exact purpose, layer, and the functional requirements it serves.

---

## Repository Root: `c:\Combined\`

```
c:\Combined\
├── backend/                ← Backend application (Node.js API)
│   ├── config/             ← Database connection settings
│   ├── controllers/        ← Controller business logic (auth, users, prenatal, children, etc.)
│   ├── middleware/         ← Request middlewares (auth JWT/RBAC, audit logging, errorHandler)
│   ├── models/             ← Mongoose schemas (User, Child, Prenatal, Vaccine, Report, etc.)
│   ├── routers/            ← Dedicated Express router modules delegating to controllers
│   ├── routes/             ← Route adapter facades for backwards compatibility
│   ├── app.js              ← Modular Express application configuration & router mounting
│   ├── server.js           ← HTTP server startup & MongoDB connection
│   └── package.json
├── docs/                   ← Project documentation files
├── public/                 ← Frontend application files (SPA)
│   ├── design-style/       ← Categorized design system stylesheets (core, dashboard, clinical, diagram, landing, staff portal)
│   ├── app.html            ← Main SPA application shell
│   ├── app.js              ← Core client application logic & IndexedDB offline sync
│   ├── index.html          ← Public landing page and entrance portal
│   ├── staff.html          ← Staff showcase portal
│   ├── chart.min.js        ← Chart.js analytics library
│   ├── assets/             ← Logos and graphical media
│   ├── bootstrap-5.3.8-dist/ ← Local Bootstrap framework bundle
│   └── team/               ← Health center team media
├── README.md               ← Project overview + setup instructions
└── package.json            ← Root npm scripts (delegates to backend/)
```

---

## Frontend Files

### `index.html`
| Property | Value |
|----------|-------|
| **Layer** | Frontend — Login Page |
| **Purpose** | Original login form; likely legacy from the localStorage-only version |
| **Status** | ⚠️ NEEDS HUMAN DECISION — may be superseded by `app.html`'s built-in login view |
| **FR Coverage** | FR-1.1, FR-1.2, FR-1.5 |

### `app.html`
| Property | Value |
|----------|-------|
| **Layer** | Frontend — SPA Shell |
| **Purpose** | Single HTML file that bootstraps the entire application. Loads Bootstrap, Google Fonts, `style.css`, and `app.js`. All views are injected into this shell via JS routing |
| **Status** | ✅ Active — Express serves this as the SPA fallback for all non-API routes |
| **FR Coverage** | All FR-1 through FR-11 (shell for all views) |

### `app.js`
| Property | Value |
|----------|-------|
| **Layer** | Frontend — All Application Logic |
| **Purpose** | Monolithic JS file handling: routing, API calls (fetch), dashboard rendering, form logic, CRUD operations, PDF/Excel generation, IndexedDB offline engine, sync queue, toast notifications, pagination |
| **Size** | 148,641 bytes (~145 KB) |
| **Status** | ✅ Active — authoritative frontend (assumed) |
| **FR Coverage** | FR-1 through FR-11 (all role dashboards and features) |
| **Note** | Contains all client-side routing, state management, and UI logic — no framework |

### `app_original.js`
| Property | Value |
|----------|-------|
| **Layer** | Frontend — Archived |
| **Purpose** | Previous version of `app.js` before refactoring began |
| **Size** | 275,966 bytes (~270 KB) |
| **Status** | ⚠️ NEEDS HUMAN DECISION — safe to delete if `app.js` is confirmed complete |

### `style.css`
| Property | Value |
|----------|-------|
| **Layer** | Frontend — Design System |
| **Purpose** | Full custom CSS: design tokens, layout, sidebar, cards, modals, tables, responsive breakpoints, glassmorphism effects |
| **Size** | 29,365 bytes |
| **Status** | ✅ Active |
| **FR Coverage** | NFR-3.1 through NFR-3.8 (usability / responsive design) |

---

## Backend Files: `backend/`

### `backend/server.js`
| Property | Value |
|----------|-------|
| **Layer** | Backend — Entry Point |
| **Purpose** | Bootstraps Express app: loads env, connects MongoDB, mounts all middleware and route modules, serves frontend static files, starts HTTP server |
| **Exposes** | `http://localhost:3000` |
| **FR Coverage** | All API-level requirements |

### `backend/config/db.js`
| Property | Value |
|----------|-------|
| **Layer** | Backend — Infrastructure |
| **Purpose** | Mongoose connection factory; reads `MONGO_URI` from env; process.exit(1) on failure |
| **FR Coverage** | All (foundational DB connection) |

### `backend/.env`
| Property | Value |
|----------|-------|
| **Layer** | Backend — Configuration |
| **Purpose** | Environment variables: PORT, MONGO_URI, JWT_SECRET, JWT_EXPIRES_IN |
| **Status** | ⚠️ Contains JWT_SECRET in plaintext — should be in `.gitignore` |

### `backend/package.json`
| Property | Value |
|----------|-------|
| **Layer** | Backend — Dependency Manifest |
| **Scripts** | `start` → `node server.js` \| `dev` → `nodemon server.js` \| `seed` → `node seed.js` |
| **Dependencies** | express, mongoose, bcryptjs, jsonwebtoken, cors, dotenv, nodemon |

### `backend/seed.js`
| Property | Value |
|----------|-------|
| **Layer** | Backend — Data Seeding |
| **Purpose** | Clears all 6 collections and inserts demo data: 5 users, 4 prenatal patients, 2 children, 1 settings document |
| **Run** | `npm run seed` (from root) or `node seed.js` (from `backend/`) |
| **FR Coverage** | NFR-6.2 (pre-loaded demo data) |
| **Warning** | Destructive — deletes ALL existing data first |

---

## Backend Models: `backend/models/`

### `backend/models/User.js`
| Property | Value |
|----------|-------|
| **Collection** | `users` |
| **Fields** | `name`, `username` (unique, lowercase), `passwordHash` (bcrypt), `role` (Admin/Midwife/BHW), `contact`, `status` (Active/Archived), `lastLogin`, timestamps |
| **Methods** | `comparePassword(plain)` → bcrypt.compare; `toJSON()` → strips passwordHash |
| **Hooks** | `pre('save')` — auto-hashes `passwordHash` field if modified |
| **FR Coverage** | FR-2 (all), FR-1.1, FR-1.6 |

### `backend/models/PrenatalPatient.js`
| Property | Value |
|----------|-------|
| **Collection** | `prenatalpatients` |
| **Fields** | `name`, `age`, `lmp`, `edd`, `gravida`, `para`, `address`, `contact`, `status` (Active/Delivered/High-Risk/Archived), `highRisk`, `highRiskNote`, `visits[]` (embedded visitSchema), `delivery` (embedded deliverySchema), `createdBy`, `archived`, timestamps |
| **Embedded Schemas** | `visitSchema` (date, aog, bp, weight, fundalHeight, fhr, remarks); `deliverySchema` (date, type, outcome, birthWeight) |
| **FR Coverage** | FR-5.1 through FR-5.9 |

### `backend/models/Child.js`
| Property | Value |
|----------|-------|
| **Collection** | `children` |
| **Fields** | `name`, `dob`, `sex` (Male/Female), `motherName`, `address`, `purok`, `contact`, `vaccines[]` (embedded vaccineGivenSchema), `createdBy`, `archived`, timestamps |
| **Embedded Schemas** | `vaccineGivenSchema` (vaccineId, dose, date, givenBy) |
| **FR Coverage** | FR-6.1 through FR-6.9 |

### `backend/models/AuditLog.js`
| Property | Value |
|----------|-------|
| **Collection** | `auditlogs` |
| **Fields** | `userId` (ObjectId ref User, nullable), `username`, `role`, `action` (enum: login/logout/create/update/delete/view/export/archive/restore/reset_password/upload), `target`, `details`, `timestamp` |
| **Indexes** | `timestamp: -1`, `username: 1`, `action: 1` |
| **FR Coverage** | FR-3.1 through FR-3.6 |

### `backend/models/Report.js`
| Property | Value |
|----------|-------|
| **Collection** | `reports` |
| **Fields** | `type` (generated/scanned), `title`, `program` (Prenatal/Immunization/Senior-Chronic/Other), `month`, `year`, `dataSnapshot` (Mixed — JSON snapshot), `fileType`, `fileName`, `dataUrl` (base64), `docType`, `generatedBy`, timestamps |
| **Indexes** | `createdAt: -1`, composite on type/program/year/month |
| **FR Coverage** | FR-8.1, FR-8.5, FR-8.6 |
| **Warning** | base64 storage in MongoDB will not scale for large files |

### `backend/models/Settings.js`
| Property | Value |
|----------|-------|
| **Collection** | `settings` |
| **Fields** | `barangayName`, `municipality`, `healthCenterName`, `address`, `contact`, timestamps |
| **Pattern** | Singleton — always findOne(), created with defaults if missing |
| **FR Coverage** | FR-4.1, FR-4.2 |

---

## Backend Middleware: `backend/middleware/`

### `backend/middleware/auth.js`
| Property | Value |
|----------|-------|
| **Exports** | `protectRoute`, `requireRole(...roles)` |
| **protectRoute** | Reads `Authorization: Bearer <token>`, verifies JWT, fetches live user from DB, checks status=Active, attaches `req.user` |
| **requireRole** | Factory that returns middleware checking `req.user.role` against an allow-list |
| **FR Coverage** | FR-1.2, FR-1.4, NFR-2.2, NFR-2.3 |

### `backend/middleware/audit.js`
| Property | Value |
|----------|-------|
| **Exports** | `createAuditLog({ userId, username, role, action, target, details })`, `auditLog(action, target)` middleware factory |
| **createAuditLog** | Direct helper called in route handlers; swallows its own errors |
| **auditLog** | Express middleware wrapping `res.json` to log after 2xx response |
| **FR Coverage** | FR-3.1, NFR-2.4 |

---

## Backend Routes: `backend/routes/`

### `backend/routes/auth.js` → mounted at `/api/auth`

| Endpoint | Method | Auth | Role | FR |
|----------|--------|------|------|----|
| `/login` | POST | None | Any | FR-1.1 |
| `/logout` | POST | JWT | Any | FR-1.3 |
| `/me` | GET | JWT | Any | FR-1.4 |
| `/change-username` | PUT | JWT | Any | FR-1.6 |
| `/change-password` | PUT | JWT | Any | FR-1.6 |

### `backend/routes/users.js` → mounted at `/api/users`

| Endpoint | Method | Auth | Role | FR |
|----------|--------|------|------|----|
| `/` | GET | JWT | Admin | FR-2.2, FR-2.5, FR-2.6 |
| `/` | POST | JWT | Admin | FR-2.1 |
| `/:id` | PUT | JWT | Admin | FR-2.3, FR-2.7 |
| `/:id/status` | PUT | JWT | Admin | FR-2.9 |
| `/:id/reset-password` | PUT | JWT | Admin | FR-2.8 |
| `/:id` | DELETE | JWT | Admin | FR-2.4 |

### `backend/routes/prenatal.js` → mounted at `/api/prenatal`

| Endpoint | Method | Auth | Role | FR |
|----------|--------|------|------|----|
| `/` | GET | JWT | Any | FR-5.2, FR-5.7 |
| `/:id` | GET | JWT | Any | FR-5.2 |
| `/` | POST | JWT | Midwife, Admin | FR-5.1 |
| `/:id` | PUT | JWT | Midwife, Admin | FR-5.3, FR-5.6, FR-5.9 |
| `/:id/visits` | POST | JWT | Midwife, Admin | FR-5.5 |
| `/:id/visits/:visitId` | DELETE | JWT | Midwife, Admin | FR-5.5 |
| `/:id/archive` | PUT | JWT | Midwife, Admin | FR-5.4 |

### `backend/routes/children.js` → mounted at `/api/children`

| Endpoint | Method | Auth | Role | FR |
|----------|--------|------|------|----|
| `/` | GET | JWT | Any | FR-6.2, FR-6.7 |
| `/:id` | GET | JWT | Any | FR-6.2 |
| `/` | POST | JWT | Midwife, Admin | FR-6.1 |
| `/:id` | PUT | JWT | Midwife, Admin | FR-6.3 |
| `/:id` | DELETE | JWT | Midwife, Admin | FR-6.4 |
| `/:id/vaccines` | PUT | JWT | Midwife, Admin | FR-6.5 |

### `backend/routes/audit.js` → mounted at `/api/audit`

| Endpoint | Method | Auth | Role | FR |
|----------|--------|------|------|----|
| `/` | GET | JWT | Admin | FR-3.2, FR-3.3, FR-3.4 |
| `/clear` | DELETE | JWT | Admin | FR-3.6 |

### `backend/routes/reports.js` → mounted at `/api/reports`

| Endpoint | Method | Auth | Role | FR |
|----------|--------|------|------|----|
| `/` | GET | JWT | Any | FR-8.5 |
| `/` | POST | JWT | Midwife, Admin | FR-8.1 |
| `/:id` | DELETE | JWT | Midwife, Admin | — |

### `backend/routes/settings.js` → mounted at `/api/settings`

| Endpoint | Method | Auth | Role | FR |
|----------|--------|------|------|----|
| `/` | GET | JWT | Any | FR-4.1, FR-4.2 |
| `/` | PUT | JWT | Admin | FR-4.1, FR-4.2 |

---

## Legacy/Unknown Files

| File | Classification | Status |
|------|---------------|---------------|
| `public/component-diagram.html` | Possibly an architecture visualization tool | Moved to public/ |
| `public/component-diagram.css` | Styles for the above | Moved to public/ |
| `public/index.html` | May be legacy login page | Moved to public/ |
| `public/team/` directory | Developer team assets | Moved to public/ |

---

## Not Yet Created (Missing Files for Future Features)

| Required File | Feature | Status |
|---------------|---------|--------|
| `backend/models/Resident.js` | FR-9: Resident Profiles | Not Started |
| `backend/models/Household.js` | FR-10: Household Folders | Not Started |
| `backend/models/ChronicPatient.js` | FR-7: Senior/Chronic Disease | Not Started |
| `backend/routes/residents.js` | FR-9 | Not Started |
| `backend/routes/households.js` | FR-10 | Not Started |
| `backend/routes/chronic.js` | FR-7 | Not Started |

### `backend/models/Vaccine.js`
| **Collection** | `vaccines` |
| **Fields** | `name`, `description`, `isActive`, timestamps |

### `backend/routes/vaccines.js` ? mounted at `/api/vaccines`
| Method | Route | Auth | Role | Purpose |
|---|---|---|---|---|
| GET | `/` | JWT | Any | Get masterlist of vaccines |
| POST | `/` | JWT | Midwife, Admin | Add new vaccine to masterlist |
| DELETE | `/:id` | JWT | Midwife, Admin | Remove vaccine from masterlist |
