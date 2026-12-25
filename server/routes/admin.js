// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('../config');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { z, body, query, objectId, idParam, email, name, pincode, upiId } = require('../middleware/validate');
const User = require('../models/User');
const Delivery = require('../models/Delivery');
const Notification = require('../models/Notification');
const ServiceArea = require('../models/ServiceArea');
const Waitlist = require('../models/Waitlist');
const Ticket = require('../models/Ticket');
const AuditLog = require('../models/AuditLog');
const sendEmail = require('../utils/sendEmail');
const audit = require('../utils/audit');
const { sendVerification, sha256 } = require('../utils/verifyEmail');
const { notify } = require('../utils/notify');
const { getSettings, saveSettings } = require('../utils/settings');
const { announceArea, straightKm, located } = require('../utils/areas');
const { OPEN, ACTIVE, assign, reassign, changeStatus, cancel, tellCustomer, STATUSES } = require('../utils/deliveryActions');
const { suggest } = require('../utils/places');
const { orderStops, settleRoute } = require('../utils/routes');
const Route = require('../models/Route');
const Photo = require('../models/Photo');
const Claim = require('../models/Claim');
const Payment = require('../models/Payment');
const Earning = require('../models/Earning');
const CustomerReview = require('../models/CustomerReview');
const AgentReview = require('../models/AgentReview');
const { startOfToday } = require('../utils/dates');

const router = express.Router();
router.param('id', idParam);
router.use(authenticate, authorizeRoles('admin'));

const price = { $ifNull: ['$estimatedPrice', { $ifNull: ['$price', 0] }] };
const note = (max) => z.string().trim().max(max);

// ---------- Overview ----------

router.get('/overview', async (req, res) => {
  const today = startOfToday();
  const from = new Date(today.getTime() - 13 * 864e5);
  const [byStatus, bookedToday, cashToday, problems, overdue, waiting, refunds, tickets, days, delivered, areas, demand, cash] = await Promise.all([
    Delivery.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Delivery.countDocuments({ createdAt: { $gte: today } }),
    Delivery.aggregate([{ $match: { paidAt: { $gte: today }, paymentMethod: { $ne: 'prepaid' } } }, { $group: { _id: null, n: { $sum: price } } }]),
    Delivery.find({ 'problem.open': true, status: { $in: ACTIVE } }).select('trackingId problem').sort({ 'problem.at': 1 }).limit(20).lean(),
    Delivery.find({ deliveryDate: { $lt: today }, status: { $in: [...OPEN, ...ACTIVE] } }).select('trackingId deliveryDate status').sort({ deliveryDate: 1 }).limit(20).lean(),
    Delivery.find({ status: { $in: OPEN }, prescription: { $ne: 'check' }, createdAt: { $lt: new Date(Date.now() - 30 * 60000) } }).select('trackingId createdAt urgency').sort({ createdAt: 1 }).limit(20).lean(),
    Delivery.find({ status: 'cancelled', paidAt: { $ne: null }, refundedAt: null }).select('trackingId estimatedPrice price').limit(20).lean(),
    Ticket.countDocuments({ status: 'open' }),
    Delivery.aggregate([
      { $match: { createdAt: { $gte: from } } },
      { $group: { _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } }, n: { $sum: 1 }, value: { $sum: price } } },
    ]),
    CustomerReview.aggregate([{ $group: { _id: null, stars: { $avg: '$stars' }, rated: { $sum: 1 } } }]),
    Delivery.aggregate([
      { $match: { createdAt: { $gte: new Date(today.getTime() - 29 * 864e5) }, pickupPincode: { $ne: null } } },
      { $group: { _id: '$pickupPincode', n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 5 },
    ]),
    Waitlist.aggregate([{ $group: { _id: '$pincode', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 5 }]),
    Delivery.aggregate([{ $match: { paidAt: { $ne: null }, cashSettledAt: null, cashBy: { $ne: null } } }, { $group: { _id: null, n: { $sum: price } } }]),
  ]);
  const perDay = new Map(days.map((d) => [d._id, d]));
  const series = Array.from({ length: 14 }, (_, i) => {
    const date = new Date(from.getTime() + i * 864e5 + 6 * 3600e3).toISOString().slice(0, 10);
    return { date, bookings: perDay.get(date)?.n || 0, value: perDay.get(date)?.value || 0 };
  });
  const names = new Map((await ServiceArea.find().select('pincode name').lean()).map((a) => [a.pincode, a.name]));
  const label = (rows) => rows.map((r) => ({ pincode: r._id, name: names.get(r._id) || 'Not on your list', count: r.n }));
  const [claims, payments, prescriptions, retries, payDue] = await Promise.all([
    Claim.find({ status: { $in: ['open', 'approved'] } }).select('dueAt status asked deliveryId').populate('deliveryId', 'trackingId').sort({ dueAt: 1 }).limit(20).lean(),
    Payment.countDocuments({ status: 'submitted' }),
    Delivery.find({ prescription: 'check', status: { $in: OPEN } }).select('trackingId').limit(20).lean(),
    Delivery.find({ status: 'retry' }).select('trackingId').limit(20).lean(),
    Earning.aggregate([{ $match: { paidAt: null } }, { $group: { _id: null, n: { $sum: '$amount' } } }]),
  ]);
  const { bookingsOpen } = await getSettings();
  res.json({
    bookingsOpen,
    statuses: Object.fromEntries(byStatus.map((r) => [r._id, r.n])),
    bookedToday,
    cashToday: cashToday[0]?.n || 0,
    cashWithAgents: cash[0]?.n || 0,
    rating: delivered[0]?.stars || null,
    rated: delivered[0]?.rated || 0,
    problems,
    overdue,
    waiting,
    refunds,
    tickets,
    claims,
    payments,
    prescriptions,
    retries,
    payDue: payDue[0]?.n || 0,
    series,
    topAreas: label(areas),
    demand: label(demand),
  });
});

