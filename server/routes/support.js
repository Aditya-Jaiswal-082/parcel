// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const express = require('express');
const Ticket = require('../models/Ticket');
const Delivery = require('../models/Delivery');
const { authenticate } = require('../middleware/authMiddleware');
const { z, body, objectId, idParam } = require('../middleware/validate');
const { supportLimiter } = require('../middleware/limits');
const { notifyRole } = require('../utils/notify');

const router = express.Router();
router.param('id', idParam);
router.use(authenticate);

const text = z.string('Write a message').trim().min(5, 'Write a little more so we can help').max(2000);
const TOPICS = ['late', 'damaged', 'payment', 'change', 'account', 'other'];

router.get('/', async (req, res) => {
  res.json(await Ticket.find({ userId: req.user._id }).populate('deliveryId', 'trackingId').sort({ updatedAt: -1 }).limit(50).lean());
});

router.post('/', supportLimiter, body(z.object({ topic: z.enum(TOPICS), text, deliveryId: objectId.nullish() })), async (req, res) => {
  const { topic, text, deliveryId } = req.body;
  // Only a delivery this person is part of can be attached
  if (deliveryId && !(await Delivery.exists({ _id: deliveryId, $or: [{ userId: req.user._id }, { assignedAgent: req.user._id }] }))) {
    return res.status(404).json({ error: 'Delivery not found' });
  }
  const ticket = await Ticket.create({ userId: req.user._id, deliveryId, topic, messages: [{ name: req.user.name, staff: false, text }] });
  await notifyRole(['admin'], `${req.user.name} asked for help: ${text.slice(0, 80)}`, { type: 'support', priority: 'high', path: '/admin/support' });
  res.status(201).json(ticket);
});

router.post('/:id/reply', supportLimiter, body(z.object({ text })), async (req, res) => {
  const ticket = await Ticket.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id, 'messages.60': { $exists: false } },
    {
      $push: { messages: { name: req.user.name, staff: false, text: req.body.text, at: new Date() } },
      $set: { status: 'open', updatedAt: new Date() },
    },
    { returnDocument: 'after' }
  );
  if (!ticket) return res.status(404).json({ error: 'Conversation not found' });
  await notifyRole(['admin'], `${req.user.name} replied: ${req.body.text.slice(0, 80)}`, { type: 'support', path: '/admin/support' });
  res.json(ticket);
});

module.exports = router;
