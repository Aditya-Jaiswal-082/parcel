// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

// One document, edited by admins on the Prices and rules page.
const schema = new mongoose.Schema(
  { _id: { type: String, default: 'main' }, values: { type: mongoose.Schema.Types.Mixed, default: {} }, updatedAt: Date },
  { minimize: false }
);

module.exports = mongoose.model('Settings', schema);
