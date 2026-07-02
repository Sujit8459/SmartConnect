const express = require('express');
const router = express.Router();
const { sendRequest, respondToRequest, getRequests } = require('../controllers/requestController');
const { protect } = require('../middleware/auth');

router.get('/', protect, getRequests);
router.post('/send', protect, sendRequest);
router.put('/:id/respond', protect, respondToRequest);

module.exports = router;
