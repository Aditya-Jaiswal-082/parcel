const config = require('../config');

const cache = new Map();
const TTL = 60 * 60 * 1000;

class DistanceError extends Error {
  constructor(status, publicMessage) {
    super(publicMessage);
    Object.assign(this, { status, publicMessage, expose: true });
  }
}

// Distance is measured between the written addresses, not coordinates sent by the
// browser, so an order can't be priced for one place and delivered to another.
async function drivingKm(from, to) {
  if (!config.mapsKey) {
    if (config.isProd) throw new DistanceError(503, "We can't work out prices right now. Try again later.");
    return 5; // development without a Google key
  }

  const key = JSON.stringify([from, to]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.km;

  // "|" separates multiple addresses in this API, and each one is billed
  const clean = (address) => address.replace(/\|/g, ' ');
  const params = new URLSearchParams({
    origins: clean(from),
    destinations: clean(to),
    units: 'metric',
    region: 'in',
    key: config.mapsKey,
  });

  let data;
  try {
    const res = await fetch(`https://maps.googleapis.com/maps/api/distancematrix/json?${params}`, {
      signal: AbortSignal.timeout(8000),
    });
    data = await res.json();
  } catch (err) {
    console.error('Distance Matrix request failed:', err.name);
    throw new DistanceError(502, "We can't work out the distance right now. Try again.");
  }
  if (data.status !== 'OK') {
    console.error('Distance Matrix error:', data.status, data.error_message);
    throw new DistanceError(502, "We can't work out the distance right now. Try again.");
  }
  const element = data.rows?.[0]?.elements?.[0];
  if (element?.status !== 'OK') {
    throw new DistanceError(422, "We couldn't find a road route between these addresses. Check them and try again.");
  }

  const km = element.distance.value / 1000;
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(key, { km, at: Date.now() });
  return km;
}

module.exports = { drivingKm };
