# BHIS Security Architecture & Vulnerability Remediations

This document outlines the security architecture, threat model, and the vulnerabilities audited and remediated in the **Barangay Health Information System (BHIS)**.

---

## 1. Security Overview & Implemented Controls

| Vulnerability Category | Severity | CWE | Implemented Remediation |
| :--- | :--- | :--- | :--- |
| **Credential & Secret Exposure** | 🔴 Critical | CWE-798, CWE-312 | Added root `.gitignore`, decoupled `backend/.env`, created `backend/.env.example` template. |
| **Privilege Escalation / Self-Registration** | 🔴 Critical | CWE-269, CWE-284 | Restricted `POST /api/auth/register` to authenticated `Admin` users only. |
| **Weak Password Hashing** | 🟠 High | CWE-916 | Increased bcrypt salt rounds from `4` to **`10`** in `backend/models/User.js`. |
| **Authentication Brute-Force & OTP Guessing** | 🟠 High | CWE-307 | Added sliding-window in-memory rate limiters + max **5 failed attempts limit** before OTP invalidation. |
| **Unrestricted CORS & Missing Security Headers** | 🟠 High | CWE-942, CWE-693 | Added `backend/middleware/securityHeaders.js` (anti-clickjacking, MIME protection) & scoped CORS origins. |
| **Regular Expression Denial of Service (ReDoS)** | 🟡 Medium | CWE-1333 | Added `backend/utils/regexHelper.js` with regex metacharacter escaping on all search queries. |
| **Secret Disclosure in Settings API** | 🟡 Medium | CWE-200, CWE-312 | Masked sensitive passwords, API keys, and client secrets (`••••••••`) in `settingsController.js`. |
| **Automated Bot & Credential Stuffing** | 🟠 High | CWE-307, CWE-799 | Google reCAPTCHA v2 checkbox challenge on `/login` and `/forgot-password-otp/send`, with admin toggling and `.env` fallback. |
| **JWT Algorithm Confusion** | 🟡 Medium | CWE-327 | Enforced explicit `{ algorithms: ['HS256'] }` on all `jwt.verify()` calls. |
| **Unrestricted Global Body Limit (DoS)** | 🔵 Low | CWE-400 | Reduced global JSON limit to **2MB**; scoped **25MB** strictly to `/api/reports` upload. |

---

## 2. Detailed Technical Remediations

### 2.1 Credential & Secret Isolation
* **Files:** `.gitignore`, `backend/.env.example`
* **Mechanics:**
  - Standard `.gitignore` was configured to prevent `.env`, credentials, and `node_modules` from being committed to the source control repository.
  - Provided `backend/.env.example` with sanitized placeholder configuration so contributors can safely set up local environments.

### 2.2 Access Control & Role Protection (Anti-Privilege Escalation)
* **Files:** `backend/routers/authRouter.js`, `backend/controllers/authController.js`
* **Mechanics:**
  - `POST /api/auth/register` is now guarded by `protectRoute` and `requireRole('Admin')`.
  - Added an internal verification inside `authController.register` ensuring that non-administrators cannot invoke user creation or arbitrarily grant themselves `'Admin'` status.

### 2.3 Password Security & Hashing Standards
* **Files:** `backend/models/User.js`
* **Mechanics:**
  - Upgraded password hashing cost factor to **10 salt rounds** in the Mongoose `pre('save')` hook (`bcrypt.hash(password, 10)`).
  - This ensures resistance against dictionary and brute-force cracking if database hashes are ever obtained.

### 2.4 Brute-Force Protection & OTP Attempt Throttling
* **Files:** `backend/middleware/rateLimiter.js`, `backend/routers/authRouter.js`, `backend/controllers/authController.js`
* **Mechanics:**
  1. **Sliding-Window Rate Limiter:**
     - `authLimiter`: Limits login attempts to 20 requests per 15 minutes per IP.
     - `otpSendLimiter`: Limits OTP code requests to 5 requests per 10 minutes per IP.
     - `otpVerifyLimiter`: Limits OTP verification requests to 15 requests per 15 minutes per IP.
     - Automatically responds with `HTTP 429 Too Many Requests` and standard `Retry-After` headers.
  2. **OTP Invalidation on Failed Attempts:**
     - In both `verifyForgotPasswordOtp` and `verifyFirstLoginOtp`, failed attempts are tracked in the database.
     - After **5 consecutive failed attempts**, the OTP token is immediately marked as `used = true` (invalidated), preventing automated 6-digit PIN enumeration.

