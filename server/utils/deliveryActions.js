// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Every change to a delivery's status happens here. Each one is a single conditional
// update, so two people acting at the same moment can't both succeed.
const Delivery = require('../models/Delivery');
const User = require('../models/User');
const crypto = require('crypto');
const { notify, notifyRole } = require('./notify');
const sendEmail = require('./sendEmail');

const STATUSES = ['pending', 'created', 'assigned', 'picked_up', 'in_transit', 'retry', 'returning', 'returned', 'delivered', 'cancelled'];
const OPEN = ['pending', 'created'];
const NEXT = { assigned: 'picked_up', picked_up: 'in_transit', in_transit: 'delivered', retry: 'in_transit', returning: 'returned' };
const WORDS = {
  pending: 'waiting for an agent',
  created: 'waiting for an agent',
  assigned: 'assigned to an agent',
  picked_up: 'picked up',
  in_transit: 'on its way',
  retry: 'waiting for another try',
  returning: 'on its way back to you',
  returned: 'returned to you',
  delivered: 'delivered',
  cancelled: 'cancelled',
};

const { fail } = require('./areas');
const { getSettings } = require('./settings');
const Photo = require('../models/Photo');
const { earn, returnDrop, Payment } = require('./money');
const { settleRoute } = require('./routes');

const event = (status, by, extra = {}) => ({ status, timestamp: new Date(), updatedBy: by._id, ...extra });

async function mustExist(id) {
  const delivery = await Delivery.findById(id);
  if (!delivery) throw fail(404, 'Delivery not found');
  return delivery;
}

async function tellCustomer(delivery, message) {
  const customer = await User.findById(delivery.userId);
  if (!customer) return; // account was deleted
  await notify(customer._id, message, { type: 'status_update', deliveryId: delivery._id, mail: false });
  sendEmail(customer.email, `Delivery ${delivery.trackingId}`, `Hello ${customer.name},\n\n${message}`);
}

const ACTIVE = ['assigned', 'picked_up', 'in_transit', 'retry', 'returning'];

async function assign(id, agent, by, { routeId = null } = {}) {
  // Agents claiming for themselves are limited. An admin can give someone more.
  if (agent._id.equals(by._id)) {
    const { maxActivePerAgent, agentsClaim } = await getSettings();
    if (!agentsClaim) throw fail(403, 'The office gives out jobs. Wait for your next route.');
    if ((await Delivery.countDocuments({ assignedAgent: agent._id, status: { $in: ACTIVE } })) >= maxActivePerAgent) {
      throw fail(409, `You already have ${maxActivePerAgent} parcels. Finish one before claiming another.`);
    }
  }
  const now = new Date();
  const delivery = await Delivery.findOneAndUpdate(
    { _id: id, assignedAgent: null, status: { $in: OPEN }, prescription: { $ne: 'check' } },
    {
      $set: { routeId, assignedAgent: agent._id, status: 'assigned', assignedAt: now, updatedAt: now },
      $push: { statusUpdates: event('assigned', by) },
    },
    { returnDocument: 'after' }
  );
  if (!delivery) {
    if ((await mustExist(id)).prescription === 'check') throw fail(409, 'Check the prescription before giving this to an agent');
    throw fail(409, 'This delivery is no longer available');
  }
  if (!agent._id.equals(by._id) && !routeId) {
    await notify(agent._id, `You have been assigned delivery ${delivery.trackingId}`, {
      type: 'assignment',
      deliveryId: delivery._id,
      priority: 'high',
    });
  }
  await tellCustomer(delivery, `Your parcel ${delivery.trackingId} is assigned to ${agent.name}, who will collect it soon.`);
  return delivery;
}

// Compares the code the recipient read out. Five wrong tries lock it, and an admin has to step in.
async function checkHandover(id, code) {
  const d = await Delivery.findOneAndUpdate(
    { _id: id, handoverTries: { $not: { $gte: 5 } } },
    { $inc: { handoverTries: 1 } },
    { returnDocument: 'after' }
  ).select('+handoverCode');
  if (!d) throw fail(423, 'Too many wrong codes. Contact the office to finish this delivery.');
  if (!d.handoverCode) return; // booked before codes existed
  const wrong = !crypto.timingSafeEqual(Buffer.from(d.handoverCode), Buffer.from(String(code || '').padEnd(4).slice(0, 4)));
  if (wrong) {
    if (d.handoverTries >= 5) {
      await notifyRole(['admin'], `${d.trackingId}: five wrong handover codes`, { type: 'delivery', deliveryId: d._id, priority: 'high' });
    }
    throw fail(422, "That code isn't right. Ask the recipient to check it.", { code: 'Wrong code' });
  }
}

// The newest photo must have been taken since this step began, so an old one can't be reused.
async function needPhoto(deliveryId, kind, by, since, message) {
  const taken = await Photo.exists({ deliveryId, kind, by: by._id, at: { $gte: since || new Date(0) } });
  if (!taken) throw fail(422, message, { photo: message });
}

