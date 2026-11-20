'use strict';
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const express = require('express');
const cors = require('cors');

const { apiRouter } = require('./routers');
const { errorHandler, securityHeaders, sanitizeInput } = require('./middleware');
const { apiLimiter, writeLimiter } = require('./middleware/rateLimiter');

const app = express();

// ── Global Security & Utility Middleware ───────────────────────
app.use(securityHeaders);

// Restrict CORS with credentials support
const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5001',
  'http://127.0.0.1:5001',
  'https://barangay-health-center-information.vercel.app',
  process.env.APP_URL,
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null,
  ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
]
  .filter(Boolean)
  .map((o) => o.trim().replace(/\/+$/, ''));

app.use(cors({
  origin: (origin, callback) => {
    const cleanOrigin = origin ? origin.replace(/\/+$/, '') : '';
    if (
      !cleanOrigin ||
      allowedOrigins.includes(cleanOrigin) ||
      process.env.NODE_ENV !== 'production' ||
      (process.env.VERCEL && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(cleanOrigin))
    ) {
      return callback(null, true);
    }
    return callback(new Error('Blocked by CORS policy'));
  },
  credentials: true,
}));

const jsonParser2mb = express.json({ limit: '2mb' });
app.use((req, res, next) => {
  // Allow /api/reports to use its route-scoped 25mb JSON parser for scanned PDF/image uploads
  if (req.path.startsWith('/api/reports')) return next();
  return jsonParser2mb(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(sanitizeInput);

// Ensure MongoDB is connected (serverless-safe; no-op when already connected)
let dbConnPromise = null;
app.use(async (req, res, next) => {
  try {
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState === 1) return next();
    if (!process.env.MONGO_URI) {
      return res.status(500).json({ error: 'MONGO_URI environment variable is not configured.' });
    }
    if (!dbConnPromise) {
      dbConnPromise = mongoose
        .connect(process.env.MONGO_URI, { maxPoolSize: 10, serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000 })
        .catch((err) => { dbConnPromise = null; throw err; });
    }
    await dbConnPromise;
    return next();
  } catch (err) {
    console.error('DB connection failed:', err.message);
    return res.status(500).json({ error: 'Database connection failed: ' + err.message });
  }
});

// Debug request logging
app.use((req, res, next) => {
  console.log(`[API REQ] ${req.method} ${req.url}`);
  next();
});

// ── Root API Info & Health Check ──────────────────────────────
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    system: 'Barangay Health Information System (BHIS) REST API',
    endpoints: {
      auth: '/api/auth',
      users: '/api/users',
      prenatal: '/api/prenatal',
      children: '/api/children',
      vaccines: '/api/vaccines',
      reports: '/api/reports',
      settings: '/api/settings',
      audit: '/api/audit',
    },
  });
});

// ── Mount API Routers (with Rate Limiting) ─────────────────────
app.use('/api', apiLimiter);
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return writeLimiter(req, res, next);
  }
  return next();
});
app.use('/api', apiRouter);

// ── 404 Handler for Unmatched API Routes ──────────────────────
app.use('*', (req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

// ── Global Error Handler ──────────────────────────────────────
app.use(errorHandler);

// If run directly (e.g., `node app.js`), connect DB and listen
if (require.main === module) {
  const connectDB = require('./config/db');
  connectDB();
  const PORT = process.env.API_PORT || process.env.PORT || 5001;
  app.listen(PORT, () => {
    console.log(`🚀 BHIS REST API running at http://localhost:${PORT}`);
  });
}

module.exports = app;
