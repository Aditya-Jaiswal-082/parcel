// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const express = require('express');
const mongoose = require('mongoose');
const Delivery = require('../models/Delivery');
const User = require('../models/User');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { z, body, objectId, idParam, pincode } = require('../middleware/validate');
const limits = require('../middleware/limits');
const crypto = require('crypto');
const config = require('../config');
const sendEmail = require('../utils/sendEmail');
const audit = require('../utils/audit');
const { priceFor, publicRates } = require('../utils/pricing');
const { drivingKm, byPincode } = require('../utils/distance');
const { requireLive, compose } = require('../utils/areas');
const { getSettings } = require('../utils/settings');
const { isConfirmed } = require('./auth');
const { generateTrackingId, publicArea } = require('../utils/tracking');
const { notify, notifyRole } = require('../utils/notify');
const { STATUSES, OPEN, ACTIVE, PROBLEMS, FAILED, failDrop, assign, release, reportProblem, changeStatus, cancel, fail } = require('../utils/deliveryActions');
const { newNote, prepaidProblem, takeDrop, returnDrop, Payment } = require('../utils/money');
const { settleRoute } = require('../utils/routes');
const { checkItems } = require('../utils/items');
const Earning = require('../models/Earning');
const CustomerReview = require('../models/CustomerReview');
const AgentReview = require('../models/AgentReview');
const Photo = require('../models/Photo');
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
    statusUpdates: (d.statusUpdates || []).map(({ status, timestamp }) => ({ status, timestamp })),
  });
});

// The price list, with a few real trips worked out so people can see what to expect
const TRIPS = [['390007', '390020'], ['390007', '390018'], ['390002', '390011'], ['390001', '390010'], ['390007', '390019']];
router.get('/rates', async (req, res) => {
  const { rates } = await getSettings();
  const examples = await Promise.all(TRIPS.map(async ([from, to]) => {
    // A trip is left out if the admin has closed either area
    const ends = await Promise.all([requireLive(from, 'from'), requireLive(to, 'to')]).catch(() => null);
    if (!ends) return null;
    const km = byPincode(...ends);
    const [a, b] = ends.map((area) => area.name.split(',')[0]);
    return { from: a, to: b, km, total: priceFor({ packageWeight: '0-1' }, km, rates).total };
  }));
  res.json({ ...publicRates(rates), examples: examples.filter(Boolean).sort((a, b) => a.km - b.km) });
});

// A guide price for the home page. Both ends must be places we serve.
const rough = z.object({ from: pincode, to: pincode, packageWeight: z.enum(['0-1', '1-3', '3-5', '5-10', '10+']), express: z.boolean() });
router.post('/estimate', body(rough), async (req, res) => {
  const { from, to, packageWeight, express } = req.body;
  const [a, b] = [await requireLive(from, 'from'), await requireLive(to, 'to')];
  const { rates } = await getSettings();
  const km = byPincode(a, b);
  res.json({ km, total: priceFor({ packageWeight, urgency: express ? 'express' : 'standard' }, km, rates).total });
});

// ---------- Signed in ----------

router.use(authenticate);

const text = (max) => z.string().trim().max(max);
const required = (label, max, min = 1) => z.string(`Enter ${label}`).trim().min(min, `Enter ${label}`).max(max);
const phone = (label) => z.string(`Enter ${label}`).trim().regex(/^\+?[\d\s()-]{10,15}$/, `Enter ${label}`);
const flag = z.boolean().default(false);

const priced = z.object({
  pickupLine: required('the house and street', 200, 5),
  pickupPincode: pincode,
  deliveryLine: required('the house and street', 200, 5),
  deliveryPincode: pincode,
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
  (o) => !o.sameBuildingDelivery || (o.pickupLine === o.deliveryLine && o.pickupPincode === o.deliveryPincode),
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
    packageType: z.enum(['document', 'electronics', 'clothing', 'food', 'gifts', 'medicine', 'other']).default('other'),
    specialInstructions: text(500).default(''),
    additionalInfoPickup: text(200).default(''),
    additionalInfoDelivery: text(200).default(''),
    pickupUnit: text(40).default(''),
    deliveryUnit: text(40).default(''),
    medicine: z.enum(['none', 'otc', 'rx']).default('none'),
    declaredValue: z.number('Enter the value').int('Enter whole rupees').min(0).max(500000).default(0),
    paymentMethod: z.enum(['cash', 'upi', 'prepaid']).default('cash'),
    expectedTotal: z.number(),
    requestId: z.uuid(),
  })
  .refine(...sameBuilding)
  .refine((o) => !o.sameBuildingDelivery || (o.pickupUnit && o.deliveryUnit && o.pickupUnit !== o.deliveryUnit), {
    path: ['deliveryUnit'],
    message: 'Enter two different unit numbers',
  });

