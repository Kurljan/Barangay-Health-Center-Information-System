# BHIS API Reference
# Barangay Health Information System — Complete API Documentation

> **Base URL:** `http://localhost:3000/api`
> **Auth Scheme:** Bearer JWT — include `Authorization: Bearer <token>` in all protected requests.
> **Generated:** 2026-10-26 | Status: Authoritative

---

## Table of Contents

1. [Authentication API](#1-authentication-api--apiauth)
2. [Users API](#2-users-api--apiusers)
3. [Prenatal API](#3-prenatal-api--apiprenatal)
4. [Children / Immunization API](#4-children--immunization-api--apichildren)
5. [Vaccines Masterlist API](#5-vaccines-masterlist-api--apivaccines)
6. [Audit Log API](#6-audit-log-api--apiaudit)
7. [Reports API](#7-reports-api--apireports)
8. [Settings API](#8-settings-api--apisettings)
9. [Response Conventions](#9-response-conventions)
10. [Role-Based Access Summary](#10-role-based-access-summary)

---

## 1. Authentication API — `/api/auth`

**How it helps the system:**
Handles all identity verification for the BHIS. Supports both username/password and Google OAuth2 login, JWT session management, profile management, and a secure password-reset flow via email. This is the security gateway for every other API in the system.

---

### `POST /api/auth/register`
Self-register a new user account with role, contact, and email. Triggers first-login OTP verification.

| | |
|---|---|
| **Auth Required** | No |
| **Roles** | Any |

**Request Body**
```json
{
  "name": "Maria Santos",
  "username": "msantos",
  "email": "msantos@gmail.com",
  "password": "secretPassword123",
  "role": "Midwife",
  "contact": "09123456789"
}
```

**Success Response 201**
```json
{
  "message": "Account created! Verification code sent to your Gmail.",
  "requiresFirstLoginVerification": true,
  "userId": "...",
  "email": "m***s@gmail.com",
  "rawEmail": "msantos@gmail.com",
  "isOtpVerified": false,
  "isGoogleVerified": false
}
```

---

### `POST /api/auth/login`
Authenticate using a local username or email and password.

| | |
|---|---|
| **Auth Required** | No |
| **Roles** | Any |

**Request Body**
```json
{
  "username": "midwife01",
  "password": "secret123",
  "recaptchaToken": "optional_token_when_recaptcha_enabled"
}
```

**Success Response 200**
```json
{
  "token": "<JWT>",
  "mustChangePassword": false,
  "user": {
    "id": "...",
    "name": "Maria Santos",
    "username": "midwife01",
    "email": "maria@bhis.local",
    "role": "Midwife",
    "contact": "09xx",
    "profilePhoto": null,
    "mustChangePassword": false
  }
}
```

**Error Responses**
| Status | Meaning |
|--------|---------|
| `400` | Missing username, password, or reCAPTCHA verification failure |
| `401` | Invalid credentials |
| `403` | Account is inactive/archived |

---

### `POST /api/auth/google-login`
Authenticate using a Google OAuth2 ID token (from Google Sign-In button).

| | |
|---|---|
| **Auth Required** | No |
| **Roles** | Any |

**Request Body**
```json
{ "token": "<Google ID Token>" }
```

**Success Response 200** — same shape as `/login`

**Notes:** User account must already exist in the system with a matching email. Google OAuth does NOT auto-create accounts.

---

### `GET /api/auth/google-config`
Returns the Google OAuth Client ID so the frontend can initialize the Google Sign-In button without hardcoding the client ID.

| | |
|---|---|
| **Auth Required** | No |

**Success Response 200**
```json
{ "clientId": "xxxxxx.apps.googleusercontent.com" }
```

---

### `POST /api/auth/first-login/send-otp`
Sends or resends a 6-digit OTP to the user's registered Gmail address for first-time login verification.

| | |
|---|---|
| **Auth Required** | No |
| **Roles** | Any |

**Request Body**
```json
{ "userId": "..." }
```

**Success Response 200**
```json
{ "success": true, "message": "Verification code sent to m***s@gmail.com." }
```

---

### `POST /api/auth/first-login/verify-otp`
Verifies the 6-digit OTP code submitted by the user. If Google Auth is already verified, issues the full JWT session.

| | |
|---|---|
| **Auth Required** | No |
| **Roles** | Any |

**Request Body**
```json
{ "userId": "...", "otp": "123456" }
```

---

### `POST /api/auth/first-login/verify-google`
Verifies a Google OAuth2 ID token for the first-login verification step and links the Google account.

| | |
|---|---|
| **Auth Required** | No |
| **Roles** | Any |

**Request Body**
```json
{ "userId": "...", "token": "<Google ID Token>" }
```

---

### `POST /api/auth/forgot-password-otp/send`
Public endpoint to request a 6-digit password reset OTP sent to the user's registered Gmail address.

| | |
|---|---|
| **Auth Required** | No |
| **Roles** | Any |

**Request Body**
```json
{ "identifier": "username_or_email" }
```

**Success Response 200**
```json
{
  "success": true,
  "message": "A 6-digit verification OTP code was sent to m***s@gmail.com.",
  "userId": "...",
  "email": "m***s@gmail.com"
}
```

---

### `POST /api/auth/forgot-password-otp/verify-reset`
Public endpoint to verify the 6-digit OTP and set a new password.

| | |
|---|---|
| **Auth Required** | No |
| **Roles** | Any |

**Request Body**
```json
{
  "userId": "...",
  "otp": "123456",
  "newPassword": "newSecretPassword123"
}
```

**Success Response 200**
```json
{
  "success": true,
  "message": "Password reset successfully! You can now sign in with your new password."
}
```

---

### `POST /api/auth/logout`
Records a logout audit trail entry. The JWT is stateless so this does not invalidate the token server-side — the client must discard it.

| | |
|---|---|
| **Auth Required** | Yes |

**Success Response 200**
```json
{ "message": "Logged out successfully." }
```

---

### `GET /api/auth/me`
Returns the full profile of the currently authenticated user. Used by the frontend to restore session state on page load.

| | |
|---|---|
| **Auth Required** | Yes |

**Success Response 200**
```json
{ "user": { "id": "...", "name": "...", "role": "...", "..." : "..." } }
```

---

### `PUT /api/auth/change-username`
Allows a logged-in user to update their own username.

| | |
|---|---|
| **Auth Required** | Yes |

**Request Body**
```json
{ "newUsername": "newname01" }
```

---

### `PUT /api/auth/change-email`
Allows a logged-in user to update their own email address. The new email is used for future Google OAuth logins and password reset links.

| | |
|---|---|
| **Auth Required** | Yes |

**Request Body**
```json
{ "email": "newemail@example.com" }
```

---

### `PUT /api/auth/change-password`
Change password with verification of the current password.

| | |
|---|---|
| **Auth Required** | Yes |

**Request Body**
```json
{
  "currentPassword": "oldpass",
  "newPassword": "newpass123"
}
```

**Validation:** `newPassword` must be >= 6 characters.

---

### `PUT /api/auth/force-change-password`
Used on first login when `mustChangePassword` is `true`. Sets a new password WITHOUT requiring the old one.

| | |
|---|---|
| **Auth Required** | Yes |

**Request Body**
```json
{ "newPassword": "newpass123" }
```

---

### `PUT /api/auth/upload-photo`
Stores a base64-encoded profile photo. Only accepts `data:image/*` format strings up to 1.5 MB.

| | |
|---|---|
| **Auth Required** | Yes |

**Request Body**
```json
{ "photo": "data:image/jpeg;base64,/9j/4AAQ..." }
```

**Success Response 200**
```json
{ "message": "Profile photo updated.", "profilePhoto": "data:image/jpeg;base64,..." }
```

---

### `DELETE /api/auth/remove-photo`
Removes the user's profile photo and resets it to `null`.

| | |
|---|---|
| **Auth Required** | Yes |

---

### `POST /api/auth/forgot-password`
Admin-initiated action: sends a time-limited password reset link (valid 25 min) to the target user's email via SMTP.

| | |
|---|---|
| **Auth Required** | Yes |

**Request Body**
```json
{ "userId": "<User MongoDB _id>" }
```

**Notes:** Requires `EMAIL_HOST`, `EMAIL_USER`, `EMAIL_PASS` in `.env`. Returns `503` if email is not configured.

---

### `GET /api/auth/validate-reset-token`
Validates a password reset token before showing the reset form to the user.

| | |
|---|---|
| **Auth Required** | No |

**Query Parameters**
| Param | Required | Description |
|-------|----------|-------------|
| `token` | Yes | Raw reset token from email URL |
| `uid` | Yes | User's MongoDB ID from email URL |

**Success Response 200**
```json
{ "valid": true }
```

---

### `POST /api/auth/reset-via-token`
Submits the new password alongside the token and user ID. Marks the token as used after successful reset.

| | |
|---|---|
| **Auth Required** | No |

**Request Body**
```json
{
  "token": "<raw token>",
  "uid": "<user id>",
  "newPassword": "newpass123"
}
```

---

## 2. Users API — `/api/users`

**How it helps the system:**
Provides Admin-only CRUD operations for managing system user accounts. Controls role assignment, account activation/archiving, and password management for all health workers using the system (Admins, Midwives, BHWs).

> All routes in this group require Admin role.

---

### `GET /api/users`
List all user accounts with pagination, search, role filter, and status filter.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

**Query Parameters**
| Param | Default | Description |
|-------|---------|-------------|
| `search` | `""` | Search by name or username |
| `page` | `1` | Page number |
| `limit` | `20` | Records per page |
| `role` | `""` | Filter by role (Admin, Midwife, BHW) |
| `status` | `""` | Filter by status (Active, Archived) |

**Success Response 200**
```json
{
  "users": [],
  "total": 15,
  "page": 1,
  "pages": 1
}
```

---

### `POST /api/users`
Create a new system user account.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

**Request Body**
```json
{
  "name": "Juan dela Cruz",
  "username": "bhw_juan",
  "role": "BHW",
  "password": "temppass",
  "email": "juan@bhis.local",
  "contact": "09xxxxxxxxx"
}
```

**Success Response 201**
```json
{ "user": { "..." : "..." } }
```

---

### `PUT /api/users/:id`
Update an existing user's profile details (name, email, role, contact, etc.).

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

---

### `PUT /api/users/:id/status`
Toggle a user's status between `Active` and `Archived`. Archiving a user prevents them from logging in.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

---

### `PUT /api/users/:id/reset-password`
Admin directly sets a new password for a user (bypasses old password verification).

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

**Request Body**
```json
{ "newPassword": "newpassword123" }
```

---

### `POST /api/users/:id/temp-password`
Generates a secure random temporary password, sets `mustChangePassword = true` on the account, and returns it to the admin so it can be shared with the user out-of-band.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

**Success Response 200**
```json
{ "tempPassword": "Xk92mQ7!" }
```

---

### `DELETE /api/users/:id`
Permanently deletes a user account from the database. This action is irreversible.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

---

## 3. Prenatal API — `/api/prenatal`

**How it helps the system:**
Manages the complete lifecycle of maternal health records — from patient registration through multi-visit logging to delivery outcome recording. Supports high-risk flagging, overdue detection, and archive/restore of records. This module directly addresses FHSIS report compliance for prenatal care tracking.

---

### `GET /api/prenatal`
List prenatal records with pagination, name search, and status filter.

| | |
|---|---|
| **Auth Required** | Yes — Any Role |

**Query Parameters**
| Param | Default | Description |
|-------|---------|-------------|
| `search` | `""` | Search by patient name |
| `page` | `1` | Page number |
| `limit` | `20` | Records per page |
| `status` | `""` | Filter by status (Active, Delivered, Archived) |

---

### `GET /api/prenatal/:id`
Retrieve a single prenatal record by its MongoDB ID, including all visit logs.

| | |
|---|---|
| **Auth Required** | Yes — Any Role |

---

### `POST /api/prenatal`
Register a new prenatal patient.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

**Key Request Fields**
```json
{
  "firstName": "Maria",
  "lastName": "Santos",
  "middleName": "Cruz",
  "address": "Purok 3, San Jose",
  "purok": "Purok 3",
  "dateOfBirth": "1995-05-10",
  "lmp": "2026-01-15",
  "edc": "2026-10-22",
  "gravida": 2,
  "para": 1,
  "highRisk": false
}
```

**Success Response 201**
```json
{ "record": { "_id": "...", "..." : "..." } }
```

---

### `PUT /api/prenatal/:id`
Update core patient information for an existing prenatal record.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

---

### `POST /api/prenatal/:id/visits`
Add a new visit log entry to a prenatal record. Each visit captures clinical observations such as BP, weight, fundal height, and medications.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

**Key Request Fields**
```json
{
  "visitDate": "2026-06-15",
  "bloodPressure": "120/80",
  "weight": 62.5,
  "fundalHeight": 24,
  "fetalHeartTone": 140,
  "prescriptions": "Ferrous Sulfate",
  "remarks": "Normal visit"
}
```

---

### `DELETE /api/prenatal/:id/visits/:visitId`
Remove a specific visit log entry from a prenatal record.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

---

### `PUT /api/prenatal/:id/archive`
Toggle the archive/restore status of a prenatal record. Archived records are hidden from the default list but remain in the database for reporting.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

---

### `DELETE /api/prenatal/:id`
Permanently delete a prenatal record. Restricted to Admin only to prevent accidental data loss.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

---

## 4. Children / Immunization API — `/api/children`

**How it helps the system:**
Manages child registration and immunization tracking. Supports multi-dose vaccine schedules, appointment tracking (scheduling, updating, cancelling), completion percentage calculation, and linking children to their mothers' prenatal records. Directly addresses EPI (Expanded Program on Immunization) compliance reporting.

---

### `GET /api/children`
List child immunization records with pagination, search, and archived filter. Populates linked mother's prenatal record.

| | |
|---|---|
| **Auth Required** | Yes — Any Role |

**Query Parameters**
| Param | Default | Description |
|-------|---------|-------------|
| `search` | `""` | Search by name, mother, address, or purok |
| `page` | `1` | Page number |
| `limit` | `20` | Records per page |
| `archived` | `false` | Show archived records |

---

### `GET /api/children/:id`
Retrieve a single child record with full vaccine log and populated mother reference.

| | |
|---|---|
| **Auth Required** | Yes — Any Role |

---

### `POST /api/children`
Register a new child for immunization tracking.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

**Key Request Fields**
```json
{
  "firstName": "Jose",
  "lastName": "Santos",
  "middleName": "Cruz",
  "dateOfBirth": "2026-03-10",
  "sex": "Male",
  "address": "Purok 3, San Jose",
  "purok": "Purok 3",
  "motherName": "Maria Santos",
  "motherId": "<prenatal record _id or null>"
}
```

---

### `PUT /api/children/:id`
Update child demographic details.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

---

### `DELETE /api/children/:id`
Permanently delete a child immunization record.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

---

### `PUT /api/children/:id/vaccines`
Replace the entire vaccine log array for a child. Used for bulk sync (e.g., after BHW offline field data entry).

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

**Request Body**
```json
{
  "vaccines": [
    {
      "vaccineId": "BCG",
      "dose": 1,
      "date": "2026-03-12",
      "status": "Given",
      "givenBy": "midwife01",
      "site": "Left Arm",
      "lotNumber": "LOT-2026-01"
    }
  ]
}
```

---

### `POST /api/children/:id/schedule`
Create or update a vaccine appointment schedule for a specific dose. If the vaccine+dose combination already exists, it updates it; otherwise appends a new entry.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

**Request Body**
```json
{
  "vaccineId": "OPV",
  "dose": 2,
  "date": "2026-07-15",
  "scheduledTime": "09:00",
  "venue": "Barangay Health Center",
  "status": "Scheduled",
  "givenBy": "",
  "remarks": "Reschedule from June"
}
```

---

### `DELETE /api/children/:id/schedule/:vaccineId/:dose`
Cancel a `Scheduled` vaccine appointment for a specific vaccine and dose. Does not affect doses with `Given` status.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

**URL Parameters**
| Param | Description |
|-------|-------------|
| `id` | Child's MongoDB ID |
| `vaccineId` | Vaccine identifier string (e.g., `OPV`, `BCG`) |
| `dose` | Dose number (integer) |

---

## 5. Vaccines Masterlist API — `/api/vaccines`

**How it helps the system:**
Maintains the official list of vaccine types used in the EPI immunization program. The masterlist drives vaccine selection dropdowns in the child immunization form and ensures naming consistency across all child records. Admins and Midwives can add custom vaccines to accommodate local barangay programs beyond the standard EPI schedule.

---

### `GET /api/vaccines`
Retrieve all active vaccine types in the masterlist.

| | |
|---|---|
| **Auth Required** | Yes — Any Role |

**Success Response 200**
```json
{
  "vaccines": [
    { "_id": "...", "name": "BCG", "doses": 1, "description": "Bacillus Calmette-Guerin" },
    { "_id": "...", "name": "OPV", "doses": 3, "description": "Oral Polio Vaccine" }
  ]
}
```

---

### `POST /api/vaccines`
Add a new vaccine type to the masterlist.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

**Request Body**
```json
{
  "name": "Rotavirus",
  "doses": 2,
  "description": "Protects against rotavirus gastroenteritis"
}
```

---

### `PUT /api/vaccines/:id`
Update an existing vaccine's name, dose count, or description.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

---

### `DELETE /api/vaccines/:id`
Remove a vaccine from the masterlist.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

> Note: Deleting a vaccine from the masterlist does NOT retroactively remove it from existing child vaccine logs.

---

## 6. Audit Log API — `/api/audit`

**How it helps the system:**
Provides a tamper-evident record of all write operations (create, update, delete, login, logout) performed in the system. Enables the Admin to review who did what and when — satisfying data accountability and DOH audit trail requirements. Audit entries are automatically created by all other API controllers; no manual action is needed.

> All routes in this group require Admin role.

---

### `GET /api/audit`
List audit log entries with pagination, keyword search, and date range filtering.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

**Query Parameters**
| Param | Default | Description |
|-------|---------|-------------|
| `search` | `""` | Search by username, action, or target |
| `page` | `1` | Page number |
| `limit` | `50` | Records per page |
| `startDate` | `""` | Filter from date (ISO 8601) |
| `endDate` | `""` | Filter to date (ISO 8601) |

**Success Response 200**
```json
{
  "logs": [
    {
      "_id": "...",
      "userId": "...",
      "username": "midwife01",
      "role": "Midwife",
      "action": "create",
      "target": "Child: Jose Santos",
      "details": "Registered child for immunization tracking",
      "createdAt": "2026-10-26T06:15:00.000Z"
    }
  ],
  "total": 120,
  "page": 1,
  "pages": 3
}
```

---

### `DELETE /api/audit/clear`
Permanently delete audit log entries older than a specified date. Used for routine log rotation / compliance archival.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

**Request Body**
```json
{ "before": "2026-01-01T00:00:00.000Z" }
```

> Warning: This action is irreversible. Deleted audit entries cannot be recovered.

---

## 7. Reports API — `/api/reports`

**How it helps the system:**
Stores metadata and content for both system-generated monthly health reports and scanned/uploaded paper reports. Allows the health center to build a digital archive of FHSIS-compliant reports, eliminating physical filing. Report content is stored as base64 data (PDF or image) or as a structured data blob.

---

### `GET /api/reports`
List all saved reports, optionally filtered by type or month.

| | |
|---|---|
| **Auth Required** | Yes — Any Role |

**Query Parameters**
| Param | Description |
|-------|-------------|
| `type` | Filter by `generated` or `scanned` |
| `month` | Filter by month (e.g., `2026-10`) |

**Success Response 200**
```json
{
  "reports": [
    {
      "_id": "...",
      "title": "Prenatal Monthly Report - October 2026",
      "type": "generated",
      "month": "2026-10",
      "createdBy": "midwife01",
      "createdAt": "2026-10-26T08:00:00.000Z"
    }
  ]
}
```

---

### `POST /api/reports`
Save a new report entry. Accepts generated reports (JSON/PDF data) or scanned uploads (base64 image).

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

**Request Body**
```json
{
  "title": "Immunization Monthly Report - October 2026",
  "type": "generated",
  "month": "2026-10",
  "content": "<base64 string or JSON>"
}
```

---

### `DELETE /api/reports/:id`
Permanently delete a saved report record.

| | |
|---|---|
| **Auth Required** | Yes — Midwife / Admin |

---

## 8. Settings API — `/api/settings`

**How it helps the system:**
Manages the barangay-level system configuration (singleton record). Stores the barangay name, municipality, and health center details that appear on report headers and printed documents. The read endpoint is intentionally public so the login page can display correct branding without requiring authentication.

---

### `GET /api/settings`
Retrieve the current system configuration.

| | |
|---|---|
| **Auth Required** | No (public read) |

**Success Response 200**
```json
{
  "settings": {
    "barangayName": "San Jose",
    "municipality": "San Pedro",
    "province": "Laguna",
    "healthCenterName": "San Jose Barangay Health Center",
    "inCharge": "Dr. Juan dela Cruz"
  }
}
```

---

### `PUT /api/settings`
Update the barangay system configuration.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

**Request Body** — any subset of settings fields:
```json
{
  "barangayName": "San Jose",
  "municipality": "San Pedro",
  "province": "Laguna",
  "healthCenterName": "San Jose Barangay Health Center",
  "inCharge": "Dr. Maria Reyes"
}
```

---

### `POST /api/settings/restore-env`
Restore system default (.env) credentials for an individual service or all services. Clears custom database overrides so the application falls back cleanly to the developer base `.env` configuration.

| | |
|---|---|
| **Auth Required** | Yes — Admin Only |

**Request Body**:
```json
{
  "service": "all" // options: "google", "email", "sms", "recaptcha", "all"
}
```

**Success Response 200**
```json
{
  "message": "System default (.env) credentials restored for all services.",
  "settings": { ... },
  "activeConfig": { ... }
}
```

---

## 9. Response Conventions

### Standard List Response
```json
{
  "records": [],
  "total": 100,
  "page": 1,
  "pages": 5
}
```

### Standard Error Response
```json
{ "error": "Human-readable error message." }
```

### HTTP Status Codes Used

| Code | Meaning |
|------|---------|
| `200` | Success |
| `201` | Resource created successfully |
| `400` | Bad request / validation failure |
| `401` | Unauthenticated (no or invalid JWT) |
| `403` | Forbidden (insufficient role) |
| `404` | Resource not found |
| `410` | Resource expired (e.g., password reset token) |
| `500` | Internal server error |
| `503` | External service unavailable (e.g., SMTP email) |

---

## 10. Role-Based Access Summary

| Endpoint Group | BHW | Midwife | Admin |
|----------------|-----|---------|-------|
| `/api/auth` — login, me, profile edits | Yes | Yes | Yes |
| `/api/auth` — forgot-password | No | No | Yes |
| `/api/users` — all CRUD | No | No | Yes |
| `/api/prenatal` — read | Yes | Yes | Yes |
| `/api/prenatal` — write, visits | No | Yes | Yes |
| `/api/prenatal` — permanent delete | No | No | Yes |
| `/api/children` — read | Yes | Yes | Yes |
| `/api/children` — write, schedule | No | Yes | Yes |
| `/api/vaccines` — read | Yes | Yes | Yes |
| `/api/vaccines` — write | No | Yes | Yes |
| `/api/audit` — read, clear | No | No | Yes |
| `/api/reports` — read | Yes | Yes | Yes |
| `/api/reports` — write | No | Yes | Yes |
| `/api/settings` — read | Yes | Yes | Yes |
| `/api/settings` — write | No | No | Yes |

---

## Appendix: External Services and Libraries Used by the API

| Service / Library | Used In | How It Helps the System |
|-------------------|---------|------------------------|
| **Google OAuth2** (`google-auth-library`) | `POST /api/auth/google-login` | Allows health center staff to authenticate with their Google accounts, eliminating the need to manage separate passwords |
| **Nodemailer + SMTP** | `POST /api/auth/forgot-password` | Sends password reset emails with cryptographically secure, time-limited links (25-min expiry) |
| **JWT** (`jsonwebtoken`) | All protected routes | Provides stateless session tokens — no server-side session storage needed, scales easily |
| **bcryptjs** | All password operations | One-way hashing of all passwords stored in MongoDB; prevents exposure even if the database is compromised |
| **crypto** (Node.js built-in) | Password reset token generation | Generates cryptographically secure random tokens for email-based password resets |
| **jsPDF** (frontend CDN) | Report module | Client-side PDF export of monthly FHSIS-compliant health reports without server processing |
| **SheetJS / xlsx** (frontend CDN) | Report module | Client-side Excel export of health data for MHO submission and local record keeping |
| **IndexedDB** (browser native) | BHW offline mode | Stores form submissions locally when a BHW has no internet connectivity; syncs to the backend API automatically when reconnected |

---

*This document reflects the actual implemented routes as of 2026-10-26.*
*Source files: [`/backend/routers/`](file:///c:/Combined/backend/routers) and [`/backend/controllers/`](file:///c:/Combined/backend/controllers)*
