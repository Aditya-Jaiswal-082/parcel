// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const { ACTIVE } = require('./deliveryActions');

const HOURS = 48;
const WINDOW = HOURS * 3600e3;
const CARRIED = ACTIVE.filter((s) => s !== 'assigned');

const deliveredAt = (d) => d.deliveredAt || d.statusUpdates?.findLast?.((u) => ['delivered', 'returned'].includes(u.status))?.timestamp;

// From the moment we have the parcel until 48 hours after it was handed over
function claimable(d) {
  if (CARRIED.includes(d.status)) return true;
  const at = ['delivered', 'returned'].includes(d.status) && deliveredAt(d);
  return !!at && Date.now() - new Date(at) < WINDOW;
}

const maskUpi = (id) => (id ? `${id.slice(0, 2)}***@${id.split('@')[1]}` : '');

module.exports = { claimable, maskUpi, WINDOW, CARRIED };
