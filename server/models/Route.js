// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// A day's round for one agent: every pickup, then every drop, in a sensible order.
const schema = new mongoose.Schema({
  name: { type: String, required: true },
  date: { type: String, required: true }, // yyyy-mm-dd
  agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  stops: [{ _id: false, deliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Delivery', required: true }, kind: { type: String, enum: ['pickup', 'drop'] } }],
  status: { type: String, enum: ['open', 'done', 'cancelled'], default: 'open' },
  drops: Number,
  createdAt: { type: Date, default: Date.now },
  doneAt: Date,
});
schema.index({ agentId: 1, date: -1 });
schema.index({ status: 1, date: -1 });

module.exports = mongoose.model('Route', schema);
