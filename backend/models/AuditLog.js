const mongoose = require('mongoose');
const auditLogSchema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true },
  actor:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  targetUser:{ type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: {
    type: String,
    enum: [
      'member_removed','member_kicked','member_banned','member_unbanned',
      'member_muted','member_unmuted','member_timedout',
      'role_promoted','role_demoted',
      'join_request_accepted','join_request_rejected',
      'community_settings_updated','message_deleted',
      'channel_created','channel_deleted','channel_updated',
      'community_made_private','community_made_public',
    ],
    required: true,
  },
  details: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });
auditLogSchema.index({ community: 1, createdAt: -1 });
module.exports = mongoose.model('AuditLog', auditLogSchema);
