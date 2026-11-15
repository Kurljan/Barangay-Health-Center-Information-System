const mongoose = require('mongoose');

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/bhis';
  const connOpts = {
    maxPoolSize: 15,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 20000,
    connectTimeoutMS: 8000,
    heartbeatFrequencyMS: 10000,
  };

  try {
    const conn = await mongoose.connect(mongoUri, connOpts);
    console.log(`✅ MongoDB Connected: ${conn.connection.host} — DB: ${conn.connection.name}`);
  } catch (err) {
    console.error(`❌ Primary MongoDB connection error: ${err.message}`);
    // Attempt local fallback if primary remote URI fails so the server does not crash
    const localUri = 'mongodb://127.0.0.1:27017/bhis';
    if (mongoUri !== localUri) {
      try {
        console.log('🔄 Attempting local MongoDB fallback...');
        const localConn = await mongoose.connect(localUri, { ...connOpts, serverSelectionTimeoutMS: 3000 });
        console.log(`✅ Local MongoDB Fallback Connected: ${localConn.connection.host}`);
        return;
      } catch (localErr) {
        console.error(`⚠️ Local MongoDB fallback unavailable: ${localErr.message}`);
      }
    }
    // Retry connection in background every 10s instead of crashing the server process
    setTimeout(connectDB, 10000);
  }
};

module.exports = connectDB;
