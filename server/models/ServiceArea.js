// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// live: we collect and deliver here. soon: shown as coming soon. paused: temporarily off.
const schema = new mongoose.Schema({
  pincode: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  city: { type: String, default: 'Vadodara' },
  state: { type: String, default: 'Gujarat' },
  lat: Number,
  lng: Number,
  status: { type: String, enum: ['live', 'soon', 'paused'], default: 'live' },
  updatedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('ServiceArea', schema);