// ---------- Deliveries ----------

router.get('/delivery/:id', async (req, res) => {
  const d = await Delivery.findById(req.params.id)
    .select('+handoverTries')
    .populate('userId', 'name email phone')
    .populate('assignedAgent', 'name email phone')
    .populate('statusUpdates.updatedBy', 'name')
    .lean();
  if (!d) return res.status(404).json({ error: 'Delivery not found' });
  const [customerReview, agentReview, payment, route] = await Promise.all([
    CustomerReview.findOne({ deliveryId: d._id }).select('stars comment').lean(),
    AgentReview.findOne({ deliveryId: d._id }).select('stars comment').lean(),
    Payment.findOne({ deliveryId: d._id }).select('status ref').lean(),
    d.routeId ? Route.findById(d.routeId).select('name').lean() : null,
  ]);
  res.json({ ...d, customerReview, agentReview, payment, route });
});

// Shown only when an admin asks, and always recorded
router.post('/delivery/:id/code', async (req, res) => {
  const d = await Delivery.findById(req.params.id).select('+handoverCode');
  if (!d?.handoverCode) return res.status(404).json({ error: 'There is no code for this delivery' });
  await audit(req, `Looked at the handover code for ${d.trackingId}`);
  res.json({ code: d.handoverCode });
});

router.post('/delivery/:id/prescription', body(z.object({ ok: z.boolean(), note: note(300).default('') })), async (req, res) => {
  const { ok, note } = req.body;
  if (ok) {
    if (!(await Photo.exists({ deliveryId: req.params.id, kind: 'prescription' }))) return res.status(409).json({ error: 'The customer has not sent the prescription yet' });
    const d = await Delivery.findOneAndUpdate({ _id: req.params.id, prescription: 'check' }, { $set: { prescription: 'ok' } });
    if (!d) return res.status(409).json({ error: 'There is no prescription to check' });
    await tellCustomer(d, `Your prescription for ${d.trackingId} is approved. We can collect it now.`);
    await audit(req, `Approved the prescription for ${d.trackingId}`);
    return res.json({ message: 'Prescription approved' });
  }
  const d = await cancel(req.params.id, req.user, `Prescription not accepted${note ? `: ${note}` : ''}`);
  await audit(req, `Refused the prescription for ${d.trackingId}`);
  res.json({ message: 'Refused, and the booking is cancelled' });
});

router.patch('/delivery/:id/agent', body(z.object({ agentId: objectId })), async (req, res) => {
  const agent = await User.findOne({ _id: req.body.agentId, role: 'agent', suspended: { $ne: true } });
  if (!agent) return res.status(404).json({ error: 'Agent not found' });
  const current = await Delivery.findById(req.params.id);
  if (!current) return res.status(404).json({ error: 'Delivery not found' });
  if (current.assignedAgent) await reassign(current._id, agent, req.user);
  else await assign(current._id, agent, req.user);
  await audit(req, `Gave ${current.trackingId} to ${agent.name}`);
  res.json({ message: `Assigned to ${agent.name}` });
});

router.patch('/delivery/:id/status', body(z.object({ status: z.enum(STATUSES), note: note(300).default('') })), async (req, res) => {
  const { status, note } = req.body;
  const d = status === 'cancelled' ? await cancel(req.params.id, req.user, note) : await changeStatus(req.params.id, status, req.user, { notes: note });
  await audit(req, `Set ${d.trackingId} to ${status.replace('_', ' ')}${note ? `: ${note}` : ''}`);
  res.json({ message: 'Status updated' });
});

router.patch('/delivery/:id/resolve', body(z.object({ message: note(300).default('') })), async (req, res) => {
  const d = await Delivery.findOneAndUpdate({ _id: req.params.id, 'problem.open': true }, { $set: { 'problem.open': false }, $unset: { handoverTries: 1 } });
  if (!d) return res.status(409).json({ error: 'There is no open problem on this delivery' });
  if (req.body.message) {
    await tellCustomer(d, `About your parcel ${d.trackingId}: ${req.body.message}`);
    await notify(d.assignedAgent, `About ${d.trackingId}: ${req.body.message}`, { type: 'delivery', deliveryId: d._id, priority: 'high' });
  }
  await audit(req, `Resolved the problem on ${d.trackingId}`);
  res.json({ message: 'Problem resolved' });
});

