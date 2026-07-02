const mongoose = require('mongoose');

const dndRuleSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

  // What this rule applies to
  targetType: { type: String, enum: ['list', 'user', 'community', 'all'], required: true },
  targetId:   { type: mongoose.Schema.Types.ObjectId, default: null }, // null for 'all'

  // Schedule mode: repeats daily between startTime and endTime (HH:MM strings)
  scheduleStart: { type: String, default: null }, // e.g. "22:00"
  scheduleEnd:   { type: String, default: null }, // e.g. "08:00"

  // Manual mode: active from now until manualUntil datetime
  manualUntil:   { type: Date, default: null },

  isActive: { type: Boolean, default: true },
}, { timestamps: true });

dndRuleSchema.index({ owner: 1, isActive: 1 });
module.exports = mongoose.model('DNDRule', dndRuleSchema);
