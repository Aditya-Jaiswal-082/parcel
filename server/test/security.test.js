// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Each test replays an attack that worked against the original API.
// Needs a throwaway MongoDB: TEST_MONGO_URI=mongodb://127.0.0.1:27017/parcelswift_test npm test
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-1234';
delete process.env.GOOGLE_MAPS_API_KEY;

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const config = require('../config');
config.mapsKey = undefined; // never call Google from tests
const app = require('../app');
const User = require('../models/User');
const Delivery = require('../models/Delivery');
const ServiceArea = require('../models/ServiceArea');
const Settings = require('../models/Settings');
const Waitlist = require('../models/Waitlist');
const Ticket = require('../models/Ticket');
const AuditLog = require('../models/AuditLog');
const { seedAreas } = require('../utils/areas');
const { clearSettings, saveSettings } = require('../utils/settings');
const totp = require('../utils/totp');
const Notification = require('../models/Notification');

const PASS = 'correct-horse-battery';
let ipCounter = 0;

function client() {
  const agent = request.agent(app);
  const ip = `10.0.${(ipCounter >> 8) & 255}.${ipCounter++ & 255}`;
  const call = (method) => (url, data) => {
    const r = agent[method](url).set('X-Requested-With', 'ParcelSwift').set('X-Forwarded-For', ip);
    return data === undefined ? r : r.send(data);
  };
  return Object.fromEntries(['get', 'post', 'patch', 'delete'].map((m) => [m, call(m)]));
}

// The smallest thing our checks accept as a JPEG, with a hidden location inside like a phone adds
const jpeg = () => Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 14]), Buffer.from('Exif GPS 22.'),
  Buffer.from([0xff, 0xc0, 0, 11, 8, 0, 20, 0, 20, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0]),
  Buffer.alloc(120, 7), Buffer.from([0xff, 0xd9]), Buffer.from('<script>hidden</script>'),
]);
const snap = (c, id, kind, data = jpeg()) => c.post(`/api/photos/${id}/${kind}`).set('Content-Type', 'image/jpeg').send(data);
const codeOf = async (id) => (await Delivery.findById(id).select('+handoverCode')).handoverCode;

const setRules = async (values) => { await saveSettings(values); clearSettings(); };

const secretOf = async (c) => totp.open((await User.findById(c.id).select('+totpSecret')).totpSecret);

