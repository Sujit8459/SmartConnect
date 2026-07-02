const ChatRequest = require('../models/ChatRequest');
const Block = require('../models/Block');
const User = require('../models/User');
const Chat = require('../models/Chat');

// POST /api/requests/send
exports.sendRequest = async (req, res, next) => {
  try {
    const { receiverId, message } = req.body;
    const senderId = req.user._id;

    if (senderId.toString() === receiverId) {
      return res.status(400).json({ success: false, message: 'Cannot send request to yourself' });
    }

    const receiver = await User.findById(receiverId);
    if (!receiver || !receiver.isActive) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (receiver.privacy.whoCanSendRequests === 'nobody') {
      return res.status(403).json({ success: false, message: 'This user is not accepting chat requests' });
    }

    // Check block
    const block = await Block.findOne({
      $or: [
        { blocker: senderId, blocked: receiverId },
        { blocker: receiverId, blocked: senderId },
      ],
    });
    if (block) return res.status(403).json({ success: false, message: 'Cannot send request' });

    // Check existing request
    const existing = await ChatRequest.findOne({ sender: senderId, receiver: receiverId });
    if (existing) {
      if (existing.status === 'pending') {
        return res.status(409).json({ success: false, message: 'Request already sent' });
      }
      if (existing.status === 'accepted') {
        return res.status(409).json({ success: false, message: 'Already connected' });
      }
      // Rejected - allow re-request by updating
      existing.status = 'pending';
      existing.message = message || '';
      existing.respondedAt = undefined;
      await existing.save();
      
      req.io?.to(receiverId.toString()).emit('chat_request_received', {
        request: existing,
        sender: req.user.toPublicJSON(),
      });
      
      return res.json({ success: true, message: 'Request sent', request: existing });
    }

    const request = await ChatRequest.create({ sender: senderId, receiver: receiverId, message: message || '' });
    
    req.io?.to(receiverId.toString()).emit('chat_request_received', {
      request,
      sender: req.user.toPublicJSON(),
    });

    res.status(201).json({ success: true, message: 'Chat request sent', request });
  } catch (error) {
    next(error);
  }
};

// PUT /api/requests/:id/respond
exports.respondToRequest = async (req, res, next) => {
  try {
    const { action } = req.body; // 'accept' or 'reject'
    const request = await ChatRequest.findOne({ _id: req.params.id, receiver: req.user._id });

    if (!request) return res.status(404).json({ success: false, message: 'Request not found' });
    if (request.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Request already responded to' });
    }

    request.status = action === 'accept' ? 'accepted' : 'rejected';
    request.respondedAt = new Date();
    await request.save();

    let chat = null;
    if (action === 'accept') {
      // Create chat
      chat = await Chat.create({ participants: [request.sender, request.receiver] });
    }

    req.io?.to(request.sender.toString()).emit('chat_request_responded', {
      requestId: request._id,
      status: request.status,
      chat: chat ? { _id: chat._id } : null,
    });

    res.json({ success: true, message: `Request ${request.status}`, request, chat });
  } catch (error) {
    next(error);
  }
};

// GET /api/requests
exports.getRequests = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const [sent, received] = await Promise.all([
      ChatRequest.find({ sender: userId })
        .populate('receiver', 'username profilePicture bio')
        .sort('-createdAt'),
      ChatRequest.find({ receiver: userId })
        .populate('sender', 'username profilePicture bio')
        .sort('-createdAt'),
    ]);
    res.json({ success: true, sent, received });
  } catch (error) {
    next(error);
  }
};
