# Barangay Health Information System (BHIS) — Complete System & API Documentation

**Version:** 2.0 (3NF Normalized Architecture)  
**Target Facility:** Barangay Kibalabag Health Center (Configurable via Facility & Barangay Settings)  
**Stack:** Node.js, Express.js v4, MongoDB Atlas (Mongoose ODM), Vanilla JS SPA + PWA, Vercel Serverless

---

## 1. System Overview & Architecture

The **Barangay Health Information System (BHIS)** is a full-stack, role-based clinical and administrative web application built for Philippine barangay health stations. It digitizes **DOH FHSIS Maternal/Prenatal Care**, **Expanded Program on Immunization (EPI)** child registries, **Health Staff RBAC**, **Monthly & Scanned Reporting**, **Audit Trail Logging**, and **Cloud Integrations** (Gmail SMTP, Google OAuth, Google Calendar/Tasks, Google Drive 3NF Backups, TextBee SMS, and reCAPTCHA v2).

### High-Level Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend SPA + PWA (public/)"]
        UI["Vanilla JS SPA (app.html + js/core + js/modules)"]
        SW["Service Worker (sw.js / bhis-pwa-v6)"]
        MOB["Mobile-Web App Shell (<=768px)"]
    end

    subgraph Backend["Express REST API (backend/ & api/index.js)"]
        MW["Security Headers, CORS, Sanitizer, Rate Limiter"]
        AUTH["JWT Auth & RBAC Middleware"]
        CTRL["9 Domain Routers & Controllers"]
        CONC["Timestamp Concurrency Engine"]
    end

    subgraph Data["MongoDB Atlas (3NF Normalized)"]
        CLIN["Prenatal, Visits, Supplements, Labs, Deliveries, Postpartum, Children, Immunizations"]
        REF["Puroks, Vaccines, Users, Settings, Reports, AuditLogs"]
    end

    subgraph Cloud["External Integrations"]
        SMTP["Gmail SMTP (OTP & Alerts)"]
        GAPI["Google OAuth / Calendar / Drive"]
        SMS["TextBee SMS Gateway"]
    end

    UI --> SW
    UI --> MW --> AUTH --> CTRL
    CTRL --> CONC
    CTRL --> CLIN
    CTRL --> REF
    CTRL --> SMTP
    CTRL --> GAPI
    CTRL --> SMS