async function person(role = 'user') {
  const c = client();
  const email = `${role}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const res = await c.post('/api/auth/register', { name: `Test ${role}`, email, password: PASS });
  assert.equal(res.status, 201);
  c.id = res.body.user.id;
  c.email = email;
  await User.updateOne({ _id: c.id }, { role, emailVerified: true });
  if (role === 'admin') {
    c.key = (await c.post('/api/auth/two-step/setup', {})).body.key;
    c.secret = await secretOf(c);
    const ok = await c.post('/api/auth/two-step/verify', { code: totp.codeAt(c.secret, totp.currentStep()) });
    assert.equal(ok.status, 200);
  }
  return c;
}

const order = (extra = {}) => ({
  pickupLine: '12 MG Road',
  pickupPincode: '390007',
  deliveryLine: '4 Station Road',
  deliveryPincode: '390007',
  description: 'Books',
  contactNumber: '9876543210',
  senderName: 'Asha',
  recipientName: 'Ravi',
  recipientContact: '9123456780',
  deliveryDate: new Date(Date.now() + 864e5).toISOString().slice(0, 10),
  expectedTotal: 45, // 25 base + 2 km x 10
  requestId: crypto.randomUUID(),
  ...extra,
});

async function book(c, extra) {
  const res = await c.post('/api/delivery/create', order(extra));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
}

before(async () => {
  const uri = process.env.TEST_MONGO_URI;
  assert.match(uri || '', /test/, 'TEST_MONGO_URI must point at a database with "test" in its name');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  await Promise.all([User.init(), Delivery.init(), Notification.init(), ServiceArea.init(), Waitlist.init()]);
});
beforeEach(async () => {
  await Promise.all([Delivery, Notification, ServiceArea, Settings, Waitlist, Ticket].map((M) => M.deleteMany()));
  clearSettings();
  await seedAreas();
});
after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

test('sign up cannot create an admin', async () => {
  const c = client();
  const res = await c.post('/api/auth/register', { name: 'Eve', email: 'eve@example.com', password: PASS, role: 'admin' });
  assert.equal(res.body.user.role, 'user');
  assert.equal((await c.get('/api/admin/users')).status, 403);
});

test('an admin password alone opens nothing', async () => {
  const admin = await person('admin');
  const thief = client();
  const login = await thief.post('/api/auth/login', { email: admin.email, password: PASS });
  assert.equal(login.body.user.step, 'code');
  for (const url of ['/api/admin/users', '/api/delivery/all', '/api/user/me', '/api/notifications', `/api/delivery/user/${admin.id}`]) {
    assert.equal((await thief.get(url)).status, 403, url);
  }
  assert.equal((await thief.post('/api/auth/two-step/setup', {})).status, 403);
  // The code the real admin just used can't be replayed
  assert.equal((await thief.post('/api/auth/two-step/verify', { code: totp.codeAt(admin.secret, totp.currentStep() - 1) })).status, 401);
  let last;
  for (let i = 0; i < 6; i++) last = await thief.post('/api/auth/two-step/verify', { code: '000000' });
  assert.equal(last.status, 429);
  await User.updateOne({ _id: admin.id }, { $unset: { totpLastStep: 1 } });
  const raw = await User.findById(admin.id).select('+totpSecret').lean();
  assert.ok(!raw.totpSecret.includes(admin.key));
});

test('authenticator codes match the published test vector', () => {
  assert.equal(totp.codeAt(Buffer.from('12345678901234567890'), 1), '287082');
});

test('booking and promotion need a confirmed email', async (t) => {
  Object.assign(config, { emailProvider: 'brevo', brevoKey: 'k', emailFrom: 'x@example.com' });
  t.after(() => { config.emailProvider = null; });
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true }));
  const [p, admin] = [await person(), await person('admin')];
  const token = 'a'.repeat(64);
  await User.updateOne({ _id: p.id }, {
    emailVerified: false,
    verifyToken: crypto.createHash('sha256').update(token).digest('hex'),
    verifyExpires: new Date(Date.now() + 1e6),
  });
  assert.equal((await p.post('/api/delivery/create', order())).status, 403);
  assert.equal((await admin.patch(`/api/admin/user/${p.id}`, { role: 'admin' })).status, 409);
  assert.equal((await client().post('/api/auth/verify-email/wrong', {})).status, 400);
  assert.equal((await client().post(`/api/auth/verify-email/${token}`, {})).status, 200);
  await book(p);
});

test('address suggestions need a login and never expose the key', async (t) => {
  const p = await person();
  const session = crypto.randomUUID();
  const url = `/api/places/suggest?q=alkapuri&session=${session}`;
  assert.equal((await client().get(url)).status, 401);
  config.mapsKey = 'super-secret-key';
  await setRules({ useGoogle: true });
  t.after(() => { config.mapsKey = undefined; });
  let reply = { suggestions: [{ placePrediction: { placeId: 'abcdefghijkl', text: { text: 'Alkapuri, Vadodara, Gujarat, India' } } }] };
  t.mock.method(globalThis, 'fetch', async () => ({ json: async () => reply }));
  assert.deepEqual((await p.get(url)).body, { items: ['Alkapuri'] });
  reply = { error: { status: 'PERMISSION_DENIED', message: 'super-secret-key' } };
  const failed = await p.get(url);
  assert.ok(failed.status === 200 && !JSON.stringify(failed.body).includes('super-secret-key'));
});

test('login rejects query operators', async () => {
  const c = client();
  assert.equal((await c.post('/api/auth/login', { email: { $ne: null }, password: PASS })).status, 400);
  assert.equal((await c.post('/api/auth/forgot-password', { email: { $gt: '' } })).status, 400);
});

test('login does not reveal which emails exist', async () => {
  const p = await person();
  const a = await client().post('/api/auth/login', { email: p.email, password: 'wrong-password' });
  const b = await client().post('/api/auth/login', { email: 'nobody@example.com', password: 'wrong-password' });
  assert.deepEqual([a.status, a.body], [b.status, b.body]);
  assert.equal(a.status, 401);
});

test('repeated failed logins are blocked', async () => {
  const p = await person();
  const c = client();
  let last;
  for (let i = 0; i < 11; i++) last = await c.post('/api/auth/login', { email: p.email, password: 'wrong-password' });
  assert.equal(last.status, 429);
});

test('session is an HttpOnly cookie and the token is never in the body', async () => {
  const p = await person();
  const res = await client().post('/api/auth/login', { email: p.email, password: PASS });
  assert.match(res.headers['set-cookie'][0], /HttpOnly/);
  assert.match(res.headers['set-cookie'][0], /SameSite=Lax/);
  assert.equal(res.body.token, undefined);
});

test('forged tokens are refused', async () => {
  const p = await person('admin');
  for (const token of [
    jwt.sign({ id: p.id, v: 0 }, 'wrong-secret'),
    jwt.sign({ id: p.id, v: 0 }, '', { algorithm: 'none' }),
  ]) {
    const res = await request(app).get('/api/admin/users').set('Cookie', `ps_session=${token}`);
    assert.equal(res.status, 401);
  }
});

test('cross-site requests are blocked', async () => {
  const p = await person();
  const evil = await p.post('/api/auth/logout-all').set('Origin', 'https://evil.example');
  assert.equal(evil.status, 403);
  const noHeader = await request(app).post('/api/auth/login').send({ email: p.email, password: PASS });
  assert.equal(noHeader.status, 403);
  const cors = await request(app).get('/').set('Origin', 'https://evil.example');
  assert.equal(cors.headers['access-control-allow-origin'], undefined);
});

test('reset tokens are stored hashed, work once, and end other sessions', async () => {
  const p = await person();
  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne({ _id: p.id }, {
    resetPasswordToken: crypto.createHash('sha256').update(token).digest('hex'),
    resetPasswordExpires: new Date(Date.now() + 1e6),
  });
  const stored = await User.findById(p.id).select('+resetPasswordToken');
  assert.equal((await client().post(`/api/auth/reset-password/${stored.resetPasswordToken}`, { password: PASS })).status, 400);
  assert.equal((await client().post(`/api/auth/reset-password/${token}`, { password: 'short' })).status, 400);
  assert.equal((await client().post(`/api/auth/reset-password/${token}`, { password: 'a-brand-new-password' })).status, 200);
  assert.equal((await client().post(`/api/auth/reset-password/${token}`, { password: 'another-password-x' })).status, 400);
  assert.equal((await p.get('/api/auth/me')).status, 401);
  assert.equal((await client().post('/api/auth/login', { email: p.email, password: 'a-brand-new-password' })).status, 200);
});

test('forgot password stores a hash', async () => {
  const p = await person();
  assert.equal((await client().post('/api/auth/forgot-password', { email: p.email })).status, 200);
  await new Promise((r) => setTimeout(r, 150));
  const u = await User.findById(p.id).select('+resetPasswordToken');
  assert.match(u.resetPasswordToken, /^[a-f0-9]{64}$/);
});

test('old accounts with capitals in the email can still log in', async () => {
  const bcrypt = require('bcryptjs');
  await User.create({ name: 'Old', email: 'Old.User@Example.com', password: await bcrypt.hash('oldpass', 10) });
  const res = await client().post('/api/auth/login', { email: 'old.user@example.com', password: 'oldpass' });
  assert.equal(res.status, 200);
});

test('the server sets the price, whatever the browser sends', async () => {
  const p = await person();
  const cheap = await p.post('/api/delivery/create', order({ expectedTotal: 1, estimatedPrice: 1, price: 1 }));
  assert.equal(cheap.status, 409);
  assert.equal(cheap.body.breakdown.total, 45);
  const ok = await book(p, { price: 1, estimatedPrice: 1, status: 'delivered' });
  const d = await Delivery.findById(ok.deliveryId);
  assert.deepEqual([d.price, d.status], [45, 'pending']);
});

test('orders belong to the person who made them, and are not duplicated', async () => {
  const [a, b] = [await person(), await person()];
  const requestId = crypto.randomUUID();
  const first = await book(a, { userId: b.id, requestId });
  assert.equal((await Delivery.findById(first.deliveryId)).userId.toString(), a.id);
  const again = await a.post('/api/delivery/create', order({ requestId }));
  assert.deepEqual([again.status, again.body.trackingId], [200, first.trackingId]);
  assert.equal(await Delivery.countDocuments(), 1);
});

test('Google distance is used when sensible, and bookings survive when it fails', async (t) => {
  const p = await person();
  config.mapsKey = 'test-key';
  await setRules({ useGoogle: true });
  t.after(() => { config.mapsKey = undefined; });
  const asked = [];
  let metres = 6400;
  let status = 'OK';
  t.mock.method(globalThis, 'fetch', async (url) => {
    asked.push(new URL(url));
    return { json: async () => ({ status, rows: [{ elements: [{ status: 'OK', distance: { value: metres } }] }] }) };
  });
  const quote = async (line) => (await p.post('/api/delivery/quote', order({ pickupLine: line, deliveryPincode: '390002' }))).body.distanceKm;
  assert.equal(await quote('Shop 1 | Delhi | Mumbai'), 6.4);
  assert.ok(!asked[0].searchParams.get('origins').includes('|'));
  metres = 900000; // an address that Google places in another state
  const estimate = await quote('Shop 2, somewhere odd');
  assert.ok(estimate > 2 && estimate < 6, String(estimate));
  status = 'REQUEST_DENIED';
  assert.equal(await quote('Shop 3, key is broken'), estimate);
});

test('only live pincodes can be booked, whatever the browser sends', async () => {
  const p = await person();
  const tryIt = async (extra) => (await p.post('/api/delivery/create', order(extra))).status;
  assert.equal(await tryIt({ deliveryPincode: '110001' }), 422);
  assert.equal(await tryIt({ pickupPincode: '391410' }), 422); // coming soon
  assert.equal(await tryIt({ deliveryPincode: { $ne: null } }), 400);
  await ServiceArea.updateOne({ pincode: '390002' }, { status: 'paused' });
  assert.equal(await tryIt({ deliveryPincode: '390002' }), 422);
  assert.equal((await client().post('/api/delivery/estimate', { from: '390007', to: '110001', packageWeight: '0-1', express: false })).status, 422);
  assert.equal(await Delivery.countDocuments(), 0);
});

test('admin controls take effect: pause, prices, distance, date and number of parcels', async () => {
  const [admin, p] = [await person('admin'), await person()];
  const save = (v) => admin.patch('/api/admin/settings', v);
  assert.equal((await p.patch('/api/admin/settings', { bookingsOpen: false })).status, 403);
  await save({ bookingsOpen: false, closedMessage: 'Closed for Diwali' });
  assert.deepEqual([(await p.post('/api/delivery/create', order())).body.error], ['Closed for Diwali']);
  await save({ bookingsOpen: true, rates: undefined, maxActivePerCustomer: 1, bookingDaysAhead: 5 });
  const far = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
  assert.equal((await p.post('/api/delivery/create', order({ deliveryDate: far }))).status, 422);
  await book(p);
  assert.equal((await p.post('/api/delivery/create', order())).status, 409);
  await save({ maxDistanceKm: 3 });
  assert.equal((await p.post('/api/delivery/quote', order({ deliveryPincode: '390025' }))).status, 422);
  const { rates } = (await admin.get('/api/admin/settings')).body;
  await save({ rates: { ...rates, base: 100 } });
  assert.equal((await p.post('/api/delivery/quote', order())).body.breakdown.total, 120);
  assert.equal((await save({ rates: { ...rates, base: -500 } })).status, 400);
  assert.ok((await AuditLog.countDocuments({ action: /Paused bookings/ })) >= 1);
});

test('opening a pincode needs a map position, and tells the waitlist once', async (t) => {
  const admin = await person('admin');
  const v = client();
  assert.equal((await v.post('/api/site/waitlist', { pincode: '390007', email: 'a@example.com' })).status, 409);
  for (let i = 0; i < 2; i++) assert.equal((await v.post('/api/site/waitlist', { pincode: '391760', email: 'a@example.com' })).status, 200);
  const list = (await admin.get('/api/admin/areas')).body;
  assert.deepEqual(list.requested, [{ pincode: '391760', waiting: 1 }]);
  assert.ok(!JSON.stringify(await v.get('/api/site').then((r) => r.body)).includes('a@example.com'));
  const area = { pincode: '391760', name: 'Waghodia', status: 'live' };
  assert.equal((await admin.post('/api/admin/areas', { areas: [area] })).status, 422);
  Object.assign(config, { emailProvider: 'brevo', brevoKey: 'k', emailFrom: 'x@example.com' });
  t.after(() => { config.emailProvider = null; });
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; });
  assert.equal((await admin.post('/api/admin/areas', { areas: [{ ...area, lat: 22.3, lng: 73.4 }] })).status, 200);
  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual(sent.map((m) => m.to[0].email), ['a@example.com']);
  assert.equal(await Waitlist.countDocuments(), 0);
});

test('delivery needs the recipient’s code; the agent never receives it; guessing locks', async () => {
  const [p, agent, admin] = [await person(), await person('agent'), await person('admin')];
  const { deliveryId } = await book(p);
  const mine = (await p.get(`/api/delivery/user/${p.id}`)).body[0];
  assert.ok(!('handoverCode' in mine)); // never in a list, only when asked for
  const { code: shown } = (await p.post(`/api/delivery/code/${deliveryId}`, {})).body;
  assert.match(shown, /^\d{4}$/);
  for (const c of [agent, await person()]) assert.equal((await c.post(`/api/delivery/code/${deliveryId}`, {})).status, 404);
  assert.ok(!('handoverCode' in (await admin.get(`/api/admin/delivery/${deliveryId}`)).body));
  assert.equal((await admin.post(`/api/admin/delivery/${deliveryId}/code`, {})).body.code, shown);
  assert.ok(await AuditLog.exists({ action: /handover code/ }));
  const seen = [JSON.stringify((await agent.get('/api/delivery/unassigned')).body)];
  await agent.patch(`/api/delivery/claim/${deliveryId}`);
  seen.push(JSON.stringify((await agent.get(`/api/delivery/assigned/${agent.id}`)).body), JSON.stringify((await client().get(`/api/delivery/track/${mine.trackingId}`)).body));
  for (const s of seen) assert.ok(!s.includes('handoverCode'));
  const set = (body) => agent.patch(`/api/delivery/update-status/${deliveryId}`, body);
  assert.equal((await set({ newStatus: 'picked_up', cashCollected: true })).status, 422); // no photo
  assert.equal((await snap(agent, deliveryId, 'pickup')).status, 201);
  assert.equal((await set({ newStatus: 'picked_up' })).status, 422); // no cash
  assert.equal((await set({ newStatus: 'picked_up', cashCollected: true })).status, 200);
  assert.equal((await p.patch(`/api/delivery/cancel/${deliveryId}`, {})).status, 409); // too late for the customer
  await set({ newStatus: 'in_transit' });
  assert.equal((await set({ newStatus: 'delivered', code: shown })).status, 422); // right code, no photo
  await snap(agent, deliveryId, 'drop');
  const wrong = shown === '1111' ? '2222' : '1111';
  for (let i = 0; i < 5; i++) assert.equal((await set({ newStatus: 'delivered', code: wrong })).status, 422);
  assert.equal((await set({ newStatus: 'delivered', code: shown })).status, 423);
  // The office resolving the problem gives the agent a fresh set of tries
  await agent.post(`/api/delivery/problem/${deliveryId}`, { reason: 'other', note: '' });
  assert.equal((await admin.patch(`/api/admin/delivery/${deliveryId}/resolve`, { message: '' })).status, 200);
  assert.equal((await set({ newStatus: 'delivered', code: wrong })).status, 422);
  assert.equal((await set({ newStatus: 'delivered', code: shown })).status, 200);
});

test('cash is tracked until the office receives exactly that amount', async () => {
  const [p, agent, admin] = [await person(), await person('agent'), await person('admin')];
  const { deliveryId } = await book(p);
  await agent.patch(`/api/delivery/claim/${deliveryId}`);
  await snap(agent, deliveryId, 'pickup');
  await agent.patch(`/api/delivery/update-status/${deliveryId}`, { newStatus: 'picked_up', cashCollected: true });
  const settle = (c, amount) => c.post(`/api/admin/agents/${agent.id}/settle`, { amount });
  assert.equal((await settle(agent, 45)).status, 403);
  assert.equal((await settle(admin, 40)).status, 409);
  assert.equal((await settle(admin, 45)).status, 200);
  assert.equal((await settle(admin, 45)).status, 409);
  await admin.patch(`/api/admin/delivery/${deliveryId}/status`, { status: 'cancelled', note: 'Damaged' });
  assert.equal((await admin.get('/api/admin/overview')).body.refunds.length, 1);
  assert.equal((await admin.patch(`/api/admin/delivery/${deliveryId}/refunded`, {})).status, 200);
});

test('release, problems, moving agents and ratings belong to the right people', async () => {
  const [p, other, a, b, admin] = [await person(), await person(), await person('agent'), await person('agent'), await person('admin')];
  const { deliveryId } = await book(p);
  await a.patch(`/api/delivery/claim/${deliveryId}`);
  assert.equal((await b.patch(`/api/delivery/release/${deliveryId}`, { reason: 'mine now' })).status, 409);
  assert.equal((await b.post(`/api/delivery/problem/${deliveryId}`, { reason: 'other' })).status, 409);
  assert.equal((await a.patch(`/api/delivery/release/${deliveryId}`, { reason: 'Flat tyre' })).status, 200);
  await a.patch(`/api/delivery/claim/${deliveryId}`);
  assert.equal((await a.post(`/api/delivery/problem/${deliveryId}`, { reason: 'no_answer' })).status, 200);
  assert.equal((await admin.get('/api/admin/overview')).body.problems.length, 1);
  assert.equal((await admin.patch(`/api/admin/delivery/${deliveryId}/resolve`, { message: 'Try again at 5' })).status, 200);
  assert.equal((await admin.patch(`/api/admin/delivery/${deliveryId}/agent`, { agentId: b.id })).status, 200);
  assert.equal((await a.get(`/api/delivery/assigned/${a.id}`)).body.length, 0);
  const rate = (c) => c.post(`/api/delivery/rate/${deliveryId}`, { stars: 5 });
  assert.equal((await rate(p)).status, 409);
  await admin.patch(`/api/admin/delivery/${deliveryId}/status`, { status: 'delivered' });
  assert.equal((await rate(other)).status, 409);
  assert.equal((await rate(p)).status, 200);
  assert.equal((await rate(p)).status, 409);
});

test('support conversations are private, and only attach your own deliveries', async () => {
  const [p, other, admin] = [await person(), await person(), await person('admin')];
  const { deliveryId } = await book(p);
  assert.equal((await other.post('/api/support', { topic: 'late', text: 'Where is it?', deliveryId })).status, 404);
  const t = (await p.post('/api/support', { topic: 'late', text: 'Where is it?', deliveryId })).body;
  assert.equal((await other.get('/api/support')).body.length, 0);
  assert.equal((await other.post(`/api/support/${t._id}/reply`, { text: 'let me in' })).status, 404);
  assert.equal((await other.get('/api/admin/tickets')).status, 403);
  await admin.post(`/api/admin/tickets/${t._id}`, { text: 'On its way now' });
  assert.equal((await p.get('/api/support')).body[0].messages[1].staff, true);
});

test('paused accounts are out at once; admins cannot take over other admins', async () => {
  const [admin, second, p] = [await person('admin'), await person('admin'), await person()];
  assert.equal((await admin.patch(`/api/admin/user/${p.id}`, { suspended: true })).status, 200);
  assert.equal((await p.get('/api/auth/me')).status, 401);
  assert.equal((await client().post('/api/auth/login', { email: p.email, password: PASS })).status, 403);
  assert.equal((await admin.post(`/api/admin/user/${second.id}/reset-link`, {})).status, 403);
  assert.equal((await admin.patch(`/api/admin/user/${admin.id}`, { suspended: true })).status, 400);
  const invite = await admin.post('/api/admin/users', { name: 'New Agent', email: `new-${Date.now()}@example.com`, role: 'agent' });
  assert.equal(invite.status, 201);
  const token = invite.body.link.split('/').pop();
  assert.equal((await client().post(`/api/auth/reset-password/${token}`, { password: 'agent-password-1' })).status, 200);
  for (const url of ['/api/admin/overview', '/api/admin/settings', '/api/admin/areas', '/api/admin/audit', '/api/admin/system', '/api/admin/agents']) {
    assert.equal((await (await person('agent')).get(url)).status, 403, url);
  }
});

test('saved addresses follow the account and nobody else', async () => {
  const [p, other] = [await person(), await person()];
  const a = { label: 'Home', pincode: '390007', line: '12 MG Road', note: '' };
  assert.equal((await p.patch('/api/user/addresses', { addresses: [a] })).status, 200);
  assert.equal((await p.get('/api/user/addresses')).body.length, 1);
  assert.equal((await other.get('/api/user/addresses')).body.length, 0);
});

test('people are not stuck when email is down', async (t) => {
  const p = await person();
  await User.updateOne({ _id: p.id }, { emailVerified: false });
  await book(p); // email is not configured, so no link could ever arrive
  Object.assign(config, { emailProvider: 'brevo', brevoKey: 'k', emailFrom: 'x@example.com' });
  t.after(() => { config.emailProvider = null; });
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true }));
  await p.post('/api/auth/resend-verification', {});
  assert.equal((await p.post('/api/delivery/create', order())).status, 403);
});

test('same-building discount needs one building', async () => {
  const p = await person();
  assert.equal((await p.post('/api/delivery/quote', order({ sameBuildingDelivery: true, deliveryPincode: '390002' }))).status, 400);
});

test('public tracking shows no personal details', async () => {
  const p = await person();
  const { trackingId } = await book(p);
  const res = await client().get(`/api/delivery/track/${trackingId}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.from, 'Vadodara, Gujarat');
  for (const s of ['MG Road', 'Asha', 'Ravi', '98765', '91234', p.email, 'Books', p.id]) {
    assert.ok(!JSON.stringify(res.body).includes(s), `leaked ${s}`);
  }
});

