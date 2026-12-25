// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// UPI and prepaid drops. No card or bank details pass through this site:
// the customer pays in their own UPI app, then gives us the bank reference to check.
const express = require('express');
const Delivery = require('../models/Delivery');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { z, body, idParam } = require('../middleware/validate');
const { paymentLimiter } = require('../middleware/limits');
const { getSettings } = require('../utils/settings');
const { notifyRole } = require('../utils/notify');
const { newNote, payable, Payment } = require('../utils/money');
const { fail } = require('../utils/areas');

const router = express.Router();
router.use(authenticate);
router.param('id', idParam);

const packsOf = (p) => ({ small: { drops: p.smallDrops, price: p.smallPrice }, large: { drops: p.largeDrops, price: p.largePrice } });

router.get('/', authorizeRoles('user', 'admin'), async (req, res) => {
  const { prepaid, payments } = await getSettings();
  const history = await Payment.find({ userId: req.user._id, kind: 'pack', status: { $ne: 'void' } }).select('drops amount status ref notFound at').sort({ at: -1 }).limit(20).lean();
  res.json({
    balance: req.user.drops || 0,
    maxKm: prepaid.maxKm,
    packs: payments.upiId ? Object.entries(packsOf(prepaid)).map(([id, p]) => ({ id, ...p })) : [],
    history,
  });
});

router.post('/pack', authorizeRoles('user', 'admin'), paymentLimiter, body(z.object({ pack: z.enum(['small', 'large']) })), async (req, res) => {
  const { prepaid } = await getSettings();
  const { drops, price } = packsOf(prepaid)[req.body.pack];
  const same = { userId: req.user._id, kind: 'pack', status: 'waiting' };
  const payment = (await Payment.findOne({ ...same, drops, amount: price })) || (await Payment.create({ ...same, drops, amount: price, note: newNote() }));
  res.json(await payable(payment));
});

// The customer who booked, or the agent standing at their door
async function reachable(req) {
  const d = await Delivery.findById(req.params.id).select('userId assignedAgent status').lean();
  const ok = d && (d.userId.equals(req.user._id) || (req.user.role === 'agent' && d.assignedAgent?.equals(req.user._id) && d.status === 'assigned'));
  const payment = ok && (await Payment.findOne({ deliveryId: d._id, status: { $ne: 'void' } }));
  if (!payment) throw fail(404, 'No payment is due here');
  return payment;
}

router.get('/delivery/:id', async (req, res) => res.json(await payable(await reachable(req))));

const reference = z.object({ ref: z.string('Enter the reference').trim().regex(/^\d{12}$/, 'Enter the 12-digit UPI reference (UTR)') });

async function submit(payment, ref) {
  try {
    const done = await Payment.findOneAndUpdate(
      { _id: payment._id, status: 'waiting' },
      { $set: { ref, status: 'submitted', notFound: false, updatedAt: new Date() } }
    );
    if (!done) throw fail(409, 'This payment already has a reference');
  } catch (err) {
    if (err.code === 11000) throw fail(409, 'That reference was already used', { ref: 'That reference was already used' });
    throw err;
  }
  await notifyRole(['admin'], `UPI payment of ₹${payment.amount} to check, reference ${ref}`, { type: 'system', deliveryId: payment.deliveryId, path: '/admin/payments' });
}

router.post('/delivery/:id/reference', paymentLimiter, body(reference), async (req, res) => {
  const payment = await reachable(req);
  await submit(payment, req.body.ref);
  await Delivery.updateOne({ _id: payment.deliveryId }, { $set: { paidAt: new Date() } });
  res.json({ message: "Thanks. We'll check it against our bank account." });
});

router.post('/pack/:id/reference', paymentLimiter, body(reference), async (req, res) => {
  const payment = await Payment.findOne({ _id: req.params.id, userId: req.user._id, kind: 'pack' });
  if (!payment) throw fail(404, 'Payment not found');
  await submit(payment, req.body.ref);
  res.json({ message: `Thanks. Your ${payment.drops} drops are added once we've checked the payment.` });
});

module.exports = router;
