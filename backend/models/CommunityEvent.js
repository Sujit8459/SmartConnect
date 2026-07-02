const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true },
  channel: { type: mongoose.Schema.Types.ObjectId, ref: 'Channel' },
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, maxlength: 100 },
  description: { type: String, maxlength: 1000, default: '' },
  type: { type: String, enum: ['voice','stage','external','text'], default: 'voice' },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date },
  coverImage: { url: String, publicId: String },
  attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  status: { type: String, enum: ['scheduled','live','ended','cancelled'], default: 'scheduled' },
  approvalStatus: { type: String, enum: ['pending','approved','rejected'], default: 'approved' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  approvedAt: { type: Date, default: null },
  rejectionReason: { type: String, maxlength: 300, default: '' },
}, { timestamps: true });

eventSchema.index({ community: 1, startsAt: 1 });

module.exports = mongoose.model('CommunityEvent', eventSchema);
