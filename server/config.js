// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// All environment settings are read and checked here, once, at startup.
require('dotenv').config({ quiet: true });

const env = process.env.NODE_ENV;
// Render always sets RENDER. There, and anywhere that isn't clearly development or test, production rules apply.
const onRender = Boolean(process.env.RENDER);
const isProd = onRender || (env !== 'development' && env !== 'test');

const jwtSecret = process.env.JWT_SECRET || '';
if (jwtSecret.length < 32) {
  throw new Error(
    'JWT_SECRET must be at least 32 characters. Generate one with: ' +
      `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
  );
}

const list = (value) => (value || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

const LIVE_SITE = 'https://parcelswift.vercel.app';
let frontendUrl = (process.env.FRONTEND_URL || LIVE_SITE).trim().replace(/\/$/, '');
if (onRender && /\/\/(localhost|127\.)/.test(frontendUrl)) {
  console.warn(`FRONTEND_URL is ${frontendUrl}, which only works on your computer. Using ${LIVE_SITE}. Set FRONTEND_URL on Render.`);
  frontendUrl = LIVE_SITE;
}

module.exports = {
  isProd,
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret,
  frontendUrl,
  allowedOrigins: [
    frontendUrl,
    LIVE_SITE,
    ...list(process.env.ALLOWED_ORIGINS),
    // :5000 is what the dev server's proxy presents itself as
    ...(isProd ? [] : ['http://localhost:3000', 'http://localhost:5000']),
  ],
  // The same value on Vercel and here proves that a request came through our website
  originSecret: process.env.ORIGIN_SECRET || '',
  trustProxy: Number(process.env.TRUST_PROXY ?? 1),
  mapsKey: process.env.GOOGLE_MAPS_API_KEY,
  // Brevo sends over HTTPS, which works on Render's free plan. Gmail (SMTP) does not.
  brevoKey: process.env.BREVO_API_KEY,
  emailUser: process.env.EMAIL_USER,
  emailPass: process.env.EMAIL_PASS,
  emailFrom: process.env.EMAIL_FROM || process.env.EMAIL_USER,
  emailProvider:
    process.env.BREVO_API_KEY && (process.env.EMAIL_FROM || process.env.EMAIL_USER)
      ? 'brevo'
      : process.env.EMAIL_USER && process.env.EMAIL_PASS
        ? 'gmail'
        : null,
};
