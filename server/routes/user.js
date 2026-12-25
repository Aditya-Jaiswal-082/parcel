// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { z, body, email, name, password, pincode } = require('../middleware/validate');
const { authenticate, startSession } = require('../middleware/authMiddleware');
const { passwordCheckLimiter } = require('../middleware/limits');
const { sendVerification } = require('../utils/verifyEmail');
const { ROUNDS, publicUser } = require('./auth');

const router = express.Router();
router.use(authenticate);

router.get('/me', (req, res) => res.json(publicUser(req.user, req.mfa)));

const updates = z.object({
  name: name.optional(),
  email: email.optional(),
  phone: z.string().trim().regex(/^(\+?[\d\s()-]{10,15})?$/, 'Enter a valid phone number').optional(),
  password: password.optional(),
  currentPassword: z.string().max(200).optional(),
});

router.patch('/me', passwordCheckLimiter, body(updates), async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  const newEmail = req.body.email?.toLowerCase();
  const emailChanges = newEmail && newEmail !== user.email.toLowerCase();

  // Either change could be used to take over the account, so ask for the password again
  if (emailChanges || req.body.password) {
    if (!(await bcrypt.compare(req.body.currentPassword || '', user.password))) {
      return res.status(403).json({ error: 'Your current password is incorrect', fields: { currentPassword: 'Incorrect password' } });
    }
  }
  if (emailChanges) {
    if (await User.findByEmail(newEmail)) return res.status(409).json({ error: 'That email is already in use' });
    user.email = newEmail;
    user.emailVerified = false;
  }
  if (req.body.phone !== undefined) user.phone = req.body.phone;
  if (req.body.name) user.name = req.body.name;
  if (req.body.password) {
    user.password = await bcrypt.hash(req.body.password, ROUNDS);
    user.tokenVersion = (user.tokenVersion || 0) + 1; // signs out other devices
  }
  await user.save();
  startSession(res, user, req.mfa);
  res.json(publicUser(user, req.mfa));
  if (emailChanges) sendVerification(user).catch((err) => console.error('Verification failed:', err.message));
});

// Saved addresses belong to the account, so they follow the person to any device.
const address = z.object({
  label: z.string().trim().min(1, 'Name this address').max(30),
  pincode,
  line: z.string().trim().min(5).max(200),
  note: z.string().trim().max(200).default(''),
});

router.get('/addresses', (req, res) => res.json(req.user.addresses || []));

router.patch('/addresses', body(z.object({ addresses: z.array(address).max(20, 'You can save up to 20 addresses') })), async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $set: { addresses: req.body.addresses } });
  res.json(req.body.addresses);
});

module.exports = router;
