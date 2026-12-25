// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Usage: npm run reset-two-step -- admin@example.com
// For an admin who lost their phone. They set up a new authenticator at the next login.
const mongoose = require('mongoose');
const config = require('../config');
const User = require('../models/User');

(async () => {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15_000 });
  const user = process.argv[2] && (await User.findByEmail(process.argv[2]));
  if (!user) {
    console.error('Usage: npm run reset-two-step -- <email of an existing account>');
    process.exitCode = 1;
  } else {
    await User.updateOne({ _id: user._id }, { $unset: { totpSecret: 1, totpLastStep: 1 }, $set: { totpEnabled: false }, $inc: { tokenVersion: 1 } });
    console.log(`Two-step login reset for ${user.email}`);
  }
  await mongoose.disconnect();
})().catch((err) => {
  console.error(require('../utils/databaseError')(err));
  process.exit(1);
});
