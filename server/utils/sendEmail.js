// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const nodemailer = require('nodemailer');
const config = require('../config');

let transporter;
let last = null; // result of the most recent attempt, shown to admins on the System page

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The same words, laid out. Only links to our own site become buttons, so nobody can slip one in.
function asHtml(text) {
  const rows = text.split(/\n{2,}/).map((part) => {
    const link = part.trim();
    if (link.startsWith(`${config.frontendUrl}/`) && !/\s/.test(link)) {
      return `<p style="margin:26px 0"><a href="${esc(link)}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:#156171;color:#ffffff;font-weight:600;text-decoration:none">Open Parcel Swift</a></p>`;
    }
    return `<p style="margin:0 0 16px">${esc(part).replace(/\n/g, '<br>')}</p>`;
  });
  return `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#f2f6f6"><div style="max-width:520px;margin:0 auto;padding:28px;border-radius:12px;background:#ffffff;color:#0c3a46;font:16px/1.55 Arial,sans-serif"><p style="margin:0 0 22px;color:#156171;font-size:18px;font-weight:700">Parcel Swift</p>${rows.join('')}</div></body></html>`;
}

async function viaBrevo(to, subject, text) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': config.brevoKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'Parcel Swift', email: config.emailFrom }, to: [{ email: to }], subject, textContent: text, htmlContent: asHtml(text) }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || `Brevo answered ${res.status}`);
}

async function viaSmtp(to, subject, text) {
  transporter ??= nodemailer.createTransport({
    service: 'gmail',
    auth: { user: config.emailUser, pass: config.emailPass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
  await transporter.sendMail({ from: { name: 'Parcel Swift', address: config.emailFrom }, to, subject, text, html: asHtml(text) });
}

// Never throws: email must not break the request that triggered it.
async function sendEmail(to, subject, text) {
  if (!to) return { ok: false, error: 'No address' };
  if (!config.emailProvider) {
    if (!config.isProd && process.env.NODE_ENV !== 'test') console.log(`[email not configured] ${subject}\n${text}`);
    return { ok: false, error: 'Email is not set up' };
  }
  try {
    await (config.emailProvider === 'brevo' ? viaBrevo : viaSmtp)(to, subject, text);
    last = { ok: true, at: new Date() };
  } catch (err) {
    console.error('Email failed:', err.message);
    last = { ok: false, at: new Date(), error: err.message };
  }
  return last;
}

// Confirmation links can only be demanded while they can actually arrive.
sendEmail.canDeliver = () => !!config.emailProvider && last?.ok !== false;
sendEmail.lastResult = () => last;
module.exports = sendEmail;
