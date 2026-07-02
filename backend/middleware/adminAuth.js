const adminOnly = (req, res, next) => {
  if (!req.user?.isGlobalAdmin) {
    return res.status(403).json({ success: false, message: 'Platform admin access required' });
  }
  next();
};

module.exports = { adminOnly };
