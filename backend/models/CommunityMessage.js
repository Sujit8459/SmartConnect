const mongoose = require('mongoose');

const communityMessageSchema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true, index: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderAlias: { type: String, required: true }, // Anonymous alias
  type: {
    type: String,
    enum: ['text', 'image', 'audio', 'video', 'voice-note', 'system'],
    default: 'text',
  },
  content: { type: String, default: '' },
  mediaUrl: { type: String, default: '' },
  mediaPublicId: { type: String, default: '' },
  reactions: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    emoji: String,
  }],
  deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  expiresAt: { type: Date, index: { expireAfterSeconds: 0 } },
}, { timestamps: true });

communityMessageSchema.index({ community: 1, createdAt: -1 });

module.exports = mongoose.model('CommunityMessage', communityMessageSchema);
