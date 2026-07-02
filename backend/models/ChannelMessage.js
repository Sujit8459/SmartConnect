const mongoose = require('mongoose');

const channelMessageSchema = new mongoose.Schema({
  channel: { type: mongoose.Schema.Types.ObjectId, ref: 'Channel', required: true, index: true },
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderAlias: { type: String, required: true }, // anonymous alias
  senderRole: { type: String, default: 'member' }, // for role badge display
  type: { type: String, enum: ['text','image','video','audio','voice-note','system','poll'], default: 'text' },
  content: { type: String, default: '', maxlength: 4000 },
  mediaUrl: { type: String, default: '' },
  mediaPublicId: { type: String, default: '' },
  // Threading
  threadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Thread', default: null },
  replyTo: { type: mongoose.Schema.Types.ObjectId, ref: 'ChannelMessage', default: null },
  // Reactions: { emoji: [userIds] }
  reactions: [{ emoji: String, users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }] }],
  // Poll data
  poll: {
    question: String,
    options: [{ text: String, votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }] }],
    endsAt: Date,
  },
  isPinned: { type: Boolean, default: false },
  deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isDeleted: { type: Boolean, default: false },
  expiresAt: { type: Date, index: { expireAfterSeconds: 0 } },
}, { timestamps: true });

channelMessageSchema.index({ channel: 1, createdAt: -1 });
channelMessageSchema.index({ community: 1, createdAt: -1 });

module.exports = mongoose.model('ChannelMessage', channelMessageSchema);
