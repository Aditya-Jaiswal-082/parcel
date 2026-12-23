const express = require('express');
const config = require('../config');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { z, query } = require('../middleware/validate');
const { placesLimiter } = require('../middleware/limits');
const { suggest, fullAddress } = require('../utils/places');

const router = express.Router();
router.use(authenticate, authorizeRoles('user', 'admin'), placesLimiter);

// Suggestions are a help, not a requirement: on any failure the person can keep typing.
const soft = (empty, action) => async (req, res) => {
  if (!config.mapsKey) return res.json(empty);
  try {
    return res.json(await action(req.validQuery));
  } catch (err) {
    console.error('Address suggestions failed:', err.message);
    return res.json(empty);
  }
};
const session = z.uuid();

router.get('/suggest', query(z.object({ q: z.string().trim().min(3).max(120), session })), soft({ items: [] }, async ({ q, session }) => ({ items: await suggest(q, session) })));
router.get('/address', query(z.object({ id: z.string().regex(/^[\w-]{10,300}$/), session })), soft({ address: null }, async ({ id, session }) => ({ address: await fullAddress(id, session) })));

module.exports = router;
