const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { z, body, email, name, password } = require('../middleware/validate');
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

module.exports = router;
