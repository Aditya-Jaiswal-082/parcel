// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const ServiceArea = require('../models/ServiceArea');
const Waitlist = require('../models/Waitlist');
const sendEmail = require('./sendEmail');
const config = require('../config');
const starter = require('../data/service-areas.json');

const fail = (status, publicMessage, fields) =>
  Object.assign(new Error(publicMessage), { status, publicMessage, fields, expose: true });

// Fills an empty collection from data/service-areas.json the first time the server runs.
// From then on, areas are managed on the admin page.
async function seedAreas() {
  if (await ServiceArea.exists({})) return;
  await ServiceArea.insertMany(starter, { ordered: false }).catch((err) => {
    if (err.code !== 11000) throw err;
  });
  console.log(`Loaded ${starter.length} starter service areas`);
}

const located = (a) => Number.isFinite(a?.lat) && Number.isFinite(a?.lng);

// The area for a pincode, or a clear reason why we can't go there.
async function requireLive(pincode, field) {
  const area = await ServiceArea.findOne({ pincode }).lean();
  if (area?.status === 'live' && located(area)) return area;
  const message =
    area?.status === 'soon'
      ? `We're not in ${area.name} (${pincode}) yet, but we're coming soon`
      : area?.status === 'paused'
        ? `Deliveries in ${area.name} (${pincode}) are paused for now`
        : `We don't deliver to ${pincode} yet`;
  throw fail(422, message, { [field]: message });
}

// Full postal address. The area and city come from our records, not from what was typed.
const compose = (line, area) => `${line}, ${area.name.split(',')[0]}, ${area.city}, ${area.state} ${area.pincode}, India`;

function straightKm(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// Tells everyone waiting for a pincode that it has opened, then forgets their address.
async function announceArea(area) {
  const waiting = await Waitlist.find({ pincode: area.pincode }).limit(500).lean();
  for (const w of waiting) {
    const sent = await sendEmail(
      w.email,
      `Parcel Swift now delivers in ${area.name}`,
      `Good news: we now collect and deliver in ${area.name} (${area.pincode}).\n\nBook your first parcel: ${config.frontendUrl}\n\nYou asked us to tell you once. We won't email you about this again.`
    );
    if (sent.ok) await Waitlist.deleteOne({ _id: w._id });
  }
}

module.exports = { seedAreas, requireLive, compose, straightKm, announceArea, located, fail };
