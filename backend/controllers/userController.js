const User = require('../models/User');
const Block = require('../models/Block');
const ChatRequest = require('../models/ChatRequest');
const Report = require('../models/Report');
const Chat = require('../models/Chat');
const mongoose = require('mongoose');

const STATUS_TTL_MS = 24 * 60 * 60 * 1000;

function isStatusActive(status) {
  return !!status?.createdAt && (Date.now() - new Date(status.createdAt).getTime()) < STATUS_TTL_MS;
}

function normalizeAudience(status) {
  if (status?.audience?.mode) {
    return {
      mode: status.audience.mode,
      users: Array.isArray(status.audience.users) ? status.audience.users.map(id => id.toString()) : [],
    };
  }
  if (Array.isArray(status?.hiddenFor) && status.hiddenFor.length > 0) {
    return { mode: 'except', users: status.hiddenFor.map(id => id.toString()) };
  }
  return { mode: 'contacts', users: [] };
}

function canViewerSeeStatus(status, viewerId, isOwner = false) {
  if (isOwner) return true;
  const audience = normalizeAudience(status);
  const viewer = viewerId.toString();
  if (audience.mode === 'only') return audience.users.includes(viewer);
  if (audience.mode === 'except') return !audience.users.includes(viewer);
  return true;
}

function formatStatusForFeed(status, viewerId, includeSeenCount = false) {
  const viewedBy = (status.viewedBy || []).map(v => v.toString());
  const formatted = {
    _id: status._id,
    type: status.type,
    text: status.text,
    mediaUrl: status.mediaUrl,
    mediaMimeType: status.mediaMimeType,
    createdAt: status.createdAt,
    expiresAt: new Date(new Date(status.createdAt).getTime() + STATUS_TTL_MS),
    isSeen: viewedBy.includes(viewerId.toString()),
  };
  if (includeSeenCount) {
    formatted.seenCount = viewedBy.length;
  }
  return formatted;
}

// GET /api/users/discover?minAge=18&maxAge=30&gender=female&state=Delhi&interests=music&name=john
exports.discoverUsers = async (req, res, next) => {
  try {
    const { minAge, maxAge, gender, state, interests, name, page = 1, limit = 20 } = req.query;
    const currentUserId = req.user._id;

    const filter = { _id: { $ne: currentUserId }, isActive: true };

    // Name / username search
    if (name) filter.username = { $regex: name, $options: 'i' };

    if (minAge || maxAge) {
      filter.age = {};
      if (minAge) filter.age.$gte = parseInt(minAge);
      if (maxAge) filter.age.$lte = parseInt(maxAge);
    }
    if (gender) filter.gender = gender;
    if (state) filter.state = state;
    if (interests) {
      const interestList = interests.split(',').map(i => i.trim());
      filter.interests = { $in: interestList };
    }

    // Exclude blocked users
    const [blockedByMe, blockedMe] = await Promise.all([
      Block.find({ blocker: currentUserId }).distinct('blocked'),
      Block.find({ blocked: currentUserId }).distinct('blocker'),
    ]);
    const excludeIds = [...blockedByMe, ...blockedMe];

    // Exclude already-requested users
    const sentRequests = await ChatRequest.find({
      sender: currentUserId, status: { $in: ['pending', 'accepted'] },
    }).distinct('receiver');

    filter._id.$nin = [...excludeIds, ...sentRequests];

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const users = await User.find(filter)
      .select('username profilePicture bio interests state gender age isOnline lastSeen privacy status')
      .skip(skip).limit(parseInt(limit)).lean();

    const total = await User.countDocuments(filter);

    res.json({
      success: true,
      users: users.map(u => ({
        ...u,
        isOnline: u.privacy?.showOnlineStatus ? u.isOnline : false,
        lastSeen: u.privacy?.showOnlineStatus ? u.lastSeen : null,
        status: u.privacy?.showStatus !== false ? u.status : null,
      })),
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) },
    });
  } catch (error) { next(error); }
};

