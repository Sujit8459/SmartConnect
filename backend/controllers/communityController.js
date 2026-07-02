const Community      = require('../models/Community');
const Channel        = require('../models/Channel');
const ChannelMessage = require('../models/ChannelMessage');
const Thread         = require('../models/Thread');
const CommunityMember = require('../models/CommunityMember');
const CommunityJoinRequest = require('../models/CommunityJoinRequest');
const AuditLog       = require('../models/AuditLog');
const CommunityEvent = require('../models/CommunityEvent');
const crypto         = require('crypto');

/* ── helpers ──────────────────────────────────────────────────── */
const ADJECTIVES = ['Swift','Brave','Silent','Mystic','Neon','Shadow','Storm','Iron','Golden','Silver','Cosmic','Lunar'];
const NOUNS      = ['Wolf','Falcon','Phoenix','Dragon','Tiger','Panther','Eagle','Raven','Lion','Fox','Hawk','Bear'];
const generateAlias = () => `${ADJECTIVES[Math.floor(Math.random()*ADJECTIVES.length)]}${NOUNS[Math.floor(Math.random()*NOUNS.length)]}${Math.floor(Math.random()*9999)}`;

const isAdminOrMod = async (communityId, userId) =>
  CommunityMember.findOne({ community: communityId, user: userId, role: { $in: ['admin','moderator'] } });

const isAdmin = async (communityId, userId) =>
  CommunityMember.findOne({ community: communityId, user: userId, role: 'admin' });

const canMemberCreateEventDirectly = (community, member) => {
  if (!community || !member) return false;
  if (['admin', 'moderator'].includes(member.role)) return true;
  if (community.eventCreationMode === 'open') return true;
  if (community.eventCreationMode === 'permissioned') return !!member.canCreateEvents;
  return false;
};

/* ── DEFAULT CHANNELS created with every new community ─────────── */
/* ── DEFAULT CHANNELS created with every new community ─────────── */
const DEFAULT_CHANNELS = [
  { name: 'general',      type: 'text',         category: 'Text Channels', position: 1 },
  { name: 'announcements',type: 'announcement',  category: 'Text Channels', position: 2, isReadOnly: true },
  { name: 'media',        type: 'media',         category: 'Text Channels', position: 3 },
  { name: 'rules',        type: 'rules',         category: 'Info',          position: 4, isReadOnly: true },
  { name: 'General Voice',type: 'voice',         category: 'Voice Channels',position: 5 },
  { name: 'stage-arena',  type: 'stage',         category: 'Voice Channels',position: 6 }, // Fix: Added stage channel
];

/* ═══════════════════════════════════════════════════════════════
   COMMUNITY CRUD
═══════════════════════════════════════════════════════════════ */

// POST /api/communities
exports.createCommunity = async (req, res, next) => {
  try {
    const { name, description, category, tags, theme, isPrivate, requiresApproval, rules, welcomeMessage } = req.body;
    const icon = req.file ? { url: req.file.path, publicId: req.file.filename } : { url:'', publicId:'' };
    const inviteCode = crypto.randomBytes(6).toString('hex');

    const community = await Community.create({
      name, description, category,
      tags: tags ? JSON.parse(tags) : [],
      theme: theme ? JSON.parse(theme) : undefined,
      icon, creator: req.user._id,
      isPrivate: isPrivate === 'true',
      requiresApproval: requiresApproval === 'true',
      rules, welcomeMessage, inviteCode,
    });

    // Creator auto-joins as admin
    await CommunityMember.create({ community: community._id, user: req.user._id, role: 'admin', anonymousAlias: generateAlias() });

    // Create default channels
    await Channel.insertMany(DEFAULT_CHANNELS.map(ch => ({ ...ch, community: community._id })));

    res.status(201).json({ success: true, community });
  } catch (err) { next(err); }
};

// GET /api/communities/search
exports.searchCommunities = async (req, res, next) => {
  try {
    const { q, category, tags, sortBy = 'memberCount', page = 1, limit = 20 } = req.query;
    
    // Fix: Force only public communities
    const filter = { isActive: true, isPrivate: false }; 
    
    if (q) filter.name = { $regex: q, $options: 'i' };
    if (category) filter.category = category;
    
    // Fix: Include tags in search filter if provided
    if (tags) {
      const tagArray = tags.split(',').map(t => t.trim());
      filter.tags = { $in: tagArray };
    }

    const sortMap = { memberCount:{ memberCount:-1 }, activity:{ activityLevel:-1 }, newest:{ createdAt:-1 } };
    const skip = (parseInt(page)-1) * parseInt(limit);
    const [communities, total] = await Promise.all([
      Community.find(filter).sort(sortMap[sortBy]||{ memberCount:-1 }).skip(skip).limit(parseInt(limit)).lean(),
      Community.countDocuments(filter),
    ]);
    res.json({ success:true, communities, pagination:{ page:parseInt(page), limit:parseInt(limit), total } });
  } catch (err) { next(err); }
};

