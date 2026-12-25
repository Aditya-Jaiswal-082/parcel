// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// The agent's own day: routes, and what they have earned.
const express = require('express');
const Route = require('../models/Route');
const Earning = require('../models/Earning');
const CustomerReview = require('../models/CustomerReview');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { getSettings } = require('../utils/settings');
const { startOfToday } = require('../utils/dates');

const router = express.Router();
router.use(authenticate, authorizeRoles('agent'));

// Never the handover code, the prescription, or what the customer declared it is worth
const STOP = 'trackingId status routeId pickupAddress deliveryAddress pickupPincode deliveryPincode pickupUnit deliveryUnit additionalInfoPickup additionalInfoDelivery senderName contactNumber recipientName recipientContact description packageWeight fragile requiresSignature medicine paymentMethod paidAt estimatedPrice price specialInstructions attempts problem handoverTries';

router.get('/routes', async (req, res) => {
  const routes = await Route.find({ agentId: req.user._id, status: 'open' }).sort({ date: 1, createdAt: 1 }).populate('stops.deliveryId', STOP.replace(' handoverTries', '')).lean();
  res.json(routes.map((r) => ({
    ...r,
    stops: r.stops
      // A parcel moved off this route drops out of the list
      .filter((s) => s.deliveryId?.routeId?.equals(r._id) && s.deliveryId.status !== 'cancelled')
      .map(({ kind, deliveryId: d }) => ({ kind, d, done: kind === 'pickup' ? d.status !== 'assigned' : !['assigned', 'picked_up', 'in_transit'].includes(d.status) })),
  })));
});

router.get('/earnings', async (req, res) => {
  const agentId = req.user._id;
  const [rows, due, today, stars, { pay }] = await Promise.all([
    Earning.find({ agentId }).select('-_id label drops amount at paidAt ref').sort({ at: -1 }).limit(60).lean(),
    Earning.aggregate([{ $match: { agentId, paidAt: null } }, { $group: { _id: null, n: { $sum: '$amount' } } }]),
    Earning.aggregate([{ $match: { agentId, at: { $gte: startOfToday() } } }, { $group: { _id: null, n: { $sum: '$amount' }, drops: { $sum: '$drops' } } }]),
    CustomerReview.aggregate([{ $match: { agentId } }, { $group: { _id: null, stars: { $avg: '$stars' }, n: { $sum: 1 } } }]),
    getSettings(),
  ]);
  // An average of one or two would reveal who wrote it
  const rating = stars[0]?.n >= 3 ? Math.round(stars[0].stars * 10) / 10 : null;
  res.json({ rows, due: due[0]?.n || 0, today: today[0]?.n || 0, dropsToday: today[0]?.drops || 0, rating, pay });
});

module.exports = router;
