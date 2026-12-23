const express = require('express');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { z, body, query, objectId, idParam, email, name } = require('../middleware/validate');
const User = require('../models/User');
const Delivery = require('../models/Delivery');
const Notification = require('../models/Notification');
const sendEmail = require('../utils/sendEmail');
const { sendVerification } = require('../utils/verifyEmail');
const { notify } = require('../utils/notify');

const router = express.Router();
router.param('id', idParam);
router.use(authenticate, authorizeRoles('admin'));

const audit = (req, message) => console.log(`audit: admin ${req.user._id} ${message}`);

router.get('/dashboard', async (req, res) => {
  const [byStatus, byRole] = await Promise.all([
    Delivery.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
  ]);
  const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.n]));
  res.json({ deliveries: toMap(byStatus), users: toMap(byRole) });
});

router.get('/users', async (req, res) => {
  res.json(await User.find().select('name email role createdAt emailVerified').sort({ createdAt: -1 }));
});

router.get('/agents', async (req, res) => {
  res.json(await User.find({ role: 'agent' }).select('name email role').sort({ name: 1 }));
});

const ACTIVE = ['assigned', 'picked_up', 'in_transit'];
const isLastAdmin = async (user) => user.role === 'admin' && (await User.countDocuments({ role: 'admin' })) <= 1;

router.patch(
  '/user/:id',
  body(z.object({ name: name.optional(), email: email.optional(), role: z.enum(['user', 'agent', 'admin']).optional() })),
  async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const { name, role } = req.body;
    const previousRole = user.role;
    const newEmail = req.body.email?.toLowerCase();

    if (role && role !== previousRole) {
      if (user._id.equals(req.user._id)) return res.status(400).json({ error: "You can't change your own role" });
      if (await isLastAdmin(user)) return res.status(400).json({ error: 'There must be at least one admin' });
      if (previousRole === 'agent' && (await Delivery.exists({ assignedAgent: user._id, status: { $in: ACTIVE } }))) {
        return res.status(409).json({ error: 'This agent still has parcels in progress' });
      }
      if (role !== 'user' && user.emailVerified === false) {
        return res.status(409).json({ error: "This person hasn't confirmed their email yet" });
      }
      user.role = role;
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
    if (name) user.name = name;
    if (newEmail && newEmail !== user.email.toLowerCase()) {
      if (await User.findByEmail(newEmail)) return res.status(409).json({ error: 'That email is already in use' });
      user.email = newEmail;
      user.emailVerified = false;
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
    const emailChanged = user.isModified('email');
    await user.save();
    if (emailChanged) sendVerification(user).catch((err) => console.error('Verification failed:', err.message));

    if (user.role !== previousRole) {
      audit(req, `changed role of ${user._id} from ${previousRole} to ${user.role}`);
      const message = `Your role changed from ${previousRole} to ${user.role}. Log in again to continue.`;
      await notify(user._id, message, { type: 'system', priority: 'high' });
      sendEmail(user.email, 'Your Parcel Swift role changed', message);
    }
    res.json({ message: 'User updated', user });
  }
);

router.delete('/user/:id', async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user._id.equals(req.user._id)) return res.status(400).json({ error: "You can't delete your own account here" });
  if (await isLastAdmin(user)) return res.status(400).json({ error: 'There must be at least one admin' });
  const busy = await Delivery.exists({
    $or: [
      { assignedAgent: user._id, status: { $in: ACTIVE } },
      { userId: user._id, status: { $nin: ['delivered', 'cancelled'] } },
    ],
  });
  if (busy) return res.status(409).json({ error: 'This person still has parcels in progress' });
  await User.deleteOne({ _id: user._id });
  await Notification.deleteMany({ userId: user._id });
  audit(req, `deleted user ${user._id}`);
  res.json({ message: 'User deleted' });
});

router.get('/agent-tasks', query(z.object({ agentId: objectId.optional() })), async (req, res) => {
  const { agentId } = req.validQuery;
  const deliveries = await Delivery.find({ assignedAgent: agentId || { $ne: null } })
    .populate('assignedAgent', 'name email')
    .populate('userId', 'name email')
    .sort({ assignedAt: -1 })
    .limit(1000)
    .lean();
  res.json(
    deliveries.map((d) => ({
      deliveryId: d._id,
      trackingId: d.trackingId,
      agent: d.assignedAgent,
      user: d.userId,
      pickupAddress: d.pickupAddress,
      deliveryAddress: d.deliveryAddress,
      status: d.status,
      assignedAt: d.assignedAt,
      createdAt: d.createdAt,
      lastUpdated: d.updatedAt,
    }))
  );
});

const when = z.iso.datetime({ offset: true }).optional();

router.get('/agent-earnings', query(z.object({ from: when, to: when })), async (req, res) => {
  const { from, to } = req.validQuery;
  const delivered = { status: 'delivered' };
  if (from || to) {
    delivered.timestamp = { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) };
  }
  res.json(
    await Delivery.aggregate([
      { $match: { assignedAgent: { $type: 'objectId' }, status: 'delivered', statusUpdates: { $elemMatch: delivered } } },
      {
        $group: {
          _id: '$assignedAgent',
          totalEarnings: { $sum: { $ifNull: ['$estimatedPrice', { $ifNull: ['$price', 0] }] } },
          deliveriesCount: { $sum: 1 },
        },
      },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'agent' } },
      {
        $project: {
          _id: 0,
          agentId: '$_id',
          agentName: { $ifNull: [{ $first: '$agent.name' }, 'Deleted agent'] },
          totalEarnings: 1,
          deliveriesCount: 1,
        },
      },
      { $sort: { totalEarnings: -1 } },
    ])
  );
});

router.post(
  '/broadcast',
  body(z.object({ message: z.string().trim().min(1, 'Enter a message').max(500), userType: z.enum(['users', 'agents', 'all']) })),
  async (req, res) => {
    const role = { users: 'user', agents: 'agent', all: { $ne: 'admin' } }[req.body.userType];
    const users = await User.find({ role }).select('_id').lean();
    await Notification.insertMany(
      users.map((u) => ({ userId: u._id, message: `Announcement: ${req.body.message}`, type: 'system' }))
    );
    audit(req, `sent a broadcast to ${users.length} people`);
    res.json({ message: `Sent to ${users.length} people`, count: users.length });
  }
);

module.exports = router;
