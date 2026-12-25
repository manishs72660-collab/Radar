const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Monitor = require('../../src/modules/monitors/monitor.model');
const Incident = require('../../src/modules/incidents/incident.model');
const { applyResult } = require('../../src/modules/checks/result.service');

let mongo;
let monitor;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Incident.init();
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
beforeEach(async () => {
  await Promise.all([Monitor.deleteMany(), Incident.deleteMany()]);
  monitor = await Monitor.create({ userId: new mongoose.Types.ObjectId(), name: 'Site', url: 'http://8.8.8.8' });
});

const DOWN = { status: 'DOWN', error: 'Timeout' };
const parallel = (result, n = 10) => Promise.all(Array.from({ length: n }, () => applyResult(monitor._id, result)));
const count = (events, name) => events.filter((e) => e.event === name).length;

test('opens an incident only on the third failure', async () => {
  expect((await applyResult(monitor._id, DOWN)).event).toBeNull();
  expect((await applyResult(monitor._id, DOWN)).event).toBeNull();
  expect((await applyResult(monitor._id, DOWN)).event).toBe('down');
});

test('parallel failures: no lost counts, one incident, one alert', async () => {
  const events = await parallel(DOWN);
  expect((await Monitor.findById(monitor._id)).failureCount).toBe(10);
  expect(await Incident.countDocuments({ status: 'OPEN' })).toBe(1);
  expect(count(events, 'down')).toBe(1);
});

test('parallel recoveries send one alert', async () => {
  await parallel(DOWN);
  const events = await parallel({ status: 'UP' });
  expect(count(events, 'recovered')).toBe(1);
  expect(await Incident.countDocuments({ status: 'OPEN' })).toBe(0);
});