router.patch('/delivery/:id/refunded', async (req, res) => {
  const d = await Delivery.findOneAndUpdate(
    { _id: req.params.id, status: 'cancelled', paidAt: { $ne: null }, refundedAt: null },
    { $set: { refundedAt: new Date() } }
  );
  if (!d) return res.status(409).json({ error: 'No refund is due on this delivery' });
  await tellCustomer(d, `Your refund for ${d.trackingId} has been paid.`);
  await audit(req, `Marked ${d.trackingId} as refunded`);
  res.json({ message: 'Marked as refunded' });
});

// ---------- Routes ----------

router.get('/routes', async (req, res) => {
  const [routes, ready] = await Promise.all([
    Route.find().sort({ status: -1, date: -1, createdAt: -1 }).limit(60).populate('agentId', 'name').lean(),
    Delivery.find({ $or: [{ status: { $in: OPEN }, assignedAgent: null, prescription: { $ne: 'check' } }, { status: 'retry' }], pickupPincode: { $ne: null } })
      .select('trackingId status pickupPincode deliveryPincode deliveryAddress recipientName deliveryDate urgency packageWeight').sort({ deliveryPincode: 1, createdAt: 1 }).limit(500).lean(),
  ]);
  const states = await Delivery.find({ routeId: { $in: routes.map((r) => r._id) } }).select('trackingId routeId status deliveryPincode recipientName').lean();
  const by = new Map();
  for (const d of states) by.set(String(d.routeId), [...(by.get(String(d.routeId)) || []), d]);
  res.json({ ready, routes: routes.map(({ stops, ...r }) => ({ ...r, parcels: by.get(String(r._id)) || [] })) });
});

const routeSchema = z.object({
  date: z.iso.date('Choose a date'),
  agentId: objectId,
  deliveryIds: z.array(objectId).min(1, 'Choose at least one parcel').max(40, 'A route can hold 40 parcels'),
});

router.post('/routes', body(routeSchema), async (req, res) => {
  const agent = await User.findOne({ _id: req.body.agentId, role: 'agent', suspended: { $ne: true } });
  if (!agent) return res.status(404).json({ error: 'Agent not found' });
  const ids = [...new Set(req.body.deliveryIds)];
  const chosen = await Delivery.find({ _id: { $in: ids }, status: { $in: [...OPEN, 'retry'] } }).lean();
  const label = new Date(`${req.body.date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const route = await Route.create({ name: `${label}, ${agent.name}`, date: req.body.date, agentId: agent._id, stops: [] });
  const added = [];
  for (const d of chosen) {
    try {
      if (d.status === 'retry') {
        const now = new Date();
        const moved = await Delivery.findOneAndUpdate(
          { _id: d._id, status: 'retry' },
          { $set: { status: 'in_transit', assignedAgent: agent._id, assignedAt: now, routeId: route._id, updatedAt: now }, $push: { statusUpdates: { status: 'in_transit', timestamp: now, updatedBy: req.user._id, notes: 'Second try' } } }
        );
        if (!moved) continue;
        await tellCustomer(d, `We're trying to deliver ${d.trackingId} again today.`);
      } else {
        await assign(d._id, agent, req.user, { routeId: route._id });
      }
      added.push(d);
    } catch (err) {
      if (!err.expose) throw err; // someone else took it a moment ago: leave it out
    }
  }
  if (!added.length) {
    await Route.deleteOne({ _id: route._id });
    return res.status(409).json({ error: 'Those parcels are no longer waiting. Refresh and choose again.' });
  }
  await Route.updateOne({ _id: route._id }, { $set: { stops: await orderStops(added) } });
  await notify(agent._id, `You have a route for ${label}: ${added.length} ${added.length === 1 ? 'drop' : 'drops'}`, { type: 'assignment', priority: 'high' });
  await audit(req, `Made a route for ${agent.name} with ${added.length} parcels`);
  const left = ids.length - added.length;
  res.status(201).json({ message: `Route sent to ${agent.name}${left ? `. ${left} already taken were left out` : ''}` });
});

// Ends a route early. Parcels not collected yet go back to waiting.
router.post('/routes/:id/finish', async (req, res) => {
  const route = await Route.findOne({ _id: req.params.id, status: 'open' });
  if (!route) return res.status(409).json({ error: 'This route is already closed' });
  if (await Delivery.exists({ routeId: route._id, status: { $in: ['picked_up', 'in_transit'] } })) {
    return res.status(409).json({ error: 'The agent still has parcels on board. Finish or move those first.' });
  }
  for (const d of await Delivery.find({ routeId: route._id, status: 'assigned' }).select('_id').lean()) {
    await changeStatus(d._id, 'pending', req.user, { notes: 'Route ended early' });
  }
  await settleRoute(route._id, { force: true });
  await audit(req, `Ended the route ${route.name}`);
  res.json({ message: 'Route ended' });
});

// ---------- Claims ----------

router.get('/claims', async (req, res) => {
  const [open, closed] = await Promise.all([
    Claim.find({ status: { $in: ['open', 'approved'] } }).select('+upiId').sort({ dueAt: 1 }).limit(200).populate('userId', 'name email phone').populate('deliveryId', 'trackingId description estimatedPrice declaredValue cover status').lean(),
    Claim.find({ status: { $in: ['rejected', 'paid'] } }).sort({ closedAt: -1 }).limit(50).populate('userId', 'name').populate('deliveryId', 'trackingId').lean(),
  ]);
  res.json({ open, closed });
});

