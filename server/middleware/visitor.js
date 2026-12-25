// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const crypto = require('crypto');
const net = require('net');
const config = require('../config');

const same = (a, b) => {
  const hash = (v) => crypto.createHash('sha256').update(v).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
};

// Every request reaches Render from Vercel, so by default all visitors seem to share an address.
// Vercel puts the real address first in X-Forwarded-For. Anyone can call Render directly and make
// that header up, so it is believed only when the request also carries our secret.
module.exports = function visitor(req, res, next) {
  const secret = req.get('x-origin-secret') || '';
  const address = (req.get('x-forwarded-for') || '').split(',')[0].trim();
  req.knownVisitor = Boolean(config.originSecret && same(secret, config.originSecret) && net.isIP(address));
  req.visitorIp = req.knownVisitor ? address : req.ip;
  next();
};
