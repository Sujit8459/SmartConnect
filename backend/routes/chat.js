const express = require('express');
const router = express.Router();
const { getChats, getChatById, clearChat, deleteChat, unfriend, getChatHealth } = require('../controllers/chatController');
const { protect } = require('../middleware/auth');

router.get('/', protect, getChats);
router.get('/:chatId', protect, getChatById);
router.get('/:chatId/health', protect, getChatHealth);
router.post('/:chatId/clear', protect, clearChat);
router.delete('/:chatId', protect, deleteChat);
router.post('/:chatId/unfriend', protect, unfriend);

module.exports = router;