// GET /api/users/search?q=john
exports.searchUsers = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 2) return res.json({ success: true, users: [] });

    const currentUserId = req.user._id;
    const [blockedByMe, blockedMe] = await Promise.all([
      Block.find({ blocker: currentUserId }).distinct('blocked'),
      Block.find({ blocked: currentUserId }).distinct('blocker'),
    ]);

    const users = await User.find({
      _id: { $ne: currentUserId, $nin: [...blockedByMe, ...blockedMe] },
      isActive: true,
      username: { $regex: q, $options: 'i' },
    }).select('username profilePicture bio isOnline privacy').limit(10).lean();

    res.json({ success: true, users });
  } catch (error) { next(error); }
};

// GET /api/users/statuses
exports.getStatusFeed = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const chats = await Chat.find({ participants: userId, isActive: true })
      .populate('participants', 'username profilePicture status statuses privacy')
      .lean();

    const statusFeed = [];
    const contacts = [];

    for (const chat of chats) {
      const other = chat.participants.find(p => p._id.toString() !== userId.toString());
      if (!other || !other.privacy?.showStatus) continue;
      contacts.push({
        userId: other._id,
        username: other.username,
        profilePicture: other.profilePicture,
      });
      const visibleStatuses = (other.statuses || [])
        .filter(isStatusActive)
        .filter(st => canViewerSeeStatus(st, userId));

      if (visibleStatuses.length === 0) continue;

      const formattedStatuses = visibleStatuses
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
        .map(st => formatStatusForFeed(st, userId));

      statusFeed.push({
        userId: other._id,
        chatId: chat._id,
        username: other.username,
        profilePicture: other.profilePicture,
        statuses: formattedStatuses,
        hasUnseen: formattedStatuses.some(st => !st.isSeen),
      });
    }

    const self = await User.findById(userId).select('username profilePicture statuses').lean();
    const selfStatuses = (self?.statuses || [])
      .filter(isStatusActive)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    if (selfStatuses.length) {
      statusFeed.unshift({
        userId: self._id,
        username: self.username,
        profilePicture: self.profilePicture,
        statuses: selfStatuses.map(st => formatStatusForFeed(st, userId, true)),
        self: true,
      });
    }

    statusFeed.sort((a, b) => {
      const aLast = a.statuses?.[a.statuses.length - 1];
      const bLast = b.statuses?.[b.statuses.length - 1];
      const aTime = aLast?.createdAt ? new Date(aLast.createdAt).getTime() : 0;
      const bTime = bLast?.createdAt ? new Date(bLast.createdAt).getTime() : 0;
      return bTime - aTime;
    });

    const selfStatus = statusFeed.find((item) => item.self) || null;
    const friendStatuses = statusFeed.filter((item) => !item.self);

    res.json({ success: true, statuses: friendStatuses, selfStatus, contacts });
  } catch (error) {
    next(error);
  }
};

// GET /api/users/:id
exports.getUserProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('-password -refreshTokens -privacy');
    if (!user || !user.isActive) return res.status(404).json({ success: false, message: 'User not found' });

    const block = await Block.findOne({
      $or: [
        { blocker: req.user._id, blocked: req.params.id },
        { blocker: req.params.id, blocked: req.user._id },
      ],
    });
    if (block) return res.status(403).json({ success: false, message: 'Cannot view this profile' });

    const profile = user.toPublicJSON();

    // If requester is not profile owner, hide statuses hidden for current user
    if (req.user._id.toString() !== user._id.toString()) {
      profile.statuses = (user.statuses || [])
        .filter(s => !s.hiddenFor.some(id => id.toString() === req.user._id.toString()));
    }

    // Unified report stats generation utilizing explicit casting
    const targetId = new mongoose.Types.ObjectId(req.params.id);
    const totalReports = await Report.countDocuments({ reported: targetId });
    const reportsByCategory = await Report.aggregate([
      { $match: { reported: targetId } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);
    const totalUsers = await User.countDocuments({ isActive: true });
    const reportPercentage = totalUsers > 0 ? ((totalReports / totalUsers) * 100).toFixed(1) : 0;

    res.json({
      success: true,
      user: profile,
      reportStats: { totalReports, reportPercentage, byCategory: reportsByCategory },
    });
  } catch (error) { next(error); }
};

