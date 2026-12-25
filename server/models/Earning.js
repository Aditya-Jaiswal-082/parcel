// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// What we owe an agent: one row per finished route, or per single job outside a route.
const schema = new mongoose.Schema({
  agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  source: { type: String, required: true, unique: true }, // "route:<id>" or "job:<id>", so nothing is paid twice
  label: String,
  drops: Number,
  amount: { type: Number, required: true },
  at: { type: Date, default: Date.now },
  paidAt: { type: Date, default: null },
  ref: String,
});
schema.index({ agentId: 1, paidAt: 1, at: -1 });

module.exports = mongoose.model('Earning', schema);