/// GET /api/communities/:id/channels/:channelId/messages
exports.getChannelMessages = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });

    // Fix: Ensure channel belongs to this specific community to prevent ID harvesting exploits
    const channel = await Channel.findOne({ _id: req.params.channelId, community: req.params.id, isActive: true });
    if (!channel) return res.status(404).json({ success:false, message:'Channel not found in this community' });

    const { page=1, limit=50, threadId } = req.query;
    const query = {
      channel: req.params.channelId,
      isDeleted: false,
      deletedFor: { $ne: req.user._id },
      threadId: threadId || null,
    };
    const skip = (parseInt(page)-1) * parseInt(limit);
    const messages = await ChannelMessage.find(query)
      .populate('sender','username profilePicture')
      .populate('replyTo','_id content type senderAlias')
      .sort('-createdAt')
      .skip(skip)
      .limit(parseInt(limit))
      .lean();
    res.json({ success:true, messages: messages.reverse() });
  } catch (err) { next(err); }
};
// PUT /api/communities/:id  — update settings (admin only)
exports.updateCommunity = async (req, res, next) => {
  try {
    const admin = await isAdmin(req.params.id, req.user._id);
    if (!admin) return res.status(403).json({ success:false, message:'Admin only' });

    const allowed = ['name','description','category','rules','welcomeMessage', 'eventCreationMode'];
    const updates = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
    // Booleans come as strings from FormData — normalize
    if (req.body.isPrivate !== undefined)        updates.isPrivate        = req.body.isPrivate === 'true' || req.body.isPrivate === true;
    if (req.body.requiresApproval !== undefined) updates.requiresApproval = req.body.requiresApproval === 'true' || req.body.requiresApproval === true;
    if (req.body.theme) { try { updates.theme = JSON.parse(req.body.theme); } catch {} }
    if (req.body.tags)  { try { updates.tags  = JSON.parse(req.body.tags);  } catch {} }
    if (req.file) { updates['icon.url'] = req.file.path; updates['icon.publicId'] = req.file.filename; }

    const community = await Community.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    res.json({ success:true, community });
  } catch (err) { next(err); }
};

// DELETE /api/communities/:id (admin only)
exports.deleteCommunity = async (req, res, next) => {
  try {
    const admin = await isAdmin(req.params.id, req.user._id);
    if (!admin) return res.status(403).json({ success:false, message:'Admin only' });
    // Hard delete: remove all associated data
    const communityId = req.params.id;
    const [Channel, ChannelMessage, CommunityEvent, CommunityJoinRequest, AuditLog, Thread] = [
      require('../models/Channel'), require('../models/ChannelMessage'),
      require('../models/CommunityEvent'), require('../models/CommunityJoinRequest'),
      require('../models/AuditLog'), require('../models/Thread'),
    ];
    await Promise.all([
      Channel.deleteMany({ community: communityId }),
      ChannelMessage.deleteMany({ community: communityId }),
      CommunityMember.deleteMany({ community: communityId }),
      CommunityEvent.deleteMany({ community: communityId }),
      CommunityJoinRequest.deleteMany({ community: communityId }),
      AuditLog.deleteMany({ community: communityId }),
      Thread.deleteMany({ community: communityId }),
      Community.findByIdAndDelete(communityId),
    ]);
    // Notify all members via socket
    req.io?.to(`community:${communityId}`).emit('community_deleted', { communityId });
    res.json({ success:true, message:'Community permanently deleted' });
  } catch (err) { next(err); }
};

// GET /api/communities/join/:inviteCode
/* ── Toggle community privacy (admin only) ─── */
exports.togglePrivacy = async (req, res, next) => {
  try {
    const admin = await isAdmin(req.params.id, req.user._id);
    if (!admin) return res.status(403).json({ success:false, message:'Admin only' });
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ success:false, message:'Community not found' });
    const newPrivate = !community.isPrivate;
    const updates = { isPrivate: newPrivate };
    // If switching to public, disable requiresApproval automatically
    if (!newPrivate) updates.requiresApproval = false;
    const updated = await Community.findByIdAndUpdate(req.params.id, updates, { new:true });
    await AuditLog.create({ community: req.params.id, actor: req.user._id, action: newPrivate ? 'community_made_private':'community_made_public' });
    res.json({ success:true, community: updated, isPrivate: newPrivate });
  } catch (err) { next(err); }
};