router.post('/claims/:id/decide', body(z.object({ approve: z.boolean(), amount: z.number().positive().max(100000).optional(), answer: z.string('Write an answer').trim().min(5, 'Write a short answer for the customer').max(500) })), async (req, res) => {
  const { approve, amount, answer } = req.body;
  const claim = await Claim.findById(req.params.id).populate('deliveryId', 'trackingId');
  if (!claim || claim.status !== 'open') return res.status(409).json({ error: 'This claim is already decided' });
  if (approve && !(amount <= claim.limit)) return res.status(422).json({ error: `Enter up to ₹${claim.limit}`, fields: { amount: `Up to ₹${claim.limit}` } });
  const done = await Claim.updateOne(
    { _id: claim._id, status: 'open' },
    { $set: approve ? { status: 'approved', approved: amount, answer } : { status: 'rejected', answer, closedAt: new Date() } }
  );
  if (!done.modifiedCount) return res.status(409).json({ error: 'This claim is already decided' });
  const id = claim.deliveryId?.trackingId || 'your delivery';
  await notify(claim.userId, approve ? `Your claim for ${id} is approved: ₹${amount}. We'll pay it by UPI shortly.` : `Your claim for ${id} was not accepted: ${answer}`, { type: 'support', priority: 'high', path: '/claims' });
  await audit(req, `${approve ? `Approved ₹${amount} on` : 'Rejected'} the claim for ${id}`);
  res.json({ message: approve ? 'Approved. Pay it, then enter the reference.' : 'Claim rejected' });
});

const utr = z.string('Enter the reference').trim().regex(/^\d{12}$/, 'Enter the 12-digit UPI reference (UTR)');

router.post('/claims/:id/paid', body(z.object({ ref: utr })), async (req, res) => {
  const claim = await Claim.findOneAndUpdate({ _id: req.params.id, status: 'approved' }, { $set: { status: 'paid', ref: req.body.ref, closedAt: new Date() } }, { returnDocument: 'after' }).populate('deliveryId', 'trackingId');
  if (!claim) return res.status(409).json({ error: 'Approve the claim first' });
  await notify(claim.userId, `₹${claim.approved} was paid for your claim on ${claim.deliveryId?.trackingId}. UPI reference ${claim.ref}.`, { type: 'support', priority: 'high', path: '/claims' });
  await audit(req, `Paid ₹${claim.approved} on the claim for ${claim.deliveryId?.trackingId}`);
  res.json({ message: 'Marked as paid' });
});

// ---------- UPI payments ----------

router.get('/payments', async (req, res) => {
  const load = (status, limit) => Payment.find({ status }).sort({ updatedAt: status === 'submitted' ? 1 : -1 }).limit(limit).populate('userId', 'name phone').populate('deliveryId', 'trackingId status').lean();
  const [submitted, confirmed] = await Promise.all([load('submitted', 200), load('confirmed', 50)]);
  res.json({ submitted, confirmed });
});

router.post('/payments/:id', body(z.object({ received: z.boolean() })), async (req, res) => {
  const { received } = req.body;
  // Only one admin can settle each payment, so a pack is never added twice
  const p = await Payment.findOneAndUpdate(
    { _id: req.params.id, status: 'submitted' },
    received ? { $set: { status: 'confirmed', updatedAt: new Date() } } : { $set: { status: 'waiting', notFound: true, updatedAt: new Date() }, $unset: { ref: 1 } }
  ).populate('deliveryId', 'trackingId');
  if (!p) return res.status(409).json({ error: 'This payment was already checked' });
  const what = p.kind === 'pack' ? `${p.drops} prepaid drops` : p.deliveryId?.trackingId || 'a delivery';
  if (received && p.kind === 'pack') await User.updateOne({ _id: p.userId }, { $inc: { drops: p.drops } });
  if (!received && p.deliveryId) await Delivery.updateOne({ _id: p.deliveryId._id }, { $unset: { paidAt: 1 } });
  await notify(p.userId, received ? `We received ₹${p.amount} for ${what}.${p.kind === 'pack' ? ' Your drops are ready to use.' : ''}` : `We couldn't find your ₹${p.amount} payment for ${what}. Check the reference and enter it again.`, { type: 'system', priority: received ? 'medium' : 'high', path: p.kind === 'pack' ? '/prepaid' : '/cart' });
  await audit(req, `${received ? 'Confirmed' : 'Could not find'} ₹${p.amount} for ${what}, reference ${p.ref}`);
  res.json({ message: received ? 'Payment confirmed' : 'The customer has been asked to check it' });
});

// ---------- Ratings ----------

router.get('/reviews', query(z.object({ by: z.enum(['customers', 'agents']).default('customers') })), async (req, res) => {
  const Model = req.validQuery.by === 'agents' ? AgentReview : CustomerReview;
  res.json(await Model.find().sort({ at: -1 }).limit(200).populate('customerId agentId', 'name').populate('deliveryId', 'trackingId').lean());
});

// ---------- Service areas ----------

