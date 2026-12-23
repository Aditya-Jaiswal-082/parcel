const express = require('express');
const Notification = require('../models/Notification');
const { authenticate } = require('../middleware/authMiddleware');
const { z, body, query, objectId, idParam } = require('../middleware/validate');

const router = express.Router();
router.param('id', idParam);
router.use(authenticate);

// Every query is tied to the signed-in user. No route takes a user ID.
const own = (req, extra = {}) => ({ userId: req.user._id, ...extra });

const paging = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});

router.get('/', query(paging), async (req, res) => {
  const { limit, offset } = req.validQuery;
  const [items, total, unread] = await Promise.all([
    Notification.find(own(req)).populate('deliveryId', 'trackingId').sort({ createdAt: -1 }).skip(offset).limit(limit).lean(),
    Notification.countDocuments(own(req)),
    Notification.countDocuments(own(req, { read: false })),
  ]);
  res.json({ items, total, unread });
});

router.get('/unread-count', async (req, res) => {
  res.json({ unread: await Notification.countDocuments(own(req, { read: false })) });
});

// Without ids, marks everything as read
router.patch('/read', body(z.object({ ids: z.array(objectId).max(100).optional() })), async (req, res) => {
  const filter = own(req, { read: false });
  if (req.body.ids) filter._id = { $in: req.body.ids };
  const { modifiedCount } = await Notification.updateMany(filter, { read: true, readAt: new Date() });
  res.json({ modifiedCount });
});

router.delete('/:id', async (req, res) => {
  const { deletedCount } = await Notification.deleteOne(own(req, { _id: req.params.id }));
  if (!deletedCount) return res.status(404).json({ error: 'Notification not found' });
  res.json({ message: 'Notification deleted' });
});

module.exports = router;