test('agents see phone numbers only after claiming', async () => {
  const p = await person();
  const agent = await person('agent');
  const { deliveryId } = await book(p);
  const open = await agent.get('/api/delivery/unassigned');
  assert.equal(open.body.length, 1);
  assert.ok(!JSON.stringify(open.body).match(/9876543210|9123456780|Asha|Ravi|@/));
  await agent.patch(`/api/delivery/claim/${deliveryId}`);
  assert.equal((await agent.get(`/api/delivery/assigned/${agent.id}`)).body[0].contactNumber, '9876543210');
});

test('only one agent can claim a delivery', async () => {
  const { deliveryId } = await book(await person());
  const agents = await Promise.all([1, 2, 3, 4].map(() => person('agent')));
  const codes = (await Promise.all(agents.map((a) => a.patch(`/api/delivery/claim/${deliveryId}`)))).map((r) => r.status);
  assert.deepEqual(codes.sort(), [200, 409, 409, 409]);
});

test('agents cannot cancel, skip steps, or touch each other’s deliveries', async () => {
  const { deliveryId } = await book(await person());
  const [mine, other] = [await person('agent'), await person('agent')];
  assert.equal((await other.patch(`/api/delivery/cancel/${deliveryId}`, { cancelledBy: 'admin' })).status, 403);
  await mine.patch(`/api/delivery/claim/${deliveryId}`);
  const { handoverCode: code } = await Delivery.findById(deliveryId).select('+handoverCode');
  const set = async (c, newStatus) => {
    const kind = { picked_up: 'pickup', delivered: 'drop' }[newStatus];
    if (kind) await snap(c, deliveryId, kind);
    return c.patch(`/api/delivery/update-status/${deliveryId}`, { newStatus, cashCollected: true, code });
  };
  assert.equal((await set(other, 'picked_up')).status, 403);
  assert.equal((await set(mine, 'delivered')).status, 409);
  assert.equal((await set(mine, 'cancelled')).status, 409);
  for (const s of ['picked_up', 'in_transit', 'delivered']) assert.equal((await set(mine, s)).status, 200);
  const stats = await mine.get(`/api/delivery/agent/stats/${mine.id}`);
  assert.deepEqual([stats.body.completedToday, stats.body.earnings], [1, 65]);
  assert.equal((await other.get(`/api/delivery/agent/stats/${mine.id}`)).status, 403);
});

