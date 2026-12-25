// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// Written by agents about customers. Only admins ever see these.
const schema = new mongoose.Schema({
  deliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Delivery', required: true, unique: true },
  agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  stars: { type: Number, min: 1, max: 5, required: true },
  comment: String,
  at: { type: Date, default: Date.now },
});
schema.index({ customerId: 1 });

module.exports = mongoose.model('AgentReview', schema);