// Runs after a parcel reaches an end: pay, route and clean-up.
async function finish(d, status) {
  if (status === 'delivered' && !d.routeId && d.assignedAgent) {
    const { pay } = await getSettings();
    await earn(d.assignedAgent, `job:${d._id}`, `Single job ${d.trackingId}`, 1, pay.single);
  }
  if (['delivered', 'returned', 'cancelled'].includes(status)) {
    // Health details are kept only a week longer
    await Photo.updateMany({ deliveryId: d._id, kind: 'prescription' }, { $set: { expiresAt: new Date(Date.now() + 7 * 864e5) } });
  }
  await settleRoute(d.routeId);
}

async function changeStatus(id, status, by, { notes, cashCollected, code } = {}) {
  const current = await mustExist(id);
  const set = { status, updatedAt: new Date() };

  if (by.role === 'agent') {
    if (!current.assignedAgent?.equals(by._id)) throw fail(403, 'You can only update deliveries assigned to you');
    if (NEXT[current.status] !== status) throw fail(409, `This parcel is ${WORDS[current.status]}, so that step isn't available`);
    if (status === 'picked_up') {
      if (current.prescription === 'check') throw fail(409, "The office hasn't approved the prescription yet");
      await needPhoto(id, 'pickup', by, current.assignedAt, 'Take a photo of the parcel first');
      if (!current.paidAt) {
        if (current.paymentMethod === 'upi') throw fail(422, 'The customer has to pay by UPI first');
        if (!cashCollected) throw fail(422, 'Collect the cash before taking the parcel');
        Object.assign(set, { paidAt: new Date(), cashBy: by._id });
      }
    }
    if (status === 'delivered') {
      await needPhoto(id, 'drop', by, current.assignedAt, 'Take a photo of the parcel at the door first');
      await checkHandover(id, code);
    }
    if (status === 'returned') await needPhoto(id, 'return', by, current.assignedAt, 'Take a photo of the returned parcel first');
  } else if (!['pending', 'created', 'cancelled'].includes(status) && !current.assignedAgent) {
    throw fail(409, 'Assign an agent first');
  }
  if (OPEN.includes(status)) Object.assign(set, { assignedAgent: null, assignedAt: null, routeId: null });
  if (['delivered', 'returned'].includes(status)) set.deliveredAt = new Date();
  if (status === 'delivered' && current.problem?.open) set['problem.open'] = false;

  const delivery = await Delivery.findOneAndUpdate(
    { _id: id, status: current.status, assignedAgent: current.assignedAgent },
    {
      $set: set,
      $push: { statusUpdates: event(status, by, { notes, cancelledBy: status === 'cancelled' ? 'admin' : null }) },
    },
    { returnDocument: 'after' }
  );
  if (!delivery) throw fail(409, 'This delivery was just updated by someone else. Refresh and try again.');
  const extra =
    status === 'in_transit' ? ' The agent will ask the recipient for the 4-digit handover code shown in your booking.' : '';
  await tellCustomer(delivery, `Your parcel ${delivery.trackingId} is now ${WORDS[status]}.${extra}`);
  if (OPEN.includes(status)) await settleRoute(current.routeId);
  else await finish(delivery, status);
  return delivery;
}

// Hands a job back before pickup, so someone else can take it.
async function release(id, by, reason) {
  const { routeId } = await mustExist(id);
  const delivery = await Delivery.findOneAndUpdate(
    { _id: id, assignedAgent: by._id, status: 'assigned' },
    {
      $set: { status: 'pending', assignedAgent: null, assignedAt: null, routeId: null, updatedAt: new Date() },
      $push: { statusUpdates: event('pending', by, { notes: `Released by agent: ${reason}` }) },
    },
    { returnDocument: 'after' }
  );
  if (!delivery) throw fail(409, 'Only a job you have not picked up yet can be released');
  await notifyRole(['admin'], `${by.name} released ${delivery.trackingId}: ${reason}`, { type: 'assignment', deliveryId: delivery._id, priority: 'high' });
  await tellCustomer(delivery, `We're finding a new agent for your parcel ${delivery.trackingId}.`);
  await settleRoute(routeId);
  return delivery;
}

async function reassign(id, agent, by) {
  const before = await Delivery.findOneAndUpdate(
    { _id: id, assignedAgent: { $nin: [null, agent._id] }, status: { $in: ACTIVE } },
    { $set: { assignedAgent: agent._id, assignedAt: new Date(), routeId: null, updatedAt: new Date() } }
  );
  if (!before) throw fail(409, 'Only a parcel in progress can move to a different agent');
  await notify(before.assignedAgent, `Delivery ${before.trackingId} moved to another agent`, { type: 'assignment', deliveryId: id });
  await notify(agent._id, `Delivery ${before.trackingId} was moved to you`, { type: 'assignment', deliveryId: id, priority: 'high' });
  await tellCustomer(before, `Your parcel ${before.trackingId} is now with ${agent.name}.`);
  await settleRoute(before.routeId);
}