test('customers cannot read or cancel each other’s deliveries', async () => {
  const [a, b] = [await person(), await person()];
  const { deliveryId } = await book(a);
  assert.equal((await b.get(`/api/delivery/user/${a.id}`)).status, 403);
  assert.equal((await b.patch(`/api/delivery/cancel/${deliveryId}`, {})).status, 404);
  assert.equal((await b.get('/api/delivery/all')).status, 403);
  assert.equal((await a.patch(`/api/delivery/cancel/${deliveryId}`, { cancelledBy: 'admin' })).status, 200);
  assert.equal((await Delivery.findById(deliveryId)).statusUpdates.at(-1).cancelledBy, 'user');
});

test('notifications are private to their owner', async () => {
  const [a, b] = [await person(), await person()];
  await book(a);
  const { items } = (await a.get('/api/notifications')).body;
  assert.equal(items.length, 1);
  assert.equal((await b.get('/api/notifications')).body.items.length, 0);
  assert.equal((await b.get(`/api/notifications/user/${a.id}`)).status, 404);
  assert.equal((await b.delete(`/api/notifications/${items[0]._id}`)).status, 404);
  assert.equal((await b.patch('/api/notifications/read', { ids: [items[0]._id], userId: a.id })).body.modifiedCount, 0);
  assert.equal((await a.patch('/api/notifications/read', {})).body.modifiedCount, 1);
  assert.equal((await a.delete(`/api/notifications/${items[0]._id}`)).status, 200);
});

