const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Monitor = require('../../src/modules/monitors/monitor.model');
const Check = require('../../src/modules/checks/check.model');
const { computeSummary } = require('../../src/modules/dashboard/dashboard.service');

let mongo;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

test('summarises the last 24h inside MongoDB', async () => {
  const userId = new mongoose.Types.ObjectId();
  const m = await Monitor.create({ userId, name: 'Site', url: 'http://8.8.8.8' });
  const add = (minutesAgo, status, responseTime) => ({
    monitorId: m._id,
    status,
    responseTime,
    checkedAt: new Date(Date.now() - minutesAgo * 60000),
  });
  await Check.create([add(3000, 'DOWN', 9999), add(30, 'UP', 100), add(20, 'DOWN', 300), add(1, 'UP', 200)]);

  const { totals, monitors, timeline } = await computeSummary(userId);

  expect(totals).toMatchObject({ monitors: 1, uptime24h: 66.67, avgResponse: 200 });
  expect(monitors[0]).toMatchObject({ lastResponse: 200, history: ['UP', 'DOWN', 'UP'], spark: [100, 300, 200] });
  expect(timeline.reduce((n, b) => n + b.down, 0)).toBe(1);
});

test('returns empty numbers for a user with no monitors', async () => {
  const r = await computeSummary(new mongoose.Types.ObjectId());
  expect(r.totals).toMatchObject({ monitors: 0, uptime24h: null });
  expect(r.timeline).toEqual([]);
});