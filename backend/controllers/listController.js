const ContactList = require('../models/ContactList');
const DNDRule     = require('../models/DNDRule');
const User        = require('../models/User');
const Message     = require('../models/Message');
const Chat        = require('../models/Chat');
const Community   = require('../models/Community');
const bcrypt      = require('bcryptjs');

/* ── helper: is DND currently active for a rule ─────── */
function isRuleActive(rule) {
  if (!rule.isActive) return false;
  const now = new Date();
  // Manual mode
  if (rule.manualUntil) {
    return now < new Date(rule.manualUntil);
  }
  // Schedule mode
  if (rule.scheduleStart && rule.scheduleEnd) {
    const [sh, sm] = rule.scheduleStart.split(':').map(Number);
    const [eh, em] = rule.scheduleEnd.split(':').map(Number);
    const nowMins  = now.getHours() * 60 + now.getMinutes();
    const startM   = sh * 60 + sm;
    const endM     = eh * 60 + em;
    // Handles overnight (e.g. 22:00 - 08:00)
    if (startM > endM) return nowMins >= startM || nowMins < endM;
    return nowMins >= startM && nowMins < endM;
  }
  return false;
}

/* ════════════════════════════════════════════
   CONTACT LISTS
════════════════════════════════════════════ */

exports.getLists = async (req, res, next) => {
  try {
    const lists = await ContactList.find({ owner: req.user._id }).sort('order name');
    res.json({ success: true, lists });
  } catch (err) { next(err); }
};

exports.createList = async (req, res, next) => {
  try {
    const { name, emoji, color } = req.body;
    if (!name?.trim()) return res.status(400).json({ success: false, message: 'Name required' });
    const count = await ContactList.countDocuments({ owner: req.user._id });
    if (count >= 20) return res.status(400).json({ success: false, message: 'Maximum 20 lists allowed' });
    const list = await ContactList.create({
      owner: req.user._id,
      name:  name.trim(),
      emoji: emoji || '📋',
      color: color || 'var(--accent)',
      order: count,
    });
    res.status(201).json({ success: true, list });
  } catch (err) { next(err); }
};

exports.updateList = async (req, res, next) => {
  try {
    const list = await ContactList.findOne({ _id: req.params.id, owner: req.user._id });
    if (!list) return res.status(404).json({ success: false, message: 'List not found' });
    const { name, emoji, color } = req.body;
    if (name)  list.name  = name.trim();
    if (emoji) list.emoji = emoji;
    if (color) list.color = color;
    await list.save();
    res.json({ success: true, list });
  } catch (err) { next(err); }
};

exports.deleteList = async (req, res, next) => {
  try {
    const list = await ContactList.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!list) return res.status(404).json({ success: false, message: 'List not found' });
    // Also delete any DND rules targeting this list
    await DNDRule.deleteMany({ owner: req.user._id, targetType: 'list', targetId: req.params.id });
    res.json({ success: true });
  } catch (err) { next(err); }
};

exports.addMember = async (req, res, next) => {
  try {
    const { refType, refId } = req.body;
    if (!['user','community'].includes(refType)) {
      return res.status(400).json({ success: false, message: 'Invalid refType' });
    }
    const list = await ContactList.findOne({ _id: req.params.id, owner: req.user._id });
    if (!list) return res.status(404).json({ success: false, message: 'List not found' });
    const exists = list.members.some(m => m.refId.toString() === refId);
    if (!exists) { list.members.push({ refType, refId }); await list.save(); }
    res.json({ success: true, list });
  } catch (err) { next(err); }
};

exports.removeMember = async (req, res, next) => {
  try {
    const list = await ContactList.findOne({ _id: req.params.id, owner: req.user._id });
    if (!list) return res.status(404).json({ success: false, message: 'List not found' });
    list.members = list.members.filter(m => m.refId.toString() !== req.params.refId);
    await list.save();
    res.json({ success: true, list });
  } catch (err) { next(err); }
};

/* ════════════════════════════════════════════
   DND RULES
════════════════════════════════════════════ */

exports.getDNDRules = async (req, res, next) => {
  try {
    const rules = await DNDRule.find({ owner: req.user._id });
    // Annotate each with whether it's currently active
    const annotated = rules.map(r => ({ ...r.toObject(), currentlyActive: isRuleActive(r) }));
    res.json({ success: true, rules: annotated });
  } catch (err) { next(err); }
};

exports.createDNDRule = async (req, res, next) => {
  try {
    const { targetType, targetId, scheduleStart, scheduleEnd, manualUntil } = req.body;
    if (!targetType) return res.status(400).json({ success: false, message: 'targetType required' });

    // Prevent duplicates for same target
    await DNDRule.deleteMany({ owner: req.user._id, targetType, targetId: targetId || null });

    const rule = await DNDRule.create({
      owner: req.user._id,
      targetType,
      targetId:      targetId || null,
      scheduleStart: scheduleStart || null,
      scheduleEnd:   scheduleEnd   || null,
      manualUntil:   manualUntil ? new Date(manualUntil) : null,
    });
    res.status(201).json({ success: true, rule: { ...rule.toObject(), currentlyActive: isRuleActive(rule) } });
  } catch (err) { next(err); }
};