exports.joinByInvite = async (req, res, next) => {
  try {
    const community = await Community.findOne({ inviteCode: req.params.inviteCode, isActive: true });
    if (!community) return res.status(404).json({ success:false, message:'Invalid or expired invite link' });
    if (community.inviteExpiry && community.inviteExpiry < new Date()) {
      return res.status(410).json({ success:false, message:'Invite link expired' });
    }
    const existing = await CommunityMember.findOne({ community: community._id, user: req.user._id });
    if (existing) return res.json({ success:true, message:'Already a member', community, alreadyMember: true });
    await CommunityMember.create({ community: community._id, user: req.user._id, anonymousAlias: generateAlias() });
    await Community.findByIdAndUpdate(community._id, { $inc: { memberCount: 1 } });
    res.json({ success:true, message:'Joined via invite', community });
  } catch (err) { next(err); }
};

// POST /api/communities/:id/regenerate-invite (admin)
exports.regenerateInvite = async (req, res, next) => {
  try {
    const admin = await isAdmin(req.params.id, req.user._id);
    if (!admin) return res.status(403).json({ success:false, message:'Admin only' });
    const inviteCode = crypto.randomBytes(6).toString('hex');
    const expiryHours = parseInt(req.body.expiryHours) || null;
    const updates = { inviteCode };
    if (expiryHours) updates.inviteExpiry = new Date(Date.now() + expiryHours * 3600000);
    else updates.inviteExpiry = null;
    const community = await Community.findByIdAndUpdate(req.params.id, updates, { new: true });
    res.json({ success:true, inviteCode: community.inviteCode, inviteExpiry: community.inviteExpiry });
  } catch (err) { next(err); }
};

/* ═══════════════════════════════════════════════════════════════
   CHANNEL CRUD
═══════════════════════════════════════════════════════════════ */

// POST /api/communities/:id/channels
exports.createChannel = async (req, res, next) => {
  try {
    const mod = await isAdminOrMod(req.params.id, req.user._id);
    if (!mod) return res.status(403).json({ success:false, message:'Not authorized' });
    const { name, type, topic, description, category, slowMode, isReadOnly } = req.body;
    const count = await Channel.countDocuments({ community: req.params.id });
    const channel = await Channel.create({
      community: req.params.id, name, type: type||'text',
      topic: topic||'', description: description||'',
      category: category||'Text Channels',
      slowMode: slowMode||0, isReadOnly: isReadOnly==='true',
      position: count + 1,
    });
    res.status(201).json({ success:true, channel });
  } catch (err) { next(err); }
};

// PUT /api/communities/:id/channels/:channelId
exports.updateChannel = async (req, res, next) => {
  try {
    const mod = await isAdminOrMod(req.params.id, req.user._id);
    if (!mod) return res.status(403).json({ success:false, message:'Not authorized' });
    const { name, topic, description, slowMode, isReadOnly, isNSFW } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (topic !== undefined) updates.topic = topic;
    if (description !== undefined) updates.description = description;
    if (slowMode !== undefined) updates.slowMode = parseInt(slowMode);
    if (isReadOnly !== undefined) updates.isReadOnly = isReadOnly === 'true' || isReadOnly === true;
    if (isNSFW !== undefined) updates.isNSFW = isNSFW === 'true' || isNSFW === true;
    const channel = await Channel.findOneAndUpdate(
      { _id: req.params.channelId, community: req.params.id },
      updates, { new: true }
    );
    res.json({ success:true, channel });
  } catch (err) { next(err); }
};

// DELETE /api/communities/:id/channels/:channelId
exports.deleteChannel = async (req, res, next) => {
  try {
    const admin = await isAdmin(req.params.id, req.user._id);
    if (!admin) return res.status(403).json({ success:false, message:'Admin only' });
    await Channel.findOneAndUpdate({ _id: req.params.channelId, community: req.params.id }, { isActive: false });
    res.json({ success:true, message:'Channel deleted' });
  } catch (err) { next(err); }
};

/* ═══════════════════════════════════════════════════════════════
   CHANNEL MESSAGES
═══════════════════════════════════════════════════════════════ */

// GET /api/communities/:id/channels/:channelId/messages
exports.getChannelMessages = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });
    const { page=1, limit=50, threadId } = req.query;
    const query = {
      channel: req.params.channelId,
      isDeleted: false,
      deletedFor: { $ne: req.user._id },
      threadId: threadId || null,
    };
    const skip = (parseInt(page)-1) * parseInt(limit);
   const messages = await ChannelMessage.find(query)
  .populate('sender','username profilePicture')
  .populate('replyTo','_id content type senderAlias')
  .sort('-createdAt')
  .skip(skip)
  .limit(parseInt(limit))
  .lean();
    res.json({ success:true, messages: messages.reverse() });
  } catch (err) { next(err); }
};