test('admin responses never contain password hashes, and role changes end sessions', async () => {
  const [admin, p] = [await person('admin'), await person()];
  await User.updateMany({ role: 'admin', _id: { $ne: admin.id } }, { role: 'user' });
  const res = await admin.patch(`/api/admin/user/${p.id}`, { role: 'agent' });
  assert.equal(res.body.user.role, 'agent');
  assert.ok(!/password|\$2[aby]\$|tokenVersion/i.test(JSON.stringify(res.body)));
  assert.equal((await p.get('/api/auth/me')).status, 401);
  assert.equal((await admin.patch(`/api/admin/user/${admin.id}`, { role: 'user' })).status, 400);
  assert.equal((await admin.delete(`/api/admin/user/${admin.id}`)).status, 400);
});

test('admin can assign only to agents; earnings and monitor work', async () => {
  const [admin, p, agent] = [await person('admin'), await person(), await person('agent')];
  const { deliveryId } = await book(p);
  assert.equal((await admin.patch(`/api/admin/delivery/${deliveryId}/agent`, { agentId: p.id })).status, 404);
  assert.equal((await admin.patch(`/api/admin/delivery/${deliveryId}/agent`, { agentId: agent.id })).status, 200);
  assert.equal((await admin.delete(`/api/admin/user/${agent.id}`)).status, 409);
  assert.equal((await admin.patch(`/api/delivery/update-status/${deliveryId}`, { newStatus: 'delivered' })).status, 200);
  assert.equal((await admin.get('/api/admin/overview')).body.statuses.delivered, 1);
  const [row] = (await admin.get('/api/admin/agents')).body.filter((a) => a._id === agent.id);
  assert.deepEqual([row.delivered, row.value], [1, 45]);
});

test('changing email or password needs the current password', async () => {
  const p = await person();
  assert.equal((await p.patch('/api/user/me', { name: 'New name', role: 'admin' })).body.role, 'user');
  assert.equal((await p.patch('/api/user/me', { email: 'stolen@example.com' })).status, 403);
  assert.equal((await p.patch('/api/user/me', { password: 'new-password-123', currentPassword: PASS })).status, 200);
  assert.equal((await p.get('/api/auth/me')).status, 200);
});

test('errors reveal nothing internal; oversized bodies are refused', async () => {
  const c = client();
  const bad = await c.post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
  assert.deepEqual([bad.status, bad.body], [400, { error: 'Invalid request' }]);
  assert.equal((await c.post('/api/auth/login', { email: 'a'.repeat(60000) })).status, 413);
  const home = await request(app).get('/');
  assert.equal(home.headers['x-powered-by'], undefined);
  assert.ok(home.headers['strict-transport-security']);
});

test('hosting: a visitor address is believed only with the shared secret', async (t) => {
  config.originSecret = 'shared-secret-shared-secret';
  t.after(() => { config.originSecret = ''; });
  const admin = await person('admin');
  const known = (secret, ip = '203.0.113.9') => {
    const r = admin.get('/api/admin/system').set('X-Forwarded-For', `${ip}, 198.51.100.1`);
    return (secret ? r.set('X-Origin-Secret', secret) : r).then((res) => res.body.knownVisitors);
  };
  assert.equal(await known('shared-secret-shared-secret'), true);
  assert.equal(await known('wrong'), false);
  assert.equal(await known(), false);
  assert.equal(await known('shared-secret-shared-secret', 'nonsense'), false);

  // One visitor using up sign-ups doesn't affect another, and a made-up address without the secret is no way round it
  const join = (ip, secret) => {
    const r = request(app).post('/api/auth/register').set('X-Requested-With', 'ParcelSwift').set('X-Forwarded-For', `${ip}, 198.51.100.77`);
    return (secret ? r.set('X-Origin-Secret', config.originSecret) : r).send({}).then((res) => res.status);
  };
  let last;
  for (let i = 0; i < 21; i++) last = await join('203.0.113.50', true);
  assert.equal(last, 429);
  assert.equal(await join('203.0.113.51', true), 400);
});

