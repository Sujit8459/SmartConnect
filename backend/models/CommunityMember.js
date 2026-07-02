const mongoose = require('mongoose');

const communityMemberSchema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['member','moderator','admin'], default: 'member' },
  anonymousAlias: { type: String, required: true },
  customRoles: [{ type: String }], // custom role names assigned by admin
  nickname: { type: String, maxlength: 32, default: '' }, // server-specific nickname (still shown as alias in chat)
  // Mute
  isMuted: { type: Boolean, default: false },
  mutedUntil: { type: Date },
  // Ban
  isBanned: { type: Boolean, default: false },
  bannedReason: { type: String, default: '' },
  // Timeout (temp mute with reason)
  isTimedOut: { type: Boolean, default: false },
  timeoutUntil: { type: Date },
  // Activity
  joinedAt: { type: Date, default: Date.now },
  lastSeen: { type: Date, default: Date.now },
  messageCount: { type: Number, default: 0 },
  // Notification prefs per community
  notifications: { type: String, enum: ['all','mentions','none'], default: 'all' },
  canCreateEvents: { type: Boolean, default: false }, // admin can grant this to members
}, { timestamps: true });

communityMemberSchema.index({ community: 1, user: 1 }, { unique: true });
communityMemberSchema.index({ community: 1, role: 1 });

module.exports = mongoose.model('CommunityMember', communityMemberSchema);
