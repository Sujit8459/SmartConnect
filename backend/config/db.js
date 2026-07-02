const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    // Fail queries immediately if DB is not connected, instead of buffering.
    mongoose.set('bufferCommands', false);
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    console.log('connectDB: MONGO_URI set?', !!uri);
    if (!uri) throw new Error('No MongoDB URI found in environment variables');
    const conn = await mongoose.connect(uri, {
      maxPoolSize:              10,   // max concurrent connections
      serverSelectionTimeoutMS: 5000, // fail fast if MongoDB unreachable
      socketTimeoutMS:          45000,
      family:                   4,    // use IPv4, avoids IPv6 DNS issues
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`MongoDB connection error: ${error.stack || error.message}`);
    throw error;
  }
};

module.exports = connectDB;
