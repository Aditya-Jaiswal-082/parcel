// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const express = require('express');
const Claim = require('../models/Claim');
const Photo = require('../models/Photo');
const Delivery = require('../models/Delivery');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { z, body, objectId, upiId } = require('../middleware/validate');
const { claimLimiter } = require('../middleware/limits');
const { claimable, maskUpi, WINDOW, CARRIED } = require('../utils/claims');
const { notify, notifyRole } = require('../utils/notify');
const { priceOf } = require('../utils/money');
const { fail } = require('../utils/areas');

const router = express.Router();
router.use(authenticate, authorizeRoles('user', 'admin'));

const show = ({ upiId, ...c }) => ({ ...c, payTo: maskUpi(upiId) });

router.get('/', async (req, res) => {
  const claims = await Claim.find({ userId: req.user._id }).select('+upiId').populate('deliveryId', 'trackingId description').sort({ raisedAt: -1 }).limit(50).lean();
  res.json(claims.map(show));
});

const claimSchema = z.object({
  deliveryId: objectId,
  reason: z.enum(['damaged', 'missing', 'lost']),
  details: z.string('Say what happened').trim().min(10, 'Say what happened, in a sentence or two').max(1000),
  asked: z.number('Enter the amount').positive('Enter the amount').max(100000),
  upiId,
});

router.post('/', claimLimiter, body(claimSchema), async (req, res) => {
  const { deliveryId, reason, details, asked, upiId } = req.body;
  const d = await Delivery.findOne({ _id: deliveryId, userId: req.user._id }).lean();
  if (!d) throw fail(404, 'Delivery not found');
  if (!claimable(d)) throw fail(409, 'Claims can be made until 48 hours after delivery');
  if (reason !== 'lost' && CARRIED.includes(d.status)) throw fail(409, 'Wait until the parcel is delivered to claim for damage');
  // The most we pay: the delivery fee plus the cover fixed when it was booked
  const limit = priceOf(d) + (d.cover || 0);
  if (asked > limit) throw fail(422, `The most this delivery is covered for is ₹${limit}`, { asked: `At most ₹${limit}` });
  if (reason === 'damaged' && !(await Photo.exists({ deliveryId, kind: 'claim' }))) throw fail(422, 'Add at least one photo of the damage', { photo: 'Add at least one photo of the damage' });
  const now = Date.now();
  try {
    const claim = await Claim.create({ userId: req.user._id, deliveryId, reason, details, asked, limit, upiId, raisedAt: new Date(now), dueAt: new Date(now + WINDOW) });
    await Photo.updateMany({ deliveryId }, { $max: { expiresAt: new Date(now + 180 * 864e5) } });
    await notifyRole(['admin'], `Claim on ${d.trackingId} for ₹${asked}. Settle it within 48 hours.`, { type: 'support', deliveryId: d._id, priority: 'high', path: '/admin/claims' });
    await notify(req.user._id, `We have your claim for ${d.trackingId}. You'll have an answer within 48 hours.`, { type: 'support', deliveryId: d._id, path: '/claims' });
    res.status(201).json({ message: 'Claim sent', dueAt: claim.dueAt });
  } catch (err) {
    if (err.code === 11000) throw fail(409, 'There is already a claim for this delivery');
    throw err;
  }
});

module.exports = router;
