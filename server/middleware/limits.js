const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const MIN = 60 * 1000;
const ip = (req) => ipKeyGenerator(req.ip || 'unknown');
const account = (req) => String(req.body?.email || '').trim().toLowerCase().slice(0, 254);
const userKey = (req) => (req.user ? `u:${req.user._id}` : ip(req));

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
  // Visitors arrive through the website's proxy and can share an address, so limits by
  // address are loose. The strict ones count by account.
  apiLimiter: limit(MIN, 3000),
  // Failed logins: per account from one address, per account overall, and per address.
  loginLimiters: [
    limit(15 * MIN, 10, (req) => `${ip(req)}|${account(req)}`, { skipSuccessfulRequests: true }),
    limit(15 * MIN, 50, account, { skipSuccessfulRequests: true }),
    limit(15 * MIN, 500, ip, { skipSuccessfulRequests: true }),
  ],
  registerLimiter: limit(60 * MIN, 200),
  forgotLimiters: [limit(60 * MIN, 4, account), limit(60 * MIN, 200)],
  resetLimiter: limit(60 * MIN, 200),
  trackLimiter: limit(MIN, 300),
  quoteLimiter: limit(10 * MIN, 60, userKey),
  placesLimiter: limit(10 * MIN, 200, userKey),
  verifyLimiter: limit(60 * MIN, 4, userKey),
  codeLimiter: limit(15 * MIN, 6, userKey, { skipSuccessfulRequests: true }),
  createLimiter: limit(60 * MIN, 30, userKey),
  passwordCheckLimiter: limit(15 * MIN, 10, userKey, { skipSuccessfulRequests: true }),
};
