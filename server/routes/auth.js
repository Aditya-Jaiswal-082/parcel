// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../models/User');
const config = require('../config');
const QRCode = require('qrcode');
const sendEmail = require('../utils/sendEmail');
const totp = require('../utils/totp');
const { sendVerification, sha256 } = require('../utils/verifyEmail');
const { z, body, email, name, password } = require('../middleware/validate');
const { authenticate, authenticatePartial, pendingStep, startSession, endSession } = require('../middleware/authMiddleware');
const limits = require('../middleware/limits');

const router = express.Router();

const ROUNDS = 12;
// Compared against when the email is unknown, so both cases take the same time
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), ROUNDS);

// If email isn't working on this server, no link can arrive, so nobody is held up by one.
const isConfirmed = (u) => u.emailVerified !== false || !sendEmail.canDeliver();

// All the browser ever learns about an account. step: what an admin must do before anything else opens.
const publicUser = (u, mfa) => {
  const step = pendingStep(u, mfa);
  return { id: u._id.toString(), name: u.name, email: u.email, role: u.role, phone: u.phone || '', emailVerified: isConfirmed(u), step };
};

// Sign up always creates a customer. Only an admin can change a role.
router.post('/register', limits.registerLimiter, body(z.object({ name, email, password })), async (req, res) => {
  const { name, password } = req.body;
  const email = req.body.email.toLowerCase();
  const taken = { error: 'An account with this email already exists. Log in instead.' };
  if (await User.findByEmail(email)) return res.status(409).json(taken);
  try {
    const user = await User.create({ name, email, password: await bcrypt.hash(password, ROUNDS), role: 'user', emailVerified: false });
    startSession(res, user);
    res.status(201).json({ user: publicUser(user) });
    sendVerification(user).catch((err) => console.error('Verification failed:', err.message));
  } catch (err) {
    if (err.code === 11000) return res.status(409).json(taken);
    throw err;
  }
});

router.post(
  '/login',
  body(z.object({ email, password: z.string('Enter your password').min(1, 'Enter your password').max(200) })),
  limits.loginLimiters,
  async (req, res) => {
    const user = await User.findByEmail(req.body.email, '+password');
    const match = await bcrypt.compare(req.body.password, user?.password || DUMMY_HASH);
    if (!user || !match) {
      // Said in the terminal of your own computer only. The page never reveals which emails have accounts.
      if (process.env.NODE_ENV === 'development' && !config.isProd) {
        console.log(`Login failed: ${user ? 'the password is wrong. Run "npm run reset-link -- <email>" to choose a new one.' : `no account with this email in database "${User.db.name}". Sign up, or check MONGO_URI in .env.`}`);
      }
      return res.status(401).json({ error: 'Email or password is incorrect' });
    }
    if (user.suspended) return res.status(403).json({ error: 'This account is paused. Contact support.' });
    if (bcrypt.getRounds(user.password) < ROUNDS) {
      user.password = await bcrypt.hash(req.body.password, ROUNDS);
      await user.save();
    }
    startSession(res, user);
    res.json({ user: publicUser(user) });
  }
);

router.get('/me', authenticatePartial, (req, res) => res.json({ user: publicUser(req.user, req.mfa) }));

// ---------- Two-step login for admins ----------

