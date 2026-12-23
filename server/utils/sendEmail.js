const nodemailer = require('nodemailer');
const config = require('../config');

let transporter;

// Never throws: email is a courtesy and must not fail the request that triggered it.
module.exports = async function sendEmail(to, subject, text) {
  if (!to) return;
  if (!config.emailUser || !config.emailPass) {
    if (!config.isProd && process.env.NODE_ENV !== 'test') console.log(`[email not configured] ${subject}\n${text}`);
    return;
  }
  transporter ??= nodemailer.createTransport({
    service: 'gmail',
    auth: { user: config.emailUser, pass: config.emailPass },
  });
  try {
    await transporter.sendMail({ from: config.emailUser, to, subject, text });
  } catch (err) {
    console.error('Email failed:', err.message);
  }
};
