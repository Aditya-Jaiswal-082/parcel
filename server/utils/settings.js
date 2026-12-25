// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const Settings = require('../models/Settings');

const DEFAULTS = {
  bookingsOpen: true,
  closedMessage: 'We are not taking bookings right now. Please check back soon.',
  maxDistanceKm: 40,
  maxActivePerCustomer: 5,
  maxActivePerAgent: 5,
  bookingDaysAhead: 30,
  // Shown to customers. Filled in by an admin.
  supportPhone: '',
  supportEmail: '',
  whatsapp: '',
  // Google charges for each lookup, so it stays off until an admin turns it on
  useGoogle: false,
  agentsClaim: true,
  // Who gets alerts by email as well as in the app
  mail: { admins: true, newBookings: true, agents: true, agentJobs: false },
  payments: { cash: true, upiId: '', upiName: 'Parcel Swift' },
  pay: { route: 350, includedDrops: 10, extraDrop: 10, single: 65 },
  prepaid: { maxKm: 8, smallDrops: 30, smallPrice: 1700, largeDrops: 60, largePrice: 3300 },
  coverMax: 2000,
  rates: {
    base: 25,
    perKm: 10,
    minimum: 30,
    expressPercent: 50,
    fragile: 25,
    signature: 15,
    sameBuildingDiscount: 10,
    weight: { '0-1': 0, '1-3': 20, '3-5': 40, '5-10': 80, '10+': 150 },
    packaging: { small: 15, medium: 25, large: 40, 'extra-large': 60 },
  },
};

const merge = (base, over) =>
  Object.fromEntries(
    Object.entries(base).map(([k, v]) => [k, v && typeof v === 'object' ? merge(v, over?.[k] || {}) : over?.[k] ?? v])
  );

let cache = null;

async function getSettings() {
  if (cache && Date.now() - cache.at < 10000) return cache.value;
  const doc = await Settings.findById('main').lean();
  cache = { at: Date.now(), value: merge(DEFAULTS, doc?.values) };
  return cache.value;
}

async function saveSettings(changes) {
  cache = null;
  const next = merge(await getSettings(), changes);
  await Settings.findByIdAndUpdate('main', { values: next, updatedAt: new Date() }, { upsert: true });
  cache = null;
  return next;
}

module.exports = { getSettings, saveSettings, DEFAULTS, clearSettings: () => { cache = null; } };