// Every price and booking passes through here, so the limits can't be skipped.
async function quote(order) {
  const settings = await getSettings();
  if (!settings.bookingsOpen) throw fail(503, settings.closedMessage);
  const pickup = await requireLive(order.pickupPincode, 'pickupPincode');
  const drop = await requireLive(order.deliveryPincode, 'deliveryPincode');
  const pickupAddress = compose(order.pickupLine, pickup);
  const deliveryAddress = compose(order.deliveryLine, drop);
  const km = order.sameBuildingDelivery
    ? 0.1
    : await drivingKm({ address: pickupAddress, area: pickup }, { address: deliveryAddress, area: drop });
  if (km > settings.maxDistanceKm) {
    throw fail(422, `That's ${Math.round(km)} km. The longest trip we make is ${settings.maxDistanceKm} km.`);
  }
  return { distanceKm: km, breakdown: priceFor(order, km, settings.rates), pickupAddress, deliveryAddress, settings };
}

const mayBook = authorizeRoles('user', 'admin');

router.post('/quote', mayBook, limits.quoteLimiter, body(priced.refine(...sameBuilding)), async (req, res) => {
  const { distanceKm, breakdown, settings } = await quote(req.body);
  const balance = req.user.drops || 0;
  res.json({
    distanceKm,
    breakdown,
    pay: { cash: settings.payments.cash, upi: !!settings.payments.upiId, balance, prepaid: prepaidProblem(req.body, distanceKm, settings, balance) },
  });
});

const confirmedEmail = (req, res, next) =>
  !isConfirmed(req.user)
    ? res.status(403).json({ error: 'Confirm your email before booking. The link is in your inbox.' })
    : next();

