// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  deliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Delivery', required: true, unique: true },
  reason: { type: String, enum: ['damaged', 'missing', 'lost'], required: true },
  details: { type: String, required: true },
  asked: { type: Number, required: true },
  limit: { type: Number, required: true },
  upiId: { type: String, required: true, select: false },
  status: { type: String, enum: ['open', 'approved', 'rejected', 'paid'], default: 'open' },
  raisedAt: { type: Date, default: Date.now },
  dueAt: { type: Date, required: true }, // 48 hours after it was raised
  approved: Number,
  answer: String,
  closedAt: Date,
  ref: String,
});
schema.index({ status: 1, dueAt: 1 });
schema.index({ userId: 1, raisedAt: -1 });

module.exports = mongoose.model('Claim', schema);
