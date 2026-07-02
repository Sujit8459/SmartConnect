const mongoose = require('mongoose');

const communityJoinRequestSchema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected'],
    default: 'pending',
  },
  message: { type: String, maxlength: 300, default: '' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
}, { timestamps: true });

communityJoinRequestSchema.index({ community: 1, user: 1 }, { unique: true });
communityJoinRequestSchema.index({ community: 1, status: 1 });

module.exports = mongoose.model('CommunityJoinRequest', communityJoinRequestSchema);