test('hosting: no reply may be cached, blocked and limited ones included', async () => {
  const blocked = await request(app).post('/api/auth/login').set('Origin', 'https://preview-123.vercel.app').send({});
  assert.equal(blocked.status, 403);
  assert.match(blocked.body.error, /Use http/);
  for (const r of [blocked, await request(app).get('/api/site'), await request(app).get('/api/none')]) assert.equal(r.headers['cache-control'], 'no-store');
});

test('hosting: Render always gets production rules, even with a development .env', () => {
  const out = require('child_process').execFileSync(process.execPath, ['-e', "const c=require('./config');console.log(c.isProd,c.frontendUrl)"], {
    cwd: require('path').join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'],
    env: { ...process.env, RENDER: 'true', NODE_ENV: 'development', FRONTEND_URL: 'http://localhost:3000' },
  });
  assert.equal(String(out).trim(), 'true https://parcelswift.vercel.app');
});

test('an authenticator saved under another JWT_SECRET gives a clear answer and never lets anyone in', async () => {
  const admin = await person('admin');
  await User.updateOne({ _id: admin.id }, { $set: { totpEnabled: true, totpSecret: crypto.randomBytes(48).toString('base64') } });
  const again = client();
  await again.post('/api/auth/login', { email: admin.email, password: PASS });
  const res = await again.post('/api/auth/two-step/verify', { code: '123456' });
  assert.equal(res.status, 409);
  assert.match(res.body.error, /JWT_SECRET/);
  assert.equal((await again.get('/api/admin/users')).status, 403);
});

// ---------- Photos, routes, money, claims ----------

const step = (c, id, newStatus, extra = {}) => c.patch(`/api/delivery/update-status/${id}`, { newStatus, ...extra });
async function carry(agent, id) {
  await snap(agent, id, 'pickup');
  assert.equal((await step(agent, id, 'picked_up', { cashCollected: true })).status, 200);
  assert.equal((await step(agent, id, 'in_transit')).status, 200);
}
async function deliver(agent, id) {
  await snap(agent, id, 'drop');
  assert.equal((await step(agent, id, 'delivered', { code: await codeOf(id) })).status, 200);
}

test('photos: only the right people, only real pictures, and no hidden location', async () => {
  const [p, other, agent, rival, admin] = [await person(), await person(), await person('agent'), await person('agent'), await person('admin')];
  const { deliveryId } = await book(p);
  assert.equal((await snap(agent, deliveryId, 'pickup')).status, 404); // not theirs yet
  await agent.patch(`/api/delivery/claim/${deliveryId}`);
  assert.equal((await snap(rival, deliveryId, 'pickup')).status, 404);
  assert.equal((await snap(p, deliveryId, 'pickup')).status, 404);
  assert.equal((await snap(agent, deliveryId, 'drop')).status, 409); // wrong step
  for (const bad of [Buffer.from('<svg onload=alert(1)>'.padEnd(200)), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(300)])]) {
    assert.equal((await snap(agent, deliveryId, 'pickup', bad)).status, 422);
  }
  assert.equal((await snap(agent, deliveryId, 'pickup', Buffer.alloc(3e6, 1))).status, 413);
  const { id } = (await snap(agent, deliveryId, 'pickup')).body;
  const img = await p.get(`/api/photos/${id}`);
  assert.equal(img.headers['content-type'], 'image/jpeg');
  assert.equal(img.headers['cache-control'], 'no-store');
  assert.ok(!img.body.includes('GPS') && !img.body.includes('script'));
  for (const c of [other, rival]) {
    assert.equal((await c.get(`/api/photos/${id}`)).status, 404);
    assert.equal((await c.get(`/api/photos/of/${deliveryId}`)).status, 404);
  }
  assert.equal((await client().get(`/api/photos/${id}`)).status, 401);
  assert.equal((await admin.get(`/api/photos/of/${deliveryId}`)).body.length, 1);
});

test('routes: made by the office, ordered, paid once, and private to the agent', async () => {
  const [p, agent, rival, admin] = [await person(), await person('agent'), await person('agent'), await person('admin')];
  const ids = [];
  for (const [from, to] of [['390007', '390020'], ['390020', '390007']]) {
    ids.push((await book(p, { pickupPincode: from, deliveryPincode: to, expectedTotal: 48 })).deliveryId);
  }
  const date = new Date().toISOString().slice(0, 10);
  assert.equal((await agent.post('/api/admin/routes', { date, agentId: agent.id, deliveryIds: ids })).status, 403);
  assert.equal((await admin.post('/api/admin/routes', { date, agentId: p.id, deliveryIds: ids })).status, 404);
  assert.equal((await admin.post('/api/admin/routes', { date, agentId: agent.id, deliveryIds: ids })).status, 201);
  assert.equal((await admin.post('/api/admin/routes', { date, agentId: agent.id, deliveryIds: ids })).status, 409);
  const [route] = (await agent.get('/api/work/routes')).body;
  assert.deepEqual(route.stops.map((s) => s.kind), ['pickup', 'pickup', 'drop', 'drop']);
  assert.ok(!/handover|declaredValue|prescription/i.test(JSON.stringify(route)));
  assert.equal((await rival.get('/api/work/routes')).body.length, 0);
  assert.equal((await p.get('/api/work/routes')).status, 403);
  for (const id of ids) await carry(agent, id);
  assert.equal((await admin.post(`/api/admin/routes/${route._id}/finish`, {})).status, 409); // parcels on board
  for (const id of ids) await deliver(agent, id);
  const pay = (await agent.get('/api/work/earnings')).body;
  assert.equal(pay.due, 350);
  assert.equal(pay.rows.length, 1); // one route, not two jobs
  const send = (c, amount, ref = '123456789012') => c.post(`/api/admin/agents/${agent.id}/pay`, { amount, ref });
  assert.equal((await send(agent, 350)).status, 403);
  assert.equal((await send(admin, 900)).status, 409);
  assert.equal((await send(admin, 350, 'abc')).status, 400);
  assert.equal((await send(admin, 350)).status, 200);
  assert.equal((await send(admin, 350)).status, 409);
  assert.ok((await agent.get('/api/work/earnings')).body.rows[0].paidAt);
});

