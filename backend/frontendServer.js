'use strict';
const path = require('path');
const http = require('http');
const express = require('express');
const securityHeaders = require('./middleware/securityHeaders');

/**
 * Creates and configures the Frontend static file server.
 * Serves the citizen landing page, staff SPA portal, and proxies /api requests.
 */
function createFrontendApp(apiPort = 5001) {
  const app = express();
  const FRONTEND_DIR = path.join(__dirname, '..', 'public');

  app.use(securityHeaders);

  // Reverse proxy /api requests to the Backend REST API server on its dedicated port
  app.use('/api', (req, res) => {
    const targetPath = req.originalUrl || ('/api' + req.url);
    const options = {
      hostname: '127.0.0.1',
      port: apiPort,
      path: targetPath,
      method: req.method,
      headers: {
        ...req.headers,
        host: `127.0.0.1:${apiPort}`,
      },
    };

    const proxyReq = http.request(options, (proxyRes) => {
      if (!res.headersSent) {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
      }
      proxyRes.pipe(res, { end: true });
    });

    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.status(502).json({
          error: `Cannot connect to Backend API server on port ${apiPort}. Ensure the backend API is running.`,
          details: err.message,
        });
      }
    });

    req.pipe(proxyReq, { end: true });
  });

  // Normalize double/multiple slashes at the start of paths, e.g. //admin-reports -> /admin-reports
  app.use((req, res, next) => {
    if (req.url && req.url.startsWith('//')) {
      req.url = req.url.replace(/^\/+/, '/');
    }
    next();
  });

  // Explicit route for Citizen Landing Page
  app.get('/', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
  });
  app.get('/index.html', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
  });

  // Explicit route for Health Staff Homepage / Landing Page
  app.get(['/staff', '/staff/', '/staff/index.html'], (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'staff.html'));
  });

  // Explicit route for Health Staff Sign-in / Login Page
  app.get(['/staff/login', '/login'], (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'app.html'));
  });

  // Explicit route for Health Staff Portal (legacy compatibility)
  app.get('/app.html', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'app.html'));
  });

  // Serve static assets (CSS, JS, images, fonts)
  app.use(express.static(FRONTEND_DIR));

  // SPA fallback: any internal client route serves app.html
  app.get('*', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'app.html'));
  });

  return app;
}

// Standalone execution: `node frontendServer.js`
if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
  require('dotenv').config();

  const FRONTEND_PORT = Number(process.env.FRONTEND_PORT || 3000);
  const API_PORT = Number(process.env.API_PORT || 5001);

  const frontendApp = createFrontendApp(API_PORT);
  const server = frontendApp.listen(FRONTEND_PORT, () => {
    console.log(`   💻 Frontend static server running at: http://localhost:${FRONTEND_PORT}`);
    console.log(`   🚀 Citizen portal:                   http://localhost:${FRONTEND_PORT}`);
    console.log(`   🩺 Staff landing page:               http://localhost:${FRONTEND_PORT}/staff`);
    console.log(`   🔐 Staff sign-in:                    http://localhost:${FRONTEND_PORT}/staff/login`);
    console.log(`   🔗 Forwarding API calls to:          http://127.0.0.1:${API_PORT}/api`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' || err.code === 'EACCES') {
      console.error(`\n❌ Port ${FRONTEND_PORT} is blocked or already in use.`);
      console.error(`   You can change the port in backend/.env: FRONTEND_PORT=3001\n`);
    } else {
      console.error('Frontend server error:', err);
    }
  });
}

module.exports = createFrontendApp;
