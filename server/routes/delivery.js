const express = require('express');
const Delivery = require('../models/Delivery');
const User = require('../models/User');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { z, body, objectId, idParam } = require('../middleware/validate');
const limits = require('../middleware/limits');
const { priceFor, publicRates } = require('../utils/pricing');
const { drivingKm } = require('../utils/distance');
const { generateTrackingId, publicArea } = require('../utils/tracking');
const { notify, announceNewDelivery } = require('../utils/notify');
const { STATUSES, OPEN, assign, changeStatus, cancel } = require('../utils/deliveryActions');
const { startOfToday, startOfTomorrow } = require('../utils/dates');

const router = express.Router();
for (const p of ['id', 'deliveryId', 'userId', 'agentId']) router.param(p, idParam);

// ---------- Public ----------

// Anyone holding a tracking ID can see progress, but no names, phones, emails or street addresses.
router.get('/track/:trackingId', limits.trackLimiter, async (req, res) => {
  const d = await Delivery.findOne({ trackingId: req.params.trackingId.trim().toUpperCase().slice(0, 40) }).lean();
  if (!d) return res.status(404).json({ error: 'No parcel has this tracking ID. Check it and try again.' });
  res.json({
    trackingId: d.trackingId,
    status: d.status,
    urgency: d.urgency,
    deliveryDate: d.deliveryDate,
    from: publicArea(d.pickupAddress),
    to: publicArea(d.deliveryAddress),
    statusUpdates: d.statusUpdates.map(({ status, timestamp }) => ({ status, timestamp })),
  });
});

router.get('/rates', (req, res) => res.json(publicRates()));

const rough = z.object({ km: z.number().min(1).max(100), packageWeight: z.enum(['0-1', '1-3', '3-5', '5-10', '10+']), express: z.boolean() });
router.post('/estimate', body(rough), (req, res) => {
  const { km, packageWeight, express } = req.body;
  res.json({ total: priceFor({ packageWeight, urgency: express ? 'express' : 'standard' }, km).total });
});

// ---------- Signed in ----------

router.use(authenticate);

const text = (max) => z.string().trim().max(max);
const required = (label, max, min = 1) => z.string(`Enter ${label}`).trim().min(min, `Enter ${label}`).max(max);
const phone = (label) => z.string(`Enter ${label}`).trim().regex(/^\+?[\d\s()-]{10,15}$/, `Enter ${label}`);
const flag = z.boolean().default(false);

const priced = z.object({
  pickupAddress: required('a full pickup address', 300, 10),
  deliveryAddress: required('a full delivery address', 300, 10),
  packageWeight: z.enum(['0-1', '1-3', '3-5', '5-10', '10+']).default('0-1'),
  urgency: z.enum(['standard', 'express']).default('standard'),
  fragile: flag,
  requiresSignature: flag,
  requiresPackaging: flag,
  packagingType: z.enum(['small', 'medium', 'large', 'extra-large']).default('small'),
  sameBuildingDelivery: flag,
});

// The same-building discount only applies when it really is one building
const sameBuilding = [
  (o) => !o.sameBuildingDelivery || o.pickupAddress === o.deliveryAddress,
  { path: ['sameBuildingDelivery'], message: 'Same-building delivery needs one address for both ends' },
];