const CITY = { lat: 22.3072, lng: 73.1812 };
const areaFields = {
  name: z.string('Enter the area name').trim().min(2, 'Enter the area name').max(100),
  status: z.enum(['live', 'soon', 'paused']),
  lat: z.number().min(6).max(38).nullish(),
  lng: z.number().min(68).max(98).nullish(),
};
const needsPlace = 'Add the map position before opening this area. Prices depend on it.';

router.get('/areas', async (req, res) => {
  const [areas, waiting] = await Promise.all([
    ServiceArea.find().sort({ pincode: 1 }).lean(),
    Waitlist.aggregate([{ $group: { _id: '$pincode', n: { $sum: 1 } } }]),
  ]);
  const count = new Map(waiting.map((w) => [w._id, w.n]));
  const known = new Set(areas.map((a) => a.pincode));
  res.json({
    areas: areas.map((a) => ({
      pincode: a.pincode,
      name: a.name,
      status: a.status,
      lat: a.lat ?? null,
      lng: a.lng ?? null,
      km: located(a) ? Math.round(straightKm(CITY, a) * 10) / 10 : null,
      waiting: count.get(a.pincode) || 0,
    })),
    requested: waiting.filter((w) => !known.has(w._id)).map((w) => ({ pincode: w._id, waiting: w.n })).sort((a, b) => b.waiting - a.waiting).slice(0, 100),
  });
});

router.post('/areas', body(z.object({ areas: z.array(z.object({ pincode, ...areaFields })).min(1, 'Add at least one area').max(500) })), async (req, res) => {
  const list = req.body.areas;
  const bad = list.find((a) => a.status === 'live' && !located(a));
  if (bad) return res.status(422).json({ error: `${bad.pincode}: ${needsPlace}` });
  const before = new Set((await ServiceArea.find({ status: 'live' }).select('pincode').lean()).map((a) => a.pincode));
  await ServiceArea.bulkWrite(
    list.map(({ pincode, ...a }) => ({ updateOne: { filter: { pincode }, update: { $set: { ...a, updatedAt: new Date() } }, upsert: true } }))
  );
  await audit(req, `Saved ${list.length === 1 ? `area ${list[0].pincode} (${list[0].status})` : `${list.length} areas`}`);
  res.json({ message: list.length === 1 ? `${list[0].pincode} saved` : `${list.length} areas saved` });
  for (const a of list) if (a.status === 'live' && !before.has(a.pincode)) await announceArea(a);
});

router.delete('/areas/:pincode', async (req, res) => {
  const { deletedCount } = await ServiceArea.deleteOne({ pincode: String(req.params.pincode) });
  if (!deletedCount) return res.status(404).json({ error: 'Area not found' });
  await audit(req, `Removed area ${req.params.pincode}`);
  res.json({ message: `${req.params.pincode} removed` });
});

// ---------- Prices and rules ----------

const rupees = z.number('Enter an amount').min(0, 'Enter 0 or more').max(10000);
const settingsSchema = z
  .object({
    bookingsOpen: z.boolean(),
    closedMessage: z.string().trim().min(5, 'Write a message for customers').max(200),
    maxDistanceKm: z.number().min(1).max(200),
    maxActivePerCustomer: z.number().int().min(1).max(100),
    maxActivePerAgent: z.number().int().min(1).max(100),
    bookingDaysAhead: z.number().int().min(1).max(90),
    supportPhone: z.string().trim().regex(/^(\+?[\d\s()-]{8,18})?$/, 'Enter a valid phone number'),
    supportEmail: z.union([z.literal(''), email]),
    whatsapp: z.string().trim().regex(/^(\+?[\d\s-]{10,18})?$/, 'Enter a WhatsApp number with its country code'),
    useGoogle: z.boolean(),
    agentsClaim: z.boolean(),
    mail: z.object({ admins: z.boolean(), newBookings: z.boolean(), agents: z.boolean(), agentJobs: z.boolean() }),
    coverMax: z.number('Enter an amount').int().min(0).max(100000),
    payments: z.object({ cash: z.boolean(), upiId: z.union([z.literal(''), upiId]), upiName: z.string().trim().min(2, 'Enter the name on the account').max(50) }),
    pay: z.object({ route: rupees, includedDrops: z.number().int().min(0).max(100), extraDrop: rupees, single: rupees }),
    prepaid: z.object({ maxKm: z.number().min(1).max(200), smallDrops: z.number().int().min(1).max(1000), smallPrice: z.number().min(1).max(100000), largeDrops: z.number().int().min(1).max(1000), largePrice: z.number().min(1).max(100000) }),
    rates: z.object({
      base: rupees,
      perKm: rupees,
      minimum: rupees,
      expressPercent: z.number().min(0).max(300),
      fragile: rupees,
      signature: rupees,
      sameBuildingDiscount: rupees,
      weight: z.object({ '0-1': rupees, '1-3': rupees, '3-5': rupees, '5-10': rupees, '10+': rupees }),
      packaging: z.object({ small: rupees, medium: rupees, large: rupees, 'extra-large': rupees }),
    }),
  })
  .partial();

router.get('/settings', async (req, res) => res.json(await getSettings()));

