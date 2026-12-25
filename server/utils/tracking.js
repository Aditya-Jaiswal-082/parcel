// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const crypto = require('crypto');

// No 0/O or 1/I/L, so IDs can be read aloud. 31^10 possibilities from a secure source.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

const generateTrackingId = () =>
  `TRK-${Array.from({ length: 10 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('')}`;

// "12 MG Road, Alkapuri, Vadodara, Gujarat 390007, India" -> "Vadodara, Gujarat"
// Returns null when the format isn't recognised, rather than risk showing a street.
function publicArea(address = '') {
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean);
  if (/^india$/i.test(parts.at(-1))) parts.pop();
  const state = parts.at(-1)?.match(/^([A-Za-z &]+?)\s+\d{6}$/);
  return state && parts.length >= 3 ? `${parts.at(-2)}, ${state[1]}` : null;
}

module.exports = { generateTrackingId, publicArea };
