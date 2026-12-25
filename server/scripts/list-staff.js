// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Usage: npm run list-staff
// Lists every admin and agent. Sign up used to accept any role, so check for people you don't recognise.
const mongoose = require('mongoose');
const config = require('../config');
const User = require('../models/User');

(async () => {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15_000 });
  const staff = await User.find({ role: { $in: ['admin', 'agent'] } }).sort({ role: 1, createdAt: 1 }).lean();
  console.table(staff.map((u) => ({ role: u.role, name: u.name, email: u.email, twoStep: !!u.totpEnabled, created: u.createdAt?.toISOString() })));
  await mongoose.disconnect();
})().catch((err) => {
  console.error(require('../utils/databaseError')(err));
  process.exit(1);
});
