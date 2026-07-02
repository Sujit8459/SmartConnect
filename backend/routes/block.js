const express = require('express');
const router = express.Router();
const { blockUser, unblockUser, getBlockedUsers } = require('../controllers/blockController');
const { protect } = require('../middleware/auth');

router.get('/', protect, getBlockedUsers);
router.post('/:userId', protect, blockUser);
router.delete('/:userId', protect, unblockUser);

module.exports = router;
