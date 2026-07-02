const express = require('express');
const router = express.Router();
const { signup, signin, refresh, signout, signoutAll, getMe, changePassword } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const { uploadProfile } = require('../config/cloudinary');

router.post('/signup', authLimiter, uploadProfile.single('profilePicture'), signup);
router.post('/signin', authLimiter, signin);
router.post('/refresh', refresh);
router.post('/signout', protect, signout);
router.post('/signout-all', protect, signoutAll);
router.get('/me', protect, getMe);
router.put('/change-password', protect, changePassword);

module.exports = router;
