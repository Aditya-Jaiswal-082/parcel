// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// models/Delivery.js
const mongoose = require('mongoose');

// Schema for status updates
const StatusUpdateSchema = new mongoose.Schema({
  status: {
    type: String,
    enum: [
      'pending',       // New orders
      'created',
      'assigned',
      'picked_up',     // Changed from 'onpickup'
      'in_transit',    // Changed from 'in progress'
      'retry',         // Nobody could take it; goes out again on the next route
      'returning',     // On its way back to the sender
      'returned',
      'delivered',
      'cancelled'
    ]
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  cancelledBy: {
    type: String,
    enum: ['user', 'admin'],
    default: null
  },
  reason: {
    type: String,
    default: null
  },
  notes: String
});

// Main Delivery schema
const DeliverySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // Address fields
  pickupAddress: { type: String, required: true },
  deliveryAddress: { type: String, required: true },
  pickupLocation: {
    lat: Number,
    lng: Number
  },
  deliveryLocation: {
    lat: Number,
    lng: Number
  },

  // Basic delivery info
  description: { type: String, required: true },
  contactNumber: { type: String, required: true },
  deliveryDate: Date,

  // Pricing fields
  price: Number,
  estimatedPrice: Number,
  estimatedDistance: Number,

  // Tracking
  trackingId: {
    type: String,
    required: true,
    unique: true // ✅ This already creates an index — no need to add it below
  },

  // Status
  status: {
    type: String,
    enum: [
      'pending',
      'created',
      'assigned',
      'picked_up',
      'in_transit',
      'retry',         // Nobody could take it; goes out again on the next route
      'returning',     // On its way back to the sender
      'returned',
      'delivered',
      'cancelled'
    ],
    default: 'pending'
  },

  statusUpdates: [StatusUpdateSchema],

  assignedAgent: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // Enhanced fields
  senderName: String,
  recipientName: String,
  recipientContact: String,
  deliveryTime: {
    type: String,
    enum: ['anytime', 'morning', 'afternoon', 'evening'],
    default: 'anytime'
  },
  packageType: {
    type: String,
    enum: ['document', 'electronics', 'clothing', 'food', 'gifts', 'medicine', 'other'],
    default: 'other'
  },
  packageWeight: {
    type: String,
    enum: ['0-1', '1-3', '3-5', '5-10', '10+'],
    default: '0-1'
  },
  urgency: {
    type: String,
    enum: ['standard', 'express'],
    default: 'standard'
  },
  fragile: {
    type: Boolean,
    default: false
  },
  requiresSignature: {
    type: Boolean,
    default: false
  },
  specialInstructions: String,
  additionalInfoPickup: String,
  additionalInfoDelivery: String,

  // Packaging options
  requiresPackaging: {
    type: Boolean,
    default: false
  },
  packagingType: {
    type: String,
    enum: ['small', 'medium', 'large', 'extra-large'],
    default: 'small'
  },

  // Same building delivery
  sameBuildingDelivery: {
    type: Boolean,
    default: false
  },
  pickupUnit: String,
  deliveryUnit: String,

  // Pricing breakdown
  pricingBreakdown: {
    baseCharge: Number,
    distanceCharge: Number,
    weightCharge: Number,
    urgencyCharge: Number,
    fragileCharge: Number,
    signatureCharge: Number,
    packagingCharge: Number,
    sameBuildingDiscount: Number,
    total: Number
  },

  pickupLine: String,
  pickupPincode: String,
  deliveryLine: String,
  deliveryPincode: String,

  // The recipient reads this to the agent, which proves the parcel was handed over
  handoverCode: { type: String, select: false },
  handoverTries: { type: Number, default: 0, select: false },

  // Cash: taken at pickup by an agent, then handed in to the office
  paidAt: Date,
  cashBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cashSettledAt: Date,
  refundedAt: Date,

  // prepaid takes one drop from the customer's balance
  paymentMethod: { type: String, enum: ['cash', 'upi', 'prepaid'], default: 'cash' },
  declaredValue: { type: Number, default: 0 },
  cover: { type: Number, default: 0 }, // the most we pay for loss or damage, fixed at booking
  medicine: { type: String, enum: ['none', 'otc', 'rx'], default: 'none' },
  prescription: { type: String, enum: ['check', 'ok'], default: undefined }, // only for medicine that needs one
  routeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Route', default: null },
  attempts: [{ _id: false, reason: String, note: String, at: Date }],
  deliveredAt: Date,
  customerRated: Boolean,
  agentRated: Boolean,

  problem: { reason: String, note: String, at: Date, open: Boolean },
  rating: { stars: Number, comment: String, at: Date },

  // Sent by the booking page so a double click or retry can't create two orders
  requestId: String,

  // Timestamps
  assignedAt: Date,
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Middleware to auto-update updatedAt before saving
DeliverySchema.pre('save', async function () {
  this.updatedAt = new Date();
});

// ✅ Useful indexes (trackingId removed to avoid duplicate)
DeliverySchema.index({ userId: 1 });
DeliverySchema.index(
  { userId: 1, requestId: 1 },
  { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } }
);
DeliverySchema.index({ assignedAgent: 1 });
DeliverySchema.index({ status: 1 });
DeliverySchema.index({ createdAt: -1 });
DeliverySchema.index({ routeId: 1 });
DeliverySchema.index({ cashBy: 1, cashSettledAt: 1 });

module.exports = mongoose.model('Delivery', DeliverySchema);