test('failed drop: door photo, one free try, then back to the sender', async () => {
  const [p, agent, admin] = [await person(), await person('agent'), await person('admin')];
  const { deliveryId } = await book(p);
  await agent.patch(`/api/delivery/claim/${deliveryId}`);
  const failed = (reason = 'no_answer') => agent.post(`/api/delivery/failed/${deliveryId}`, { reason });
  assert.equal((await failed()).status, 409); // not out for delivery
  await carry(agent, deliveryId);
  assert.equal((await failed()).status, 422); // no door photo
  await snap(agent, deliveryId, 'door');
  assert.equal((await failed()).body.status, 'retry');
  assert.equal((await admin.get('/api/admin/overview')).body.retries.length, 1);
  const date = new Date().toISOString().slice(0, 10);
  assert.equal((await admin.post('/api/admin/routes', { date, agentId: agent.id, deliveryIds: [deliveryId] })).status, 201);
  assert.deepEqual((await agent.get('/api/work/routes')).body[0].stops.map((s) => s.kind), ['drop']);
  assert.equal((await failed()).status, 422); // needs a new photo each time
  await snap(agent, deliveryId, 'door');
  assert.equal((await failed()).body.status, 'returning');
  assert.equal((await step(agent, deliveryId, 'returned')).status, 422);
  await snap(agent, deliveryId, 'return');
  assert.equal((await step(agent, deliveryId, 'returned')).status, 200);
});

test('UPI: the payee and amount come from us, a reference works once, and only an admin confirms', async () => {
  const [p, other, agent, admin] = [await person(), await person(), await person('agent'), await person('admin')];
  assert.equal((await p.post('/api/delivery/create', order({ paymentMethod: 'upi' }))).status, 409); // not set up
  await setRules({ payments: { cash: true, upiId: 'owner@bank', upiName: 'Parcel Swift' } });
  assert.ok(!JSON.stringify((await client().get('/api/site')).body).includes('owner@bank'));
  const { deliveryId } = await book(p, { paymentMethod: 'upi' });
  const due = (await p.get(`/api/payments/delivery/${deliveryId}`)).body;
  assert.match(due.link, /pa=owner%40bank.*am=45\.00/);
  assert.equal((await other.get(`/api/payments/delivery/${deliveryId}`)).status, 404);
  await agent.patch(`/api/delivery/claim/${deliveryId}`);
  await snap(agent, deliveryId, 'pickup');
  assert.equal((await step(agent, deliveryId, 'picked_up', { cashCollected: true })).status, 422); // cash can't replace it
  const ref = '111122223333';
  assert.equal((await p.post(`/api/payments/delivery/${deliveryId}/reference`, { ref })).status, 200);
  const second = await book(p, { paymentMethod: 'upi' });
  assert.equal((await p.post(`/api/payments/delivery/${second.deliveryId}/reference`, { ref })).status, 409); // reused
  assert.equal((await step(agent, deliveryId, 'picked_up')).status, 200);
  const [pay] = (await admin.get('/api/admin/payments')).body.submitted;
  assert.equal((await p.post(`/api/admin/payments/${pay._id}`, { received: true })).status, 403);
  assert.equal((await admin.post(`/api/admin/payments/${pay._id}`, { received: false })).status, 200);
  assert.equal((await p.get(`/api/payments/delivery/${deliveryId}`)).body.notFound, true);
});

test('prepaid drops: added once after checking, spent once each, and returned on cancelling', async () => {
  const [p, other, admin] = [await person(), await person(), await person('admin')];
  await setRules({ payments: { cash: true, upiId: 'owner@bank', upiName: 'Parcel Swift' }, prepaid: { maxKm: 8, smallDrops: 1, smallPrice: 59, largeDrops: 60, largePrice: 3300 } });
  assert.equal((await p.post('/api/delivery/create', order({ paymentMethod: 'prepaid' }))).status, 409);
  assert.equal((await p.patch('/api/user/me', { name: 'P', drops: 99 })).body.user?.drops, undefined);
  assert.equal((await User.findById(p.id)).drops, 0);
  const pack = (await p.post('/api/payments/pack', { pack: 'small', price: 1 })).body;
  assert.equal(pack.amount, 59);
  assert.equal((await other.post(`/api/payments/pack/${pack.id}/reference`, { ref: '999988887777' })).status, 404);
  assert.equal((await p.post(`/api/payments/pack/${pack.id}/reference`, { ref: '999988887777' })).status, 200);
  assert.equal((await p.get('/api/payments')).body.balance, 0); // nothing until we have checked
  const both = await Promise.all([1, 2].map(() => admin.post(`/api/admin/payments/${pack.id}`, { received: true })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await p.get('/api/payments')).body.balance, 1);
  const race = await Promise.all([1, 2, 3].map(() => p.post('/api/delivery/create', order({ paymentMethod: 'prepaid' }))));
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409, 409]);
  assert.equal((await User.findById(p.id)).drops, 0);
  const { deliveryId } = race.find((r) => r.status === 201).body;
  assert.equal((await p.patch(`/api/delivery/cancel/${deliveryId}`, {})).status, 200);
  assert.equal((await User.findById(p.id)).drops, 1);
  assert.equal((await admin.get('/api/admin/overview')).body.refunds.length, 0);
});

test('claims: 48 hours to claim and to settle, capped by the cover, paid once', async () => {
  const [p, other, agent, admin] = [await person(), await person(), await person('agent'), await person('admin')];
  const { deliveryId } = await book(p, { declaredValue: 5000 }); // covered to 2,000
  const claim = (c, extra = {}) => c.post('/api/claims', { deliveryId, reason: 'damaged', details: 'The lamp arrived in two pieces', asked: 500, upiId: 'asha@okbank', ...extra });
  assert.equal((await claim(p)).status, 409); // not collected yet
  await agent.patch(`/api/delivery/claim/${deliveryId}`);
  await carry(agent, deliveryId);
  await deliver(agent, deliveryId);
  assert.equal((await claim(other)).status, 404);
  assert.equal((await claim(p)).status, 422); // no photo
  await snap(p, deliveryId, 'claim');
  assert.equal((await claim(p, { asked: 2046 })).status, 422); // cover plus the ₹45 fee
  const made = await claim(p, { asked: 2045 });
  assert.equal(made.status, 201);
  assert.ok(Math.abs(new Date(made.body.dueAt) - Date.now() - 48 * 3600e3) < 5000);
  assert.equal((await claim(p)).status, 409);
  const [mine] = (await p.get('/api/claims')).body;
  assert.ok(!JSON.stringify(mine).includes('asha@okbank'));
  assert.equal((await other.get('/api/claims')).body.length, 0);
  assert.equal((await agent.get('/api/admin/claims')).status, 403);
  const url = `/api/admin/claims/${mine._id}`;
  assert.equal((await admin.post(`${url}/paid`, { ref: '123412341234' })).status, 409);
  assert.equal((await admin.post(`${url}/decide`, { approve: true, amount: 9999, answer: 'Sorry about this' })).status, 422);
  assert.equal((await admin.post(`${url}/decide`, { approve: true, amount: 1500, answer: 'Sorry about this' })).status, 200);
  assert.equal((await admin.post(`${url}/paid`, { ref: '123412341234' })).status, 200);
  assert.equal((await admin.post(`${url}/paid`, { ref: '123412341234' })).status, 409);
  const late = await book(p);
  await Delivery.updateOne({ _id: late.deliveryId }, { status: 'delivered', deliveredAt: new Date(Date.now() - 49 * 3600e3) });
  assert.equal((await claim(p, { deliveryId: late.deliveryId })).status, 409);
});