// Offered only until an authenticator is confirmed. After that, resetting it needs database access.
router.post('/two-step/setup', authenticatePartial, async (req, res) => {
  if (pendingStep(req.user, req.mfa) !== 'setup') return res.status(403).json({ error: 'Two-step login is already set up' });
  const secret = totp.newSecret();
  await User.updateOne({ _id: req.user._id, totpEnabled: { $ne: true } }, { $set: { totpSecret: totp.seal(secret) } });
  const key = totp.toBase32(secret);
  const uri = `otpauth://totp/${encodeURIComponent(`Parcel Swift:${req.user.email}`)}?secret=${key}&issuer=Parcel%20Swift`;
  const svg = await QRCode.toString(uri, { type: 'svg', margin: 1 });
  res.json({ key, qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}` });
});

const code = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');

router.post('/two-step/verify', authenticatePartial, limits.codeLimiter, body(z.object({ code })), async (req, res) => {
  if (!pendingStep(req.user, req.mfa)) return res.json({ user: publicUser(req.user, req.mfa) });
  const { totpSecret } = await User.findById(req.user._id).select('+totpSecret');
  let secret;
  try {
    secret = totpSecret && totp.open(totpSecret);
  } catch {
    // The secret is encrypted with JWT_SECRET, so it can't be read after that changes or on a server with a different one
    console.error('Two-step login: the saved authenticator was made with a different JWT_SECRET. Use the same JWT_SECRET as the server it was set up on, or run "npm run reset-two-step -- <email>".');
    return res.status(409).json({ error: "This server can't read your saved authenticator, because it was set up with a different JWT_SECRET. The server's terminal says how to fix it." });
  }
  const step = secret ? totp.matchStep(secret, req.body.code) : null;
  // Conditional update: each code works once, even if two requests arrive together
  const user =
    step !== null &&
    (await User.findOneAndUpdate(
      { _id: req.user._id, totpSecret, $or: [{ totpLastStep: null }, { totpLastStep: { $lt: step } }] },
      { $set: { totpLastStep: step, totpEnabled: true } },
      { returnDocument: 'after' }
    ));
  if (!user) return res.status(401).json({ error: "That code isn't right, or was already used. Try the next one." });
  startSession(res, user, true);
  res.json({ user: publicUser(user, true) });
});

// ---------- Email confirmation ----------

router.post('/verify-email/:token', limits.resetLimiter, async (req, res) => {
  const user = await User.findOneAndUpdate(
    { verifyToken: sha256(req.params.token), verifyExpires: { $gt: new Date() } },
    { $set: { emailVerified: true }, $unset: { verifyToken: 1, verifyExpires: 1 } }
  );
  if (!user) return res.status(400).json({ error: 'This link has expired or was already used.' });
  res.json({ message: 'Email confirmed' });
});

router.post('/resend-verification', authenticate, limits.verifyLimiter, async (req, res) => {
  if (req.user.emailVerified === false) {
    const sent = await sendVerification(req.user);
    if (!sent.ok) return res.status(502).json({ error: "We couldn't send the email. Try again later or contact support." });
  }
  res.json({ message: `We sent a new link to ${req.user.email}` });
});

router.post('/logout', (req, res) => {
  endSession(res);
  res.json({ message: 'Logged out' });
});

// Signs out every device, including ones where a session was stolen
router.post('/logout-all', authenticatePartial, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  endSession(res);
  res.json({ message: 'Logged out everywhere' });
});

router.post('/forgot-password', body(z.object({ email })), limits.forgotLimiters, async (req, res) => {
  // Reply first, so timing doesn't reveal whether the account exists
  res.json({ message: 'If that email has an account, a reset link is on its way.' });
  try {
    const user = await User.findByEmail(req.body.email);
    if (!user) return;
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne(
      { _id: user._id },
      { $set: { resetPasswordToken: sha256(token), resetPasswordExpires: new Date(Date.now() + 30 * 60 * 1000) } }
    );
    await sendEmail(
      user.email,
      'Reset your Parcel Swift password',
      `Someone asked to reset your password. To choose a new one, open this link within 30 minutes:\n\n` +
        `${config.frontendUrl}/reset-password/${token}\n\nIf this wasn't you, ignore this email.`
    );
  } catch (err) {
    console.error('Forgot password failed:', err.message);
  }
});

router.post('/reset-password/:token', limits.resetLimiter, body(z.object({ password })), async (req, res) => {
  // Hash first, then claim the token in one step so it can only ever be used once
  const hash = await bcrypt.hash(req.body.password, ROUNDS);
  const user = await User.findOneAndUpdate(
    { resetPasswordToken: sha256(req.params.token), resetPasswordExpires: { $gt: new Date() } },
    {
      // The link came by email, so this also proves the address is theirs
      $set: { password: hash, emailVerified: true },
      $unset: { resetPasswordToken: 1, resetPasswordExpires: 1, verifyToken: 1, verifyExpires: 1 },
      $inc: { tokenVersion: 1 },
    }
  );
  if (!user) return res.status(400).json({ error: 'This reset link has expired or was already used. Request a new one.' });
  res.json({ message: 'Password changed' });
});

module.exports = Object.assign(router, { ROUNDS, publicUser, isConfirmed });