const PROBLEMS = {
  no_answer: 'Nobody answered',
  wrong_address: 'The address is wrong',
  refused: 'The parcel was refused',
  damaged: 'The parcel is damaged',
  delay: 'Running late',
  other: 'Something else',
};

async function reportProblem(id, by, reason, note) {
  const delivery = await Delivery.findOneAndUpdate(
    { _id: id, assignedAgent: by._id, status: { $in: ACTIVE } },
    { $set: { problem: { reason, note, at: new Date(), open: true }, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!delivery) throw fail(409, 'You can only report a problem on a parcel you are handling');
  await notifyRole(['admin'], `Problem with ${delivery.trackingId}: ${PROBLEMS[reason]}`, { type: 'delivery', deliveryId: delivery._id, priority: 'high' });
  await tellCustomer(delivery, `There's a delay with your parcel ${delivery.trackingId}: ${PROBLEMS[reason].toLowerCase()}. We're on it.`);
}

const FAILED = { no_answer: 'Nobody answered', wrong_address: 'The address is wrong', refused: 'The recipient refused it' };

// The agent went to the door and couldn't hand it over. The first time is followed by one free
// try on the next route. After that, or if it was refused, the parcel goes back to the sender.
async function failDrop(id, by, reason, note) {
  const current = await mustExist(id);
  if (!current.assignedAgent?.equals(by._id) || current.status !== 'in_transit') throw fail(409, 'Only a parcel you are out delivering can be marked as failed');
  await needPhoto(id, 'door', by, current.attempts.at(-1)?.at || current.assignedAt, 'Take a photo of the door first');
  const back = reason === 'refused' || current.attempts.length >= 1;
  const status = back ? 'returning' : 'retry';
  const delivery = await Delivery.findOneAndUpdate(
    { _id: id, status: 'in_transit', assignedAgent: by._id },
    {
      $set: { status, updatedAt: new Date() },
      $push: { attempts: { reason, note, at: new Date() }, statusUpdates: event(status, by, { notes: `${FAILED[reason]}${note ? `: ${note}` : ''}` }) },
    },
    { returnDocument: 'after' }
  );
  if (!delivery) throw fail(409, 'This delivery was just updated by someone else. Refresh and try again.');
  await notifyRole(['admin'], `${delivery.trackingId}: ${FAILED[reason].toLowerCase()}. ${back ? 'Going back to the sender' : 'Needs a place on the next route'}`, { type: 'delivery', deliveryId: delivery._id, priority: 'high' });
  await tellCustomer(delivery, `We couldn't deliver ${delivery.trackingId}: ${FAILED[reason].toLowerCase()}. ${back ? "We're bringing it back to you." : "We'll try once more on the next route, free of charge."}`);
  await settleRoute(delivery.routeId);
  return delivery;
}

async function cancel(id, by, reason) {
  const current = await mustExist(id);
  const isOwner = current.userId.equals(by._id);
  // Someone else's order looks the same as one that doesn't exist
  if (by.role !== 'admin' && !(by.role === 'user' && isOwner)) throw fail(404, 'Delivery not found');

  const cancelledBy = by.role === 'admin' ? 'admin' : 'user';
  // Once an agent has the parcel, only the office can stop the delivery
  const allowed = cancelledBy === 'admin' ? [...OPEN, ...ACTIVE] : [...OPEN, 'assigned'];
  const delivery = await Delivery.findOneAndUpdate(
    { _id: id, status: { $in: allowed } },
    {
      $set: { status: 'cancelled', updatedAt: new Date() },
      $push: { statusUpdates: event('cancelled', by, { cancelledBy, reason }) },
    },
    { returnDocument: 'after' }
  );
  if (!delivery) throw fail(409, `This parcel is already ${WORDS[current.status]}. Contact support if you need help.`);
  await notify(delivery.assignedAgent, `Delivery ${delivery.trackingId} was cancelled`, {
    type: 'cancellation',
    deliveryId: delivery._id,
    priority: 'high',
  });
  await tellCustomer(delivery, `Your parcel ${delivery.trackingId} was cancelled${cancelledBy === 'admin' ? ' by our team' : ''}.`);
  if (delivery.paymentMethod === 'prepaid') {
    const first = await Delivery.updateOne({ _id: id, refundedAt: null }, { $set: { refundedAt: new Date() } });
    if (first.modifiedCount) await returnDrop(delivery.userId);
  }
  if (!delivery.paidAt) await Payment.updateMany({ deliveryId: id, status: 'waiting' }, { $set: { status: 'void' } });
  await finish(delivery, 'cancelled');
  return delivery;
}

module.exports = { STATUSES, OPEN, ACTIVE, PROBLEMS, FAILED, failDrop, assign, reassign, release, reportProblem, changeStatus, cancel, tellCustomer, fail };