router.patch('/settings', body(settingsSchema), async (req, res) => {
  const before = await getSettings();
  const saved = await saveSettings(req.body);
  const changed = Object.keys(req.body).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(saved[k]));
  if (changed.includes('bookingsOpen')) await audit(req, saved.bookingsOpen ? 'Opened bookings' : 'Paused bookings');
  const rest = changed.filter((k) => k !== 'bookingsOpen');
  if (rest.length) await audit(req, `Changed ${rest.flatMap((k) => changes(k, before[k], saved[k])).join(', ')}`.slice(0, 500));
  res.json(saved);
});

// ---------- People ----------

// "rates.base 25 to 30", so the record shows what a price was before
const changes = (key, a, b) =>
  b && typeof b === 'object'
    ? Object.keys(b).filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(b[k])).flatMap((k) => changes(k, a?.[k], b[k]))
    : [`${LABELS[key] || key} from ${a === '' || a === undefined ? 'blank' : a} to ${b === '' ? 'blank' : b}`];
const LABELS = {
  admins: 'emails to admins', newBookings: 'emails for new bookings', agents: 'emails to agents', agentJobs: 'emails for open jobs',
  whatsapp: 'WhatsApp number', useGoogle: 'paid Google Maps', agentsClaim: 'agents choosing jobs', coverMax: 'cover limit', cash: 'cash payments', upiId: 'UPI ID', upiName: 'UPI name', route: 'route pay', includedDrops: 'drops in route pay', extraDrop: 'pay per extra drop', single: 'pay per single job', maxKm: 'prepaid distance', smallDrops: 'small pack drops', smallPrice: 'small pack price', largeDrops: 'large pack drops', largePrice: 'large pack price',
  closedMessage: 'closed message', maxDistanceKm: 'longest trip', bookingDaysAhead: 'days ahead', maxActivePerCustomer: 'parcels per customer', maxActivePerAgent: 'parcels per agent',
  supportPhone: 'support phone', supportEmail: 'support email', base: 'base price', perKm: 'price per km', minimum: 'lowest price', expressPercent: 'express %', fragile: 'fragile price',
  signature: 'signature price', sameBuildingDiscount: 'one-building discount', '0-1': 'price up to 1 kg', '1-3': 'price 1 to 3 kg', '3-5': 'price 3 to 5 kg', '5-10': 'price 5 to 10 kg', '10+': 'price over 10 kg',
  small: 'small packing', medium: 'medium packing', large: 'large packing', 'extra-large': 'extra large packing',
};

router.get('/users', async (req, res) => {
  const stars = new Map((await AgentReview.aggregate([{ $group: { _id: '$customerId', stars: { $avg: '$stars' } } }])).map((r) => [String(r._id), r.stars]));
  const people = await User.find().select('name email phone role createdAt emailVerified suspended totpEnabled drops').sort({ createdAt: -1 }).limit(2000).lean();
  res.json(people.map((u) => ({ ...u, rating: stars.get(String(u._id)) || null })));
});

router.get('/agents', async (req, res) => {
  const [stars, due, agents, active, done, cash] = await Promise.all([
    CustomerReview.aggregate([{ $group: { _id: '$agentId', stars: { $avg: '$stars' } } }]),
    Earning.aggregate([{ $match: { paidAt: null } }, { $group: { _id: '$agentId', n: { $sum: '$amount' } } }]),
    User.find({ role: 'agent' }).select('name email phone suspended').sort({ name: 1 }).lean(),
    Delivery.aggregate([{ $match: { status: { $in: ACTIVE } } }, { $group: { _id: '$assignedAgent', n: { $sum: 1 } } }]),
    Delivery.aggregate([
      { $match: { status: 'delivered' } },
      {
        $group: {
          _id: '$assignedAgent',
          n: { $sum: 1 },
          value: { $sum: price },
          today: { $sum: { $cond: [{ $gte: ['$updatedAt', startOfToday()] }, 1, 0] } },
        },
      },
    ]),
    Delivery.aggregate([
      { $match: { paidAt: { $ne: null }, cashSettledAt: null, cashBy: { $ne: null } } },
      { $group: { _id: '$cashBy', cash: { $sum: price }, n: { $sum: 1 } } },
    ]),
  ]);
  const map = (rows) => new Map(rows.map((r) => [String(r._id), r]));
  const [a, d, c, r, p] = [map(active), map(done), map(cash), map(stars), map(due)];
  res.json(
    agents.map((u) => {
      const id = String(u._id);
      return {
        ...u,
        active: a.get(id)?.n || 0,
        delivered: d.get(id)?.n || 0,
        deliveredToday: d.get(id)?.today || 0,
        value: d.get(id)?.value || 0,
        rating: r.get(id)?.stars || null,
        payDue: p.get(id)?.n || 0,
        cash: c.get(id)?.cash || 0,
        cashParcels: c.get(id)?.n || 0,
      };
    })
  );
});

