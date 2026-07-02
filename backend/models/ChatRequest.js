const mongoose = require('mongoose');

const chatRequestSchema = new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected'],
    default: 'pending',
  },
  message: { type: String, maxlength: 200, default: '' },
  respondedAt: { type: Date },
}, { timestamps: true });

chatRequestSchema.index({ sender: 1, receiver: 1 }, { unique: true });
chatRequestSchema.index({ receiver: 1, status: 1 });

module.exports = mongoose.model('ChatRequest', chatRequestSchema);
