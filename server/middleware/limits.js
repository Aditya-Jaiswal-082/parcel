// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const MIN = 60 * 1000;
const ip = (req) => ipKeyGenerator(req.visitorIp || 'unknown');
const account = (req) => String(req.body?.email || '').trim().toLowerCase().slice(0, 254);
const userKey = (req) => (req.user ? `u:${req.user._id}` : ip(req));

// Tight when we know who is calling. Loose when visitors may be sharing an address (see visitor.js).
const perVisitor = (known, shared) => (req) => (req.knownVisitor ? known : shared);

const limit = (windowMs, max, keyGenerator = ip, extra = {}) =>
  rateLimit({
    windowMs,
    limit: max,
    keyGenerator,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Wait a few minutes and try again.' },
    ...extra,
  });

module.exports = {
  apiLimiter: limit(MIN, perVisitor(600, 3000)),
  // Failed logins: per account from one address, per account overall, and per address.
  loginLimiters: [
    limit(15 * MIN, 10, (req) => `${ip(req)}|${account(req)}`, { skipSuccessfulRequests: true }),
    limit(15 * MIN, 50, account, { skipSuccessfulRequests: true }),
    limit(15 * MIN, perVisitor(100, 500), ip, { skipSuccessfulRequests: true }),
  ],
  registerLimiter: limit(60 * MIN, perVisitor(20, 200)),
  forgotLimiters: [limit(60 * MIN, 4, account), limit(60 * MIN, perVisitor(20, 200))],
  resetLimiter: limit(60 * MIN, perVisitor(50, 200)),
  trackLimiter: limit(MIN, perVisitor(60, 300)),
  quoteLimiter: limit(10 * MIN, 60, userKey),
  waitlistLimiter: limit(60 * MIN, perVisitor(10, 100)),
  photoLimiter: limit(10 * MIN, 80, userKey),
  paymentLimiter: limit(60 * MIN, 40, userKey),
  claimLimiter: limit(60 * MIN, 10, userKey),
  revealLimiter: limit(10 * MIN, 30, userKey),
  supportLimiter: limit(60 * MIN, 12, userKey),
  placesLimiter: limit(10 * MIN, 200, userKey),
  verifyLimiter: limit(60 * MIN, 4, userKey),
  codeLimiter: limit(15 * MIN, 6, userKey, { skipSuccessfulRequests: true }),
  createLimiter: limit(60 * MIN, 30, userKey),
  passwordCheckLimiter: limit(15 * MIN, 10, userKey, { skipSuccessfulRequests: true }),
};
