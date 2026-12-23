// Address suggestions. The browser asks us and we ask Google, so the key never leaves the server.
const config = require('../config');

const URL_BASE = 'https://places.googleapis.com/v1/';

async function google(path, fields, options = {}) {
  const res = await fetch(URL_BASE + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': config.mapsKey, 'X-Goog-FieldMask': fields },
    signal: AbortSignal.timeout(5000),
  });
  const data = await res.json();
  if (data.error) throw new Error(`Places API: ${data.error.status}`);
  return data;
}

async function suggest(input, sessionToken) {
  const data = await google('places:autocomplete', 'suggestions.placePrediction.placeId,suggestions.placePrediction.text', {
    method: 'POST',
    body: JSON.stringify({ input, sessionToken, includedRegionCodes: ['in'] }),
  });
  return (data.suggestions || [])
    .filter((s) => s.placePrediction)
    .map(({ placePrediction: p }) => ({ id: p.placeId, text: p.text.text }));
}

// The full postal address, including the PIN code
async function fullAddress(id, sessionToken) {
  const data = await google(`places/${encodeURIComponent(id)}?sessionToken=${encodeURIComponent(sessionToken)}`, 'formattedAddress');
  return data.formattedAddress;
}

module.exports = { suggest, fullAddress };