const orderSchema = priced
  .extend({
    description: required('what you are sending', 200),
    contactNumber: phone('a valid phone number'),
    senderName: required("the sender's name", 80),
    recipientName: required("the recipient's name", 80),
    recipientContact: phone('a valid phone number for the recipient'),
    deliveryDate: z.iso
      .date('Choose a delivery date')
      .refine((d) => new Date(d) > new Date(Date.now() - 36 * 3600 * 1000), 'Choose today or a later date'),
    deliveryTime: z.enum(['anytime', 'morning', 'afternoon', 'evening']).default('anytime'),
    packageType: z.enum(['document', 'electronics', 'clothing', 'food', 'gifts', 'other']).default('other'),
    specialInstructions: text(500).default(''),
    additionalInfoPickup: text(200).default(''),
    additionalInfoDelivery: text(200).default(''),
    pickupUnit: text(40).default(''),
    deliveryUnit: text(40).default(''),
    expectedTotal: z.number(),
    requestId: z.uuid(),
  })
  .refine(...sameBuilding)
  .refine((o) => !o.sameBuildingDelivery || (o.pickupUnit && o.deliveryUnit && o.pickupUnit !== o.deliveryUnit), {
    path: ['deliveryUnit'],
    message: 'Enter two different unit numbers',
  });

async function quote(order) {
  const km = order.sameBuildingDelivery ? 0.1 : await drivingKm(order.pickupAddress, order.deliveryAddress);
  return { distanceKm: Math.round(km * 100) / 100, breakdown: priceFor(order, km) };
}

const mayBook = authorizeRoles('user', 'admin');

router.post('/quote', mayBook, limits.quoteLimiter, body(priced.refine(...sameBuilding)), async (req, res) => {
  res.json(await quote(req.body));
});

const confirmedEmail = (req, res, next) =>
  req.user.emailVerified === false
    ? res.status(403).json({ error: 'Confirm your email before booking. The link is in your inbox.' })
    : next();

router.post('/create', mayBook, confirmedEmail, limits.createLimiter, body(orderSchema), async (req, res) => {
  const { expectedTotal, requestId, ...order } = req.body;
  const reply = (d, status) => res.status(status).json({ trackingId: d.trackingId, deliveryId: d._id, price: d.estimatedPrice });

  const existing = await Delivery.findOne({ userId: req.user._id, requestId });
  if (existing) return reply(existing, 200);

  // The price is worked out here. A total sent by the browser is only compared, never used.
  const { distanceKm, breakdown } = await quote(order);
  if (breakdown.total !== expectedTotal) {
    return res.status(409).json({ error: 'The price has changed. Check the new total and confirm again.', distanceKm, breakdown });
  }

  let delivery;
  try {
    delivery = await Delivery.create({
      ...order,
      requestId,
      userId: req.user._id,
      trackingId: generateTrackingId(),
      estimatedDistance: distanceKm,
      price: breakdown.total,
      estimatedPrice: breakdown.total,
      pricingBreakdown: breakdown,
      status: 'pending',
      statusUpdates: [{ status: 'pending', timestamp: new Date(), updatedBy: req.user._id }],
    });
  } catch (err) {
    if (err.code !== 11000) throw err;
    return reply(await Delivery.findOne({ userId: req.user._id, requestId }), 200);
  }

  await notify(req.user._id, `Your delivery is booked. Tracking ID: ${delivery.trackingId}`, {
    type: 'order_confirmation',
    deliveryId: delivery._id,
  });
  reply(delivery, 201);
  announceNewDelivery(delivery);
});

router.get('/all', authorizeRoles('admin'), async (req, res) => {
  res.json(
    await Delivery.find()
      .populate('userId', 'name email')
      .populate('assignedAgent', 'name email')
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean()
  );
});

// Express jobs come first, then the longest wait.
// Agents see enough to decide on a job. Names and phone numbers appear once they claim it.
const JOB_FIELDS =
  'trackingId pickupAddress deliveryAddress description packageType packageWeight urgency fragile ' +
  'requiresSignature estimatedDistance estimatedPrice price deliveryDate deliveryTime status createdAt';

router.get('/unassigned', authorizeRoles('admin', 'agent'), async (req, res) => {
  const find = Delivery.find({ assignedAgent: null, status: { $in: OPEN } }).sort({ urgency: 1, createdAt: 1 }).limit(500);
  if (req.user.role === 'admin') find.populate('userId', 'name email');
  else find.select(JOB_FIELDS);
  res.json(await find.lean());
});

