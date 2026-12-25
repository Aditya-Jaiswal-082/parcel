// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const visitor = require('./middleware/visitor');
const { apiLimiter } = require('./middleware/limits');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);

app.use(visitor);
app.use(helmet());
// Vercel's network may keep copies of replies unless told not to, so this comes before anything can answer
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(
  cors({
    // Unknown origins simply get no CORS headers, so the browser blocks them.
    origin: (origin, cb) => cb(null, !origin || config.allowedOrigins.includes(origin)),
    credentials: true,
  })
);
app.use(express.json({ limit: '50kb' }));
app.use(cookieParser());

// CSRF: the session is a cookie, so every state-changing request must come from
// our own origin and carry a header that other sites cannot send without CORS approval.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin && !config.allowedOrigins.includes(origin)) {
    console.warn(`Blocked a request from ${origin.slice(0, 100)}. If this is your website, add it to ALLOWED_ORIGINS.`);
    return res.status(403).json({ error: `This address isn't set up for Parcel Swift. Use ${config.frontendUrl}` });
  }
  if (req.get('x-requested-with') !== 'ParcelSwift') {
    return res.status(403).json({ error: 'Request blocked' });
  }
  next();
});

app.use('/api', apiLimiter);

app.get('/', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/user', require('./routes/user'));
app.use('/api/delivery', require('./routes/delivery'));
app.use('/api/photos', require('./routes/photos'));
app.use('/api/claims', require('./routes/claims'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/work', require('./routes/work'));
app.use('/api/notifications', require('./routes/notification'));
app.use('/api/site', require('./routes/site'));
app.use('/api/support', require('./routes/support'));
app.use('/api/places', require('./routes/places'));
app.use('/api/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Details go to the log, never to the client.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That is too large to send' });
  if (err.expose && err.status) return res.status(err.status).json({ error: err.publicMessage || 'Invalid request', ...(err.fields && { fields: err.fields }) });
  console.error(`${req.method} ${req.path}:`, err.stack);
  res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
});

module.exports = app;
