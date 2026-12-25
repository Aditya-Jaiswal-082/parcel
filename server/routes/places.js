// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const express = require('express');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { z, query } = require('../middleware/validate');
const { placesLimiter } = require('../middleware/limits');
const { suggest } = require('../utils/places');

const router = express.Router();

// A help, not a requirement: if the map service is down, people keep typing.
router.get(
  '/suggest',
  authenticate,
  authorizeRoles('user', 'admin'),
  placesLimiter,
  query(z.object({ q: z.string().trim().min(3).max(120), session: z.uuid() })),
  async (req, res) => {
    try {
      res.json({ items: await suggest(req.validQuery.q, req.validQuery.session) });
    } catch (err) {
      console.error('Address suggestions failed:', err.message);
      res.json({ items: [] });
    }
  }
);

module.exports = router;
