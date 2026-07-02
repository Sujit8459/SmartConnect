const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 10,
  message: { success: false, message: 'Too many auth attempts, please try again after 15 minutes' },
  standardHeaders: true,
  legacyHeaders: false,
});

const messageLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 min
  max: 30, // 30 messages per minute
  message: { success: false, message: 'Message rate limit exceeded. Please slow down.' },
  keyGenerator: (req) => req.user?._id?.toString() || req.ip,
});

const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { success: false, message: 'Upload rate limit exceeded' },
  keyGenerator: (req) => req.user?._id?.toString() || req.ip,
});

module.exports = { authLimiter, messageLimiter, uploadLimiter };
