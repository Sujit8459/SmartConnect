const express = require('express');
const router  = express.Router();
const ctrl    = require('../controllers/communityController');
const { protect } = require('../middleware/auth');
const { uploadCommunityIcon, uploadMedia } = require('../config/cloudinary');
const rateLimit = require('express-rate-limit');

// Stricter rate limit for message sending
const messageLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60,             // 60 messages/min per IP
  message: { success: false, message: 'Too many messages, slow down.' },
});

/* ── Discovery ─────────────────────────────── */
router.get('/search',          protect, ctrl.searchCommunities);
router.get('/my',              protect, ctrl.getMyCommunities);
router.get('/join/:inviteCode',protect, ctrl.joinByInvite);

/* ── Community CRUD ────────────────────────── */
router.post('/',   protect, uploadCommunityIcon.single('icon'), ctrl.createCommunity);
router.get('/:id', protect, ctrl.getCommunity);
// Allow both multipart (with icon file) and JSON (settings-only updates)
const conditionalIconUpload = (req, res, next) => {
  const ct = req.headers['content-type'] || '';
  if (ct.includes('multipart/form-data')) {
    uploadCommunityIcon.single('icon')(req, res, next);
  } else {
    next();
  }
};
router.put('/:id', protect, conditionalIconUpload, ctrl.updateCommunity);
router.delete('/:id', protect, ctrl.deleteCommunity);

/* ── Invite ────────────────────────────────── */
router.post('/:id/regenerate-invite', protect, ctrl.regenerateInvite);
router.patch('/:id/toggle-privacy',    protect, ctrl.togglePrivacy);

/* ── Membership ────────────────────────────── */
router.post('/:id/join',  protect, ctrl.joinCommunity);
router.post('/:id/leave', protect, ctrl.leaveCommunity);
router.get('/:id/members',protect, ctrl.getMembers);
router.put('/:id/members/:userId/action', protect, ctrl.memberAction);

/* ── Join requests ─────────────────────────── */
router.get('/:id/join-requests',              protect, ctrl.getJoinRequests);
router.put('/:id/requests/:requestId',        protect, ctrl.respondToJoinRequest);

/* ── Channels ──────────────────────────────── */
router.post('/:id/channels',                  protect, ctrl.createChannel);
router.put('/:id/channels/:channelId',        protect, ctrl.updateChannel);
router.delete('/:id/channels/:channelId',     protect, ctrl.deleteChannel);

/* ── Channel messages ──────────────────────── */
router.get('/:id/channels/:channelId/messages',   protect, ctrl.getChannelMessages);
router.post('/:id/channels/:channelId/messages',  protect, messageLimiter, uploadMedia.single('media'), ctrl.sendChannelMessage);
router.delete('/:id/channels/:channelId/messages/:messageId', protect, ctrl.deleteChannelMessage);
router.post('/:id/channels/:channelId/messages/:messageId/react', protect, ctrl.reactToMessage);
router.post('/:id/channels/:channelId/messages/:messageId/pin',   protect, ctrl.pinMessage);

/* ── Threads ───────────────────────────────── */
router.get('/:id/channels/:channelId/threads',  protect, ctrl.getThreads);
router.post('/:id/channels/:channelId/threads', protect, ctrl.createThread);

/* ── Events ────────────────────────────────── */
router.get('/:id/events',              protect, ctrl.getEvents);
router.post('/:id/events',             protect, ctrl.createEvent);
router.patch('/:id/events/:eventId/review', protect, ctrl.reviewEvent);
router.post('/:id/events/:eventId/attend', protect, ctrl.attendEvent);
router.delete('/:id/events/:eventId',       protect, ctrl.deleteEvent);
router.patch('/:id/members/:userId/event-permission', protect, ctrl.toggleMemberEventPermission);

/* ── Moderation ────────────────────────────── */
router.get('/:id/audit-logs', protect, ctrl.getAuditLogs);

/* ── Legacy fallback ───────────────────────── */

module.exports = router;
