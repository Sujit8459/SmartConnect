const { socketAuth } = require('../middleware/auth');
const User = require('../models/User');
const CommunityMember = require('../models/CommunityMember');
const ChannelMessage = require('../models/ChannelMessage');
const Community = require('../models/Community');

const onlineUsers = new Map(); // userId -> Set<socketId>
const voiceRooms = new Map(); // channelId -> Map<userId, { muted, deafened, alias }>

const initSocket = (io) => {
  io.use(socketAuth);

  io.on('connection', async (socket) => {
    const userId = socket.user._id.toString();

    const onSafe = (event, handler) => {
      socket.on(event, (...args) => {
        Promise.resolve(handler(...args)).catch((err) => {
          console.error(`[socket:${event}]`, err?.stack || err?.message || err);
        });
      });
    };

    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
    onlineUsers.get(userId).add(socket.id);
    socket.join(userId);

    try {
      await User.findByIdAndUpdate(userId, { isOnline: true, lastSeen: new Date() });
      socket.broadcast.emit('user_online', { userId });
    } catch (err) {
      console.error('[socket:connect:user_online]', err?.stack || err?.message || err);
    }

    // Private chat
    onSafe('join_room', async (chatId) => {
      const Chat = require('../models/Chat');
      const membership = await Chat.findOne({ _id: chatId, participants: userId });
      if (membership) socket.join(`chat:${chatId}`);
    });

    onSafe('leave_room', (chatId) => {
      socket.leave(`chat:${chatId}`);
    });

    onSafe('typing_start', ({ chatId, toUserId }) => {
      socket.to(toUserId).emit('typing', { chatId, userId, isTyping: true });
    });

    onSafe('typing_stop', ({ chatId, toUserId }) => {
      socket.to(toUserId).emit('typing', { chatId, userId, isTyping: false });
    });

    // Community / channel rooms
    onSafe('join_community', async (communityId) => {
      const member = await CommunityMember.findOne({ community: communityId, user: userId, isBanned: false });
      if (!member) return;
      socket.join(`community:${communityId}`);
      socket.to(`community:${communityId}`).emit('community_member_joined', {
        communityId,
        alias: member.anonymousAlias,
      });
    });

    onSafe('join_channel', async ({ communityId, channelId }) => {
      const member = await CommunityMember.findOne({ community: communityId, user: userId, isBanned: false });
      if (!member) return;
      socket.join(`community:${communityId}:channel:${channelId}`);
    });

    onSafe('leave_channel', ({ communityId, channelId }) => {
      socket.leave(`community:${communityId}:channel:${channelId}`);
    });

    onSafe('leave_community_room', (communityId) => {
      socket.leave(`community:${communityId}`);
    });

    // Channel typing
    onSafe('channel_typing_start', ({ communityId, channelId, alias }) => {
      socket.to(`community:${communityId}:channel:${channelId}`).emit('channel_typing', {
        channelId,
        alias,
        isTyping: true,
      });
    });

    onSafe('channel_typing_stop', ({ communityId, channelId, alias }) => {
      socket.to(`community:${communityId}:channel:${channelId}`).emit('channel_typing', {
        channelId,
        alias,
        isTyping: false,
      });
    });

    // Legacy community_message (backwards compatibility)
    onSafe('community_message', async ({ communityId, content, type = 'text', mediaUrl, mediaPublicId }) => {
      const member = await CommunityMember.findOne({ community: communityId, user: userId, isBanned: false });
      if (!member) return;
      if (member.isMuted && (!member.mutedUntil || member.mutedUntil > new Date())) return;

      const Channel = require('../models/Channel');
      const channel = await Channel.findOne({ community: communityId, name: 'general', isActive: true });
      if (!channel) return;

      const message = await ChannelMessage.create({
        channel: channel._id,
        community: communityId,
        sender: userId,
        senderAlias: member.anonymousAlias,
        senderRole: member.role,
        content,
        type,
        mediaUrl: mediaUrl || '',
        mediaPublicId: mediaPublicId || '',
      });

      await Community.findByIdAndUpdate(communityId, { $inc: { activityLevel: 1 } });

      io.to(`community:${communityId}:channel:${channel._id}`).emit('new_channel_message', {
        communityId,
        channelId: channel._id.toString(),
        message,
      });

      io.to(`community:${communityId}`).emit('new_community_message', { communityId, message });
    });

    // Voice channels
    onSafe('voice_join', async ({ communityId, channelId }) => {
      const member = await CommunityMember.findOne({ community: communityId, user: userId, isBanned: false });
      if (!member) return;
      if (!voiceRooms.has(channelId)) voiceRooms.set(channelId, new Map());
      voiceRooms.get(channelId).set(userId, {
        muted: false,
        deafened: false,
        alias: member.anonymousAlias,
      });
      socket.join(`voice:${channelId}`);
      io.to(`community:${communityId}`).emit('voice_state_update', {
        channelId,
        users: Array.from(voiceRooms.get(channelId).entries()).map(([uid, s]) => ({ userId: uid, ...s })),
      });
    });

    onSafe('voice_leave', ({ channelId, communityId }) => {
      socket.leave(`voice:${channelId}`);
      voiceRooms.get(channelId)?.delete(userId);
      io.to(`community:${communityId}`).emit('voice_state_update', {
        channelId,
        users: Array.from((voiceRooms.get(channelId) || new Map()).entries()).map(([uid, s]) => ({ userId: uid, ...s })),
      });
    });

    onSafe('voice_toggle_mute', ({ channelId, communityId }) => {
      const room = voiceRooms.get(channelId);
      if (!room?.has(userId)) return;
      const state = room.get(userId);
      state.muted = !state.muted;
      io.to(`community:${communityId}`).emit('voice_state_update', {
        channelId,
        users: Array.from(room.entries()).map(([uid, s]) => ({ userId: uid, ...s })),
      });
    });

    // WebRTC private calls
    onSafe('webrtc_offer', ({ toUserId, offer, chatId }) => {
      io.to(toUserId).emit('webrtc_offer', { fromUserId: userId, offer, chatId });
    });

    onSafe('webrtc_answer', ({ toUserId, answer, chatId }) => {
      io.to(toUserId).emit('webrtc_answer', { fromUserId: userId, answer, chatId });
    });

    onSafe('webrtc_ice_candidate', ({ toUserId, candidate, chatId }) => {
      io.to(toUserId).emit('webrtc_ice_candidate', { fromUserId: userId, candidate, chatId });
    });

    onSafe('webrtc_hangup', ({ toUserId, chatId }) => {
      io.to(toUserId).emit('webrtc_hangup', { fromUserId: userId, chatId });
    });

    // Voice WebRTC community
    onSafe('voice_webrtc_offer', ({ toUserId, offer, channelId }) => {
      io.to(toUserId).emit('voice_webrtc_offer', { fromUserId: userId, offer, channelId });
    });

    onSafe('voice_webrtc_answer', ({ toUserId, answer, channelId }) => {
      io.to(toUserId).emit('voice_webrtc_answer', { fromUserId: userId, answer, channelId });
    });

    onSafe('voice_webrtc_ice', ({ toUserId, candidate, channelId }) => {
      io.to(toUserId).emit('voice_webrtc_ice', { fromUserId: userId, candidate, channelId });
    });

    onSafe('disconnect', async () => {
      const sockets = onlineUsers.get(userId);
      if (!sockets) return;

      sockets.delete(socket.id);
      if (sockets.size > 0) return;

      onlineUsers.delete(userId);
      voiceRooms.forEach((room) => room.delete(userId));
      await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() });
      socket.broadcast.emit('user_offline', { userId, lastSeen: new Date() });
    });
  });
};

module.exports = { initSocket, onlineUsers, voiceRooms };
