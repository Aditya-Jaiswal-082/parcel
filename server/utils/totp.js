// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Six-digit authenticator codes (RFC 6238), as used by Google Authenticator, Authy and 1Password.
const crypto = require('crypto');
const config = require('../config');

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP = 30;

const toBase32 = (buf) => {
  const bits = [...buf].map((b) => b.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{1,5}/g).map((g) => BASE32[parseInt(g.padEnd(5, '0'), 2)]).join('');
};

const currentStep = () => Math.floor(Date.now() / 1000 / STEP);

function codeAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac('sha1', secret).update(counter).digest();
  const at = mac[19] & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0');
}

// Returns the time step the code belongs to, or null. One step either side allows for clock drift.
function matchStep(secret, code) {
  const now = currentStep();
  for (const step of [now, now - 1, now + 1]) {
    if (crypto.timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code))) return step;
  }
  return null;
}

// Secrets are encrypted before they reach the database.
const key = Buffer.from(crypto.hkdfSync('sha256', config.jwtSecret, 'parcelswift', 'totp', 32));

function seal(secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(secret), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function open(sealed) {
  const raw = Buffer.from(sealed, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
}

module.exports = { newSecret: () => crypto.randomBytes(20), toBase32, codeAt, currentStep, matchStep, seal, open };
