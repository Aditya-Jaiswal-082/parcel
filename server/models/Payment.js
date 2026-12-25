// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// UPI payments. The customer enters the bank reference, and an admin checks it against the bank account.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: ['delivery', 'pack'], required: true },
  deliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Delivery', default: null },
  drops: Number,
  amount: { type: Number, required: true },
  note: { type: String, required: true },
  status: { type: String, enum: ['waiting', 'submitted', 'confirmed', 'void'], default: 'waiting' },
  ref: String,
  notFound: Boolean,
  at: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});
// One bank reference can pay for one thing only
schema.index({ ref: 1 }, { unique: true, partialFilterExpression: { ref: { $type: 'string' } } });
schema.index({ deliveryId: 1 }, { unique: true, partialFilterExpression: { deliveryId: { $type: 'objectId' } } });
schema.index({ status: 1, updatedAt: 1 });
schema.index({ userId: 1, at: -1 });

module.exports = mongoose.model('Payment', schema);
