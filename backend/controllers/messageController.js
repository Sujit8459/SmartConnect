const Message = require('../models/Message');
const Chat    = require('../models/Chat');
const Block   = require('../models/Block');

/* ─── helpers ─────────────────────────────────────────────────── */
function detectType(file) {
  if (!file) return null;
  const mime = file.mimetype || '';
  if (mime.startsWith('image/'))  return 'image';
  if (mime.startsWith('video/'))  return 'video';
  if (mime.startsWith('audio/'))  return 'voice-note';
  return 'image';
}

function mergeUnreadCounts(unreadCounts = [], targetUserId, incrementBy = 0) {
  const target = targetUserId.toString();
  let count = incrementBy;
  const remaining = [];

  for (const entry of unreadCounts) {
    if (entry.user?.toString() === target) {
      count += entry.count || 0;
      continue;
    }
    remaining.push(entry);
  }

  if (count > 0) {
    remaining.push({ user: targetUserId, count });
  }

  return remaining;
}

function removeUnreadCountsForUser(unreadCounts = [], targetUserId) {
  const target = targetUserId.toString();
  return unreadCounts.filter(entry => entry.user?.toString() !== target);
}

function isUserViewingChat(io, chatId, userId) {
  const chatRoomSockets = io?.sockets?.adapter?.rooms?.get(`chat:${chatId}`);
  const userSockets = io?.sockets?.adapter?.rooms?.get(userId.toString());

  if (!chatRoomSockets || !userSockets) return false;
  return [...userSockets].some(socketId => chatRoomSockets.has(socketId));
}

/* ─── GET /api/messages/:chatId ───────────────────────────────── */
exports.getMessages = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const userId = req.user._id;

    const chat = await Chat.findOne({ _id: chatId, participants: userId });
    if (!chat) return res.status(404).json({ success: false, message: 'Chat not found' });

    const cleared = chat.clearedAt?.find(c => c.user?.toString() === userId.toString());
    const query = { chat: chatId, deletedFor: { $ne: userId } };
    if (cleared) query.createdAt = { $gt: cleared.timestamp };

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const messages = await Message.find(query)
      .populate('sender',  'username profilePicture')
      .populate('replyTo', 'content type sender mediaUrl')
      .sort('-createdAt')
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    res.json({ success: true, messages: messages.reverse(), page: parseInt(page) });
  } catch (err) { next(err); }
};

/* ─── POST /api/messages/:chatId ──────────────────────────────── */
exports.sendMessage = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const userId = req.user._id;

    const content      = req.body.content   || '';
    const iv           = req.body.iv        || '';
    const encryptedKeys = req.body.encryptedKeys ? JSON.parse(req.body.encryptedKeys) : {};
    const replyTo      = req.body.replyTo   || null;
    const expiresIn    = req.body.expiresIn ? parseInt(req.body.expiresIn) : null;

    let type = req.body.type || 'text';
    if (req.file) {
      type = detectType(req.file);
    }

    if (!content && !req.file) {
      return res.status(400).json({ success: false, message: 'Message must have content or a file' });
    }

    if (content && !iv && !req.file) {
      return res.status(400).json({ success: false, message: 'Text messages must be sent encrypted (missing IV)' });
    }

    const chat = await Chat.findOne({ _id: chatId, participants: userId, isActive: true });
    if (!chat) return res.status(404).json({ success: false, message: 'Chat not found or you are no longer connected' });

    const otherUser = chat.participants.find(p => p.toString() !== userId.toString());
    const otherUserViewingChat = isUserViewingChat(req.io, chatId, otherUser);
    const block = await Block.findOne({
      $or: [
        { blocker: userId,    blocked: otherUser },
        { blocker: otherUser, blocked: userId    },
      ],
    });
    if (block) return res.status(403).json({ success: false, message: 'Cannot send message — user is blocked' });

    const messageData = {
      chat: chatId,
      sender: userId,
      content,
      type,
      iv,
      encryptedKeys,
      replyTo: replyTo || null,
      seenBy: otherUserViewingChat ? [otherUser] : [],
    };

    if (req.file) {
      messageData.mediaUrl      = req.file.path;
      messageData.mediaPublicId = req.file.filename;
    }

    if (expiresIn) {
      messageData.expiresAt = new Date(Date.now() + expiresIn * 1000);
    }

    const message = await Message.create(messageData);
    await message.populate('sender',  'username profilePicture');
    await message.populate('replyTo', 'content type sender mediaUrl');

    /* Update chat meta + health score */
    const isUser1     = chat.participants[0].toString() === userId.toString();
    const countField  = isUser1 ? 'messageCountUser1' : 'messageCountUser2';
    const c1          = chat.messageCountUser1 + (isUser1  ? 1 : 0);
    const c2          = chat.messageCountUser2 + (!isUser1 ? 1 : 0);
    const total       = c1 + c2;
    const ratio       = Math.max(c1, c2) / total;
    const healthScore = total > 10 ? Math.max(0, Math.round(100 - (ratio - 0.5) * 200)) : 100;

    await Chat.findByIdAndUpdate(chatId, {
      lastMessage:  message._id,
      lastActivity: new Date(),
      healthScore,
      $inc: { [countField]: 1 },
    });

    if (!otherUserViewingChat) {
      const unreadChat = await Chat.findById(chatId).select('unreadCounts');
      if (unreadChat) {
        unreadChat.unreadCounts = mergeUnreadCounts(unreadChat.unreadCounts, otherUser, 1);
        await unreadChat.save();
      }
    }

    req.io?.to(otherUser.toString()).emit('new_message', { chatId, message });

    res.status(201).json({ success: true, message });
  } catch (err) { next(err); }
};

