const mongoose = require('mongoose');

const chatSchema = new mongoose.Schema({
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
  lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
  lastActivity: { type: Date, default: Date.now },
  healthScore: { type: Number, default: 100, min: 0, max: 100 },
  messageCountUser1: { type: Number, default: 0 },
  messageCountUser2: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  // Clear chat per user (timestamp - messages before this are hidden)
  clearedAt: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    timestamp: { type: Date, default: Date.now },
  }],
  // Per-user unread message counts
  unreadCounts: [{
    user:  { type: require('mongoose').Schema.Types.ObjectId, ref: 'User' },
    count: { type: Number, default: 0 },
  }],
  // Unfriend/disconnect (after which a new request is needed)
  disconnectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  disconnectedAt: { type: Date },
}, { timestamps: true });

chatSchema.index({ participants: 1 });
chatSchema.index({ lastActivity: -1 });

chatSchema.statics.findBetweenUsers = async function (user1, user2) {
  return this.findOne({ participants: { $all: [user1, user2], $size: 2 } });
};

module.exports = mongoose.model('Chat', chatSchema);
