// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Address suggestions. The browser asks us, and we ask the map service, so no key is exposed.
// Google charges for each lookup, so it is used only when an admin turns it on. Otherwise we use Photon, a free service built on OpenStreetMap.
const config = require('../config');
const { getSettings } = require('./settings');

const CENTRE = { lat: 22.3072, lng: 73.1812 };

async function google(input, session) {
  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': config.mapsKey,
      'X-Goog-FieldMask': 'suggestions.placePrediction.text',
    },
    body: JSON.stringify({
      input,
      sessionToken: session,
      includedRegionCodes: ['in'],
      locationBias: { circle: { center: { latitude: CENTRE.lat, longitude: CENTRE.lng }, radius: 40000 } },
    }),
    signal: AbortSignal.timeout(4000),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.status);
  return (data.suggestions || []).filter((s) => s.placePrediction).map((s) => s.placePrediction.text.text);
}

async function photon(input) {
  const params = new URLSearchParams({ q: input, lat: CENTRE.lat, lon: CENTRE.lng, limit: 6, lang: 'en', bbox: '72.9,22.1,73.5,22.55' });
  const res = await fetch(`https://photon.komoot.io/api/?${params}`, {
    headers: { 'User-Agent': 'parcel-booking-app/1.0' },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`Photon answered ${res.status}`);
  const data = await res.json();
  return (data.features || []).map(({ properties: p }) =>
    [p.name, [p.housenumber, p.street].filter(Boolean).join(' '), p.locality, p.district]
      .filter((part, i, all) => part && all.indexOf(part) === i)
      .join(', ')
  );
}

async function suggest(input, session) {
  const paid = config.mapsKey && (await getSettings()).useGoogle;
  let list;
  try {
    list = paid ? await google(input, session) : await photon(input);
  } catch (err) {
    if (!paid) throw err;
    console.error('Google suggestions failed, trying Photon:', err.message);
    list = await photon(input);
  }
  // The city, state and country are added from the pincode, so leave them out here
  const tidy = list.map((t) =>
    t.replace(/(,\s*(Vadodara|Baroda))?(,\s*Gujarat)?(\s+\d{6})?(,\s*India)?$/i, '').trim()
  );
  return [...new Set(tidy)].filter((t) => t.length > 3).slice(0, 5);
}

module.exports = { suggest };