/* ─── DELETE /api/messages/:messageId ────────────────────────── */
exports.deleteMessage = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });

    const chat = await Chat.findOne({ _id: message.chat, participants: req.user._id });
    if (!chat) return res.status(403).json({ success: false, message: 'Not authorized' });

    if (!message.deletedFor.includes(req.user._id)) {
      message.deletedFor.push(req.user._id);
      await message.save();
    }

    req.io?.to(message.chat.toString()).emit('message_deleted', {
      messageId: message._id,
      userId:    req.user._id,
    });

    res.json({ success: true, message: 'Message deleted' });
  } catch (err) { next(err); }
};

/* ─── PUT /api/messages/seen ──────────────────────────────────── */
exports.markSeen = async (req, res, next) => {
  try {
    const { chatId } = req.body;
    if (!chatId) return res.json({ success: true });

    const seenResult = await Message.updateMany(
      { chat: chatId, sender: { $ne: req.user._id }, seenBy: { $ne: req.user._id } },
      { $addToSet: { seenBy: req.user._id } }
    );
    const unreadChat = await Chat.findById(chatId).select('unreadCounts');
    if (unreadChat) {
      unreadChat.unreadCounts = removeUnreadCountsForUser(unreadChat.unreadCounts, req.user._id);
      await unreadChat.save();
    }

    const payload = {
      chatId,
      userId: req.user._id,
      cleared: seenResult.modifiedCount || 0,
    };

    req.io?.to(chatId).emit('messages_seen', payload);
    req.io?.to(req.user._id.toString()).emit('messages_seen', payload);

    const chat = await Chat.findById(chatId).select('participants').lean();
    if (chat) {
      const otherUser = chat.participants.find(
        p => p.toString() !== req.user._id.toString()
      );
      if (otherUser) {
        req.io?.to(otherUser.toString()).emit('messages_seen', payload);
      }
    }

    res.json({ success: true, cleared: payload.cleared });
  } catch (err) { next(err); }
};

/* ─── PUT /api/messages/:messageId — edit ────────────────────── */
exports.editMessage = async (req, res, next) => {
  try {
    const { content, iv } = req.body;
    if (!content?.trim()) return res.status(400).json({ success: false, message: 'Content required' });
    if (content.length > 4000) return res.status(400).json({ success: false, message: 'Message too long' });

    const message = await Message.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });

    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'You can only edit your own messages' });
    }
    if (message.type !== 'text') {
      return res.status(400).json({ success: false, message: 'Only text messages can be edited' });
    }

    const chat = await Chat.findOne({ _id: message.chat, participants: req.user._id });
    if (!chat) return res.status(403).json({ success: false, message: 'Not authorized' });

    message.content = content.trim();
    message.iv = iv || '';
    
    if (req.body.encryptedKeys) {
      try {
        message.encryptedKeys = JSON.parse(req.body.encryptedKeys);
      } catch (e) {
        message.encryptedKeys = {};
      }
    }
    
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    req.io?.to(message.chat.toString()).emit('message_edited', {
      messageId: message._id,
      content: message.content,
      editedAt: message.editedAt,
    });

    res.json({ success: true, message });
  } catch (err) { next(err); }
};

/* ─── Star/Unstar Message ─────────────────────────────────────── */
exports.starMessage = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });

    const chat = await Chat.findOne({ _id: message.chat, participants: req.user._id });
    if (!chat) return res.status(403).json({ success: false, message: 'Not authorized' });

    if (!message.starredBy.includes(req.user._id)) {
      message.starredBy.push(req.user._id);
      await message.save();
    }

    res.json({ success: true, message });
  } catch (err) { next(err); }
};

exports.unstarMessage = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });

    const chat = await Chat.findOne({ _id: message.chat, participants: req.user._id });
    if (!chat) return res.status(403).json({ success: false, message: 'Not authorized' });

    message.starredBy = message.starredBy.filter(id => !id.equals(req.user._id));
    await message.save();

    res.json({ success: true, message });
  } catch (err) { next(err); }
};

/* ─── Pin/Unpin Message ───────────────────────────────────────── */
exports.pinMessage = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });

    const chat = await Chat.findOne({ _id: message.chat, participants: req.user._id });
    if (!chat) return res.status(403).json({ success: false, message: 'Not authorized' });

    message.isPinned = true;
    await message.save();

    req.io?.to(message.chat.toString()).emit('message_pinned', {
      messageId: message._id,
      isPinned: true,
    });

    res.json({ success: true, message });
  } catch (err) { next(err); }
};

exports.unpinMessage = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });

    const chat = await Chat.findOne({ _id: message.chat, participants: req.user._id });
    if (!chat) return res.status(403).json({ success: false, message: 'Not authorized' });

    message.isPinned = false;
    await message.save();

    req.io?.to(message.chat.toString()).emit('message_unpinned', {
      messageId: message._id,
      isPinned: false,
    });

    res.json({ success: true, message });
  } catch (err) { next(err); }
};

/* ─── Delete Message for Everyone ─────────────────────────────── */
exports.deleteForEveryone = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });

    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'You can only delete your own messages' });
    }

    const chat = await Chat.findOne({ _id: message.chat, participants: req.user._id });
    if (!chat) return res.status(403).json({ success: false, message: 'Not authorized' });

    message.deletedForEveryone = true;
    await message.save();

    req.io?.to(message.chat.toString()).emit('message_deleted_for_everyone', {
      messageId: message._id,
      deletedForEveryone: true,
    });

    res.json({ success: true, message });
  } catch (err) { next(err); }
};