exports.deleteDNDRule = async (req, res, next) => {
  try {
    await DNDRule.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    res.json({ success: true });
  } catch (err) { next(err); }
};

/* Get IDs currently hidden by DND (used by frontend to filter chats) */
exports.getHiddenIds = async (req, res, next) => {
  try {
    const rules = await DNDRule.find({ owner: req.user._id, isActive: true });
    const activeRules = rules.filter(isRuleActive);

    if (activeRules.some(r => r.targetType === 'all')) {
      // Everything is hidden — return sentinel
      return res.json({ success: true, hideAll: true, userIds: [], communityIds: [] });
    }

    const userIds      = new Set();
    const communityIds = new Set();
    const listIds      = activeRules.filter(r => r.targetType === 'list').map(r => r.targetId);

    // Direct user/community rules
    activeRules.filter(r => r.targetType === 'user').forEach(r => userIds.add(r.targetId.toString()));
    activeRules.filter(r => r.targetType === 'community').forEach(r => communityIds.add(r.targetId.toString()));

    // Expand list rules
    if (listIds.length) {
      const lists = await ContactList.find({ _id: { $in: listIds }, owner: req.user._id });
      lists.forEach(list => {
        list.members.forEach(m => {
          if (m.refType === 'user')      userIds.add(m.refId.toString());
          if (m.refType === 'community') communityIds.add(m.refId.toString());
        });
      });
    }

    res.json({ success: true, hideAll: false, userIds: [...userIds], communityIds: [...communityIds] });
  } catch (err) { next(err); }
};

/* ════════════════════════════════════════════
   PIN
════════════════════════════════════════════ */

exports.setDNDPin = async (req, res, next) => {
  try {
    const { pin } = req.body;
    if (!pin && pin !== '') return res.status(400).json({ success: false, message: 'PIN required' });
    const update = pin === ''
      ? { dndPin: null }  // remove PIN
      : { dndPin: await bcrypt.hash(String(pin), 10) };
    await User.findByIdAndUpdate(req.user._id, update);
    res.json({ success: true, pinSet: pin !== '' });
  } catch (err) { next(err); }
};

exports.verifyDNDPin = async (req, res, next) => {
  try {
    const { pin } = req.body;
    const user = await User.findById(req.user._id).select('+dndPin');
    if (!user.dndPin) return res.json({ success: true, valid: true }); // no pin set
    const valid = await bcrypt.compare(String(pin), user.dndPin);
    res.json({ success: true, valid });
  } catch (err) { next(err); }
};

exports.hasDNDPin = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+dndPin');
    res.json({ success: true, hasPin: !!user.dndPin });
  } catch (err) { next(err); }
};

/* ════════════════════════════════════════════
   STATISTICS
════════════════════════════════════════════ */

exports.getStats = async (req, res, next) => {
  try {
    const userId = req.user._id;

    // Parallel queries
    const [
      totalSent,
      totalReceived,
      topChats,
      dailyActivity,
    ] = await Promise.all([
      Message.countDocuments({ sender: userId }),
      Message.countDocuments({ sender: { $ne: userId }, seenBy: userId }),

      // Top 5 most messaged people
      Chat.aggregate([
        { $match: { participants: userId, isActive: true } },
        { $project: {
          otherUser: { $arrayElemAt: [{ $filter: { input: '$participants', cond: { $ne: ['$$this', userId] } } }, 0] },
          count: { $add: ['$messageCountUser1', '$messageCountUser2'] },
        }},
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),

      // Messages per day last 14 days
      Message.aggregate([
        { $match: {
          sender: userId,
          createdAt: { $gte: new Date(Date.now() - 14 * 86400000) },
        }},
        { $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        }},
        { $sort: { _id: 1 } },
      ]),
    ]);

    // Populate top chat users
    const User2 = require('../models/User');
    const populated = await Promise.all(topChats.map(async tc => {
      const u = tc.otherUser ? await User2.findById(tc.otherUser).select('username profilePicture').lean() : null;
      return { user: u, messageCount: tc.count };
    }));

    // Build 14-day array filling gaps with 0
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const found = dailyActivity.find(x => x._id === key);
      days.push({ date: key, count: found?.count || 0 });
    }

    // Hour of day activity
    const hourActivity = await Message.aggregate([
      { $match: { sender: userId } },
      { $group: { _id: { $hour: '$createdAt' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    const hourMap = Array(24).fill(0);
    hourActivity.forEach(h => { hourMap[h._id] = h.count; });
    const peakHour = hourMap.indexOf(Math.max(...hourMap));

    res.json({
      success: true,
      stats: {
        totalSent,
        totalReceived,
        topChats: populated.filter(t => t.user),
        dailyActivity: days,
        peakHour,
        hourMap,
      },
    });
  } catch (err) { next(err); }
};
