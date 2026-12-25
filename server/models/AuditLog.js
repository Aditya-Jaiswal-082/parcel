// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// What each admin did. Written by the server only, with no route to edit or delete it.
const schema = new mongoose.Schema({
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  adminName: String,
  action: { type: String, required: true },
  at: { type: Date, default: Date.now },
});
schema.index({ at: -1 });

module.exports = mongoose.model('AuditLog', schema);
