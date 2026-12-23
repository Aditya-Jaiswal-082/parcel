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
  pickupAddress: '12 MG Road, Alkapuri, Vadodara, Gujarat 390007, India',
  deliveryAddress: '4 Station Road, Fatehgunj, Vadodara, Gujarat 390002, India',
  description: 'Books',
  contactNumber: '9876543210',
  senderName: 'Asha',
  recipientName: 'Ravi',
  recipientContact: '9123456780',
  deliveryDate: new Date(Date.now() + 864e5).toISOString().slice(0, 10),
  expectedTotal: 75, // 25 base + 5 km x 10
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
  await Promise.all([User.init(), Delivery.init(), Notification.init()]);
});
beforeEach(async () => { await Delivery.deleteMany(); await Notification.deleteMany(); });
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

test('booking and promotion need a confirmed email', async () => {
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
  t.after(() => { config.mapsKey = undefined; });
  let reply = { suggestions: [{ placePrediction: { placeId: 'abcdefghijkl', text: { text: 'Alkapuri, Vadodara' } } }] };
  t.mock.method(globalThis, 'fetch', async () => ({ json: async () => reply }));
  assert.deepEqual((await p.get(url)).body, { items: [{ id: 'abcdefghijkl', text: 'Alkapuri, Vadodara' }] });
  reply = { error: { status: 'PERMISSION_DENIED', message: 'super-secret-key' } };
  assert.deepEqual((await p.get(url)).body, { items: [] });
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
  assert.equal(cheap.body.breakdown.total, 75);
  const ok = await book(p, { price: 1, estimatedPrice: 1, status: 'delivered' });
  const d = await Delivery.findById(ok.deliveryId);
  assert.deepEqual([d.price, d.status], [75, 'pending']);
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

test('distance comes from Google using the written addresses, and fails closed', async (t) => {
  const p = await person();
  const asked = [];
  config.mapsKey = 'test-key';
  t.after(() => { config.mapsKey = undefined; });
  let reply = { status: 'OK', rows: [{ elements: [{ status: 'OK', distance: { value: 12340 } }] }] };
  t.mock.method(globalThis, 'fetch', async (url) => { asked.push(new URL(url)); return { json: async () => reply }; });
  const quote = (extra) => p.post('/api/delivery/quote', order(extra));
  const ok = await quote({ pickupAddress: 'Alkapuri, Vadodara | Delhi | Mumbai' });
  assert.deepEqual([ok.body.distanceKm, ok.body.breakdown.total], [12.34, 148]);
  assert.ok(!asked[0].searchParams.get('origins').includes('|'));
  reply = { status: 'OK', rows: [{ elements: [{ status: 'NOT_FOUND' }] }] };
  assert.equal((await quote({ pickupAddress: 'Nowhere in particular' })).status, 422);
  reply = { status: 'REQUEST_DENIED', error_message: 'secret detail' };
  const denied = await quote({ pickupAddress: 'Somewhere else entirely' });
  assert.equal(denied.status, 502);
  assert.ok(!JSON.stringify(denied.body).includes('secret detail'));
});

test('same-building discount needs one building', async () => {
  const p = await person();
  assert.equal((await p.post('/api/delivery/quote', order({ sameBuildingDelivery: true }))).status, 400);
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
  const set = (c, newStatus) => c.patch(`/api/delivery/update-status/${deliveryId}`, { newStatus });
  assert.equal((await set(other, 'picked_up')).status, 403);
  assert.equal((await set(mine, 'delivered')).status, 409);
  assert.equal((await set(mine, 'cancelled')).status, 409);
  for (const s of ['picked_up', 'in_transit', 'delivered']) assert.equal((await set(mine, s)).status, 200);
  const stats = await mine.get(`/api/delivery/agent/stats/${mine.id}`);
  assert.deepEqual([stats.body.completedToday, stats.body.earnings], [1, 75]);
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
  assert.equal((await admin.post(`/api/delivery/assign/${deliveryId}`, { agentId: p.id })).status, 404);
  assert.equal((await admin.post(`/api/delivery/assign/${deliveryId}`, { agentId: agent.id })).status, 200);
  assert.equal((await admin.delete(`/api/admin/user/${agent.id}`)).status, 409);
  assert.equal((await admin.patch(`/api/delivery/update-status/${deliveryId}`, { newStatus: 'delivered' })).status, 200);
  const earn = await admin.get('/api/admin/agent-earnings');
  assert.deepEqual([earn.body[0].totalEarnings, earn.body[0].deliveriesCount], [75, 1]);
  assert.equal((await admin.get(`/api/admin/agent-tasks?agentId=${agent.id}`)).body.length, 1);
  assert.equal((await admin.get('/api/admin/agent-tasks?agentId=not-an-id')).status, 400);
  assert.equal((await admin.get('/api/admin/dashboard')).body.deliveries.delivered, 1);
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
