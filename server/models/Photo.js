// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// Proof photos live in the database, because files saved on Render's free plan disappear at every restart.
// They delete themselves when expiresAt passes.
const schema = new mongoose.Schema({
  deliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Delivery', required: true },
  kind: { type: String, enum: ['pickup', 'drop', 'door', 'return', 'claim', 'prescription'], required: true },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  data: { type: Buffer, required: true, select: false },
  at: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
});
schema.index({ deliveryId: 1, kind: 1, at: -1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Photo', schema);
