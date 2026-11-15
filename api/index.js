'use strict';
const mongoose = require('mongoose');
const app = require('../backend/app');

let cachedConnPromise = null;

async function ensureDbConnected() {
  if (mongoose.connection.readyState === 1) return;

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable is not configured.');
  }

  if (!cachedConnPromise) {
    cachedConnPromise = mongoose
      .connect(mongoUri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 20000,
        connectTimeoutMS: 8000,
      })
      .catch((err) => {
        cachedConnPromise = null;
        throw err;
      });
  }

  await cachedConnPromise;
}

module.exports = async (req, res) => {
  try {
    await ensureDbConnected();
    return app(req, res);
  } catch (err) {
    console.error('Vercel API handler error:', err.message);
    return res.status(500).json({ error: 'Database connection failed. Please try again.' });
  }
};
