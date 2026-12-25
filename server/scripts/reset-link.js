// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Usage: npm run reset-link -- someone@example.com
// Prints a one-time link to choose a new password, for when email isn't set up.
const crypto = require('crypto');
const mongoose = require('mongoose');
const config = require('../config');
const User = require('../models/User');

(async () => {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15_000 });
  const { host, name } = mongoose.connection;
  console.log(`Looking in database "${name}" (${host})`);
  const user = process.argv[2] && (await User.findByEmail(process.argv[2]));
  if (!user) {
    console.error(process.argv[2] ? 'No account with that email in this database. Sign up on the site, or check MONGO_URI in server/.env.' : 'Usage: npm run reset-link -- <email>');
    process.exitCode = 1;
  } else {
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne(
      { _id: user._id },
      { $set: { resetPasswordToken: crypto.createHash('sha256').update(token).digest('hex'), resetPasswordExpires: new Date(Date.now() + 30 * 60 * 1000) } }
    );
    console.log(`${user.name}, role: ${user.role}${user.suspended ? ', paused' : ''}`);
    console.log(`Open this within 30 minutes:\n${config.frontendUrl}/reset-password/${token}`);
  }
  await mongoose.disconnect();
})().catch((err) => {
  console.error(require('../utils/databaseError')(err));
  process.exit(1);
});
