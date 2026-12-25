// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');

const secret = ['password', 'verifyToken', 'verifyExpires', 'totpSecret', 'totpLastStep', 'resetPasswordToken', 'resetPasswordExpires', 'tokenVersion', '__v'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    phone: String,
    suspended: { type: Boolean, default: false },
    drops: { type: Number, default: 0, min: 0 }, // prepaid deliveries left
    addresses: [{ _id: false, label: String, pincode: String, line: String, note: String }],
    // Never loaded unless a query asks for it with .select('+password')
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'agent', 'admin'], default: 'user' },
    createdAt: { type: Date, default: Date.now },
    // Raised to sign the user out on every device
    tokenVersion: { type: Number, default: 0 },
    // Missing on accounts made before this check existed; those count as confirmed
    emailVerified: Boolean,
    verifyToken: { type: String, select: false },
    verifyExpires: { type: Date, select: false },
    // Authenticator app, required for admins
    totpEnabled: { type: Boolean, default: false },
    totpSecret: { type: String, select: false },
    totpLastStep: { type: Number, select: false },
    // SHA-256 of the emailed token, so a database leak can't be used to reset passwords
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  {
    toJSON: {
      transform: (doc, ret) => {
        for (const key of secret) delete ret[key];
        return ret;
      },
    },
  }
);

// Accounts created before emails were lowercased may hold capitals,
// so look for the exact address first and then ignore case.
userSchema.statics.findByEmail = async function (email, select = '') {
  return (
    (await this.findOne({ email }).select(select)) ||
    (await this.findOne({ email }).collation({ locale: 'en', strength: 2 }).select(select))
  );
};

module.exports = mongoose.model('User', userSchema);