```

### Repository Structure

| Path | Purpose |
|---|---|
| `api/index.js` | Vercel serverless entry point exporting the Express `app` |
| `backend/app.js` | Express app configuration, global security middleware, rate limiters, MongoDB connection, router mounting |
| `backend/routers/` | 9 Express routers (`auth`, `users`, `prenatal`, `children`, `vaccines`, `reports`, `settings`, `audit`, `concurrency`) |
| `backend/controllers/` | Business logic, input validation, 3NF hydration, and audit logging |
| `backend/models/` | 19 Mongoose schemas implementing 3NF clinical & operational collections |
| `backend/middleware/` | `auth.js`, `rateLimiter.js`, `sanitizeInput.js`, `securityHeaders.js`, `audit.js`, `verifyRecaptcha.js`, `errorHandler.js` |
| `backend/utils/` | `permissions.js`, `normalizer.js`, `normalizedSync.js`, `timestampConcurrency.js`, `mailer.js`, `sms.js`, `googleCalendar.js`, `googleDrive.js`, `configHelper.js` |
| `public/` | Static SPA (`app.html`, `index.html`, `staff.html`, `sw.js`, `manifest.json`) |
| `public/js/core/` | `config.js`, `api.js`, `auth.js`, `permissions.js`, `router.js`, `ui.js`, `utils.js`, `concurrency.js` |
| `public/js/modules/` | `dashboard.js`, `prenatal.js`, `immunization.js`, `immunization-helpers.js`, `reports.js`, `users.js`, `settings-audit.js` |
| `public/design-style/` | Modular CSS (`bhis-core.css`, `bhis-dashboard.css`, `bhis-clinical.css`, `bhis-mobile.css`) |
| `scripts/` | `migrate3NF.js`, `seedDatabase.js`, `populateSimulationData.js`, `normalize_and_audit_bhis.js` |
| `vercel.json` | Vercel routing rules (`/api/*` → `/api/index.js`, SPA fallback → `/app.html`) |

---

## 2. Role-Based Access Control (RBAC) & Permissions

Permissions are computed identically on the backend (`backend/utils/permissions.js`) and frontend (`public/js/core/permissions.js`) from `(role, profession, email)`.

| Role / Profession | `canManageSystem` | `canReadMedical` | `canWriteMedical` | `canDeleteMedical` | Eligible Clinical Vaccinator | Notes |
|---|:---:|:---:|:---:|:---:|:---:|---|
| **Super Admin** (`Admin` + `SU_EMAIL`) | Yes | Depends on profession | If `Midwife` | If `Midwife` | If `Midwife` / `BHW` | Direct API/env changes without approval wait; protected from edits by other Admins |
| **Admin + Midwife** | Yes | Yes | Yes | Yes | Yes | Full administrative & clinical write/delete access |
| **Admin + BHW** | Yes | Yes | **No** (Read-Only) | **No** | Yes | Full system administration; strictly **read-only** in Prenatal & Immunization |
| **Admin + IT Specialist** | Yes | **No** | **No** | **No** | **No** | Pure system & integration administration; no clinical access |
| **Midwife** | No | Yes | Yes | **No** (Archive only) | Yes | Primary clinical operator for Prenatal, Immunization, Vaccines, Reports |
| **BHW** | No | Yes | **No** (Read-Only) | **No** | Yes | Field-visit dashboard, Purok Visit Planner, read-only Prenatal & Child schedules |

---

## 3. 3NF Normalized Database Schema

All clinical data is normalized to **Third Normal Form (3NF)** across dedicated MongoDB collections, eliminating embedded array bloat and duplicate patient/purok/vaccine strings.

### Entity-Relationship Overview

```mermaid
erDiagram
    PUROK ||--o{ PRENATAL_PATIENT : "locates"
    PUROK ||--o{ CHILD : "locates"
    USER ||--o{ PRENATAL_PATIENT : "creates"
    USER ||--o{ CHILD : "creates"
    PRENATAL_PATIENT ||--|| PRENATAL_OBSTETRIC : "has"
    PRENATAL_PATIENT ||--o| PRENATAL_SCHEDULE : "schedules"
    PRENATAL_PATIENT ||--o{ PRENATAL_VISIT : "attends"
    PRENATAL_PATIENT ||--o{ PRENATAL_SUPPLEMENT : "receives"
    PRENATAL_PATIENT ||--o{ PRENATAL_LAB : "screened_in"
    PRENATAL_PATIENT ||--o| PRENATAL_DELIVERY : "delivers"
    PRENATAL_DELIVERY ||--o{ POSTPARTUM_VISIT : "followed_by"
    PRENATAL_PATIENT ||--o{ CHILD : "mother_of"
    CHILD ||--o{ IMMUNIZATION_RECORD : "receives"
    PRENATAL_PATIENT ||--o{ IMMUNIZATION_RECORD : "maternal_td"
    VACCINE ||--o{ IMMUNIZATION_RECORD : "catalog_ref"
    USER ||--o{ AUDIT_LOG : "performs"
```

### Complete Collections Reference (19 Models)

| Collection | Model File | Key Fields & Purpose |
|---|---|---|
| `users` | `User.js` | `name`, `username`, `email`, `passwordHash`, `role`, `profession`, `status`, `isFirstLogin`, `contact`, `profilePhoto`, `lastLogin` |
| `puroks` | `Purok.js` | Normalized barangay puroks/sitios (`name`, `barangay`, `municipality`, `province`, `latitude`, `longitude`) |
| `vaccines` | `Vaccine.js` | DOH EPI catalog (`code`, `name`, `totalDoses`, `recommendedAgeWeeks`, `route`, `site`, `dosage`, `isMaternal`, `doses[]`) |
| `prenatalpatients` | `PrenatalPatient.js` | Patient-level demographics (`familySerialNo` ≤30, `firstName`/`middleInitial`/`lastName` ≤50, `purokId`, `socioEconomicStatus`, `ageCategory`, `lmp`, `edc`, `gravida`, `para`, `nutritionalAssessmentBMI`, `fimStatus`, `highRisk`, `status`, `archived`) |
| `prenatalobstetrics` | `PrenatalObstetric.js` | 1:1 obstetric profile (`patientId`, `lmp`, `edc`, `gravida`, `para`, `nutritionalAssessmentBMI`, `highRisk`, `highRiskNote`) |
| `prenatalschedules` | `PrenatalSchedule.js` | 1:1 upcoming prenatal appointment (`patientId`, `nextVisitDate`, `targetVisitLabel`, `scheduledVisitNotes`) |
| `prenatalvisits` | `PrenatalVisit.js` | Individual checkups (`patientId`, `date`, `trimester`, `aogWeeks`, `bpSystolic`, `bpDiastolic`, `weightKg`, `fundicHeightCm`, `fetalHeartTone`, `presentation`, `dangerSigns`, `findings`, `nextVisitDate`) |
| `prenatalsupplements` | `PrenatalSupplement.js` | Dispensed micronutrients (`patientId`, `visitId`, `supplementType` enum: `ironFolicAcid`, `calciumCarbonate`, `postpartumIronFolicAcid`, `iodineCapsule`, `dewormingTablet`, `vitaminA`, `givenIron`; `dateGiven`, `quantity`) |
| `prenatallabs` | `PrenatalLab.js` | Unique `(patientId, testType)` screenings (`cbcHgbHct`, `syphilis`, `hepatitisB`, `hiv`, `gestationalDiabetes`; `screeningDate`, `result`) |
| `prenataldeliveries` | `PrenatalDelivery.js` | 1:1 birth record (`patientId`, `childId`, `deliveryDateTime`, `outcome`, `deliveryType`, `birthWeightCategory`, `newbornSex`) |
| `postpartumvisits` | `PostpartumVisit.js` | Post-delivery checks (`patientId`, `deliveryId`, `visitLabel` e.g. `Within 24 hours` / `Within 7 days`, `visitDate`, `remarks`) |
| `children` | `Child.js` | Child registry (`firstName`/`middleName`/`lastName` ≤50, `suffix`, `dob`, `sex`, `motherId`, `purokId`, `contact` ≤20, `archived`) |
| `immunizationrecords` | `ImmunizationRecord.js` | Unified child EPI & maternal Td dose log (`childId`, `patientId`, `vaccineId`, `doseNumber`, `status`: `Scheduled`/`Given`/`Overdue`/`Missed`, `dateGiven`, `scheduledDate`, `lotNumber`, `site`, `administeredById`) |
| `reports` | `Report.js` | Generated monthly FHSIS snapshots & uploaded scanned documents (`type`: `generated`/`scanned`, `title` ≤120, `program`, `month`, `year`, `dataSnapshot`, `fileType`, `fileName`, `dataUrl`) |
| `settings` | `Settings.js` | Singleton facility metadata (`barangayName`, `municipality`, `healthCenterName`, `address`, `contact`, `facilityLogo`) + cloud integration credentials (masked on GET) |
| `auditlogs` | `AuditLog.js` | Immutable system & personal activity trail (`userId`, `username`, `role`, `action`, `target`, `details`, `timestamp`) |
| `envchangerequests` | `EnvChangeRequest.js` | Pending Super Admin approval requests for API/env changes (`confirmationCode`, `requestedChanges`, `status`, `expiresAt`) |
| `otptokens` | `OtpToken.js` | Short-lived hashed OTP codes for first-login & password reset |
| `passwordresettokens` | `PasswordResetToken.js` | One-time URL password reset tokens |

---

## 4. Security Architecture & Controls

### 4.1 Authentication & Session Management
- **JWT Bearer Tokens:** Signed with `JWT_SECRET` (`JWT_EXPIRES_IN=8h`), sent via `Authorization: Bearer <token>`.
- **Idle Auto-Logout:** 20-minute client inactivity timeout (`Auth.SESSION_TIMEOUT`) tracked via `sessionStorage`.
- **Session Metadata:** Records `loginTime` and `sessionStartedAt` on login and preserves `profession`, `permissions`, and `loginTime` across `/api/auth/me` syncs.
- **First-Login Verification:** New accounts require Email OTP, SMS OTP, or Google email verification matching the account's registered email before full access.

### 4.2 Rate Limiting (`backend/middleware/rateLimiter.js`)
Every API response includes `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`. Exceeding any limit returns **HTTP `429 Too Many Requests`** with `Retry-After`.

| Limiter | Scope | Limit | Window |
|---|---|---:|---|
| `apiLimiter` | All `/api/*` requests | 300 req | 15 minutes |
| `writeLimiter` | All `POST`/`PUT`/`PATCH`/`DELETE` under `/api/*` | 60 req | 1 minute |
| `authLimiter` | `/api/auth/login`, `/google-login`, `/first-login/verify-google` | 20 req | 15 minutes |
| `otpSendLimiter` | `/first-login/send-otp`, `/forgot-password-otp/send` | 5 req | 10 minutes |
| `otpVerifyLimiter` | `/first-login/verify-otp`, `/forgot-password-otp/*`, `/reset-via-token` | 15 req | 15 minutes |

### 4.3 Input Sanitization, File Upload Security & Token Validation
- **NoSQL Injection Guard (`sanitizeInput.js`):** Recursively strips `$` operators and prototype-pollution keys from `req.body`, `req.query`, and `req.params`.
- **Strict Field Validation:** Character allowlists and `maxlength` limits enforced on both frontend and Mongoose schemas for Prenatal FSN/Names/Address, Child Names/Mother/Contact/Address/Purok, and Profile Full Name.
- **Scanned Report Anti-Script Protection (`reportsController.js`):**
  - Blocks HTML tags/scripts in titles & filenames.
  - Whitelists MIME types strictly to `image/jpeg`, `image/png`, `image/webp`, and `application/pdf` (blocking `.svg`, `.html`, `.js`, `.php`, executables).
  - Verifies binary **magic bytes** (`FF D8 FF`, `89 50 4E 47`, `RIFF…WEBP`, `%PDF-`), blocks `<script` payloads, and rejects PDFs containing `/JavaScript`, `/JS`, `/Launch`, or `/OpenAction`.
- **Pre-Save API Token Validation (`settingsController.js`):** Validates Google Client ID suffix (`.apps.googleusercontent.com`) and verifies Google Calendar/Drive OAuth access tokens against `https://oauth2.googleapis.com/tokeninfo` before persisting.
- **Super Admin PIN & Approval Gate:** API & Cloud Integrations tab is locked behind `POST /api/settings/verify-api-pin` (`State._apiTabUnlocked` enforced on all entry paths). Facility & Barangay saves are strictly separated from API/env updates.

### 4.4 Timestamp-Based Concurrency Control
All major models use `timestampConcurrencyPlugin` (`readTS`, `writeTS`). Before editing a record, the client acquires a read timestamp via `/api/concurrency/:resource/:id/acquire` and sends `expectedWriteTS` on save; stale writes are rejected with **HTTP `409 Conflict`**.

---

## 5. Complete REST API Documentation

**Base URL (Local):** `http://localhost:5000/api` (proxied via frontend `http://localhost:3000/api`)  
**Base URL (Production):** `https://<your-vercel-domain>/api`  
**Auth Header:** `Authorization: Bearer <jwt_token>`  
**Standard Error Format:** `{ "error": "Human-readable error message" }`

---

### 5.1 Health Check

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/` | Public | Returns API online status and top-level endpoint map |

---

### 5.2 Authentication (`/api/auth`)

| Method | Endpoint | Auth / Guard | Rate Limit | Description |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Admin (`requireRole('Admin')`) | `writeLimiter` | Register a new staff account |
| `POST` | `/api/auth/login` | Public (+ optional reCAPTCHA) | `authLimiter` | Authenticate with `{ username, password, recaptchaToken? }`; returns `{ token, user }` or first-login challenge |
| `POST` | `/api/auth/google-login` | Public | `authLimiter` | Authenticate with Google ID token (`{ credential }`) |
| `POST` | `/api/auth/google-exchange` | Authenticated | `writeLimiter` | Exchange Google OAuth code for Calendar/Drive tokens |
| `GET` | `/api/auth/google-config` | Public | `apiLimiter` | Returns `{ enabled, clientId }` for Google Sign-In |
| `POST` | `/api/auth/first-login/send-otp` | Public | `otpSendLimiter` | Send first-login verification OTP via email or SMS |
| `POST` | `/api/auth/first-login/verify-otp` | Public | `otpVerifyLimiter` | Verify first-login OTP and issue active JWT session |
| `POST` | `/api/auth/first-login/verify-google` | Public | `authLimiter` | Complete first-login verification via Google email match |
| `POST` | `/api/auth/forgot-password-otp/send` | Public | `otpSendLimiter` | Send password-reset OTP to registered email or phone |
| `POST` | `/api/auth/forgot-password-otp/verify-otp` | Public | `otpVerifyLimiter` | Verify password-reset OTP (Step 2a) |
| `POST` | `/api/auth/forgot-password-otp/do-reset` | Public | `otpVerifyLimiter` | Set new password after OTP verification (Step 2b) |
| `POST` | `/api/auth/forgot-password-otp/verify-reset` | Public | `otpVerifyLimiter` | Legacy combined OTP verify + password reset |
| `GET` | `/api/auth/validate-reset-token` | Public | `apiLimiter` | Validate legacy email reset token |
| `POST` | `/api/auth/reset-via-token` | Public | `otpVerifyLimiter` | Reset password via legacy email token |
| `POST` | `/api/auth/logout` | Authenticated | `writeLimiter` | Log out and record audit event |
| `GET` | `/api/auth/me` | Authenticated | `apiLimiter` | Return current user payload with `role`, `profession`, `permissions`, `lastLogin` |
| `PUT` | `/api/auth/update-profile` | Authenticated | `writeLimiter` | Update own `name` (2–80 chars), `contact`, and (for Admins) `profession` |
| `PUT` | `/api/auth/change-username` | Authenticated | `writeLimiter` | Change own login username |
| `PUT` | `/api/auth/change-email` | Authenticated | `writeLimiter` | Change own primary email (blocks Super Admin email hijack) |
| `PUT` | `/api/auth/change-password` | Authenticated | `writeLimiter` | Change password with current password verification |
| `PUT` | `/api/auth/force-change-password` | Authenticated | `writeLimiter` | Complete forced password change on temporary password |
| `PUT` | `/api/auth/upload-photo` | Authenticated | `writeLimiter` | Upload base64 profile photo |
| `DELETE` | `/api/auth/remove-photo` | Authenticated | `writeLimiter` | Remove profile photo |
| `POST` | `/api/auth/forgot-password` | Authenticated | `writeLimiter` | Trigger self-service reset email while logged in |

---

### 5.3 Health Staff & User Management (`/api/users`)

| Method | Endpoint | Auth / Guard | Description |
|---|---|---|---|
| `GET` | `/api/users/staff` | Authenticated (All Roles) | List active clinical personnel (`Midwife`, `BHW`, `Admin + Midwife`, `Admin + BHW`) for vaccinator dropdowns |
| `GET` | `/api/users` | `canManageSystem` | Paginated staff directory (`?page=&limit=&search=&role=&status=`) |
| `POST` | `/api/users` | `canManageSystem` | Create new staff account (`name`, `username`, `email`, `role`, `profession`, `contact`, `password`) |
| `PUT` | `/api/users/:id` | `canManageSystem` | Update staff profile, role, or profession (protected Admin/Super Admin guards enforced) |
| `POST` | `/api/users/:id/confirm-profession` | `canManageSystem` | Confirm pending profession change code |
| `PUT` | `/api/users/:id/status` | `canManageSystem` | Toggle `Active` / `Archived` status |
| `PUT` | `/api/users/:id/reset-password` | `canManageSystem` | Admin-initiated password reset |
| `POST` | `/api/users/:id/temp-password` | `canManageSystem` | Generate one-time temporary password |
| `DELETE` | `/api/users/:id` | `canManageSystem` | Permanently delete an archived non-protected staff user |

---

### 5.4 Prenatal / Maternal Care (`/api/prenatal`)

| Method | Endpoint | Auth / Guard | Description |
|---|---|---|---|
| `GET` | `/api/prenatal` | `canReadMedical` | Paginated hydrated 3NF prenatal list (`?page=&limit=&search=&status=&archived=true/false`) |
| `GET` | `/api/prenatal/:id` | `canReadMedical` | Get full hydrated patient record (includes visits, supplements, labs, delivery, postpartum visits, maternal Td records) |
| `POST` | `/api/prenatal` | `canWriteMedical` | Register new expectant mother (evaluates high-risk rules & syncs 3NF collections) |
| `PUT` | `/api/prenatal/:id` | `canWriteMedical` | Update demographics, obstetric data, labs, supplements, delivery, postpartum visits (checks `expectedWriteTS`) |
| `POST` | `/api/prenatal/:id/visits` | `canWriteMedical` | Record a new prenatal visit (`date`, `trimester`, `aogWeeks`, `bp`, `weightKg`, `fundicHeightCm`, `fetalHeartTone`, `nextVisitDate`) |
| `DELETE` | `/api/prenatal/:id/visits/:visitId` | `canWriteMedical` | Delete a specific prenatal visit |
| `PUT` | `/api/prenatal/:id/archive` | `canWriteMedical` | Archive or restore a prenatal record |
| `DELETE` | `/api/prenatal/:id` | `canDeleteMedical` | Permanently delete an archived prenatal record and cascade-clean 3NF sub-records |

---

### 5.5 Child Immunization Registry (`/api/children`)

| Method | Endpoint | Auth / Guard | Description |
|---|---|---|---|
| `GET` | `/api/children` | `canReadMedical` | Paginated hydrated child registry (`?page=&limit=&search=&archived=true/false`) with linked `motherName`, `purok`, and `vaccines[]` |
| `GET` | `/api/children/:id` | `canReadMedical` | Get single child record with full immunization history & schedule |
| `POST` | `/api/children` | `canWriteMedical` | Register child (`firstName`, `middleName`, `lastName`, `suffix`, `dob`, `sex`, `motherId`/`motherName`, `purok`, `contact`) |
| `PUT` | `/api/children/:id` | `canWriteMedical` | Update child demographics & parent info (checks `expectedWriteTS`) |
| `PUT` | `/api/children/:id/archive` | `canWriteMedical` | Archive child record |
| `PUT` | `/api/children/:id/restore` | `canWriteMedical` | Restore archived child record |
| `DELETE` | `/api/children/:id` | `canDeleteMedical` | Permanently delete child and associated `ImmunizationRecord`s |
| `PUT` | `/api/children/:id/vaccines` | `canWriteMedical` | Log/update administered vaccine doses (`vaccineId`, `dose`, `dateGiven`, `administeredBy`, `lotNumber`, `site`) |
| `POST` | `/api/children/:id/schedule` | `canWriteMedical` | Create or update an upcoming vaccine schedule (`vaccineId`, `dose`, `scheduledDate`, `scheduledTime`, `venue`) |
| `DELETE` | `/api/children/:id/schedule/:vaccineId/:dose` | `canWriteMedical` | Cancel a `Scheduled` or `Overdue` vaccine appointment |

---

### 5.6 Vaccine Catalog (`/api/vaccines`)

| Method | Endpoint | Auth / Guard | Description |
|---|---|---|---|
| `GET` | `/api/vaccines` | `canReadMedical` | List all configured DOH EPI & maternal vaccines |
| `POST` | `/api/vaccines/seed-doh` | `canWriteMedical` | Seed standard DOH EPI vaccine schedule if missing |
| `POST` | `/api/vaccines` | `canWriteMedical` | Add a custom vaccine to the catalog |
| `PUT` | `/api/vaccines/:id` | `canWriteMedical` | Update vaccine details, dosage, or schedule offsets |
| `DELETE` | `/api/vaccines/:id` | `canWriteMedical` | Remove a vaccine from the catalog |

---

### 5.7 Health Reports & Scanned Archiving (`/api/reports`)

| Method | Endpoint | Auth / Guard | Description |
|---|---|---|---|
| `GET` | `/api/reports` | `canReadMedical` | List reports by `?type=generated` or `?type=scanned` |
| `POST` | `/api/reports` | `canWriteMedical` (25 MB JSON limit) | Save generated FHSIS monthly snapshot or upload validated scanned JPG/PNG/WEBP/PDF report (max 10 MB decoded) |
| `DELETE` | `/api/reports/:id` | `canWriteMedical` | Delete a generated or scanned report |

---

### 5.8 System Settings & Cloud Integrations (`/api/settings`)

| Method | Endpoint | Auth / Guard | Description |
|---|---|---|---|
| `GET` | `/api/settings` | Optional Auth | Public callers receive facility identity & feature flags; Admins receive full config with secrets masked as `'••••'` |
| `POST` | `/api/settings/verify-api-pin` | `canManageSystem` | Verify Super Admin Master PIN before unlocking API & Cloud Integrations tab |
| `PUT` | `/api/settings` | `canManageSystem` | Update facility metadata (immediate) or API/env settings (validates tokens; requires Super Admin or approval code for non-Super Admins) |
| `POST` | `/api/settings/request-env-otp` | `canManageSystem` (Super Admin) | Send 6-digit OTP to Super Admin email |
| `POST` | `/api/settings/confirm-env-request` | `canManageSystem` | Confirm pending env change request with 6-digit code or Master PIN |
| `GET` | `/api/settings/pending-env-request` | `canManageSystem` | Poll approval status (`?requestId=...`) |
| `GET` | `/api/settings/direct-approve-env` | Signed Link (`requestId` + `code`) | One-click email approval link for Super Admin |
| `POST` | `/api/settings/restore-env` | `canManageSystem` | Revert custom DB credentials back to `.env` defaults |
| `POST` | `/api/settings/test-email` | `canManageSystem` | Verify live SMTP connection |
| `POST` | `/api/settings/test-sms` | `canManageSystem` | Send test SMS via TextBee / Semaphore |
| `POST` | `/api/settings/test-google-calendar` | `canManageSystem` | Verify Google Calendar & Tasks API connection |
| `POST` | `/api/settings/google-calendar/token` | Admin / Midwife | Store Google Calendar OAuth token |
| `POST` | `/api/settings/google-calendar/sync` | Admin / Midwife | Push patient/vaccine schedule to Google Calendar & Tasks |
| `POST` | `/api/settings/test-google-drive` | `canManageSystem` | Verify Google Drive API connection |
| `POST` | `/api/settings/google-drive/token` | Admin / Midwife | Store Google Drive OAuth token & folder ID |
| `POST` | `/api/settings/backup-to-drive` | Admin / Midwife | Export full 3NF database JSON backup to Google Drive |
| `POST` | `/api/settings/cleanup-google-tests` | Admin / Midwife | Remove temporary test events/files from Calendar & Drive |
| `POST` | `/api/settings/assign-kibalabag-addresses` | Admin / Midwife | Batch-assign Barangay Kibalabag purok addresses & GPS coordinates |

---

### 5.9 Audit & Activity Logs (`/api/audit`)

| Method | Endpoint | Auth / Guard | Description |
|---|---|---|---|
| `GET` | `/api/audit/me` | Authenticated (All Roles) | Current user's personal activity log (`?page=&limit=&search=&action=&dateFrom=&dateTo=`) |
| `POST` | `/api/audit` | Authenticated (All Roles) | Record manual client-side audit event (e.g. CSV/PDF export) |
| `GET` | `/api/audit` | `canManageSystem` | System-wide audit logs with pagination, search, action filter, and UTC+8 date range |
| `DELETE` | `/api/audit/clear` | `canManageSystem` | Clear audit logs older than specified retention period |

---

### 5.10 Concurrency Control (`/api/concurrency`)

Supported `:resource` values: `prenatal`, `children`, `vaccines`, `reports`, `users`, `settings`, `purok`.

| Method | Endpoint | Auth / Guard | Description |
|---|---|---|---|
| `POST` | `/api/concurrency/:resource/:id/acquire` | Authenticated + resource permission | Acquire read session timestamp before editing; returns `409 Conflict` if another user holds an active edit lock |
| `DELETE` | `/api/concurrency/:resource/:id/release` | Authenticated | Release active read/edit session on modal close or page unload |

---

## 6. Frontend SPA, PWA & Mobile-Web Architecture

- **Routing (`public/js/core/router.js`):** Client-side History API router supporting `/admin-dashboard`, `/midwife-dashboard`, `/bhw-dashboard`, `/admin-prenatal`, `/midwife-prenatal`, `/bhw-prenatal`, `/admin-immunization`, `/midwife-immunization`, `/bhw-children`, `/admin-reports`, `/midwife-reports`, `/admin-users`, `/admin-settings`, `/admin-audit`, `/my-activity`, and `/profile`.
- **PWA Service Worker (`public/sw.js`, cache `bhis-pwa-v6`):**
  - `/api/*`: **Network-First** with offline cache fallback for fieldwork continuity.
  - SPA navigations (`req.mode === 'navigate'`) & `.html`/`.js`/`.css`: **Network-First** (`cache: 'no-cache'`) so Vercel deploys apply immediately.
  - Static images/icons: **Stale-While-Revalidate**.
- **Mobile-Web App Shell (`public/design-style/bhis-mobile.css`):** Strictly scoped to `@media (max-width: 768px)` — adds fixed `#mobile-app-topbar`, 5-tab fixed `#mobile-bottom-nav`, safe-area insets, and full-width responsive cards without altering desktop layouts.
- **Clinical Calculations (`public/js/modules/immunization-helpers.js`):**
  - Timezone-safe UTC+8 date parsing (prevents `-1 day` `dueDate` shifts).
  - **FIC (Fully Immunized Child):** All core DOH EPI doses administered before 12 months of age.
  - **CIC (Completely Immunized Child):** All core doses administered, with completion at or after 12 months.
  - **FIM (Fully Immunized Mother):** Evaluated from actual administered maternal Td/TT doses (`status === 'Given'` or `dateGiven` present).

---

## 7. Setup, Environment Variables, Seeding & Deployment

### Environment Variables (`backend/.env`)

| Variable | Description |
|---|---|
| `PORT` / `API_PORT` / `FRONTEND_PORT` | Backend API port (`5000`) and local frontend dev server port (`3000`) |
| `MONGO_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` / `JWT_EXPIRES_IN` | JWT signing secret and expiry (`8h`) |
| `SU_EMAIL` / `SU_PIN` | Super Administrator email and Master PIN for API & Cloud Integrations |
| `EMAIL_ENABLED`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` | Gmail SMTP configuration for OTPs and security alerts |
| `APP_URL` | Public portal URL used in login & approval email links |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 credentials |
| `RECAPTCHA_ENABLED`, `RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET_KEY` | Google reCAPTCHA v2 login protection |
| `SMS_ENABLED`, `TEXTBEE_API_KEY`, `TEXTBEE_DEVICE_ID`, `TEXTBEE_SIM_SUBSCRIPTION_ID` | TextBee SMS Gateway credentials |
| `GOOGLE_CALENDAR_*`, `GOOGLE_DRIVE_*` | Google Calendar/Tasks sync & Google Drive backup OAuth credentials |

### Local Development & Utility Scripts

```bash
# Install dependencies (from backend/)
cd backend && npm install

# Start local server
node server.js

# Seed baseline defaults (dry-run by default; pass --apply to write)
node scripts/seedDatabase.js --apply

# Reset & populate full 20-Maternal + 20-Child 3NF clinic simulation (auto-backups first)
node scripts/populateSimulationData.js
```

### Vercel Deployment
- Configured via `vercel.json`: static frontend served from `public/`, all `/api/*` requests routed to `api/index.js`, and SPA routes rewritten to `/app.html`.
- `backend/app.js` maintains a serverless-safe cached MongoDB connection promise and skips writing `.env` to disk when `process.env.VERCEL` is set.
