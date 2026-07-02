const Chat = require('../models/Chat');
const Message = require('../models/Message');
const Block = require('../models/Block');
const ChatRequest = require('../models/ChatRequest');

// GET /api/chats
exports.getChats = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const chats = await Chat.find({ participants: userId, isActive: true })
      .populate('participants', 'username profilePicture isOnline lastSeen privacy status')
      .populate({ path: 'lastMessage', select: 'content type sender createdAt deletedFor iv' })
      .sort('-lastActivity').lean();

    const formatted = chats.map(chat => {
  const other = chat.participants.find(p => p._id.toString() !== userId.toString());
  const cleared = chat.clearedAt?.find(c => c.user?.toString() === userId.toString());
  const unreadCount = (chat.unreadCounts || []).reduce((sum, entry) => {
    return entry.user?.toString() === userId.toString()
      ? sum + (entry.count || 0)
      : sum;
  }, 0);
  return {
    ...chat,
    otherUser: other ? {
      ...other,
      isOnline: other.privacy?.showOnlineStatus ? other.isOnline : false,
      lastSeen: other.privacy?.showOnlineStatus ? other.lastSeen : null,
      status: other.privacy?.showStatus !== false ? other.status : null,
    } : null,
    lastMessage: chat.lastMessage && !chat.lastMessage.deletedFor?.includes(userId)
      && (!cleared || new Date(chat.lastMessage.createdAt) > new Date(cleared.timestamp))
      ? chat.lastMessage : null,
    clearedTimestamp: cleared?.timestamp || null,
    unreadCount,
  };
});

    res.json({ success: true, chats: formatted });
  } catch (error) { next(error); }
};

// GET /api/chats/:chatId
exports.getChatById = async (req, res, next) => {
  try {
    const chat = await Chat.findOne({ _id: req.params.chatId, participants: req.user._id })
      .populate('participants', 'username profilePicture isOnline lastSeen bio privacy status publicKey');
    if (!chat) return res.status(404).json({ success: false, message: 'Chat not found' });

    const otherUser = chat.participants.find(p => p._id.toString() !== req.user._id.toString());
    if (otherUser) {
      const block = await Block.findOne({
        $or: [
          { blocker: req.user._id, blocked: otherUser._id },
          { blocker: otherUser._id, blocked: req.user._id },
        ],
      });
      if (block) return res.status(403).json({ success: false, message: 'Chat unavailable' });
    }

    res.json({ success: true, chat });
  } catch (error) { next(error); }
};

// POST /api/chats/:chatId/clear  — clear chat for current user
exports.clearChat = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const userId = req.user._id;
    const chat = await Chat.findOne({ _id: chatId, participants: userId });
    if (!chat) return res.status(404).json({ success: false, message: 'Chat not found' });

    // Remove old entry for this user then add fresh
    chat.clearedAt = chat.clearedAt.filter(c => c.user?.toString() !== userId.toString());
    chat.clearedAt.push({ user: userId, timestamp: new Date() });
    await chat.save();

    res.json({ success: true, message: 'Chat cleared' });
  } catch (error) { next(error); }
};

// DELETE /api/chats/:chatId  — delete chat (marks inactive for current user)
exports.deleteChat = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const userId = req.user._id;
    const chat = await Chat.findOne({ _id: chatId, participants: userId });
    if (!chat) return res.status(404).json({ success: false, message: 'Chat not found' });

    // Clear all messages for this user AND set cleared timestamp to now
    await Message.updateMany({ chat: chatId }, { $addToSet: { deletedFor: userId } });
    chat.clearedAt = chat.clearedAt.filter(c => c.user?.toString() !== userId.toString());
    chat.clearedAt.push({ user: userId, timestamp: new Date() });
    await chat.save();

    res.json({ success: true, message: 'Chat deleted' });
  } catch (error) { next(error); }
};

// POST /api/chats/:chatId/unfriend — unfriend/disconnect
exports.unfriend = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const userId = req.user._id;
    const chat = await Chat.findOne({ _id: chatId, participants: userId });
    if (!chat) return res.status(404).json({ success: false, message: 'Chat not found' });

    const otherUser = chat.participants.find(p => p.toString() !== userId.toString());

    // Mark chat as disconnected
    chat.isActive = false;
    chat.disconnectedBy = userId;
    chat.disconnectedAt = new Date();
    await chat.save();

    // Remove the accepted chat request so they need to re-request
    await ChatRequest.findOneAndDelete({
      $or: [
        { sender: userId, receiver: otherUser },
        { sender: otherUser, receiver: userId },
      ],
      status: 'accepted',
    });

    req.io?.to(otherUser.toString()).emit('unfriended', { chatId, byUserId: userId });
    res.json({ success: true, message: 'Unfriended successfully' });
  } catch (error) { next(error); }
};

// GET /api/chats/:chatId/health
exports.getChatHealth = async (req, res, next) => {
  try {
    const chat = await Chat.findOne({ _id: req.params.chatId, participants: req.user._id });
    if (!chat) return res.status(404).json({ success: false, message: 'Chat not found' });
    res.json({ success: true, healthScore: chat.healthScore, messageCountUser1: chat.messageCountUser1, messageCountUser2: chat.messageCountUser2 });
  } catch (error) { next(error); }
};
