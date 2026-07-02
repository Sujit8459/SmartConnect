const mongoose = require('mongoose');

const contactListSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name:  { type: String, required: true, trim: true, maxlength: 50 },
  emoji: { type: String, default: '📋', maxlength: 10 },
  color: { type: String, default: '#7c3aed', maxlength: 20 },
  // Members: can be a User (private chat) or Community
  members: [{
    refType: { type: String, enum: ['user', 'community'], required: true },
    refId:   { type: mongoose.Schema.Types.ObjectId, required: true },
  }],
  order: { type: Number, default: 0 }, // for drag-to-reorder later
}, { timestamps: true });

contactListSchema.index({ owner: 1, name: 1 });
module.exports = mongoose.model('ContactList', contactListSchema);
