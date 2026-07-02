const mongoose = require('mongoose');

const threadSchema = new mongoose.Schema({
  channel: { type: mongoose.Schema.Types.ObjectId, ref: 'Channel', required: true },
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true },
  parentMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'ChannelMessage', required: true },
  title: { type: String, maxlength: 100, default: '' },
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  messageCount: { type: Number, default: 0 },
  isLocked: { type: Boolean, default: false },
  autoArchiveAfter: { type: Number, default: 24 }, // hours
  archivedAt: { type: Date },
  isArchived: { type: Boolean, default: false },
}, { timestamps: true });

threadSchema.index({ channel: 1 });
threadSchema.index({ archivedAt: 1 });

module.exports = mongoose.model('Thread', threadSchema);
