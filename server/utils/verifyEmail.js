// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const crypto = require('crypto');
const User = require('../models/User');
const config = require('../config');
const sendEmail = require('./sendEmail');

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

async function sendVerification(user) {
  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: user._id },
    { $set: { verifyToken: sha256(token), verifyExpires: new Date(Date.now() + 24 * 3600 * 1000) } }
  );
  return sendEmail(
    user.email,
    'Confirm your email for Parcel Swift',
    `Open this link within 24 hours to confirm your email and start booking:\n\n${config.frontendUrl}/verify-email/${token}\n\n` +
      `If you didn't sign up, ignore this email.`
  );
}

module.exports = { sendVerification, sha256 };
