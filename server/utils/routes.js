// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const Delivery = require('../models/Delivery');
const Route = require('../models/Route');
const ServiceArea = require('../models/ServiceArea');
const { straightKm, located } = require('./areas');
const { getSettings } = require('./settings');
const { earn } = require('./money');
const { notify, notifyRole } = require('./notify');

// Always goes to the nearest stop next. Pickups come first, because a drop needs its parcel on board.
async function orderStops(deliveries) {
  const areas = new Map((await ServiceArea.find().lean()).map((a) => [a.pincode, a]));
  const far = (a, b) => {
    const [x, y] = [areas.get(a), areas.get(b)];
    return x && y && located(x) && located(y) ? straightKm(x, y) : a === b ? 0 : 50;
  };
  let here = null;
  const visit = (list, kind, pin) => {
    const left = [...list].sort((a, b) => String(a[pin]).localeCompare(String(b[pin])));
    const out = [];
    while (left.length) {
      let best = 0;
      if (here) left.forEach((d, i) => { if (far(here, d[pin]) < far(here, left[best][pin])) best = i; });
      const [d] = left.splice(best, 1);
      here = d[pin];
      out.push({ deliveryId: d._id, kind });
    }
    return out;
  };
  // A parcel being tried again was collected on an earlier route
  const pickups = visit(deliveries.filter((d) => d.status !== 'retry'), 'pickup', 'pickupPincode');
  return [...pickups, ...visit(deliveries, 'drop', 'deliveryPincode')];
}

// Closes a route once nothing on it is left to do, and works out the pay.
async function settleRoute(routeId, { force } = {}) {
  if (!routeId) return null;
  const parcels = await Delivery.find({ routeId }).select('status').lean();
  const busy = parcels.filter((d) => ['assigned', 'picked_up', 'in_transit'].includes(d.status)).length;
  if (busy && !force) return null;
  const drops = parcels.filter((d) => ['delivered', 'retry', 'returning', 'returned'].includes(d.status)).length;
  const route = await Route.findOneAndUpdate(
    { _id: routeId, status: 'open' },
    { $set: { status: drops ? 'done' : 'cancelled', drops, doneAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!route || !drops) return route;
  const { pay } = await getSettings();
  const amount = pay.route + Math.max(0, drops - pay.includedDrops) * pay.extraDrop;
  await earn(route.agentId, `route:${route._id}`, route.name, drops, amount);
  await notify(route.agentId, `Route finished: ${route.name}. You earned ₹${amount}.`, { type: 'system', path: '/agent-earnings' });
  await notifyRole(['admin'], `Route finished: ${route.name}, ${drops} drops`, { type: 'system', path: '/admin/agents' });
  return route;
}

module.exports = { orderStops, settleRoute };