const selfOrAdmin = (param) => (req, res, next) =>
  req.user.role === 'admin' || req.user._id.equals(req.params[param])
    ? next()
    : res.status(403).json({ error: "You don't have access to this" });

router.get('/user/:userId', selfOrAdmin('userId'), async (req, res) => {
  res.json(
    await Delivery.find({ userId: req.params.userId })
      .select('-requestId -statusUpdates.updatedBy -__v').populate('assignedAgent', 'name').sort({ createdAt: -1 }).lean()
  );
});

router.get('/assigned/:agentId', authorizeRoles('admin', 'agent'), selfOrAdmin('agentId'), async (req, res) => {
  res.json(
    await Delivery.find({ assignedAgent: req.params.agentId })
      .select('-requestId -pricingBreakdown -statusUpdates.updatedBy -__v')
      .populate('userId', 'name')
      .sort({ createdAt: -1 })
      .lean()
  );
});

router.get('/agent/stats/:agentId', authorizeRoles('agent', 'admin'), selfOrAdmin('agentId'), async (req, res) => {
  const assignedAgent = req.params.agentId;
  const [totalAvailable, totalAssigned, deliveredToday] = await Promise.all([
    Delivery.countDocuments({ assignedAgent: null, status: { $in: OPEN } }),
    Delivery.countDocuments({ assignedAgent, status: { $in: ['assigned', 'picked_up', 'in_transit'] } }),
    Delivery.find({
      assignedAgent,
      status: 'delivered',
      statusUpdates: { $elemMatch: { status: 'delivered', timestamp: { $gte: startOfToday(), $lt: startOfTomorrow() } } },
    })
      .select('estimatedPrice price')
      .lean(),
  ]);
  res.json({
    totalAvailable,
    totalAssigned,
    completedToday: deliveredToday.length,
    earnings: deliveredToday.reduce((sum, d) => sum + (d.estimatedPrice ?? d.price ?? 0), 0),
  });
});

router.post('/assign/:id', authorizeRoles('admin'), body(z.object({ agentId: objectId })), async (req, res) => {
  const agent = await User.findOne({ _id: req.body.agentId, role: 'agent' });
  if (!agent) return res.status(404).json({ error: 'Agent not found' });
  await assign(req.params.id, agent, req.user);
  res.json({ message: `Assigned to ${agent.name}` });
});

router.patch('/claim/:id', authorizeRoles('agent'), async (req, res) => {
  const d = await assign(req.params.id, req.user, req.user);
  res.json({ message: 'Delivery claimed', trackingId: d.trackingId });
});

router.patch(
  '/update-status/:deliveryId',
  authorizeRoles('admin', 'agent'),
  body(z.object({ newStatus: z.enum(STATUSES), notes: text(300).optional() })),
  async (req, res) => {
    const d = await changeStatus(req.params.deliveryId, req.body.newStatus, req.user, req.body.notes);
    res.json({ message: 'Status updated', status: d.status });
  }
);

router.patch(
  '/cancel/:id',
  authorizeRoles('user', 'admin'),
  body(z.object({ reason: text(300).optional() })),
  async (req, res) => {
    await cancel(req.params.id, req.user, req.body.reason);
    res.json({ message: 'Delivery cancelled' });
  }
);

router.delete('/admin-delete/:id', authorizeRoles('admin'), async (req, res) => {
  const d = await Delivery.findByIdAndDelete(req.params.id);
  if (!d) return res.status(404).json({ error: 'Delivery not found' });
  console.log(`audit: admin ${req.user._id} deleted delivery ${d.trackingId}`);
  await notify(d.userId, `Your delivery ${d.trackingId} was removed by our team`, { type: 'cancellation', priority: 'high' });
  await notify(d.assignedAgent, `Delivery ${d.trackingId} was removed`, { type: 'cancellation', priority: 'high' });
  res.json({ message: 'Delivery deleted' });
});

module.exports = router;
