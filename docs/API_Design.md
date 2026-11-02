# BHIS API Design Document

## Current REST API Design

The backend uses Node.js and Express. It provides a RESTful API serving several domains: Authentication, User Management, Prenatal Records, Children Records, Audit Logs, and Reports.

### 1. Authentication API (`/api/auth`)
- **POST** `/login` - Authenticates user via username and password.
- **POST** `/google-login` - Authenticates user via Google OAuth token.
- **GET** `/google-config` - Returns Google Client ID.
- **POST** `/logout` - Logs out the user (Requires Auth).
- **GET** `/me` - Returns the currently authenticated user (Requires Auth).
- **PUT** `/change-username` - Updates username (Requires Auth).
- **PUT** `/change-email` - Updates email address (Requires Auth).
- **PUT** `/change-password` - Updates password with current password verification (Requires Auth).
- **PUT** `/force-change-password` - Updates password without verifying current (used on first login) (Requires Auth).
- **PUT** `/upload-photo` - Uploads a base64 profile photo (Requires Auth).
- **DELETE** `/remove-photo` - Removes the profile photo (Requires Auth).
- **POST** `/forgot-password` - Admin triggers a password reset email for a user.
- **GET** `/validate-reset-token` - Validates an email reset token.
- **POST** `/reset-via-token` - Submits a new password via reset token.

### 2. Users API (`/api/users`) - Admin Only
- **GET** `/` - Lists all users (pagination, search, role/status filtering).
- **POST** `/` - Creates a new user.
- **PUT** `/:id` - Updates an existing user's details.
- **PUT** `/:id/status` - Toggles user status between Active/Archived.
- **PUT** `/:id/reset-password` - Resets a user's password directly.
- **POST** `/:id/temp-password` - Generates a secure temporary password.
- **DELETE** `/:id` - Permanently deletes a user.

### 3. Prenatal API (`/api/prenatal`)
- **GET** `/` - Lists prenatal records (pagination, search, status filtering).
- **GET** `/:id` - Retrieves a specific prenatal record.
- **POST** `/` - Registers a new prenatal patient (Midwife/Admin).
- **PUT** `/:id` - Updates a prenatal record (Midwife/Admin).
- **POST** `/:id/visits` - Adds a prenatal visit log (Midwife/Admin).
- **DELETE** `/:id/visits/:visitId` - Removes a visit log (Midwife/Admin).
- **PUT** `/:id/archive` - Archives a prenatal record (Midwife/Admin).

### 4. Children API (`/api/children`)
- **GET** `/` - Lists children immunization records (pagination, search).
- **GET** `/:id` - Retrieves a specific child record.
- **POST** `/` - Registers a new child (Midwife/Admin).
- **PUT** `/:id` - Updates a child record (Midwife/Admin).
- **DELETE** `/:id` - Deletes a child record (Midwife/Admin).
- **PUT** `/:id/vaccines` - Syncs/updates child vaccine log (Midwife/Admin).

### 5. Vaccines API (`/api/vaccines`)
- **GET** `/` - Retrieves masterlist of active vaccines.
- **POST** `/` - Adds a new vaccine type to the masterlist (Midwife/Admin).
- **DELETE** `/:id` - Removes a vaccine from the masterlist (Midwife/Admin).

### 5. Audit API (`/api/audit`) - Admin Only
- **GET** `/` - Lists audit logs (pagination, search, date filtering).
- **DELETE** `/clear` - Clears audit logs older than a specific date.

### 6. Reports API (`/api/reports`)
- **GET** `/` - Lists reports (filter by generated/scanned).
- **POST** `/` - Saves a new generated or scanned report (Midwife/Admin).
- **DELETE** `/:id` - Deletes a report (Midwife/Admin).

---

## Suggested Improvements for the REST API

1. **Standardize Pagination Responses:**
   Currently, pagination responses return `total`, `page`, `pages`. It is best practice to include a `meta` object or standard `links` for HATEOAS, e.g., `{ data: [...], meta: { total, page, totalPages, limit } }`.

2. **Consistent Endpoint Naming Conventions:**
   - Instead of verbs in endpoints (e.g., `/change-username`, `/upload-photo`, `/force-change-password`, `/reset-via-token`), REST APIs should rely on standard HTTP methods applied to noun resources.
   - For example:
     - `PUT /api/auth/username` instead of `/change-username`
     - `PUT /api/auth/photo` instead of `/upload-photo`
     - `DELETE /api/auth/photo` instead of `/remove-photo`
     - `POST /api/auth/password/reset` instead of `/reset-via-token`

3. **Status Codes & Error Handling:**
   - Ensure a uniform error response structure across all endpoints. E.g., `{ error: { code, message, details } }`.
   - The current structure is mostly `res.status(500).json({ error: err.message })` which could leak sensitive stack traces or internal DB errors directly to the client in some cases. Consider a centralized error handling middleware that masks DB errors in production.

4. **Rate Limiting & Security Controls (Implemented - see [SECURITY.md](SECURITY.md)):**
   - Added ackend/middleware/rateLimiter.js enforcing sliding-window rate limits on logins and OTP endpoints.
   - Added max 5 failed attempts limit on OTP verification to prevent brute-force enumeration.
   - Added ackend/middleware/securityHeaders.js for Anti-Clickjacking (X-Frame-Options: SAMEORIGIN) and MIME protection.
   - Added ReDoS input sanitization via ackend/utils/regexHelper.js across search endpoints.

5. **Rate Limiting (Future Enhancements):**
   - Add rate limiting, especially to `/api/auth/login`, `/api/auth/forgot-password`, and `/api/auth/reset-via-token` to prevent brute-force and DDoS attacks.

5. **Validation:**
   - Currently, basic manual validation is done in the route handlers (e.g., `if (!name || !username) ...`). Use a validation library like `Joi`, `Zod`, or `express-validator` to strictly type-check and sanitize incoming data before it hits the controllers.

6. **Decoupling Controllers from Routes:**
   - Route files (e.g., `auth.js`) contain significant business logic. This should be decoupled into a Controller layer and potentially a Service layer to keep routes clean and make logic independently testable.

7. **RESTful Sub-resources:**
   - Prenatal visits (`/api/prenatal/:id/visits`) and child vaccines (`/api/children/:id/vaccines`) are well-designed as sub-resources.
   - However, `/api/users/:id/temp-password` could simply be a `POST /api/users/:id/password/temporary` to adhere closer to noun-based REST principles.

8. **API Versioning:**
   - Current API is mounted at `/api/`. It's highly recommended to use `/api/v1/` to allow backward compatibility when breaking changes are introduced.
  - api/version1 or just v1
