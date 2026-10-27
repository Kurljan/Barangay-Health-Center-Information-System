'use strict';
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const express = require('express');
const cors = require('cors');

const { apiRouter } = require('./routers');
const { errorHandler } = require('./middleware');

const app = express();

// ── Global Middleware ─────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '20mb' })); // Support large base64 report images
app.use(express.urlencoded({ extended: true }));

// Debug request logging
app.use((req, res, next) => {
  console.log(`[REQ] ${req.method} ${req.url}`);
  next();
});

// ── Mount API Routers ─────────────────────────────────────────
app.use('/api', apiRouter);

// ── Serve Frontend Static Files ───────────────────────────────
const FRONTEND_DIR = path.join(__dirname, '..', 'public');

// Explicit route for Citizen Landing Page (no login / sign-up required for citizens)
app.get('/', (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});
app.get('/index.html', (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

// Explicit route for Health Staff Portal
app.get('/app.html', (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'app.html'));
});

app.use(express.static(FRONTEND_DIR));

// SPA Fallback: serve app.html for any internal hash/app routes
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(FRONTEND_DIR, 'app.html'));
  } else {
    res.status(404).json({ error: 'API route not found' });
  }
});

// ── Global Error Handler ──────────────────────────────────────
app.use(errorHandler);

// If run directly (e.g., `node app.js`), connect DB and listen
if (require.main === module) {
  const connectDB = require('./config/db');
  connectDB();
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`🚀 BHIS Application running at http://localhost:${PORT}`);
  });
}

module.exports = app;