// POST /api/communities/:id/channels/:channelId/messages
exports.sendChannelMessage = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });
    if (member.isMuted || (member.isTimedOut && member.timeoutUntil > new Date())) {
      return res.status(403).json({ success:false, message:'You are muted or timed out' });
    }

    const channel = await Channel.findById(req.params.channelId);
    if (!channel || !channel.isActive) return res.status(404).json({ success:false, message:'Channel not found' });
    if (channel.isReadOnly && !['admin','moderator'].includes(member.role)) {
      return res.status(403).json({ success:false, message:'This channel is read-only' });
    }

    // Fix: Enforce slow mode restrictions if active
    if (channel.slowMode && channel.slowMode > 0) {
      const lastMessage = await ChannelMessage.findOne({ channel: req.params.channelId, sender: req.user._id })
        .sort({ createdAt: -1 });
      if (lastMessage) {
        const secondsPassed = (Date.now() - new Date(lastMessage.createdAt).getTime()) / 1000;
        if (secondsPassed < channel.slowMode) {
          return res.status(429).json({ 
            success: false, 
            message: `Slow mode is active. Please wait ${Math.ceil(channel.slowMode - secondsPassed)} more seconds.` 
          });
        }
      }
    }

    const { content, type='text', replyTo, threadId, expiresIn } = req.body;
    let pollData = null;
    if (req.body.poll) {
      try { pollData = JSON.parse(req.body.poll); } catch {}
    }

    const msgData = {
      channel: req.params.channelId,
      community: req.params.id,
      sender: req.user._id,
      senderAlias: member.anonymousAlias,
      senderRole: member.role,
      content: content||'',
      type,
      replyTo: replyTo||null,
      threadId: threadId||null,
    };
    if (req.file) { msgData.mediaUrl = req.file.path; msgData.mediaPublicId = req.file.filename; }
    if (pollData) msgData.poll = pollData;
    if (expiresIn) msgData.expiresAt = new Date(Date.now() + parseInt(expiresIn)*1000);

    const message = await ChannelMessage.create(msgData);
    await message.populate('sender', 'username profilePicture');
    await message.populate('replyTo', 'content type senderAlias createdAt');

    await Community.findByIdAndUpdate(req.params.id, { $inc: { activityLevel: 1 } });
    await CommunityMember.findByIdAndUpdate(member._id, { $inc: { messageCount: 1 } });
    if (threadId) await Thread.findByIdAndUpdate(threadId, { $inc: { messageCount: 1 } });

    req.io?.to(`community:${req.params.id}:channel:${req.params.channelId}`).emit('new_channel_message', {
      communityId: req.params.id, channelId: req.params.channelId, message,
    });

    res.status(201).json({ success:true, message });
  } catch (err) { next(err); }
};

// DELETE /api/communities/:id/channels/:channelId/messages/:messageId
exports.deleteChannelMessage = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });
    const message = await ChannelMessage.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success:false, message:'Message not found' });

    const isOwn = message.sender.toString() === req.user._id.toString();
    const isMod = ['admin','moderator'].includes(member.role);

    if (!isOwn && !isMod) return res.status(403).json({ success:false, message:'Not authorized' });

    if (isMod && !isOwn) {
      message.isDeleted = true;
      message.content = '[Message deleted by moderator]';
      await message.save();
      await AuditLog.create({ community: req.params.id, actor: req.user._id, action: 'message_deleted' });
    } else {
      message.deletedFor.push(req.user._id);
      await message.save();
    }

    req.io?.to(`community:${req.params.id}:channel:${req.params.channelId}`).emit('channel_message_deleted', {
      messageId: req.params.messageId, channelId: req.params.channelId,
    });
    res.json({ success:true });
  } catch (err) { next(err); }
};

// POST /api/communities/:id/channels/:channelId/messages/:messageId/react
exports.reactToMessage = async (req, res, next) => {
  try {
    const { emoji } = req.body;
    const message = await ChannelMessage.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success:false, message:'Not found' });

    const existing = message.reactions.find(r => r.emoji === emoji);
    if (existing) {
      const idx = existing.users.indexOf(req.user._id);
      if (idx > -1) existing.users.splice(idx, 1);
      else existing.users.push(req.user._id);
      if (existing.users.length === 0) message.reactions = message.reactions.filter(r => r.emoji !== emoji);
    } else {
      message.reactions.push({ emoji, users: [req.user._id] });
    }
    await message.save();
    req.io?.to(`community:${req.params.id}:channel:${req.params.channelId}`).emit('message_reaction', {
      messageId: req.params.messageId, reactions: message.reactions,
    });
    res.json({ success:true, reactions: message.reactions });
  } catch (err) { next(err); }
};

