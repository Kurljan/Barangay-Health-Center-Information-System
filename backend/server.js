'use strict';
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const connectDB = require('./config/db');
const app = require('./app');
const createFrontendApp = require('./frontendServer');

const args = process.argv.slice(2);
const apiOnly = args.includes('--api-only');
const frontendOnly = args.includes('--frontend-only');

// Helper to extract custom port flag: e.g. --api-port 5002
function getArgValue(flag) {
  const idx = args.indexOf(flag);
  return (idx !== -1 && args[idx + 1]) ? Number(args[idx + 1]) : null;
}

// ── Port Configuration ────────────────────────────────────────
// Separate ports: REST API on 5001, Frontend Web App on 3000
const API_PORT = getArgValue('--api-port') || Number(process.env.API_PORT || (process.env.PORT && process.env.PORT !== '3000' ? process.env.PORT : 5001));
const FRONTEND_PORT = getArgValue('--frontend-port') || Number(process.env.FRONTEND_PORT || 3000);

// ── Connect Database (only required for Backend API) ──────────
if (!frontendOnly) {
  connectDB();
}

// ── 1. Start Backend REST API Server ──────────────────────────
if (!frontendOnly) {
  const apiServer = app.listen(API_PORT, () => {
    console.log(`   🏥 BHIS REST API running at: http://localhost:${API_PORT}`);
    console.log(`   🌐 API base:                 http://localhost:${API_PORT}/api`);
  });

  apiServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE' || err.code === 'EACCES') {
      console.error(`\n❌ API Port ${API_PORT} is blocked or already in use.`);
      console.error(`   You can change the API port in backend/.env: API_PORT=5002`);
      console.error(`   Or run: npm run api -- --api-port 5002\n`);
    } else {
      console.error('API server error:', err);
    }
  });
}

// ── 2. Start Frontend Static Web App Server ───────────────────
if (!apiOnly) {
  const frontendApp = createFrontendApp(API_PORT);
  const feServer = frontendApp.listen(FRONTEND_PORT, () => {
    console.log(`   💻 Frontend served at:       http://localhost:${FRONTEND_PORT}`);
    console.log(`   🚀 Citizen portal:           http://localhost:${FRONTEND_PORT}`);
    console.log(`   🩺 Staff landing page:       http://localhost:${FRONTEND_PORT}/staff`);
    console.log(`   🔐 Staff sign-in:            http://localhost:${FRONTEND_PORT}/staff/login`);
  });

  feServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE' || err.code === 'EACCES') {
      console.error(`\n❌ Frontend Port ${FRONTEND_PORT} is blocked or already in use.`);
      console.error(`   You can change the Frontend port in backend/.env: FRONTEND_PORT=3001`);
      console.error(`   Or run: npm run frontend -- --frontend-port 3001\n`);
    } else {
      console.error('Frontend server error:', err);
    }
  });
}
