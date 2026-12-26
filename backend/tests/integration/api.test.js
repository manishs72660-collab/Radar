process.env.JWT_SECRET = 'test-secret';
process.env.RATE_LIMIT_DISABLED = 'true';

// Redis aur BullMQ ki zaroorat nahi, sirf API test ho rahi hai
jest.mock('../../src/config/redis', () => ({ ping: async () => 'PONG' }));
jest.mock('../../src/modules/checks/check.queue', () => ({
  scheduleMonitor: jest.fn(),
  unscheduleMonitor: jest.fn(),
}));

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { app } = require('../../src/index');

let mongo;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await mongoose.model('User').init();
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
beforeEach(() => mongoose.connection.db.dropDatabase().then(() => mongoose.model('User').init()));

const user = { name: 'Test', email: 'a@test.com', password: 'secret123' };
const signup = async (email = user.email) => {
  const res = await request(app).post('/api/auth/register').send({ ...user, email });
  return { Authorization: `Bearer ${res.body.token}` };
};
const monitor = { name: 'Site', url: 'http://8.8.8.8' };

test('health is ok', async () => {
  const res = await request(app).get('/health');
  expect(res.status).toBe(200);
});

test('register then login', async () => {
  await signup();
  const res = await request(app).post('/api/auth/login').send(user);
  expect(res.status).toBe(200);
  expect(res.body.token).toBeDefined();
});

test('rejects duplicate email and wrong password', async () => {
  await signup();
  expect((await request(app).post('/api/auth/register').send(user)).status).toBe(409);
  const res = await request(app).post('/api/auth/login').send({ ...user, password: 'wrong123' });
  expect(res.status).toBe(401);
});

test('monitors need a token', async () => {
  expect((await request(app).get('/api/monitors')).status).toBe(401);
});

test('create, update, delete a monitor', async () => {
  const auth = await signup();
  const created = await request(app).post('/api/monitors').set(auth).send(monitor);
  expect(created.status).toBe(201);
  const url = `/api/monitors/${created.body._id}`;
  expect((await request(app).patch(url).set(auth).send({ name: 'New' })).body.name).toBe('New');
  expect((await request(app).delete(url).set(auth)).status).toBe(200);
  expect((await request(app).get(url).set(auth)).status).toBe(404);
});

test('rejects a private URL', async () => {
  const auth = await signup();
  const res = await request(app).post('/api/monitors').set(auth).send({ ...monitor, url: 'http://127.0.0.1' });
  expect(res.status).toBe(400);
});

test("a user cannot read or delete another user's monitor", async () => {
  const owner = await signup();
  const other = await signup('b@test.com');
  const { body } = await request(app).post('/api/monitors').set(owner).send(monitor);
  const url = `/api/monitors/${body._id}`;
  expect((await request(app).get(url).set(other)).status).toBe(404);
  expect((await request(app).delete(url).set(other)).status).toBe(404);
});

test('live stream needs a token', async () => {
  expect((await request(app).get('/api/events/stream')).status).toBe(401);
});