// POST /api/users/status
exports.createStatus = async (req, res, next) => {
  try {
    const { type, text, mediaUrl, mediaMimeType, audienceMode, audienceUsers, hiddenFor } = req.body;
    const normalizedType = ['text', 'image', 'video', 'audio'].includes(type) ? type : 'text';
    const normalizedAudienceMode = ['contacts', 'except', 'only'].includes(audienceMode) ? audienceMode : 'contacts';
    const normalizedAudienceUsers = (Array.isArray(audienceUsers) ? audienceUsers : [])
      .map(id => id?.toString?.() || String(id))
      .filter(Boolean);

    const statusItem = {
      type: normalizedType,
      text: String(text || '').slice(0, 300),
      mediaUrl: String(mediaUrl || ''),
      mediaMimeType: String(mediaMimeType || ''),
      audience: {
        mode: normalizedAudienceMode,
        users: normalizedAudienceUsers,
      },
      hiddenFor: Array.isArray(hiddenFor) ? hiddenFor : [],
      createdAt: new Date(),
    };

    if (normalizedType === 'text' && !statusItem.text.trim()) {
      return res.status(400).json({ success: false, message: 'Text status cannot be empty' });
    }
    if (normalizedType !== 'text' && !statusItem.mediaUrl) {
      return res.status(400).json({ success: false, message: 'Media status requires a media URL' });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.statuses = (user.statuses || []).filter(isStatusActive);
    user.statuses.unshift(statusItem);
    await user.save();

    res.status(201).json({ success: true, statuses: user.statuses });
  } catch (error) { next(error); }
};

// DELETE /api/users/status/:id
exports.deleteStatus = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const statusId = req.params.id;
    const initialCount = user.statuses.length;
    user.statuses = user.statuses.filter(s => s._id.toString() !== statusId);
    if (user.statuses.length === initialCount) {
      return res.status(404).json({ success: false, message: 'Status not found' });
    }
    await user.save();

    res.json({ success: true, statuses: user.statuses });
  } catch (error) { next(error); }
};

// POST /api/users/status/:id/view
exports.markStatusSeen = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const statusId = req.params.id;

    const owner = await User.findOne({ 'statuses._id': statusId });
    if (!owner) return res.status(404).json({ success: false, message: 'Status not found' });
    if (owner._id.toString() === userId.toString()) {
      return res.json({ success: true, message: 'Viewing own status does not count' });
    }

    const status = owner.statuses.id(statusId);
    if (!status) return res.status(404).json({ success: false, message: 'Status not found' });
    if (!isStatusActive(status)) {
      return res.status(410).json({ success: false, message: 'Status expired' });
    }
    if (!canViewerSeeStatus(status, userId, owner._id.toString() === userId.toString())) {
      return res.status(403).json({ success: false, message: 'This status is not shared with you' });
    }

    const alreadySeen = (status.viewedBy || []).some((v) => v.toString() === userId.toString());
    if (!alreadySeen) {
      status.viewedBy = status.viewedBy || [];
      status.viewedBy.push(userId);
      await owner.save();
    }

    res.json({ success: true, viewedBy: status.viewedBy.map((v) => v.toString()) });
  } catch (error) { next(error); }
};

// GET /api/users/status/:id/views (owner can see viewers)
exports.getStatusViewers = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const statusId = req.params.id;

    const owner = await User.findOne({ _id: userId, 'statuses._id': statusId }).select('statuses').lean();
    if (!owner) return res.status(404).json({ success: false, message: 'Status not found or not owned' });

    const status = owner.statuses.find((s) => s._id.toString() === statusId);
    if (!status) return res.status(404).json({ success: false, message: 'Status not found' });
    if (!isStatusActive(status)) return res.status(410).json({ success: false, message: 'Status expired' });

    const viewerUsers = await User.find({ _id: { $in: status.viewedBy || [] } }).select('username profilePicture').lean();

    res.json({ success: true, viewers: viewerUsers });
  } catch (error) { next(error); }
};

