const express = require('express');
const router = express.Router();
const {
  discoverUsers, searchUsers, getUserProfile, updateProfile,
  updatePrivacy, getSessions, reportUser, getReportStats,
  createStatus, deleteStatus, updateStatusVisibility, getStatusFeed,
  markStatusSeen, getStatusViewers,
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { uploadProfile } = require('../config/cloudinary');

router.get('/discover', protect, discoverUsers);
router.get('/search', protect, searchUsers);
router.get('/statuses', protect, getStatusFeed);
router.get('/sessions', protect, getSessions);
router.get('/:id', protect, getUserProfile);
router.get('/:id/report-stats', protect, getReportStats);
router.post('/status', protect, createStatus);
router.delete('/status/:id', protect, deleteStatus);
router.put('/status/:id/visibility', protect, updateStatusVisibility);
router.post('/status/:id/view', protect, markStatusSeen);
router.get('/status/:id/views', protect, getStatusViewers);
router.put('/profile', protect, uploadProfile.single('profilePicture'), updateProfile);
router.put('/privacy', protect, updatePrivacy);
router.post('/:id/report', protect, reportUser);

module.exports = router;