// POST /api/communities/:id/channels/:channelId/messages/:messageId/pin
exports.pinMessage = async (req, res, next) => {
  try {
    const mod = await isAdminOrMod(req.params.id, req.user._id);
    if (!mod) return res.status(403).json({ success:false, message:'Not authorized' });
    const message = await ChannelMessage.findByIdAndUpdate(req.params.messageId, { isPinned: true }, { new:true });
    await Channel.findByIdAndUpdate(req.params.channelId, { $addToSet: { pinnedMessages: req.params.messageId } });
    res.json({ success:true, message });
  } catch (err) { next(err); }
};

/* ═══════════════════════════════════════════════════════════════
   THREADS
═══════════════════════════════════════════════════════════════ */

// POST /api/communities/:id/channels/:channelId/threads
exports.createThread = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });
    const { parentMessageId, title } = req.body;
    const thread = await Thread.create({
      channel: req.params.channelId,
      community: req.params.id,
      parentMessage: parentMessageId,
      title: title||'Thread',
      creator: req.user._id,
    });
    res.status(201).json({ success:true, thread });
  } catch (err) { next(err); }
};

// GET /api/communities/:id/channels/:channelId/threads
exports.getThreads = async (req, res, next) => {
  try {
    const threads = await Thread.find({ channel: req.params.channelId, isArchived: false })
      .populate('creator','username').sort('-createdAt').limit(50);
    res.json({ success:true, threads });
  } catch (err) { next(err); }
};

exports.joinCommunity = async (req, res, next) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ success:false, message:'Community not found' });

    const existing = await CommunityMember.findOne({ community: req.params.id, user: req.user._id });
    if (existing) return res.status(409).json({ success:false, message:'Already a member' });

    if (community.isPrivate) return res.status(403).json({ success:false, message:'This community requires an invite link' });

    if (community.requiresApproval) {
      const pReq = await CommunityJoinRequest.findOne({ community: req.params.id, user: req.user._id, status:'pending' });
      if (pReq) return res.status(409).json({ success:false, message:'Join request already pending' });

      await CommunityJoinRequest.create({ community: req.params.id, user: req.user._id, message: req.body.message || '' });
      return res.json({ success:true, message:'Join request sent' });
    }

    await CommunityMember.create({ community: req.params.id, user: req.user._id, anonymousAlias: generateAlias() });
    await Community.findByIdAndUpdate(req.params.id, { $inc: { memberCount: 1 } });

    // Fix: Deliver welcomeMessage via socket to the individual joining user
    if (req.io && community.welcomeMessage) {
      req.io.to(`user:${req.user._id}`).emit('community_welcome', {
        communityId: community._id,
        message: community.welcomeMessage
      });
    }

    res.json({ success:true, message:'Joined successfully' });
  } catch (err) { next(err); }
};

exports.respondToJoinRequest = async (req, res, next) => {
  try {
    const { action } = req.body;
    const mod = await isAdminOrMod(req.params.id, req.user._id);
    if (!mod) return res.status(403).json({ success:false, message:'Not authorized' });
    const request = await CommunityJoinRequest.findById(req.params.requestId);
    if (!request || request.status !== 'pending') return res.status(404).json({ success:false, message:'Request not found' });

    request.status = action === 'accept' ? 'accepted' : 'rejected';
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    await request.save();

    if (action === 'accept') {
      await CommunityMember.create({ community: req.params.id, user: request.user, anonymousAlias: generateAlias() });
      await Community.findByIdAndUpdate(req.params.id, { $inc: { memberCount: 1 } });
    }
    await AuditLog.create({ community: req.params.id, actor: req.user._id, targetUser: request.user, action: action==='accept' ? 'join_request_accepted':'join_request_rejected' });
    res.json({ success:true, message:`Request ${request.status}` });
  } catch (err) { next(err); }
};