// The amount must match what the admin saw, so cash collected a second ago isn't written off by mistake.
router.post('/agents/:id/settle', body(z.object({ amount: z.number().positive() })), async (req, res) => {
  const filter = { cashBy: req.params.id, paidAt: { $ne: null }, cashSettledAt: null };
  const due = await Delivery.find(filter).select('estimatedPrice price').lean();
  const total = due.reduce((sum, d) => sum + (d.estimatedPrice ?? d.price ?? 0), 0);
  if (!due.length || total !== req.body.amount) {
    return res.status(409).json({ error: 'The amount has changed. Refresh and count again.' });
  }
  await Delivery.updateMany({ ...filter, _id: { $in: due.map((d) => d._id) } }, { $set: { cashSettledAt: new Date() } });
  await notify(req.params.id, `The office received ₹${total} from you for ${due.length} parcels`, { type: 'system', path: '/agent-earnings' });
  const agent = await User.findById(req.params.id).select('name').lean();
  await audit(req, `Received ₹${total} in cash from ${agent?.name || 'an agent'}`);
  res.json({ message: `₹${total} received` });
});

// Records pay that was sent from the owner's own UPI app. The total must match what the admin saw.
router.post('/agents/:id/pay', body(z.object({ amount: z.number().positive(), ref: utr })), async (req, res) => {
  const due = await Earning.find({ agentId: req.params.id, paidAt: null }).select('amount').lean();
  const total = due.reduce((sum, e) => sum + e.amount, 0);
  if (!due.length || total !== req.body.amount) return res.status(409).json({ error: 'The amount has changed. Refresh and check it again.' });
  await Earning.updateMany({ _id: { $in: due.map((e) => e._id) }, paidAt: null }, { $set: { paidAt: new Date(), ref: req.body.ref } });
  await notify(req.params.id, `You were paid ₹${total}. UPI reference ${req.body.ref}.`, { type: 'system', priority: 'high', path: '/agent-earnings' });
  const agent = await User.findById(req.params.id).select('name').lean();
  await audit(req, `Paid ₹${total} to ${agent?.name || 'an agent'}, reference ${req.body.ref}`);
  res.json({ message: `₹${total} marked as paid` });
});

const isLastAdmin = async (user) =>
  user.role === 'admin' && (await User.countDocuments({ role: 'admin', suspended: { $ne: true } })) <= 1;
const ownsWork = async (id) =>
  (await Earning.exists({ agentId: id, paidAt: null })) ||
  (await Claim.exists({ userId: id, status: { $in: ['open', 'approved'] } })) ||
  Delivery.exists({
    $or: [
      { assignedAgent: id, status: { $in: ACTIVE } },
      { cashBy: id, cashSettledAt: null },
      { userId: id, status: { $nin: ['delivered', 'cancelled', 'returned'] } },
    ],
  });

// A one-time link for setting a password. Emailed, and shown to the admin in case email is down.
async function passwordLink(user, hours) {
  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne({ _id: user._id }, { $set: { resetPasswordToken: sha256(token), resetPasswordExpires: new Date(Date.now() + hours * 3600e3) } });
  return `${config.frontendUrl}/reset-password/${token}`;
}

router.post('/users', body(z.object({ name, email, role: z.enum(['agent', 'admin']) })), async (req, res) => {
  const { name, role } = req.body;
  const address = req.body.email.toLowerCase();
  if (await User.findByEmail(address)) return res.status(409).json({ error: 'That email already has an account. Change their role instead.' });
  const user = await User.create({
    name,
    email: address,
    role,
    emailVerified: false,
    password: await bcrypt.hash(crypto.randomBytes(32).toString('base64').slice(0, 60), 12),
  });
  const link = await passwordLink(user, 48);
  const sent = await sendEmail(address, 'Join the Parcel Swift team', `Hello ${name},\n\nYou've been added to Parcel Swift as an ${role}. Choose your password within 48 hours:\n\n${link}`);
  await audit(req, `Invited ${name} as ${role}`);
  res.status(201).json({ link, emailed: sent.ok });
});

router.post('/user/:id/reset-link', async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  // One admin must not be able to take over another
  if (user.role === 'admin') return res.status(403).json({ error: 'Admins reset their own password from the login page' });
  const link = await passwordLink(user, 1);
  const sent = await sendEmail(user.email, 'Reset your Parcel Swift password', `Choose a new password within one hour:\n\n${link}`);
  await audit(req, `Created a password link for ${user.name}`);
  res.json({ link, emailed: sent.ok });
});

