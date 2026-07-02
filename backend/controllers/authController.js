const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateTokens = (userId) => {
  const accessToken = jwt.sign({ id: userId }, process.env.JWT_ACCESS_SECRET, {
    expiresIn: process.env.JWT_ACCESS_EXPIRE || '15m',
  });
  const refreshToken = jwt.sign({ id: userId }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRE || '7d',
  });
  return { accessToken, refreshToken };
};

const setCookies = (res, accessToken, refreshToken) => {
  const isSecure = process.env.COOKIE_SECURE === 'true';
  res.cookie('accessToken', accessToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'strict',
    maxAge: 15 * 60 * 1000,
  });
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth/refresh',
  });
};

// POST /api/auth/signup
exports.signup = async (req, res, next) => {
  try {
    const { username, email, password, age, gender, state, interests } = req.body;
    let parsedInterests = [];

    // Validate password strength
    if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
      return res.status(400).json({
        success: false,
        message: 'Password must contain at least one uppercase letter, one lowercase letter, and one number',
      });
    }

    if (interests !== undefined) {
      if (Array.isArray(interests)) {
        parsedInterests = interests;
      } else {
        try {
          parsedInterests = JSON.parse(interests);
        } catch {
          return res.status(400).json({ success: false, message: 'Invalid interests format' });
        }
      }
    }

    const profilePicture = req.file
      ? { url: req.file.path, publicId: req.file.filename }
      : { url: '', publicId: '' };

    const user = await User.create({
      username,
      email,
      password,
      age: parseInt(age),
      gender,
      state,
      interests: parsedInterests,
      profilePicture,
      publicKey: req.body.publicKey || '',
    });

    const { accessToken, refreshToken } = generateTokens(user._id);
    await User.findByIdAndUpdate(user._id, {
      $push: { refreshTokens: { token: refreshToken, deviceInfo: req.headers['user-agent'] || 'unknown' } },
    });

    setCookies(res, accessToken, refreshToken);

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      user: user.toPublicJSON(),
      accessToken,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/signin
exports.signin = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account deactivated' });
    }

    const { accessToken, refreshToken } = generateTokens(user._id);
    
    // Limit stored refresh tokens to 5 devices
    const tokens = user.refreshTokens || [];
    if (tokens.length >= 5) tokens.shift();
    tokens.push({ token: refreshToken, deviceInfo: req.headers['user-agent'] || 'unknown' });
    await User.findByIdAndUpdate(user._id, { refreshTokens: tokens });

    setCookies(res, accessToken, refreshToken);

    res.json({
      success: true,
      message: 'Signed in successfully',
      user: user.toPublicJSON(),
      accessToken,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/refresh
exports.refresh = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!token) return res.status(401).json({ success: false, message: 'No refresh token' });

    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ success: false, message: 'User not found' });

    const tokenExists = user.refreshTokens.some(rt => rt.token === token);
    if (!tokenExists) return res.status(401).json({ success: false, message: 'Invalid refresh token' });

    // Rotate token
    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user._id);
    const updatedTokens = user.refreshTokens
      .filter(rt => rt.token !== token)
      .concat([{ token: newRefreshToken, deviceInfo: req.headers['user-agent'] || 'unknown' }]);
    
    await User.findByIdAndUpdate(user._id, { refreshTokens: updatedTokens });
    setCookies(res, accessToken, newRefreshToken);

    res.json({ success: true, accessToken });
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
    }
    next(error);
  }
};

// POST /api/auth/signout
exports.signout = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (token && req.user) {
      await User.findByIdAndUpdate(req.user._id, {
        $pull: { refreshTokens: { token } },
      });
    }
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken', { path: '/api/auth/refresh' });
    res.json({ success: true, message: 'Signed out successfully' });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/signout-all — logout from all devices
exports.signoutAll = async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { refreshTokens: [] });
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken', { path: '/api/auth/refresh' });
    res.json({ success: true, message: 'Signed out from all devices' });
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/me
exports.getMe = async (req, res) => {
  res.json({ success: true, user: req.user });
};

// PUT /api/auth/change-password
exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Both current and new password are required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    }

    const user = await User.findById(req.user._id).select('+password');
    const valid = await user.comparePassword(currentPassword);
    if (!valid) return res.status(401).json({ success: false, message: 'Current password is incorrect' });

    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) { next(error); }
};
