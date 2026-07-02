const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];

const userSchema = new mongoose.Schema({
  username: {
    type: String, required: [true, 'Username is required'], unique: true, trim: true,
    minlength: [3, 'Username must be at least 3 characters'],
    maxlength: [30, 'Username cannot exceed 30 characters'],
    match: [/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'],
  },
  email: {
    type: String, required: [true, 'Email is required'], unique: true,
    lowercase: true, trim: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email'],
  },
  password: {
    type: String, required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters'], select: false,
  },
  age: {
    type: Number, required: [true, 'Age is required'],
    min: [1, 'Age must be between 1 and 100'], max: [100, 'Age must be between 1 and 100'],
    validate: { validator: Number.isInteger, message: 'Age must be an integer' },
  },
  gender: {
    type: String, required: [true, 'Gender is required'],
    enum: { values: ['male', 'female', 'non-binary', 'prefer-not-to-say'], message: 'Invalid gender value' },
  },
  state: {
    type: String, required: [true, 'State is required'],
    enum: { values: INDIAN_STATES, message: 'Invalid Indian state' },
  },
  profilePicture: {
    url: { type: String, default: '' },
    publicId: { type: String, default: '' },
  },
  interests: [{ type: String, trim: true, maxlength: 30 }],
  bio: { type: String, maxlength: 200, default: '' },
  status: {
    text: { type: String, maxlength: 139, default: 'Hey there! I am using SmartConnect.' },
    updatedAt: { type: Date, default: Date.now },
  },
  statuses: [{
    type: { type: String, enum: ['text', 'image', 'video', 'audio'], required: true, default: 'text' },
    text: { type: String, maxlength: 300, default: '' },
    mediaUrl: { type: String, default: '' },
    mediaMimeType: { type: String, default: '' },
    audience: {
      mode: { type: String, enum: ['contacts', 'except', 'only'], default: 'contacts' },
      users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    },
    hiddenFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    viewedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    createdAt: { type: Date, default: Date.now },
  }],
  publicKey: { type: String, default: '' },
  privacy: {
    whoCanSendRequests: { type: String, enum: ['everyone', 'nobody'], default: 'everyone' },
    showOnlineStatus: { type: Boolean, default: true },
    readReceipts: { type: Boolean, default: true },
    showStatus: { type: Boolean, default: true },
    searchable: { type: Boolean, default: true },
  },
  isOnline: { type: Boolean, default: false },
  lastSeen: { type: Date, default: Date.now },
  refreshTokens: [{ token: String, deviceInfo: String, createdAt: { type: Date, default: Date.now } }],
  usernameChangedAt: { type: Date },
  isActive: { type: Boolean, default: true },
  isGlobalAdmin: { type: Boolean, default: false },
  dndPin: { type: String, select: false, default: null },
  stats: {
    totalSent: { type: Number, default: 0 },
    totalReceived: { type: Number, default: 0 },
    dailyActivity: [{ date: String, sent: Number, received: Number }],
  },
}, { timestamps: true });

userSchema.index({ username: 'text', bio: 'text' });
userSchema.index({ state: 1, gender: 1, age: 1 });
userSchema.index({ interests: 1 });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toPublicJSON = function () {
  const visibleStatuses = (this.statuses || []).filter(
    (status) => !status.hiddenFor?.includes(this._id),
  );

  return {
    _id: this._id,
    username: this.username,
    profilePicture: this.profilePicture,
    bio: this.bio,
    interests: this.interests,
    status: this.privacy?.showStatus !== false ? this.status : null,
    statuses: this.privacy?.showStatus !== false ? visibleStatuses : [],
    isOnline: this.privacy?.showOnlineStatus ? this.isOnline : false,
    lastSeen: this.privacy?.showOnlineStatus ? this.lastSeen : null,
    state: this.state,
    gender: this.gender,
    age: this.age,
    publicKey: this.publicKey,
  };
};

module.exports = mongoose.model('User', userSchema);
module.exports.INDIAN_STATES = INDIAN_STATES;
