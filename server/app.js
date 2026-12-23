const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const { apiLimiter } = require('./middleware/limits');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);

app.use(helmet());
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
  if ((origin && !config.allowedOrigins.includes(origin)) || req.get('x-requested-with') !== 'ParcelSwift') {
    return res.status(403).json({ error: 'Request blocked' });
  }
  next();
});

app.use('/api', apiLimiter, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.get('/', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/user', require('./routes/user'));
app.use('/api/delivery', require('./routes/delivery'));
app.use('/api/notifications', require('./routes/notification'));
app.use('/api/places', require('./routes/places'));
app.use('/api/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Details go to the log, never to the client.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.expose && err.status) return res.status(err.status).json({ error: err.publicMessage || 'Invalid request' });
  console.error(`${req.method} ${req.path}:`, err.stack);
  res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
});

module.exports = app;
