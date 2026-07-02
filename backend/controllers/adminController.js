const Report   = require('../models/Report');
const User     = require('../models/User');
const Chat     = require('../models/Chat');
const Community = require('../models/Community');

/* ── GET /api/admin/reports ─────────────────────────────── */
exports.getReports = async (req, res, next) => {
  try {
    const { status = 'pending', page = 1 } = req.query;
    const limit = 20;
    const skip  = (parseInt(page) - 1) * limit;

    const [reports, total] = await Promise.all([
      Report.find({ status })
        .populate('reporter', 'username email profilePicture')
        .populate('reported', 'username email profilePicture isActive')
        .sort('-createdAt')
        .skip(skip)
        .limit(limit)
        .lean(),
      Report.countDocuments({ status }),
    ]);

    res.json({ success: true, reports, total, page: parseInt(page) });
  } catch (err) { next(err); }
};

/* ── PATCH /api/admin/reports/:id ───────────────────────── */
exports.reviewReport = async (req, res, next) => {
  try {
    const { action, newStatus } = req.body;
    // action: 'dismiss' | 'warn' | 'deactivate'
    // newStatus: 'reviewed' | 'dismissed'

    const report = await Report.findById(req.params.id)
      .populate('reported', 'username isActive');
    if (!report) return res.status(404).json({ success: false, message: 'Report not found' });

    report.status = newStatus || 'reviewed';
    await report.save();

    if (action === 'deactivate') {
      await User.findByIdAndUpdate(report.reported._id, { isActive: false });
    }

    res.json({ success: true, report });
  } catch (err) { next(err); }
};

/* ── GET /api/admin/stats ───────────────────────────────── */
exports.getStats = async (req, res, next) => {
  try {
    const [users, communities, pendingReports, activeUsers] = await Promise.all([
      User.countDocuments({ isActive: true }),
      Community.countDocuments({ isActive: true }),
      Report.countDocuments({ status: 'pending' }),
      User.countDocuments({ isOnline: true }),
    ]);

    res.json({
      success: true,
      stats: { totalUsers: users, totalCommunities: communities, pendingReports, activeUsers },
    });
  } catch (err) { next(err); }
};

/* ── GET /api/admin/users ───────────────────────────────── */
exports.getUsers = async (req, res, next) => {
  try {
    const { q, page = 1 } = req.query;
    const limit = 20;
    const filter = { isGlobalAdmin: { $ne: true } };
    if (q) filter.username = { $regex: q, $options: 'i' };

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('username email profilePicture isActive isOnline createdAt')
        .sort('-createdAt')
        .skip((parseInt(page) - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    res.json({ success: true, users, total });
  } catch (err) { next(err); }
};

/* ── PATCH /api/admin/users/:id ─────────────────────────── */
exports.updateUser = async (req, res, next) => {
  try {
    const { isActive } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id, { isActive }, { new: true }
    ).select('username isActive');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, user });
  } catch (err) { next(err); }
};
