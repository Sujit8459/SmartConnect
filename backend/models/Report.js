const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reported: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  category: {
    type: String,
    enum: ['spam', 'harassment', 'fake_profile', 'inappropriate_content', 'hate_speech', 'scam', 'underage', 'other'],
    required: true,
  },
  description: { type: String, maxlength: 500, default: '' },
  status: { type: String, enum: ['pending', 'reviewed', 'dismissed'], default: 'pending' },
}, { timestamps: true });

reportSchema.index({ reported: 1 });
reportSchema.index({ reporter: 1, reported: 1 }, { unique: true });

module.exports = mongoose.model('Report', reportSchema);
