const Block = require('../models/Block');
const User = require('../models/User');

// POST /api/blocks/:userId
exports.blockUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    if (userId === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot block yourself' });
    }

    const target = await User.findById(userId);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    const existing = await Block.findOne({ blocker: req.user._id, blocked: userId });
    if (existing) return res.status(409).json({ success: false, message: 'User already blocked' });

    await Block.create({ blocker: req.user._id, blocked: userId });

    // Notify via socket
    req.io?.to(userId).emit('blocked_by', { userId: req.user._id });

    res.json({ success: true, message: 'User blocked' });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/blocks/:userId
exports.unblockUser = async (req, res, next) => {
  try {
    const result = await Block.findOneAndDelete({ blocker: req.user._id, blocked: req.params.userId });
    if (!result) return res.status(404).json({ success: false, message: 'Block not found' });
    res.json({ success: true, message: 'User unblocked' });
  } catch (error) {
    next(error);
  }
};

// GET /api/blocks
exports.getBlockedUsers = async (req, res, next) => {
  try {
    const blocks = await Block.find({ blocker: req.user._id })
      .populate('blocked', 'username profilePicture')
      .sort('-createdAt');
    res.json({ success: true, blockedUsers: blocks.map(b => b.blocked) });
  } catch (error) {
    next(error);
  }
};
