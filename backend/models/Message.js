const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  chat: { type: mongoose.Schema.Types.ObjectId, ref: 'Chat', required: true, index: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: {
    type: String,
    enum: ['text', 'image', 'audio', 'video', 'voice-note', 'system'],
    default: 'text',
  },
  // E2E encrypted content (stored as ciphertext)
  content: { type: String, default: '', maxlength: 4000 },
  // IV used for AES-GCM encryption
  iv: { type: String, default: '' },
  // Encrypted AES key for each participant: { userId: encryptedKey }
  encryptedKeys: { type: Map, of: String, default: {} },
  mediaUrl: { type: String, default: '' },
  mediaPublicId: { type: String, default: '' },
  mediaDuration: { type: Number },
  deliveredTo: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  seenBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  expiresAt: { type: Date, index: { expireAfterSeconds: 0 } },
  reactions: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    emoji: String,
  }],
  replyTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
  isEdited: { type: Boolean, default: false },
  editedAt: { type: Date },
  starredBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isPinned: { type: Boolean, default: false },
  deletedForEveryone: { type: Boolean, default: false },
}, { timestamps: true });

messageSchema.index({ chat: 1, createdAt: -1 });
messageSchema.index({ sender: 1 });

module.exports = mongoose.model('Message', messageSchema);