router.post('/create', mayBook, confirmedEmail, limits.createLimiter, body(orderSchema), async (req, res) => {
  const { expectedTotal, requestId, ...order } = req.body;
  const reply = (d, status) => res.status(status).json({ trackingId: d.trackingId, deliveryId: d._id, price: d.estimatedPrice, paymentMethod: d.paymentMethod, needsPrescription: d.prescription === 'check' });

  const existing = await Delivery.findOne({ userId: req.user._id, requestId });
  if (existing) return reply(existing, 200);

  checkItems(order);
  if (order.packageType !== 'medicine') order.medicine = 'none';

  // The price is worked out here. A total sent by the browser is only compared, never used.
  const { distanceKm, breakdown, pickupAddress, deliveryAddress, settings } = await quote(order);
  if (new Date(order.deliveryDate) > new Date(Date.now() + settings.bookingDaysAhead * 864e5)) {
    const message = `Choose a date in the next ${settings.bookingDaysAhead} days`;
    return res.status(422).json({ error: message, fields: { deliveryDate: message } });
  }
  if (req.user.role === 'user') {
    const active = await Delivery.countDocuments({ userId: req.user._id, status: { $in: [...OPEN, ...ACTIVE] } });
    if (active >= settings.maxActivePerCustomer) {
      return res.status(409).json({ error: `You have ${active} active parcels, which is the most we allow at once. Contact support to send more.` });
    }
  }
  if (breakdown.total !== expectedTotal) {
    return res.status(409).json({ error: 'The price has changed. Check the new total and confirm again.', distanceKm, breakdown });
  }

  const { paymentMethod } = order;
  if (paymentMethod === 'cash' && !settings.payments.cash) throw fail(409, "We don't take cash right now. Choose another way to pay.");
  if (paymentMethod === 'upi' && !settings.payments.upiId) throw fail(409, "UPI isn't available right now. Choose another way to pay.");
  if (paymentMethod === 'prepaid') {
    const problem = prepaidProblem(order, distanceKm, settings, req.user.drops || 0);
    if (problem) throw fail(409, problem);
    await takeDrop(req.user._id);
  }

  let delivery;
  try {
    delivery = await Delivery.create({
      ...order,
      requestId,
      pickupAddress,
      deliveryAddress,
      handoverCode: String(crypto.randomInt(1000, 10000)),
      cover: Math.min(order.declaredValue, settings.coverMax),
      ...(order.medicine === 'rx' && { prescription: 'check' }),
      ...(paymentMethod === 'prepaid' && { paidAt: new Date() }),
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
    if (paymentMethod === 'prepaid') await returnDrop(req.user._id);
    if (err.code !== 11000) throw err;
    return reply(await Delivery.findOne({ userId: req.user._id, requestId }), 200);
  }
  if (paymentMethod === 'upi') {
    await Payment.create({ userId: req.user._id, kind: 'delivery', deliveryId: delivery._id, amount: breakdown.total, note: newNote() });
  }

  // Remembered for next time, unless they already have one saved
  if (!req.user.phone) await User.updateOne({ _id: req.user._id }, { $set: { phone: order.contactNumber } });
  await notify(req.user._id, `Your delivery is booked. Tracking ID: ${delivery.trackingId}`, {
    type: 'order_confirmation',
    deliveryId: delivery._id,
    mail: false,
  });
  reply(delivery, 201);
  notifyRole(settings.agentsClaim && !delivery.prescription ? ['admin', 'agent'] : ['admin'], `New delivery ${delivery.trackingId}: ${delivery.pickupPincode} to ${delivery.deliveryPincode}`, {
    type: 'delivery',
    deliveryId: delivery._id,
    booking: true,
  });
  sendEmail(
    req.user.email,
    `Booked: ${delivery.trackingId}`,
    `Hello ${req.user.name},\n\nYour parcel is booked.\n\nFrom: ${pickupAddress}\nTo: ${deliveryAddress}\nPrice: ₹${breakdown.total}, ${{ cash: 'in cash at pickup', upi: 'by UPI before pickup', prepaid: 'paid with a prepaid drop' }[paymentMethod]}\nTracking ID: ${delivery.trackingId}\n\n` +
      `The handover code is in My deliveries. Share it with the recipient only: the agent asks for it at the door.\n\nTrack it: ${config.frontendUrl}/track/${delivery.trackingId}`
  );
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
  'trackingId pickupPincode deliveryPincode pickupAddress deliveryAddress description packageType packageWeight urgency fragile ' +
  'requiresSignature paymentMethod medicine estimatedDistance estimatedPrice price deliveryDate deliveryTime status createdAt';

router.get('/unassigned', authorizeRoles('admin', 'agent'), async (req, res) => {
  if (req.user.role === 'agent' && !(await getSettings()).agentsClaim) return res.json([]);
  const find = Delivery.find({ assignedAgent: null, status: { $in: OPEN }, prescription: { $ne: 'check' } }).sort({ urgency: 1, createdAt: 1 }).limit(500);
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
      .select('-requestId -__v').populate('assignedAgent', 'name').sort({ createdAt: -1 }).lean()
  );
});

// The handover code is never part of a list. The person who booked asks for it one at a time.
router.post('/code/:id', limits.revealLimiter, async (req, res) => {
  const d = await Delivery.findOne({ _id: req.params.id, userId: req.user._id, status: { $in: [...OPEN, ...ACTIVE] } }).select('+handoverCode');
  if (!d?.handoverCode) return res.status(404).json({ error: 'There is no code for this delivery' });
  res.json({ code: d.handoverCode });
});

router.get('/assigned/:agentId', authorizeRoles('admin', 'agent'), selfOrAdmin('agentId'), async (req, res) => {
  const list = await Delivery.find({ assignedAgent: req.params.agentId })
      .select('-requestId -pricingBreakdown -statusUpdates.updatedBy -declaredValue -cover -customerRated -rating -__v')
      .populate('userId', 'name')
      .sort({ createdAt: -1 })
      .limit(300)
      .lean();
  // Phone numbers go away once the job is over
  for (const d of list) if (!ACTIVE.includes(d.status) && req.user.role === 'agent') { delete d.contactNumber; delete d.recipientContact; }
  res.json(list);
});

router.get('/agent/stats/:agentId', authorizeRoles('agent', 'admin'), selfOrAdmin('agentId'), async (req, res) => {
  const assignedAgent = req.params.agentId;
  const [totalAvailable, totalAssigned, deliveredToday, pay] = await Promise.all([
    Delivery.countDocuments({ assignedAgent: null, status: { $in: OPEN } }),
    Delivery.countDocuments({ assignedAgent, status: { $in: ACTIVE } }),
    Delivery.find({
      assignedAgent,
      status: 'delivered',
      statusUpdates: { $elemMatch: { status: 'delivered', timestamp: { $gte: startOfToday(), $lt: startOfTomorrow() } } },
    })
      .select('_id')
      .lean(),
    Earning.aggregate([{ $match: { agentId: new mongoose.Types.ObjectId(assignedAgent), at: { $gte: startOfToday() } } }, { $group: { _id: null, n: { $sum: '$amount' } } }]),
  ]);
  res.json({
    totalAvailable,
    totalAssigned,
    completedToday: deliveredToday.length,
    earnings: pay[0]?.n || 0,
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
  body(
    z.object({
      newStatus: z.enum(STATUSES),
      notes: text(300).optional(),
      cashCollected: z.boolean().optional(),
      code: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit code').optional(),
    })
  ),
  async (req, res) => {
    const d = await changeStatus(req.params.deliveryId, req.body.newStatus, req.user, req.body);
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

const reason = z.string('Say why').trim().min(3, 'Say why').max(200);

router.patch('/release/:id', authorizeRoles('agent'), body(z.object({ reason })), async (req, res) => {
  await release(req.params.id, req.user, req.body.reason);
  res.json({ message: 'Job released' });
});

router.post(
  '/problem/:id',
  authorizeRoles('agent'),
  body(z.object({ reason: z.enum(Object.keys(PROBLEMS)), note: text(300).default('') })),
  async (req, res) => {
    await reportProblem(req.params.id, req.user, req.body.reason, req.body.note);
    res.json({ message: 'Reported. The office and the customer have been told.' });
  }
);

router.post(
  '/failed/:id',
  authorizeRoles('agent'),
  body(z.object({ reason: z.enum(Object.keys(FAILED)), note: text(300).default('') })),
  async (req, res) => {
    const d = await failDrop(req.params.id, req.user, req.body.reason, req.body.note);
    res.json({ status: d.status, message: d.status === 'retry' ? 'Noted. It goes out again on the next route.' : 'Noted. Take it back to the sender.' });
  }
);

const review = z.object({ stars: z.number().int().min(1).max(5), comment: text(500).default('') });

// Agents rate customers. Kept apart from customers' ratings, and shown to admins only.
router.post('/rate-customer/:id', authorizeRoles('agent'), body(review), async (req, res) => {
  const d = await Delivery.findOneAndUpdate(
    { _id: req.params.id, assignedAgent: req.user._id, status: { $in: ['delivered', 'returned'] }, agentRated: { $ne: true } },
    { $set: { agentRated: true } }
  );
  if (!d) return res.status(409).json({ error: 'You already rated this customer, or the job is not finished' });
  await AgentReview.create({ deliveryId: d._id, agentId: req.user._id, customerId: d.userId, ...req.body });
  res.json({ message: 'Thanks. Only the office can see this.' });
});

router.post(
  '/rate/:id',
  authorizeRoles('user', 'admin'),
  body(review),
  async (req, res) => {
    const d = await Delivery.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, status: 'delivered', customerRated: { $ne: true } },
      { $set: { customerRated: true } }
    );
    if (d) await CustomerReview.create({ deliveryId: d._id, customerId: req.user._id, agentId: d.assignedAgent, ...req.body });
    if (!d) return res.status(409).json({ error: 'This delivery is already rated, or not delivered yet' });
    if (req.body.stars <= 2) {
      await notifyRole(['admin'], `${d.trackingId} was rated ${req.body.stars} out of 5`, { type: 'delivery', deliveryId: d._id, priority: 'high' });
    }
    res.json({ message: 'Thanks for telling us' });
  }
);

router.delete('/admin-delete/:id', authorizeRoles('admin'), async (req, res) => {
  const d = await Delivery.findByIdAndDelete(req.params.id);
  if (!d) return res.status(404).json({ error: 'Delivery not found' });
  await Photo.deleteMany({ deliveryId: d._id });
  await Payment.updateMany({ deliveryId: d._id, status: 'waiting' }, { $set: { status: 'void' } });
  await settleRoute(d.routeId);
  await audit(req, `Deleted delivery ${d.trackingId}`);
  await notify(d.userId, `Your delivery ${d.trackingId} was removed by our team`, { type: 'cancellation', priority: 'high' });
  await notify(d.assignedAgent, `Delivery ${d.trackingId} was removed`, { type: 'cancellation', priority: 'high' });
  res.json({ message: 'Delivery deleted' });
});

module.exports = router;
