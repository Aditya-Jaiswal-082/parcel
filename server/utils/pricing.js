// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// The only place prices are worked out. The numbers come from the admin's Prices page.
function priceFor(order, km, rates) {
  const distanceCharge = Math.max(km, 0.1) * rates.perKm;
  const weightCharge = rates.weight[order.packageWeight];
  const sameBuildingDiscount = order.sameBuildingDelivery ? rates.sameBuildingDiscount : 0;
  const subtotal = rates.base + distanceCharge + weightCharge - sameBuildingDiscount;
  const urgencyCharge = order.urgency === 'express' ? Math.round((subtotal * rates.expressPercent) / 100) : 0;
  const fragileCharge = order.fragile ? rates.fragile : 0;
  const signatureCharge = order.requiresSignature ? rates.signature : 0;
  const packagingCharge = order.requiresPackaging ? rates.packaging[order.packagingType] : 0;
  const total = Math.round(
    Math.max(rates.minimum, subtotal + urgencyCharge + fragileCharge + signatureCharge + packagingCharge)
  );
  return {
    baseCharge: rates.base,
    distanceCharge: Math.round(distanceCharge),
    weightCharge,
    urgencyCharge,
    fragileCharge,
    signatureCharge,
    packagingCharge,
    sameBuildingDiscount,
    total,
  };
}

const LABELS = {
  weight: { '0-1': 'Up to 1 kg', '1-3': '1 to 3 kg', '3-5': '3 to 5 kg', '5-10': '5 to 10 kg', '10+': 'Over 10 kg' },
  packaging: {
    small: 'Small: documents, cards',
    medium: 'Medium: books, electronics',
    large: 'Large: clothing, gifts',
    'extra-large': 'Extra large: appliances',
  },
};

// The price list a customer sees
function publicRates(rates) {
  const options = (kind) => Object.entries(LABELS[kind]).map(([id, label]) => ({ id, label, charge: rates[kind][id] }));
  const { base, perKm, expressPercent, fragile, signature, sameBuildingDiscount } = rates;
  return { base, perKm, expressPercent, fragile, signature, sameBuildingDiscount, weight: options('weight'), packaging: options('packaging') };
}

module.exports = { priceFor, publicRates };
