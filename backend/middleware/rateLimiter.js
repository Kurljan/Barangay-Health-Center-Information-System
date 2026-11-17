'use strict';

/**
 * Creates an in-memory sliding-window rate limiter middleware.
 * Tracks client IP requests within a time window (windowMs).
 * Automatically returns HTTP 429 when maxRequests is exceeded.
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, maxRequests = 100, message = 'Too many requests. Please try again later.' } = {}) {
  const hits = new Map();

  // Periodically clean up expired entries every 5 minutes
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of hits.entries()) {
      if (now > record.resetTime) {
        hits.delete(key);
      }
    }
  }, 5 * 60 * 1000);
  if (cleanupInterval.unref) cleanupInterval.unref();

  return (req, res, next) => {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || req.ip || '127.0.0.1';
    const ip = typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : '127.0.0.1';
    const now = Date.now();

    let record = hits.get(ip);
    if (!record || now > record.resetTime) {
      record = { count: 1, resetTime: now + windowMs };
      hits.set(ip, record);
    } else {
      record.count += 1;
    }

    const remaining = Math.max(0, maxRequests - record.count);
    res.setHeader('X-RateLimit-Limit', maxRequests);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', Math.ceil(record.resetTime / 1000));

    if (record.count > maxRequests) {
      const retryAfterSeconds = Math.ceil((record.resetTime - now) / 1000);
      res.setHeader('Retry-After', retryAfterSeconds);
      return res.status(429).json({
        error: message,
        retryAfter: retryAfterSeconds,
      });
    }

    next();
  };
}

module.exports = {
  createRateLimiter,
  // 15 login attempts per 15 min per IP
  authLimiter: createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 20,
    message: 'Too many login attempts from this network. Please try again in 15 minutes.',
  }),
  // Max 5 OTP request sends per 10 min per IP
  otpSendLimiter: createRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: 5,
    message: 'Too many OTP requests. Please wait a few minutes before requesting another code.',
  }),
  // Max 15 OTP verification attempts per 15 min per IP
  otpVerifyLimiter: createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 15,
    message: 'Too many verification attempts. Please wait before trying again.',
  }),
  // General API rate limit: 300 requests per 15 min per IP
  apiLimiter: createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 300,
    message: 'API rate limit exceeded. Please wait a few minutes and try again.',
  }),
  // Write/save rate limit: 60 mutations per minute per IP
  writeLimiter: createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 60,
    message: 'Too many save/update requests. Please slow down and try again shortly.',
  }),
};

