// All environment settings are read and checked here, once, at startup.
require('dotenv').config({ quiet: true });

const env = process.env.NODE_ENV;
// Anything that isn't explicitly development or test gets production rules.
const isProd = env !== 'development' && env !== 'test';

const jwtSecret = process.env.JWT_SECRET || '';
if (jwtSecret.length < 32) {
  throw new Error(
    'JWT_SECRET must be at least 32 characters. Generate one with: ' +
      `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
  );
}

const list = (value) => (value || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

const frontendUrl = (process.env.FRONTEND_URL || 'https://parcelswift.vercel.app').replace(/\/$/, '');

module.exports = {
  isProd,
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret,
  frontendUrl,
  allowedOrigins: [
    frontendUrl,
    'https://parcelswift.vercel.app',
    ...list(process.env.ALLOWED_ORIGINS),
    // :5000 is what the dev server's proxy presents itself as
    ...(isProd ? [] : ['http://localhost:3000', 'http://localhost:5000']),
  ],
  trustProxy: Number(process.env.TRUST_PROXY ?? 1),
  mapsKey: process.env.GOOGLE_MAPS_API_KEY,
  emailUser: process.env.EMAIL_USER,
  emailPass: process.env.EMAIL_PASS,
};
