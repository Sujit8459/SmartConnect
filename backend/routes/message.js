const express = require('express');
const router = express.Router();
const { 
  getMessages, 
  sendMessage, 
  deleteMessage, 
  markSeen, 
  editMessage,
  starMessage,
  unstarMessage,
  pinMessage,
  unpinMessage,
  deleteForEveryone
} = require('../controllers/messageController');
const { protect } = require('../middleware/auth');
const { messageLimiter, uploadLimiter } = require('../middleware/rateLimiter');
const { uploadMedia } = require('../config/cloudinary');

router.get('/:chatId', protect, getMessages);
router.post('/:chatId', protect, messageLimiter, uploadMedia.single('media'), sendMessage);
router.put('/seen', protect, markSeen);
router.delete('/:messageId', protect, deleteMessage);
router.put('/:messageId', protect, uploadMedia.single('media'), editMessage);
router.post('/:messageId/star', protect, starMessage);
router.post('/:messageId/unstar', protect, unstarMessage);
router.post('/:messageId/pin', protect, pinMessage);
router.post('/:messageId/unpin', protect, unpinMessage);
router.post('/:messageId/delete-for-everyone', protect, deleteForEveryone);

module.exports = router;
