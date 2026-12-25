// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const config = require('../config');
const { getSettings } = require('./settings');
const { straightKm } = require('./areas');

const cache = new Map();
const TTL = 60 * 60 * 1000;

// Works without any outside service: the distance between the two pincodes, with an
// allowance for real roads. Trips inside one pincode count as 2 km.
const byPincode = (a, b) => Math.round(Math.max(2, straightKm(a, b) * 1.35) * 10) / 10;

async function byGoogle(from, to) {
  // "|" separates multiple addresses in this API, and each one is billed
  const clean = (address) => address.replace(/\|/g, ' ');
  const params = new URLSearchParams({ origins: clean(from), destinations: clean(to), units: 'metric', region: 'in', key: config.mapsKey });
  const res = await fetch(`https://maps.googleapis.com/maps/api/distancematrix/json?${params}`, { signal: AbortSignal.timeout(6000) });
  const data = await res.json();
  const element = data.rows?.[0]?.elements?.[0];
  if (data.status !== 'OK' || element?.status !== 'OK') throw new Error(data.status !== 'OK' ? data.status : element?.status);
  return Math.round(element.distance.value / 100) / 10;
}

// from and to: { address, area }. Google gives the exact road distance when a key is set.
// If it fails, or its answer is implausible for these pincodes, we use our own estimate.
async function drivingKm(from, to) {
  const estimate = byPincode(from.area, to.area);
  if (!config.mapsKey || !(await getSettings()).useGoogle) return estimate;
  const key = JSON.stringify([from.address, to.address]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.km;
  let km = estimate;
  try {
    const exact = await byGoogle(from.address, to.address);
    if (exact >= straightKm(from.area, to.area) * 0.4 && exact <= estimate * 3 + 5) km = Math.max(exact, 0.5);
  } catch (err) {
    console.error('Google distance unavailable, using the pincode estimate:', err.message);
  }
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(key, { km, at: Date.now() });
  return km;
}

module.exports = { drivingKm, byPincode };
