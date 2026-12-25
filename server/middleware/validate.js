// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const mongoose = require('mongoose');
const { z } = require('zod');

// Everything from the client passes through a schema. Because each field must be
// a plain string/number/boolean, query operators such as {"$ne": null} are rejected.
const parse = (key, schema) => (req, res, next) => {
  const result = schema.safeParse(req[key] ?? {});
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) fields[issue.path.join('.') || 'form'] ??= issue.message;
    return res.status(400).json({ error: Object.values(fields)[0], fields });
  }
  if (key === 'query') req.validQuery = result.data; // req.query is read-only in Express 5
  else req[key] = result.data;
  next();
};

const objectId = z.string().refine((v) => /^[a-f\d]{24}$/i.test(v) && mongoose.isValidObjectId(v), 'Invalid ID');

// Use with router.param so malformed IDs never reach a query.
const idParam = (req, res, next, value) =>
  objectId.safeParse(value).success ? next() : res.status(400).json({ error: 'Invalid ID' });

const pincode = z.string('Enter a pincode').trim().regex(/^[1-9]\d{5}$/, 'Enter a 6-digit pincode');
const email = z.string('Enter your email').trim().max(254).pipe(z.email('Enter a valid email'));
const name = z.string('Enter a name').trim().min(1, 'Enter a name').max(80, 'Name is too long');
const password = z
  .string('Enter a password')
  .min(10, 'Use at least 10 characters')
  // bcrypt silently ignores everything after 72 bytes
  .refine((v) => Buffer.byteLength(v) <= 72, 'Password is too long');

const upiId = z.string('Enter your UPI ID').trim().toLowerCase().regex(/^[a-z0-9._-]{2,60}@[a-z][a-z0-9.]{1,30}$/, 'Enter a valid UPI ID, like name@bank');

module.exports = {
  upiId,
  z,
  body: (s) => parse('body', s),
  query: (s) => parse('query', s),
  objectId,
  idParam,
  email,
  pincode,
  name,
  password,
};
