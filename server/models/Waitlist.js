// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// People who asked to hear when a pincode opens. Deleted once we have told them.
const schema = new mongoose.Schema({
  pincode: { type: String, required: true },
  email: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});
schema.index({ pincode: 1, email: 1 }, { unique: true });

module.exports = mongoose.model('Waitlist', schema);