router.patch(
  '/user/:id',
  body(
    z.object({
      name: name.optional(),
      email: email.optional(),
      role: z.enum(['user', 'agent', 'admin']).optional(),
      suspended: z.boolean().optional(),
      emailVerified: z.literal(true).optional(),
    })
  ),
  async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const { name, role, suspended, emailVerified } = req.body;
    const previousRole = user.role;
    const newEmail = req.body.email?.toLowerCase();
    const self = user._id.equals(req.user._id);
    const signOut = () => { user.tokenVersion = (user.tokenVersion || 0) + 1; };

    if (emailVerified && user.emailVerified === false) {
      user.emailVerified = true;
      await audit(req, `Confirmed the email of ${user.name} by hand`);
    }
    if (role && role !== previousRole) {
      if (self) return res.status(400).json({ error: "You can't change your own role" });
      if (await isLastAdmin(user)) return res.status(400).json({ error: 'There must be at least one admin' });
      if (previousRole === 'agent' && (await ownsWork(user._id))) {
        return res.status(409).json({ error: 'This agent still has parcels, cash to hand in, or pay we owe them' });
      }
      if (role !== 'user' && user.emailVerified === false) {
        return res.status(409).json({ error: "This person hasn't confirmed their email yet" });
      }
      user.role = role;
      signOut();
    }
    if (suspended !== undefined && suspended !== !!user.suspended) {
      if (self) return res.status(400).json({ error: "You can't pause your own account" });
      if (suspended && (await isLastAdmin(user))) return res.status(400).json({ error: 'There must be at least one admin' });
      user.suspended = suspended;
      signOut();
      await audit(req, `${suspended ? 'Paused' : 'Restored'} the account of ${user.name}`);
    }
    if (name) user.name = name;
    if (newEmail && newEmail !== user.email.toLowerCase()) {
      if (await User.findByEmail(newEmail)) return res.status(409).json({ error: 'That email is already in use' });
      user.email = newEmail;
      user.emailVerified = false;
      signOut();
      await audit(req, `Changed the email of ${user.name}`);
    }
    const emailChanged = user.isModified('email');
    await user.save();
    if (emailChanged) sendVerification(user).catch((err) => console.error('Verification failed:', err.message));

    if (user.role !== previousRole) {
      await audit(req, `Changed ${user.name} from ${previousRole} to ${user.role}`);
      const message = `Your role changed from ${previousRole} to ${user.role}. Log in again to continue.`;
      await notify(user._id, message, { type: 'system', priority: 'high', mail: false });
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
  if (await ownsWork(user._id)) return res.status(409).json({ error: 'This person still has parcels in progress, cash to hand in, pay owed, or an open claim' });
  await User.deleteOne({ _id: user._id });
  await Promise.all([Notification.deleteMany({ userId: user._id }), Ticket.deleteMany({ userId: user._id })]);
  await audit(req, `Deleted the account of ${user.name}`);
  res.json({ message: 'User deleted' });
});

// ---------- Support and announcements ----------

router.get('/tickets', query(z.object({ status: z.enum(['open', 'answered', 'closed']).default('open') })), async (req, res) => {
  const [items, counts] = await Promise.all([
    Ticket.find({ status: req.validQuery.status }).populate('userId', 'name email phone role').populate('deliveryId', 'trackingId status').sort({ updatedAt: -1 }).limit(100).lean(),
    Ticket.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  res.json({ items, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
});

router.post('/tickets/:id', body(z.object({ text: note(2000).default(''), close: z.boolean().default(false) })), async (req, res) => {
  const { text, close } = req.body;
  if (!text && !close) return res.status(400).json({ error: 'Write a reply' });
  const now = new Date();
  const ticket = await Ticket.findByIdAndUpdate(
    req.params.id,
    {
      $set: { status: close ? 'closed' : 'answered', updatedAt: now },
      ...(text && { $push: { messages: { name: 'Parcel Swift', staff: true, text, at: now } } }),
    },
    { returnDocument: 'after' }
  ).populate('userId', 'name email');
  if (!ticket) return res.status(404).json({ error: 'Conversation not found' });
  if (text && ticket.userId) {
    await notify(ticket.userId._id, `Support replied: ${text.slice(0, 100)}`, { type: 'support', priority: 'high', mail: false });
    sendEmail(ticket.userId.email, 'A reply from Parcel Swift support', `Hello ${ticket.userId.name},\n\n${text}\n\nReply here: ${config.frontendUrl}/help`);
  }
  res.json({ message: close ? 'Closed' : 'Reply sent' });
});

router.post(
  '/broadcast',
  body(z.object({ message: z.string().trim().min(5, 'Write a message').max(500), userType: z.enum(['users', 'agents', 'all']) })),
  async (req, res) => {
    const role = { users: 'user', agents: 'agent', all: { $ne: 'admin' } }[req.body.userType];
    const users = await User.find({ role, suspended: { $ne: true } }).select('_id').lean();
    await Notification.insertMany(users.map((u) => ({ userId: u._id, message: req.body.message, type: 'system' })));
    await audit(req, `Sent an announcement to ${users.length} people`);
    res.json({ message: `Sent to ${users.length} people`, count: users.length });
  }
);

// ---------- Activity and system ----------

router.get('/audit', async (req, res) => {
  res.json(await AuditLog.find().sort({ at: -1 }).limit(300).select('-_id adminName action at').lean());
});

router.get('/system', async (req, res) => {
  const { useGoogle, payments } = await getSettings();
  const last = sendEmail.lastResult();
  res.json({
    email: { provider: config.emailProvider, last },
    maps: { provider: config.mapsKey && useGoogle ? 'google' : 'openstreetmap', key: !!config.mapsKey, wanted: useGoogle },
    upi: !!payments.upiId,
    site: config.frontendUrl,
    production: config.isProd,
    knownVisitors: req.knownVisitor,
  });
});

router.post('/system/test-email', async (req, res) => {
  const r = await sendEmail(req.user.email, 'Parcel Swift test email', 'Email is working.');
  if (!r.ok) return res.status(502).json({ error: r.error });
  res.json({ message: `Sent to ${req.user.email}` });
});

router.post('/system/test-maps', async (req, res) => {
  try {
    const items = await suggest('Alkapuri', crypto.randomUUID());
    if (!items.length) throw new Error('No suggestions came back');
    res.json({ message: `Working. Example: ${items[0]}` });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

module.exports = router;