exports.memberAction = async (req, res, next) => {
  try {
    const { action, duration, reason } = req.body;
    const mod = await isAdminOrMod(req.params.id, req.user._id);
    if (!mod) return res.status(403).json({ success:false, message:'Not authorized' });

    const target = await CommunityMember.findOne({ community: req.params.id, user: req.params.userId });
    if (!target) return res.status(404).json({ success:false, message:'Member not found' });
    // Prevent mods from acting on admins
    if (target.role === 'admin' && mod.role !== 'admin') return res.status(403).json({ success:false, message:'Cannot act on admin' });

    let auditAction;
    switch (action) {
      case 'remove':
        await target.deleteOne();
        await Community.findByIdAndUpdate(req.params.id, { $inc: { memberCount:-1 } });
        auditAction = 'member_removed'; break;
      case 'kick':
        await target.deleteOne();
        await Community.findByIdAndUpdate(req.params.id, { $inc: { memberCount:-1 } });
        auditAction = 'member_kicked'; break;
      case 'ban':
        target.isBanned = true; target.bannedReason = reason||''; await target.save();
        auditAction = 'member_banned'; break;
      case 'unban':
        target.isBanned = false; target.bannedReason = ''; await target.save();
        auditAction = 'member_unbanned'; break;
      case 'mute':
        target.isMuted = true;
        target.mutedUntil = duration ? new Date(Date.now()+parseInt(duration)*60000) : null;
        await target.save(); auditAction = 'member_muted'; break;
      case 'unmute':
        target.isMuted = false; target.mutedUntil = null; await target.save();
        auditAction = 'member_unmuted'; break;
      case 'timeout':
        target.isTimedOut = true;
        target.timeoutUntil = new Date(Date.now() + (parseInt(duration)||60)*60000);
        await target.save(); auditAction = 'member_timedout'; break;
      case 'promote':
        if (mod.role !== 'admin') return res.status(403).json({ success:false, message:'Admin only' });
        target.role = 'moderator'; await target.save(); auditAction = 'role_promoted'; break;
      case 'demote':
        target.role = 'member'; await target.save(); auditAction = 'role_demoted'; break;
      default: return res.status(400).json({ success:false, message:'Invalid action' });
    }

    await AuditLog.create({ community: req.params.id, actor: req.user._id, targetUser: req.params.userId, action: auditAction, details: { reason, duration } });
    res.json({ success:true, message:`${action} performed` });
  } catch (err) { next(err); }
};

exports.getJoinRequests = async (req, res, next) => {
  try {
    const mod = await isAdminOrMod(req.params.id, req.user._id);
    if (!mod) return res.status(403).json({ success:false, message:'Not authorized' });
    const requests = await CommunityJoinRequest.find({ community: req.params.id, status:'pending' })
      .populate('user','username profilePicture bio').sort('-createdAt');
    res.json({ success:true, requests });
  } catch (err) { next(err); }
};

exports.getAuditLogs = async (req, res, next) => {
  try {
    const mod = await isAdminOrMod(req.params.id, req.user._id);
    if (!mod) return res.status(403).json({ success:false, message:'Not authorized' });
    const logs = await AuditLog.find({ community: req.params.id })
      .populate('actor','username').populate('targetUser','username').sort('-createdAt').limit(200);
    res.json({ success:true, logs });
  } catch (err) { next(err); }
};

/* ═══════════════════════════════════════════════════════════════
   EVENTS
═══════════════════════════════════════════════════════════════ */

exports.createEvent = async (req, res, next) => {
  try {
    const community = await Community.findById(req.params.id).select('eventCreationMode');
    if (!community) return res.status(404).json({ success:false, message:'Community not found' });
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });
    const requiresApproval = community.eventCreationMode === 'approval' && !['admin','moderator'].includes(member.role);
    const canCreate = canMemberCreateEventDirectly(community, member) || requiresApproval;
    if (!canCreate) return res.status(403).json({ success:false, message:'You do not have permission to create events' });
    const { title, description, type, startsAt, endsAt, channelId } = req.body;
    if (!title?.trim()) return res.status(400).json({ success:false, message:'Event title is required' });
    const startDate = new Date(startsAt);
    if (isNaN(startDate) || startDate <= new Date()) {
      return res.status(400).json({ success:false, message:'Event must be scheduled for a future date and time' });
    }
    if (endsAt && new Date(endsAt) <= startDate) {
      return res.status(400).json({ success:false, message:'End time must be after start time' });
    }
    const eventType = type || 'voice';
    let channel = null;
    if (['voice', 'stage', 'text'].includes(eventType)) {
      if (!channelId) {
        return res.status(400).json({ success:false, message:'Please choose a channel for this event type' });
      }
      channel = await Channel.findOne({ _id: channelId, community: req.params.id, isActive: true }).select('_id name type');
      if (!channel) {
        return res.status(404).json({ success:false, message:'Selected channel was not found in this community' });
      }
      if (eventType === 'voice' && channel.type !== 'voice') {
        return res.status(400).json({ success:false, message:'Voice events must use a voice channel' });
      }
      if (eventType === 'stage' && channel.type !== 'stage') {
        return res.status(400).json({ success:false, message:'Stage events must use a stage channel' });
      }
      if (eventType === 'text' && !['text', 'announcement', 'media', 'rules'].includes(channel.type)) {
        return res.status(400).json({ success:false, message:'Text events must use a text-based channel' });
      }
    }
    const event = await CommunityEvent.create({
      community: req.params.id, creator: req.user._id,
      title: title.trim(), description: description?.trim() || '',
      type: eventType,
      startsAt: startDate, endsAt: endsAt ? new Date(endsAt) : null,
      channel: channel?._id || null,
      approvalStatus: requiresApproval ? 'pending' : 'approved',
      approvedBy: requiresApproval ? null : req.user._id,
      approvedAt: requiresApproval ? null : new Date(),
    });
    await event.populate([
      { path: 'creator', select: 'username' },
      { path: 'channel', select: 'name type' },
    ]);
    res.status(201).json({
      success:true,
      event,
      requiresApproval,
      message: requiresApproval ? 'Event submitted for admin approval' : 'Event created',
    });
  } catch (err) { next(err); }
};

