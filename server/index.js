// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');
const User = require('./models/User');
const Delivery = require('./models/Delivery');
const CustomerReview = require('./models/CustomerReview');
const explain = require('./utils/databaseError');
const { STATUSES } = require('./utils/deliveryActions');
const { seedAreas } = require('./utils/areas');

if (!config.mongoUri) {
  console.error('MONGO_URI is not set');
  process.exit(1);
}
if (!config.mapsKey && process.env.REACT_APP_GOOGLE_MAPS_API_KEY) console.warn('The Google key has its old name. In server/.env, rename REACT_APP_GOOGLE_MAPS_API_KEY to GOOGLE_MAPS_API_KEY.');
if (config.isProd && config.emailProvider !== 'brevo') console.warn('Set BREVO_API_KEY and EMAIL_FROM to send email from Render.');

// Which database this is, never the password in its address
async function describeDatabase() {
  const { host, name } = mongoose.connection;
  const where = /^(localhost|127\.|::1)/.test(host) ? 'on this computer' : 'online';
  const people = await User.countDocuments();
  console.log(`Database "${name}" ${where} (${host}), ${people} ${people === 1 ? 'account' : 'accounts'}`);
  if (!people) console.log('It has no accounts yet. Sign up on the site, or set MONGO_URI to the database your account is in.');
}

// Early versions used other names for two stages and sometimes left fields out. Safe to run at every start.
async function repairOldRecords() {
  const raw = Delivery.collection;
  await raw.updateMany({ status: 'onpickup' }, { $set: { status: 'picked_up' } });
  await raw.updateMany({ status: 'in progress' }, { $set: { status: 'in_transit' } });
  await raw.updateMany({ $or: [{ status: null }, { status: { $nin: STATUSES } }] }, { $set: { status: 'pending', assignedAgent: null } });
  await raw.updateMany({ statusUpdates: { $not: { $type: 'array' } } }, { $set: { statusUpdates: [] } });
  await raw.updateMany({ attempts: { $exists: true, $not: { $type: 'array' } } }, { $set: { attempts: [] } });
  await raw.updateMany({ createdAt: null }, { $set: { createdAt: new Date() } });
}

// Ratings used to sit inside each delivery. Copies any that are still there, once.
async function moveOldRatings() {
  const old = await Delivery.find({ 'rating.stars': { $gt: 0 }, customerRated: { $ne: true } }).select('userId assignedAgent rating').lean();
  for (const d of old) {
    await CustomerReview.updateOne(
      { deliveryId: d._id },
      { $setOnInsert: { customerId: d.userId, agentId: d.assignedAgent, stars: d.rating.stars, comment: d.rating.comment, at: d.rating.at } },
      { upsert: true }
    );
    await Delivery.updateOne({ _id: d._id }, { $set: { customerRated: true }, $unset: { rating: 1 } });
  }
}

function start() {
  const server = app.listen(config.port, (err) => {
    if (err) {
      console.error(err.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Close the other terminal that is running the server.` : err.message);
      process.exit(1);
    }
    console.log(`Server running on port ${config.port}`);
  });
  // Render reuses connections for longer than Node keeps them open by default, which causes random 502 errors
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 125_000;
  // Render sends SIGTERM on every deploy. Finish the requests in progress first.
  process.once('SIGTERM', () => {
    server.close(() => mongoose.disconnect().finally(() => process.exit(0)));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 20_000).unref();
  });
}

mongoose
  .connect(config.mongoUri, { serverSelectionTimeoutMS: 15_000 })
  .then(seedAreas)
  .then(repairOldRecords)
  .then(moveOldRatings)
  .then(describeDatabase)
  .then(start)
  .catch((err) => {
    console.error(explain(err));
    process.exit(1);
  });