// PUT /api/users/status/:id/visibility
exports.updateStatusVisibility = async (req, res, next) => {
  try {
    const statusId = req.params.id;
    const { addHidden = [], removeHidden = [], audienceMode, audienceUsers } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const status = user.statuses.id(statusId);
    if (!status) return res.status(404).json({ success: false, message: 'Status not found' });

    const hiddenSet = new Set((status.hiddenFor || []).map(id => id.toString()));
    (Array.isArray(addHidden) ? addHidden : []).forEach(id => hiddenSet.add(id.toString()));
    (Array.isArray(removeHidden) ? removeHidden : []).forEach(id => hiddenSet.delete(id.toString()));

    status.hiddenFor = [...hiddenSet];
    if (audienceMode !== undefined) {
      status.audience = {
        mode: ['contacts', 'except', 'only'].includes(audienceMode) ? audienceMode : 'contacts',
        users: Array.isArray(audienceUsers) ? audienceUsers : (status.audience?.users || []),
      };
    }
    
    // Explicitly let Mongoose tracking know deep arrays have shifted structure
    user.markModified('statuses');
    await user.save();

    res.json({ success: true, status });
  } catch (error) { next(error); }
};

// PUT /api/users/profile
exports.updateProfile = async (req, res, next) => {
  try {
    const { bio, interests, username, statusText, statusEmoji, publicKey } = req.body;
    const updates = {};

    if (bio !== undefined) updates.bio = bio;
    if (publicKey !== undefined) updates.publicKey = publicKey;
    
    if (interests !== undefined) {
      if (Array.isArray(interests)) {
        updates.interests = interests;
      } else {
        try {
          updates.interests = JSON.parse(interests);
        } catch (e) {
          return res.status(400).json({ success: false, message: 'Invalid format for interests' });
        }
      }
    }
    
    if (statusText !== undefined) {
      updates['status.text'] = statusText;
      updates['status.updatedAt'] = new Date();
    }
    if (statusEmoji !== undefined) updates['status.emoji'] = statusEmoji;

    if (username && username !== req.user.username) {
      const exists = await User.findOne({ username });
      if (exists) return res.status(409).json({ success: false, message: 'Username already taken' });
      updates.username = username;
      updates.usernameChangedAt = new Date();
    }

    if (req.file) {
      updates['profilePicture.url'] = req.file.path;
      updates['profilePicture.publicId'] = req.file.filename;
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true, runValidators: true,
    }).select('-password -refreshTokens');

    res.json({ success: true, user });
  } catch (error) { next(error); }
};

// PUT /api/users/privacy
exports.updatePrivacy = async (req, res, next) => {
  try {
    const { whoCanSendRequests, showOnlineStatus, readReceipts, showStatus, searchable } = req.body;
    const updates = {};
    if (whoCanSendRequests !== undefined) updates['privacy.whoCanSendRequests'] = whoCanSendRequests;
    if (showOnlineStatus !== undefined) updates['privacy.showOnlineStatus'] = showOnlineStatus;
    if (readReceipts !== undefined) updates['privacy.readReceipts'] = readReceipts;
    if (showStatus !== undefined) updates['privacy.showStatus'] = showStatus;
    if (searchable !== undefined) updates['privacy.searchable'] = searchable;

    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true }).select('-password -refreshTokens');
    res.json({ success: true, user });
  } catch (error) { next(error); }
};

// GET /api/users/sessions
exports.getSessions = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('refreshTokens');
    res.json({ success: true, sessions: user.refreshTokens });
  } catch (error) { next(error); }
};

// POST /api/users/:id/report
exports.reportUser = async (req, res, next) => {
  try {
    const { category, description } = req.body;
    const reportedId = req.params.id;

    if (reportedId === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot report yourself' });
    }

    const existing = await Report.findOne({ reporter: req.user._id, reported: reportedId });
    if (existing) return res.status(409).json({ success: false, message: 'You already reported this user' });

    await Report.create({ reporter: req.user._id, reported: reportedId, category, description });
    res.json({ success: true, message: 'Report submitted. Thank you for keeping the community safe.' });
  } catch (error) { next(error); }
};

// GET /api/users/:id/report-stats
exports.getReportStats = async (req, res, next) => {
  try {
    const reportedId = req.params.id;
    const targetId = new mongoose.Types.ObjectId(reportedId);
    
    const totalReports = await Report.countDocuments({ reported: targetId });
    const reportsByCategory = await Report.aggregate([
      { $match: { reported: targetId } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    const totalUsers = await User.countDocuments({ isActive: true });
    const reportPercentage = totalUsers > 0 ? parseFloat(((totalReports / totalUsers) * 100).toFixed(1)) : 0;

    res.json({ success: true, totalReports, reportPercentage, byCategory: reportsByCategory });
  } catch (error) { next(error); }
};