exports.deleteEvent = async (req, res, next) => {
  try {
    const event = await CommunityEvent.findById(req.params.eventId);
    if (!event || event.community.toString() !== req.params.id) {
      return res.status(404).json({ success:false, message:'Event not found' });
    }
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });
    const isCreator = event.creator.toString() === req.user._id.toString();
    const isMod = ['admin', 'moderator'].includes(member.role);
    if (!isCreator && !isMod) {
      return res.status(403).json({ success:false, message:'Only the event creator or a moderator can delete this event' });
    }
    await CommunityEvent.findByIdAndDelete(req.params.eventId);
    res.json({ success:true, message:'Event deleted' });
  } catch (err) { next(err); }
};

exports.toggleMemberEventPermission = async (req, res, next) => {
  try {
    const admin = await isAdmin(req.params.id, req.user._id);
    if (!admin) return res.status(403).json({ success:false, message:'Admin only' });
    const target = await CommunityMember.findOne({ community: req.params.id, user: req.params.userId });
    if (!target) return res.status(404).json({ success:false, message:'Member not found' });
    if (['admin','moderator'].includes(target.role)) {
      return res.status(400).json({ success:false, message:'Admins and moderators can already create events' });
    }
    target.canCreateEvents = !target.canCreateEvents;
    await target.save();
    res.json({ success:true, canCreateEvents: target.canCreateEvents });
  } catch (err) { next(err); }
};

exports.getEvents = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });

    const query = { community: req.params.id, status: { $ne:'cancelled' } };
    if (!['admin','moderator'].includes(member.role)) {
      query.$or = [
        { approvalStatus: 'approved' },
        { creator: req.user._id },
      ];
    }

    const events = await CommunityEvent.find(query)
      .populate('creator','username')
      .populate('channel', 'name type')
      .sort('startsAt')
      .limit(20)
      .lean();
    res.json({ success:true, events });
  } catch (err) { next(err); }
};

exports.reviewEvent = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member || !['admin','moderator'].includes(member.role)) {
      return res.status(403).json({ success:false, message:'Admins or moderators only' });
    }

    const event = await CommunityEvent.findById(req.params.eventId);
    if (!event || event.community.toString() !== req.params.id) {
      return res.status(404).json({ success:false, message:'Event not found' });
    }

    if (event.approvalStatus !== 'pending') {
      return res.status(400).json({ success:false, message:'Only pending events can be reviewed' });
    }

    const action = req.body.action === 'reject' ? 'reject' : 'approve';
    event.approvalStatus = action === 'approve' ? 'approved' : 'rejected';
    event.approvedBy = req.user._id;
    event.approvedAt = new Date();
    event.rejectionReason = action === 'reject' ? (req.body.reason || '').trim().slice(0, 300) : '';
    await event.save();
    await event.populate([
      { path: 'creator', select: 'username' },
      { path: 'channel', select: 'name type' },
    ]);

    res.json({
      success:true,
      event,
      message: action === 'approve' ? 'Event approved' : 'Event rejected',
    });
  } catch (err) { next(err); }
};

exports.attendEvent = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });
    const event = await CommunityEvent.findById(req.params.eventId);
    if (!event || event.community.toString() !== req.params.id) {
      return res.status(404).json({ success:false, message:'Event not found' });
    }
    if (event.approvalStatus !== 'approved') {
      return res.status(400).json({ success:false, message:'Only approved events can accept RSVPs' });
    }
    if (event.status === 'cancelled' || event.status === 'ended') {
      return res.status(400).json({ success:false, message:'This event is no longer accepting RSVPs' });
    }
    const idx = event.attendees.findIndex(attendeeId => attendeeId.toString() === req.user._id.toString());
    if (idx > -1) event.attendees.splice(idx, 1);
    else event.attendees.push(req.user._id);
    await event.save();
    res.json({ success:true, attending: idx === -1, count: event.attendees.length });
  } catch (err) { next(err); }
};

