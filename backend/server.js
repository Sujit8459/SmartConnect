require('dotenv').config();
require('./config/env'); // Normalize env variable names
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');

const connectDB = require('./config/db');
const { initSocket } = require('./socket');
const errorHandler = require('./middleware/errorHandler');

// Routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const chatRoutes = require('./routes/chat');
const requestRoutes = require('./routes/request');
const blockRoutes = require('./routes/block');
const communityRoutes = require('./routes/community');
const messageRoutes = require('./routes/message');
const uploadRoutes = require('./routes/upload');
const adminRoutes = require('./routes/admin');
const listRoutes = require('./routes/lists');

const app = express();
const server = http.createServer(app);
let isShuttingDown = false;



console.log('--- ENV CHECK ---');
console.log('JWT_ACCESS_SECRET:', process.env.JWT_ACCESS_SECRET ? 'present' : 'MISSING');
console.log('JWT_REFRESH_SECRET:', process.env.JWT_REFRESH_SECRET ? 'present' : 'MISSING');
console.log('MONGO_URI:', process.env.MONGO_URI ? 'present' : 'MISSING');
console.log('-----------------');
// Socket.io
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

initSocket(io);

// Security Middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(mongoSanitize());
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Global Rate Limiter
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api/', globalLimiter);

// Attach io to req
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Cap pagination limit to prevent DB dump attacks
app.use((req, res, next) => {
  if (req.query.limit) req.query.limit = String(Math.min(parseInt(req.query.limit, 10) || 20, 100));
  if (req.query.page) req.query.page = String(Math.max(parseInt(req.query.page, 10) || 1, 1));
  next();
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/blocks', blockRoutes);
app.use('/api/communities', communityRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/lists', listRoutes);

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', timestamp: new Date() }));

// Error Handler
app.use(errorHandler);

const PORT = parseInt(process.env.PORT, 10) || 5001;
console.log('server.js startup: NODE_ENV=', process.env.NODE_ENV, 'PORT=', PORT, 'MONGO_URI=', !!process.env.MONGO_URI);

const startServer = (port) => {
  if (isShuttingDown) return;
  server.listen(port)
    .on('listening', () => {
      console.log(`Server running on port ${port} in ${process.env.NODE_ENV || 'development'} mode`);
    })
    .on('error', async (err) => {
      if (err.code === 'EADDRINUSE') {
        console.warn(`Port ${port} is in use. Trying port ${port + 1}...`);
        setTimeout(() => startServer(port + 1), 500);
      } else {
        console.error('Server error:', err);
        process.exit(1);
      }
    });
};

// Connect DB then start server
const boot = async () => {
  try {
    await connectDB();
    startServer(PORT);
  } catch (err) {
    console.error('Startup failed: database connection could not be established.');
    process.exit(1);
  }
};

boot();

// Graceful shutdown
const shutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`${signal} received - shutting down gracefully`);
  server.close(async () => {
    try {
      await require('mongoose').connection.close();
      console.log('MongoDB connection closed');
    } catch {}
    process.exit(0);
  });

  // Force exit after 10s if connections don't close
  setTimeout(() => process.exit(1), 10000);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err);
  // In development keep process alive for easier debugging.
  // In production allow a clean shutdown and restart by process manager.
  if ((process.env.NODE_ENV || 'development') === 'production') {
    shutdown('unhandledRejection');
  }
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  shutdown('uncaughtException');
});
