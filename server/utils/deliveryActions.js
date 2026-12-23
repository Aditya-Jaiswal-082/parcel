// Every change to a delivery's status happens here. Each one is a single conditional
// update, so two people acting at the same moment can't both succeed.
const Delivery = require('../models/Delivery');
const User = require('../models/User');
const { notify } = require('./notify');
const sendEmail = require('./sendEmail');

const STATUSES = ['pending', 'created', 'assigned', 'picked_up', 'in_transit', 'delivered', 'cancelled'];
const OPEN = ['pending', 'created'];
const NEXT = { assigned: 'picked_up', picked_up: 'in_transit', in_transit: 'delivered' };
const WORDS = {
  pending: 'waiting for an agent',
  created: 'waiting for an agent',
  assigned: 'assigned to an agent',
  picked_up: 'picked up',
  in_transit: 'on its way',
  delivered: 'delivered',
  cancelled: 'cancelled',
};

const fail = (status, publicMessage) =>
  Object.assign(new Error(publicMessage), { status, publicMessage, expose: true });

const event = (status, by, extra = {}) => ({ status, timestamp: new Date(), updatedBy: by._id, ...extra });

async function mustExist(id) {
  const delivery = await Delivery.findById(id);
  if (!delivery) throw fail(404, 'Delivery not found');
  return delivery;
}

async function tellCustomer(delivery, message) {
  const customer = await User.findById(delivery.userId);
  if (!customer) return; // account was deleted
  await notify(customer._id, message, { type: 'status_update', deliveryId: delivery._id });
  sendEmail(customer.email, `Delivery ${delivery.trackingId}`, `Hello ${customer.name},\n\n${message}`);
}

async function assign(id, agent, by) {
  const now = new Date();
  const delivery = await Delivery.findOneAndUpdate(
    { _id: id, assignedAgent: null, status: { $in: OPEN } },
    {
      $set: { assignedAgent: agent._id, status: 'assigned', assignedAt: now, updatedAt: now },
      $push: { statusUpdates: event('assigned', by) },
    },
    { returnDocument: 'after' }
  );
  if (!delivery) {
    await mustExist(id);
    throw fail(409, 'This delivery is no longer available');
  }
  if (!agent._id.equals(by._id)) {
    await notify(agent._id, `You have been assigned delivery ${delivery.trackingId}`, {
      type: 'assignment',
      deliveryId: delivery._id,
      priority: 'high',
    });
  }
  await tellCustomer(delivery, `Your parcel ${delivery.trackingId} is assigned to ${agent.name}, who will collect it soon.`);
  return delivery;
}

async function changeStatus(id, status, by, notes) {
  const current = await mustExist(id);

  if (by.role === 'agent') {
    if (!current.assignedAgent?.equals(by._id)) throw fail(403, 'You can only update deliveries assigned to you');
    if (NEXT[current.status] !== status) throw fail(409, `This parcel is ${WORDS[current.status]}, so that step isn't available`);
  } else if (['assigned', 'picked_up', 'in_transit', 'delivered'].includes(status) && !current.assignedAgent) {
    throw fail(409, 'Assign an agent first');
  }

  const set = { status, updatedAt: new Date() };
  if (OPEN.includes(status)) Object.assign(set, { assignedAgent: null, assignedAt: null });

  const delivery = await Delivery.findOneAndUpdate(
    { _id: id, status: current.status, assignedAgent: current.assignedAgent },
    {
      $set: set,
      $push: { statusUpdates: event(status, by, { notes, cancelledBy: status === 'cancelled' ? 'admin' : null }) },
    },
    { returnDocument: 'after' }
  );
  if (!delivery) throw fail(409, 'This delivery was just updated by someone else. Refresh and try again.');
  await tellCustomer(delivery, `Your parcel ${delivery.trackingId} is now ${WORDS[status]}.`);
  return delivery;
}

async function cancel(id, by, reason) {
  const current = await mustExist(id);
  const isOwner = current.userId.equals(by._id);
  // Someone else's order looks the same as one that doesn't exist
  if (by.role !== 'admin' && !(by.role === 'user' && isOwner)) throw fail(404, 'Delivery not found');

  const cancelledBy = by.role === 'admin' ? 'admin' : 'user';
  const delivery = await Delivery.findOneAndUpdate(
    { _id: id, status: { $nin: ['delivered', 'cancelled'] } },
    {
      $set: { status: 'cancelled', updatedAt: new Date() },
      $push: { statusUpdates: event('cancelled', by, { cancelledBy, reason }) },
    },
    { returnDocument: 'after' }
  );
  if (!delivery) throw fail(409, `This parcel is already ${WORDS[current.status]}`);
  await notify(delivery.assignedAgent, `Delivery ${delivery.trackingId} was cancelled`, {
    type: 'cancellation',
    deliveryId: delivery._id,
    priority: 'high',
  });
  await tellCustomer(delivery, `Your parcel ${delivery.trackingId} was cancelled${cancelledBy === 'admin' ? ' by our team' : ''}.`);
  return delivery;
}

module.exports = { STATUSES, OPEN, assign, changeStatus, cancel, fail };