/* legacy fallback for old CommunityMessage-based messages */
exports.getCommunityMessages = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member) return res.status(403).json({ success:false, message:'Not a member' });
    // redirect to general channel
    const channel = await Channel.findOne({ community: req.params.id, name: 'general', isActive: true });
    if (!channel) return res.json({ success:true, messages:[] });
    const messages = await ChannelMessage.find({ channel: channel._id, isDeleted: false, deletedFor: { $ne: req.user._id } })
      .populate('sender','username profilePicture').sort('-createdAt').limit(50).lean();
    res.json({ success:true, messages: messages.reverse(), channelId: channel._id });
  } catch (err) { next(err); }
};

exports.leaveCommunity = async (req, res, next) => {
  try {
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id });
    if (!member) return res.status(404).json({ success:false, message:'Not a member' });

    // Fix: Block sole admin from leaving without a successor
    if (member.role === 'admin') {
      const adminCount = await CommunityMember.countDocuments({ community: req.params.id, role: 'admin' });
      if (adminCount === 1) {
        return res.status(400).json({ 
          success: false, 
          message: 'You are the sole Admin. You must transfer community ownership before leaving.' 
        });
      }
    }

    await member.deleteOne();
    await Community.findByIdAndUpdate(req.params.id, { $inc: { memberCount: -1 } });
    res.json({ success:true, message:'Left community' });
  } catch (err) { next(err); }
};


// PUT /api/communities/:id/channels/:channelId/messages/:messageId
exports.editMessage = async (req, res, next) => {
  try {
    const { content } = req.body;
    const message = await ChannelMessage.findById(req.params.messageId);
    if (!message) return res.status(404).json({ success:false, message: 'Message not found' });
    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success:false, message: 'Unauthorized to edit this message' });
    }

    message.content = content || '';
    message.isEdited = true; // Ensure this boolean field is defined in your schema
    await message.save();

    req.io?.to(`community:${req.params.id}:channel:${req.params.channelId}`).emit('channel_message_updated', {
      messageId: message._id, channelId: req.params.channelId, message
    });

    res.json({ success: true, message });
  } catch (err) { next(err); }
};

// POST /api/communities/:id/channels/:channelId/messages/:messageId/poll/vote
exports.votePoll = async (req, res, next) => {
  try {
    const { optionId } = req.body;
    const message = await ChannelMessage.findById(req.params.messageId);
    if (!message || !message.poll) return res.status(404).json({ success:false, message: 'Poll message not found' });

    // Validate membership
    const member = await CommunityMember.findOne({ community: req.params.id, user: req.user._id, isBanned: false });
    if (!member) return res.status(403).json({ success:false, message: 'Not a member' });

    // Assuming schema is structured as message.poll.options: [{ _id, text, votes: [UserIds] }]
    message.poll.options.forEach(opt => {
      opt.votes = opt.votes.filter(vId => vId.toString() !== req.user._id.toString());
    });

    const targetOption = message.poll.options.id(optionId);
    if (!targetOption) return res.status(400).json({ success:false, message: 'Invalid poll option selection' });

    targetOption.votes.push(req.user._id);
    await message.save();

    req.io?.to(`community:${req.params.id}:channel:${req.params.channelId}`).emit('poll_vote_updated', {
      messageId: message._id, poll: message.poll
    });

    res.json({ success: true, poll: message.poll });
  } catch (err) { next(err); }
};
// GET /api/communities/:id
exports.getCommunity = async (req, res, next) => {
  try {
    const community = await Community.findById(req.params.id);

    if (!community || !community.isActive) {
      return res.status(404).json({
        success: false,
        message: "Community not found",
      });
    }

    const membership = await CommunityMember.findOne({
      community: req.params.id,
      user: req.user._id,
    });

    const channels = await Channel.find({
      community: req.params.id,
      isActive: true,
    })
      .sort("position")
      .lean();

    res.json({
      success: true,
      community,
      membership,
      channels,
    });
  } catch (err) {
    next(err);
  }
};
// GET /api/communities/my
exports.getMyCommunities = async (req, res, next) => {
  try {
    const memberships = await CommunityMember.find({
      user: req.user._id,
      isBanned: false,
    })
      .populate("community")
      .lean();

    res.json({
      success: true,
      communities: memberships.filter(
        (m) => m.community && m.community.isActive
      ),
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/communities/:id/members
exports.getMembers = async (req, res, next) => {
  try {
    const members = await CommunityMember.find({
      community: req.params.id,
      isBanned: false,
    })
      .populate("user", "username profilePicture isOnline")
      .sort("-joinedAt");

    res.json({
      success: true,
      members,
    });
  } catch (err) {
    next(err);
  }
};