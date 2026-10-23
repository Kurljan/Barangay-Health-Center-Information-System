'use strict';
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const connectDB = require('./config/db');
const app = require('./app');

// ── Connect Database ──────────────────────────────────────────
connectDB();

// ── Start HTTP Server ─────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`   🏥 BHIS API running at http://localhost:${PORT}`);
  console.log(`   💻 Frontend served at  http://localhost:${PORT}`);
  console.log(`   🌐 API base:           http://localhost:${PORT}/api`);
});