### 2.5 HTTP Security Headers & Clickjacking Defense
* **Files:** `backend/middleware/securityHeaders.js`, `backend/app.js`, `backend/frontendServer.js`
* **Mechanics:**
  - `X-Frame-Options: SAMEORIGIN`: Prevents attackers from embedding the health portal inside an iframe on an external domain (Clickjacking defense).
  - `X-Content-Type-Options: nosniff`: Prevents browsers from MIME-sniffing responses away from the declared content-type.
  - `Referrer-Policy: strict-origin-when-cross-origin`: Restricts URL referrer leakage to third-party endpoints.
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`: Restricts access to sensitive browser hardware APIs.
  - `Cross-Origin-Opener-Policy: same-origin-allow-popups`: Isolates the browsing context while allowing Google OAuth popups.

### 2.6 ReDoS (Catastrophic Backtracking) Prevention
* **Files:** `backend/utils/regexHelper.js`, `backend/controllers/*.js`
* **Mechanics:**
  - Created `escapeRegex(string)` which sanitizes all special regular expression symbols (`[-[\]{}()*+?.,\\^$|#\s]`).
  - Applied to `childrenController.js`, `prenatalController.js`, `usersController.js`, and `auditController.js` to ensure malicious regex queries cannot freeze the single-threaded Node.js event loop.

### 2.7 Sensitive Data Masking in Administrative Settings
* **Files:** `backend/controllers/settingsController.js`
* **Mechanics:**
  - Both `GET /api/settings` and `PUT /api/settings` responses mask the SMTP password (`emailPass`), SMS API key (`smsApiKey`), and Google client secret (`googleClientSecret`) using placeholder strings (`••••••••`).
  - The update handler ignores placeholder strings, ensuring credentials remain stored securely without round-tripping cleartext secrets to the client.

### 2.8 JWT Algorithm Whitelisting
* **Files:** `backend/middleware/auth.js`, `backend/controllers/authController.js`
* **Mechanics:**
  - Enforced `{ algorithms: ['HS256'] }` on every `jwt.verify()` invocation to prevent token algorithm confusion attacks (e.g. `none` or asymmetric swapping).

### 2.9 Scoped Payload Size Limits
* **Files:** `backend/app.js`, `backend/routers/reportsRouter.js`
* **Mechanics:**
  - Reduced global JSON body parsing limit from `20MB` to `2MB` to safeguard memory allocation on standard endpoints.
  - Scoped the `25MB` payload allowance strictly to `POST /api/reports` where scanned clinical documents and PDF uploads are processed.

### 2.10 Google reCAPTCHA v2 Bot Defense
* **Files:** `backend/middleware/verifyRecaptcha.js`, `backend/routers/authRouter.js`, `public/app.html`, `public/js/core/auth.js`
* **Mechanics:**
  - Integrated Google reCAPTCHA v2 ("I'm not a robot" checkbox) to defend the public authentication endpoints (`POST /api/auth/login` and `POST /api/auth/forgot-password-otp/send`) against automated credential stuffing, brute force bots, and denial-of-service spam.
  - Verification tokens (`recaptchaToken`) are sent to `https://www.google.com/recaptcha/api/siteverify` using secure server-to-server HTTPS requests with timeout safeguards.
  - Can be toggled on/off in Admin Settings. If disabled or unconfigured, traffic passes cleanly without blocking users.
  - Google official public test keys (`6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI` / `6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe`) are provided for testing without account restrictions.

### 2.11 Environment Overrides & Revert Safeguards
* **Files:** `backend/utils/configHelper.js`, `backend/controllers/settingsController.js`, `public/js/modules/settings-audit.js`
* **Mechanics:**
  - Admin users can configure custom API credentials (Google OAuth, SMTP Email, SMS, reCAPTCHA) directly through the Admin UI.
  - When custom credentials are saved to MongoDB, they cleanly override the baseline system environment variables (`.env`).
  - If a service's custom credentials are blank or reverted via `POST /api/settings/restore-env`, the system automatically and reliably falls back to the baseline `.env` configuration, ensuring the clinic is never left stranded without working services.


---

## 3. Production Deployment Security Checklist

When deploying BHIS to a production server:
1. **Rotate Secrets:** Rotate MongoDB Atlas user password, Gmail App Password, and generate a high-entropy string for `JWT_SECRET`.
2. **HTTPS / TLS:** Ensure the backend API and frontend are served strictly over HTTPS using a trusted SSL/TLS certificate.
3. **Environment Flags:** Set `NODE_ENV=production` in the production environment.

