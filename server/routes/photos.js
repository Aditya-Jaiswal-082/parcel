// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Proof photos. Never public: each request checks who is asking.
const express = require('express');
const Photo = require('../models/Photo');
const Delivery = require('../models/Delivery');
const { authenticate } = require('../middleware/authMiddleware');
const { idParam } = require('../middleware/validate');
const { photoLimiter } = require('../middleware/limits');
const cleanJpeg = require('../utils/jpeg');
const { notifyRole } = require('../utils/notify');
const audit = require('../utils/audit');
const { ACTIVE, OPEN, fail } = require('../utils/deliveryActions');
const { claimable } = require('../utils/claims');

const router = express.Router();
router.use(authenticate);
router.param('id', idParam);
router.param('deliveryId', idParam);

const DAY = 864e5;
// Which step each photo belongs to. Agents take the first four, customers the last two.
const AGENT = { pickup: ['assigned'], drop: ['in_transit'], door: ['in_transit'], return: ['returning'] };
const MOST = { pickup: 3, drop: 3, door: 3, return: 3, claim: 4, prescription: 2 };

router.post('/:deliveryId/:kind', photoLimiter, express.raw({ type: 'image/jpeg', limit: '2mb' }), async (req, res) => {
  const { deliveryId, kind } = req.params;
  const me = req.user;
  if (!Object.hasOwn(MOST, kind)) throw fail(404, 'Not found');
  const d = await Delivery.findById(deliveryId).lean();
  const agentPhoto = Object.hasOwn(AGENT, kind);
  const mine = d && (agentPhoto ? me.role === 'agent' && d.assignedAgent?.equals(me._id) : d.userId.equals(me._id));
  if (!mine) throw fail(404, 'Delivery not found');
  if (agentPhoto && !AGENT[kind].includes(d.status)) throw fail(409, "That photo doesn't belong to this step");
  if (kind === 'prescription' && !(d.medicine === 'rx' && [...OPEN, 'assigned'].includes(d.status))) throw fail(409, "This delivery doesn't need a prescription");
  if (kind === 'claim' && !claimable(d)) throw fail(409, 'This delivery is outside the time for claims');

  const data = cleanJpeg(req.body);
  if (!data) throw fail(422, "That photo couldn't be read. Take it again.");
  const keep = kind === 'prescription' ? 45 : 90;
  const photo = await Photo.create({ deliveryId, kind, by: me._id, data, expiresAt: new Date(Date.now() + keep * DAY) });
  // Keep only the newest few, so retakes don't pile up
  const extra = await Photo.find({ deliveryId, kind }).sort({ at: -1 }).skip(MOST[kind]).select('_id').lean();
  if (extra.length) await Photo.deleteMany({ _id: { $in: extra.map((p) => p._id) } });
  if (kind === 'prescription' && d.prescription !== 'ok') {
    await notifyRole(['admin'], `Prescription to check for ${d.trackingId}`, { type: 'delivery', deliveryId: d._id, priority: 'high' });
  }
  res.status(201).json({ id: photo._id });
});

// Agents see parcel photos while the job is theirs, but never prescriptions or claims
const visible = (user, d) => {
  if (user.role === 'admin' || d.userId.equals(user._id)) return Object.keys(MOST);
  if (user.role === 'agent' && d.assignedAgent?.equals(user._id) && ACTIVE.includes(d.status)) return Object.keys(AGENT);
  return [];
};

router.get('/of/:deliveryId', async (req, res) => {
  const d = await Delivery.findById(req.params.deliveryId).select('userId assignedAgent status').lean();
  const kinds = d ? visible(req.user, d) : [];
  if (!kinds.length) throw fail(404, 'Delivery not found');
  res.json(await Photo.find({ deliveryId: d._id, kind: { $in: kinds } }).select('kind at').sort({ at: 1 }).lean());
});

router.get('/:id', async (req, res) => {
  const photo = await Photo.findById(req.params.id).select('+data').lean();
  const d = photo && (await Delivery.findById(photo.deliveryId).select('userId assignedAgent status trackingId').lean());
  if (!d || !visible(req.user, d).includes(photo.kind)) throw fail(404, 'Photo not found');
  if (photo.kind === 'prescription' && req.user.role === 'admin') await audit(req, `Opened the prescription for ${d.trackingId}`);
  res.set({ 'Content-Type': 'image/jpeg', 'Content-Security-Policy': "default-src 'none'" });
  res.send(photo.data.buffer ? Buffer.from(photo.data.buffer) : photo.data);
});

module.exports = router;
