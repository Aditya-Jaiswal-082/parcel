// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const config = require('../config');

const COOKIE = 'ps_session';
const HOUR = 60 * 60 * 1000;
// Admins are logged out sooner, and have ten minutes to enter their code
const maxAge = (user, mfa) => (user.role !== 'admin' ? 7 * 24 * HOUR : mfa ? 12 * HOUR : HOUR / 6);

const cookieOptions = { httpOnly: true, secure: config.isProd, sameSite: 'lax', path: '/' };

// The token holds only the user id and a version. The role is always read from
// the database, and raising the version signs the user out everywhere.
function startSession(res, user, mfa = false) {
  const age = maxAge(user, mfa);
  const token = jwt.sign({ id: user._id.toString(), v: user.tokenVersion || 0, mfa }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: age / 1000,
  });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: age });
}

const endSession = (res) => res.clearCookie(COOKIE, cookieOptions);

// What an admin still has to do before their session counts, if anything
const pendingStep = (user, mfa) => (user.role !== 'admin' || mfa ? null : user.totpEnabled ? 'code' : 'setup');

const check = (allowPending) => async (req, res, next) => {
  let payload;
  try {
    payload = jwt.verify(req.cookies[COOKIE], config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'Log in to continue' });
  }
  const user = await User.findById(payload.id);
  if (!user || (user.tokenVersion || 0) !== payload.v) {
    endSession(res);
    return res.status(401).json({ error: 'Your session has ended. Log in again.' });
  }
  if (user.suspended) {
    endSession(res);
    return res.status(401).json({ error: 'This account is paused. Contact support.' });
  }
  req.user = user;
  req.mfa = payload.mfa === true;
  if (!allowPending && pendingStep(user, req.mfa)) {
    return res.status(403).json({ error: 'Finish two-step login first' });
  }
  next();
};

// Every route uses authenticate, so an admin's password alone opens nothing.
const authenticate = check(false);
// Only for the few routes needed to finish logging in, or to log out.
const authenticatePartial = check(true);

const authorizeRoles = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ error: "You don't have access to this" });

module.exports = { authenticate, authenticatePartial, pendingStep, authorizeRoles, startSession, endSession };
