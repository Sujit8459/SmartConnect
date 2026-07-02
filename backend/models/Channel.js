const mongoose = require('mongoose');

const channelSchema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true },
  name: { type: String, required: true, trim: true, maxlength: 50 },
  type: {
    type: String,
    enum: ['text','announcement','media','voice','stage','rules'],
    default: 'text',
  },
  topic: { type: String, maxlength: 200, default: '' },
  description: { type: String, maxlength: 500, default: '' },
  category: { type: String, default: 'General' }, // channel group/category label
  position: { type: Number, default: 0 },
  slowMode: { type: Number, default: 0 }, // seconds between messages
  isNSFW: { type: Boolean, default: false },
  isReadOnly: { type: Boolean, default: false }, // for announcement channels
  pinnedMessages: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ChannelMessage' }],
  allowedRoles: [{ type: String }], // empty = everyone
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

channelSchema.index({ community: 1, position: 1 });
channelSchema.index({ community: 1, type: 1 });

module.exports = mongoose.model('Channel', channelSchema);
