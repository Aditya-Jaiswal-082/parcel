// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// What any visitor may know: where we deliver, whether we are open, and how to reach us.
const express = require('express');
const ServiceArea = require('../models/ServiceArea');
const Waitlist = require('../models/Waitlist');
const { getSettings } = require('../utils/settings');
const { z, body, email, pincode } = require('../middleware/validate');
const { waitlistLimiter } = require('../middleware/limits');

const router = express.Router();

router.get('/', async (req, res) => {
  const [s, areas] = await Promise.all([
    getSettings(),
    ServiceArea.find().select('-_id pincode name city status').sort({ pincode: 1 }).lean(),
  ]);
  res.json({
    // Raised whenever the website needs something new from the server. Keep in step with client/src/lib/site.jsx
    version: 6,
    bookingsOpen: s.bookingsOpen,
    closedMessage: s.bookingsOpen ? null : s.closedMessage,
    bookingDaysAhead: s.bookingDaysAhead,
    supportPhone: s.supportPhone,
    supportEmail: s.supportEmail,
    whatsapp: s.whatsapp,
    coverMax: s.coverMax,
    areas,
  });
});

router.post('/waitlist', waitlistLimiter, body(z.object({ pincode, email })), async (req, res) => {
  const { pincode } = req.body;
  if (await ServiceArea.exists({ pincode, status: 'live' })) {
    return res.status(409).json({ error: 'Good news: we already deliver there' });
  }
  await Waitlist.updateOne({ pincode, email: req.body.email.toLowerCase() }, { $setOnInsert: { createdAt: new Date() } }, { upsert: true });
  res.json({ message: `We'll email you once when we reach ${pincode}` });
});

module.exports = router;
