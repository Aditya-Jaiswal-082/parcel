const Notification = require('../models/Notification');
const User = require('../models/User');
const sendEmail = require('./sendEmail');

async function notify(userId, message, { type = 'general', deliveryId = null, priority = 'medium' } = {}) {
  if (!userId) return;
  try {
    await Notification.create({ userId, message, type, deliveryId, priority });
  } catch (err) {
    console.error('Notification failed:', err.message);
  }
}

// Runs after the response is sent, so a slow mail server can't hold up a booking.
async function announceNewDelivery(delivery) {
  const { trackingId, pickupAddress, deliveryAddress } = delivery;
  try {
    const staff = await User.find({ role: { $in: ['admin', 'agent'] } }).select('email').lean();
    await Notification.insertMany(
      staff.map((u) => ({
        userId: u._id,
        message: `New delivery ${trackingId}: ${pickupAddress} to ${deliveryAddress}`,
        type: 'delivery',
        deliveryId: delivery._id,
      }))
    );
    const text =
      `A new delivery is waiting to be claimed.\n\nFrom: ${pickupAddress}\nTo: ${deliveryAddress}\n` +
      `Urgency: ${delivery.urgency}\nPrice: Rs ${delivery.estimatedPrice}\nTracking ID: ${trackingId}`;
    for (const u of staff) await sendEmail(u.email, 'New delivery available', text);
  } catch (err) {
    console.error('Announcement failed:', err.message);
  }
}

module.exports = { notify, announceNewDelivery };
