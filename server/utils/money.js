// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const crypto = require('crypto');
const QRCode = require('qrcode');
const Payment = require('../models/Payment');
const Earning = require('../models/Earning');
const User = require('../models/User');
const { getSettings } = require('./settings');
const { fail } = require('./areas');

const priceOf = (d) => d.estimatedPrice ?? d.price ?? 0;
const newNote = () => `PS${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

// Everything a UPI app needs. The payee and amount are set here, so the page can't change them.
async function payable(payment) {
  const { payments } = await getSettings();
  if (!payments.upiId) throw fail(409, 'UPI payments are not set up. Contact support.');
  const params = `pa=${encodeURIComponent(payments.upiId)}&pn=${encodeURIComponent(payments.upiName)}&am=${payment.amount.toFixed(2)}&cu=INR&tn=${payment.note}`;
  const link = `upi://pay?${params}`;
  const svg = await QRCode.toString(link, { type: 'svg', margin: 1 });
  return {
    id: payment._id,
    amount: payment.amount,
    drops: payment.drops,
    note: payment.note,
    status: payment.status,
    notFound: !!payment.notFound,
    payee: payments.upiId,
    link,
    qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
  };
}

// Why a prepaid drop can't be used here, or null when it can
function prepaidProblem(order, km, settings, balance) {
  if (balance < 1) return 'You have no prepaid drops';
  if (km > settings.prepaid.maxKm) return `Prepaid drops cover trips up to ${settings.prepaid.maxKm} km`;
  if (!['0-1', '1-3'].includes(order.packageWeight)) return 'Prepaid drops cover parcels up to 3 kg';
  if (order.urgency === 'express' || order.fragile || order.requiresSignature || order.requiresPackaging) return "Prepaid drops don't cover express, fragile, signature or packing";
  return null;
}

async function takeDrop(userId) {
  const r = await User.updateOne({ _id: userId, drops: { $gte: 1 } }, { $inc: { drops: -1 } });
  if (!r.modifiedCount) throw fail(409, 'You have no prepaid drops left');
}
const returnDrop = (userId) => User.updateOne({ _id: userId }, { $inc: { drops: 1 } });

// "source" is unique, so running this twice for one job still pays once
async function earn(agentId, source, label, drops, amount) {
  if (!amount) return;
  await Earning.updateOne({ source }, { $setOnInsert: { agentId, label, drops, amount, at: new Date() } }, { upsert: true });
}

module.exports = { priceOf, newNote, payable, prepaidProblem, takeDrop, returnDrop, earn, Payment };
