const mongoose = require('mongoose');

const communitySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 50 },
  description: { type: String, maxlength: 1000, default: '' },
  icon:   { url: { type: String, default: '' }, publicId: { type: String, default: '' } },
  banner: { url: { type: String, default: '' }, publicId: { type: String, default: '' } },
  theme:  { background: { type: String, default: '#1a1a2e' }, accent: { type: String, default: '#7c3aed' } },
  category: {
    type: String,
    enum: ['gaming','music','technology','sports','education','art','food','travel','fitness','anime','crypto','business','other'],
    default: 'other',
  },
  tags: [{ type: String, trim: true, maxlength: 20 }],
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  memberCount: { type: Number, default: 1 },
  activityLevel: { type: Number, default: 0 },
  isPrivate: { type: Boolean, default: false },
  requiresApproval: { type: Boolean, default: false },
  rules: { type: String, maxlength: 2000, default: '' },
  welcomeMessage: { type: String, maxlength: 500, default: '' },
  eventCreationMode: {
    type: String,
    enum: ['permissioned', 'open', 'approval'],
    default: 'permissioned',
  },
  // Invite system
  inviteCode: { type: String, unique: true, sparse: true },
  inviteExpiry: { type: Date },
  // Custom emojis (name → url)
  customEmojis: [{ name: String, url: String }],
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

communitySchema.index({ category: 1, activityLevel: -1 });

module.exports = mongoose.model('Community', communitySchema);
