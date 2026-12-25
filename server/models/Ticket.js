// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  deliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Delivery', default: null },
  topic: { type: String, required: true },
  status: { type: String, enum: ['open', 'answered', 'closed'], default: 'open' },
  messages: [{ _id: false, name: String, staff: Boolean, text: String, at: { type: Date, default: Date.now } }],
  updatedAt: { type: Date, default: Date.now },
});
schema.index({ userId: 1, updatedAt: -1 });
schema.index({ status: 1, updatedAt: -1 });

module.exports = mongoose.model('Ticket', schema);
