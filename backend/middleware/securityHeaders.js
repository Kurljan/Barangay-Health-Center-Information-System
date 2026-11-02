'use strict';

/**
 * Security headers middleware implementing OWASP recommendations:
 * - Anti-Clickjacking: X-Frame-Options: SAMEORIGIN
 * - MIME-sniffing prevention: X-Content-Type-Options: nosniff
 * - Modern XSS protection: X-XSS-Protection: 0
 * - Referrer Policy: strict-origin-when-cross-origin
 * - Permissions Policy: Restricts microphone, camera, geolocation
 */
function securityHeaders(req, res, next) {
  // Prevent clickjacking by restricting framing to same origin
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');

  // Prevent MIME sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // Modern browsers: disable legacy buggy XSS auditor
  res.setHeader('X-XSS-Protection', '0');

  // Control referrer information sent in requests
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Restrict unused browser device features
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Allow Google OAuth popup while preventing cross-origin window abuse
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  next();
}

module.exports = securityHeaders;

