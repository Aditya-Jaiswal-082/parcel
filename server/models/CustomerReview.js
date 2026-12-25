// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// Written by customers about agents. Agents see only their average.
const schema = new mongoose.Schema({
  deliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Delivery', required: true, unique: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  stars: { type: Number, min: 1, max: 5, required: true },
  comment: String,
  at: { type: Date, default: Date.now },
});
schema.index({ agentId: 1 });

module.exports = mongoose.model('CustomerReview', schema);
