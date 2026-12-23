// The only place prices are decided. The browser shows estimates; this is what is charged.
// The browser asks for them through /rates, /estimate and /quote.
const RATES = {
  base: 25,
  perKm: 10,
  minimum: 30,
  expressShare: 0.5,
  fragile: 25,
  signature: 15,
  sameBuildingDiscount: 10,
  weight: { '0-1': 0, '1-3': 20, '3-5': 40, '5-10': 80, '10+': 150 },
  packaging: { small: 15, medium: 25, large: 40, 'extra-large': 60 },
};

const LABELS = {
  weight: { '0-1': 'Up to 1 kg', '1-3': '1 to 3 kg', '3-5': '3 to 5 kg', '5-10': '5 to 10 kg', '10+': 'Over 10 kg' },
  packaging: {
    small: 'Small: documents, cards',
    medium: 'Medium: books, electronics',
    large: 'Large: clothing, gifts',
    'extra-large': 'Extra large: appliances',
  },
};
const options = (kind) => Object.entries(RATES[kind]).map(([id, charge]) => ({ id, label: LABELS[kind][id], charge }));

// The price list a customer sees
const publicRates = () => {
  const { base, perKm, expressShare, fragile, signature, sameBuildingDiscount } = RATES;
  return { base, perKm, expressPercent: expressShare * 100, fragile, signature, sameBuildingDiscount, weight: options('weight'), packaging: options('packaging') };
};

function priceFor(order, km) {
  const distance = Math.max(km, 0.1);
  const distanceCharge = distance * RATES.perKm;
  const weightCharge = RATES.weight[order.packageWeight];
  const sameBuildingDiscount = order.sameBuildingDelivery ? RATES.sameBuildingDiscount : 0;
  const subtotal = RATES.base + distanceCharge + weightCharge - sameBuildingDiscount;
  const urgencyCharge = order.urgency === 'express' ? Math.round(subtotal * RATES.expressShare) : 0;
  const fragileCharge = order.fragile ? RATES.fragile : 0;
  const signatureCharge = order.requiresSignature ? RATES.signature : 0;
  const packagingCharge = order.requiresPackaging ? RATES.packaging[order.packagingType] : 0;
  const total = Math.round(
    Math.max(RATES.minimum, subtotal + urgencyCharge + fragileCharge + signatureCharge + packagingCharge)
  );
  return {
    baseCharge: RATES.base,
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

module.exports = { priceFor, publicRates };