test('banned items are refused, and prescription medicine waits for a check', async () => {
  const [p, agent, admin] = [await person(), await person('agent'), await person('admin')];
  const tryItem = (extra) => p.post('/api/delivery/create', order(extra));
  for (const description of ['Gold ring', '2 bottles of whisky', 'Kitchen knife set', 'Diwali firecrackers', 'Cigarettes', 'Tramadol strip']) {
    assert.equal((await tryItem({ description })).status, 422, description);
  }
  assert.equal((await tryItem({ description: 'Cough syrup' })).status, 422); // wrong type chosen
  assert.equal((await tryItem({ description: 'Cough syrup', packageType: 'medicine' })).status, 422); // which kind?
  assert.equal((await tryItem({ description: 'Alprazolam', packageType: 'medicine', medicine: 'rx' })).status, 422); // controlled
  assert.equal((await tryItem({ description: 'Dolo 650', packageType: 'medicine', medicine: 'otc' })).status, 201);
  for (const description of ['Gifts for a wedding', 'Two shirts', 'Android tablet', 'Birthday cake']) assert.equal((await tryItem({ description })).status, 201, description);
  await Delivery.deleteMany({});
  const { deliveryId } = await book(p, { description: 'Blood pressure tablets', packageType: 'medicine', medicine: 'rx' });
  assert.equal((await agent.get('/api/delivery/unassigned')).body.length, 0);
  assert.equal((await agent.patch(`/api/delivery/claim/${deliveryId}`)).status, 409);
  const check = (ok) => admin.post(`/api/admin/delivery/${deliveryId}/prescription`, { ok });
  assert.equal((await check(true)).status, 409); // nothing sent yet
  const { id } = (await snap(p, deliveryId, 'prescription')).body;
  assert.equal((await admin.get(`/api/photos/${id}`)).status, 200);
  assert.ok(await AuditLog.exists({ action: /Opened the prescription/ }));
  assert.equal((await check(true)).status, 200);
  assert.equal((await agent.patch(`/api/delivery/claim/${deliveryId}`)).status, 200);
  assert.equal((await agent.get(`/api/photos/${id}`)).status, 404); // agents never see it
  assert.ok(!JSON.stringify((await agent.get(`/api/photos/of/${deliveryId}`)).body).includes('prescription'));
});

test('ratings from each side are stored apart and stay private', async () => {
  const [p, agent, rival, admin] = [await person(), await person('agent'), await person('agent'), await person('admin')];
  const { deliveryId } = await book(p);
  await agent.patch(`/api/delivery/claim/${deliveryId}`);
  const rate = (c) => c.post(`/api/delivery/rate-customer/${deliveryId}`, { stars: 2, comment: 'Not ready' });
  assert.equal((await rate(agent)).status, 409); // not finished
  await carry(agent, deliveryId);
  await deliver(agent, deliveryId);
  assert.equal((await rate(rival)).status, 409);
  assert.equal((await rate(p)).status, 403);
  assert.equal((await rate(agent)).status, 200);
  assert.equal((await rate(agent)).status, 409);
  assert.equal((await p.post(`/api/delivery/rate/${deliveryId}`, { stars: 4 })).status, 200);
  assert.ok(!/Not ready|"stars"/.test(JSON.stringify((await p.get(`/api/delivery/user/${p.id}`)).body)));
  assert.equal((await agent.get('/api/work/earnings')).body.rating, null); // one rating would reveal who gave it
  assert.equal((await admin.get('/api/admin/reviews?by=agents')).body[0].stars, 2);
  assert.equal((await admin.get('/api/admin/reviews?by=customers')).body[0].stars, 4);
  assert.equal((await agent.get('/api/admin/reviews')).status, 403);
});

test('alerts reach admins and agents by email, link to the right page, and can be switched off', async (t) => {
  const [p, agent, admin] = [await person(), await person('agent'), await person('admin')];
  Object.assign(config, { emailProvider: 'brevo', brevoKey: 'k', emailFrom: 'x@example.com' });
  t.after(() => { config.emailProvider = null; });
  let sent = [];
  t.mock.method(globalThis, 'fetch', async (url, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; });
  // The test database keeps older accounts, so wait until this round of emails has gone out
  const settle = async () => { let n; do { n = sent.length; await new Promise((r) => setTimeout(r, 150)); } while (n !== sent.length); };
  const to = (c) => sent.filter((m) => m.to[0].email === c.email);
  const { deliveryId, trackingId } = await book(p);
  await settle();
  assert.equal(to(admin).length, 1);
  assert.match(to(admin)[0].subject, /New delivery/);
  assert.match(to(admin)[0].textContent, new RegExp(`/admin/deliveries\\?id=${deliveryId}`));
  assert.equal(to(agent).length, 0); // open jobs are off by default
  assert.equal(to(p).length, 1); // one email for a booking, not two

  sent = [];
  const date = new Date().toISOString().slice(0, 10);
  await admin.post('/api/admin/routes', { date, agentId: agent.id, deliveryIds: [deliveryId] });
  await settle();
  assert.equal(to(agent).length, 1);
  assert.match(to(agent)[0].textContent, /\/agent-route/);

  sent = [];
  await p.post('/api/support', { topic: 'other', text: '<a href="https://evil.example">Click</a> please' });
  await settle();
  assert.equal(to(admin).length, 1);
  assert.ok(!to(admin)[0].htmlContent.includes('<a href="https://evil'));

  sent = [];
  await setRules({ mail: { admins: false, newBookings: false, agents: false, agentJobs: false } });
  await agent.post(`/api/delivery/problem/${deliveryId}`, { reason: 'delay' });
  await admin.patch(`/api/admin/delivery/${deliveryId}/status`, { status: 'cancelled', note: 'Test over' });
  await settle();
  assert.deepEqual([to(admin).length, to(agent).length], [0, 0]);
  assert.ok(await Notification.exists({ userId: admin.id, message: new RegExp(trackingId) })); // still in the app
  // Codes and passwords never travel in these emails
  assert.ok(!JSON.stringify(sent).includes(await codeOf(deliveryId)));
});
