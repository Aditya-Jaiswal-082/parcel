// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Every alert is stored for the app. The important ones also go out by email.
const Notification = require('../models/Notification');
const User = require('../models/User');
const config = require('../config');
const sendEmail = require('./sendEmail');
const { getSettings } = require('./settings');

// Where the button in the email leads
const pageFor = (role, { path, deliveryId }) => {
  if (path) return path;
  if (role === 'admin') return deliveryId ? `/admin/deliveries?id=${deliveryId}` : '/AdminDashboard';
  return role === 'agent' ? '/agent-route' : '/cart';
};

// Sent in the background: the person who triggered it doesn't wait, and a failure never stops them.
// New bookings have their own switch, because there can be many in a day.
async function mail(people, message, extra) {
  try {
    const { mail: on } = await getSettings();
    const wanted = { admin: extra.booking ? on.newBookings : on.admins, agent: extra.booking ? on.agentJobs : on.agents, user: true };
    for (const u of people) {
      if (!u.email || u.suspended || !wanted[u.role]) continue;
      const subject = message.replace(/\s+/g, ' ').split(/(?<=[a-z0-9]{3})\. /i)[0].slice(0, 90);
      await sendEmail(u.email, subject, `Hello ${u.name},\n\n${message}\n\n${config.frontendUrl}${pageFor(u.role, extra)}`);
    }
  } catch (err) {
    console.error('Alert email failed:', err.message);
  }
}

// mail: false is for alerts that already have an email of their own
async function notify(userId, message, { type = 'general', deliveryId = null, priority = 'medium', ...extra } = {}) {
  if (!userId) return;
  try {
    await Notification.create({ userId, message, type, deliveryId, priority });
    if (extra.mail === false) return;
    const user = await User.findById(userId).select('name email role suspended').lean();
    if (user) mail([user], message, { ...extra, deliveryId });
  } catch (err) {
    console.error('Notification failed:', err.message);
  }
}

async function notifyRole(roles, message, { type = 'general', deliveryId = null, priority = 'medium', ...extra } = {}) {
  try {
    const people = await User.find({ role: { $in: roles }, suspended: { $ne: true } }).select('name email role').lean();
    await Notification.insertMany(people.map((u) => ({ userId: u._id, message, type, deliveryId, priority })));
    if (extra.mail !== false) mail(people, message, { ...extra, deliveryId });
  } catch (err) {
    console.error('Notification failed:', err.message);
  }
}

module.exports = { notify, notifyRole };
