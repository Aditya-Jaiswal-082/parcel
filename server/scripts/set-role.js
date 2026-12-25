// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Usage: npm run set-role -- someone@example.com admin
// Creates the first admin, or changes anyone's role, for people with database access.
const mongoose = require('mongoose');
const config = require('../config');
const User = require('../models/User');

(async () => {
  const [email, role] = process.argv.slice(2);
  if (!email || !['user', 'agent', 'admin'].includes(role)) {
    console.error('Usage: npm run set-role -- <email> <user|agent|admin>');
    process.exit(1);
  }
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15_000 });
  const user = await User.findByEmail(email);
  if (!user) {
    console.error('No account with that email. Sign up on the site first.');
    process.exitCode = 1;
  } else {
    await User.updateOne({ _id: user._id }, { $set: { role }, $inc: { tokenVersion: 1 } });
    console.log(`${user.email}: ${user.role} -> ${role}`);
  }
  await mongoose.disconnect();
})().catch((err) => {
  console.error(require('../utils/databaseError')(err));
  process.exit(1);
});
