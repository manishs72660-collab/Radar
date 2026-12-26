// Dashboard summary: purana tareeka (saare checks Node mein) vs naya (aggregation).
// Alag "radar_bench" database use hota hai. Docker mein chalao:
//   docker compose run --rm api node src/scripts/bench-dashboard.js
const mongoose = require('mongoose');
const Monitor = require('../modules/monitors/monitor.model');
const Check = require('../modules/checks/check.model');
const { computeSummary } = require('../modules/dashboard/dashboard.service');

const URL = process.env.BENCH_MONGO_URL || 'mongodb://mongo:27017/radar_bench';
const MONITORS = 20;
const PER_MONITOR = 1440; // 24 ghante, har 1 minute
const RUNS = 20;

// Purane code ka bhaari hissa, jyon ka tyon
async function oldSummary(userId) {
  const monitors = await Monitor.find({ userId }).sort({ createdAt: -1 }).lean();
  const ids = monitors.map((m) => m._id);
  const checks = await Check.find({ monitorId: { $in: ids }, checkedAt: { $gte: new Date(Date.now() - 86400000) } })
    .sort({ checkedAt: 1 })
    .select('monitorId status responseTime checkedAt')
    .lean();

  const byMonitor = {};
  checks.forEach((c) => (byMonitor[c.monitorId] = byMonitor[c.monitorId] || []).push(c));

  const items = monitors.map((m) => {
    const list = byMonitor[m._id] || [];
    const up = list.filter((c) => c.status === 'UP').length;
    const sum = list.reduce((a, c) => a + c.responseTime, 0);
    return {
      uptime24h: list.length ? Math.round((up / list.length) * 10000) / 100 : null,
      avgResponse: list.length ? Math.round(sum / list.length) : null,
      history: list.slice(-40).map((c) => c.status),
      spark: list.slice(-30).map((c) => c.responseTime),
    };
  });

  const buckets = {};
  checks.forEach((c) => {
    const d = new Date(c.checkedAt);
    d.setMinutes(Math.floor(d.getMinutes() / 10) * 10, 0, 0);
    const b = (buckets[d.getTime()] = buckets[d.getTime()] || { sum: 0, n: 0, down: 0 });
    b.sum += c.responseTime;
    b.n += 1;
    if (c.status === 'DOWN') b.down += 1;
  });
  const timeline = Object.keys(buckets)
    .sort()
    .map((k) => ({ time: Number(k), avg: Math.round(buckets[k].sum / buckets[k].n), down: buckets[k].down }));

  return { monitors: items, timeline };
}

const pick = (r) =>
  JSON.stringify({
    monitors: r.monitors.map((m) => [m.uptime24h, m.avgResponse, m.history, m.spark]),
    timeline: r.timeline,
  });

// wall: request ka time. nodeCpu: us request mein Node process ne kitna CPU khaya
async function time(fn) {
  const times = [];
  const cpu = process.cpuUsage();
  for (let i = 0; i < RUNS; i++) {
    const start = process.hrtime.bigint();
    await fn();
    times.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  const used = process.cpuUsage(cpu);
  times.sort((a, b) => a - b);
  return {
    p50: Math.round(times[RUNS / 2]),
    p95: Math.round(times[Math.ceil(RUNS * 0.95) - 1]),
    nodeCpu: Math.round((used.user + used.system) / 1000 / RUNS),
  };
}

(async () => {
  if (!/\/\/(mongo|localhost|127\.0\.0\.1)[:/]/.test(URL)) {
    throw new Error('Benchmark sirf local/Docker MongoDB pe chalta hai (data delete hota hai)');
  }
  await mongoose.connect(URL);
  await mongoose.connection.db.dropDatabase();
  await Promise.all([Monitor.init(), Check.init()]);

  const userId = new mongoose.Types.ObjectId();
  const monitors = await Monitor.insertMany(
    Array.from({ length: MONITORS }, (_, i) => ({ userId, name: `Bench ${i}`, url: 'http://8.8.8.8' }))
  );
  const now = Date.now();
  for (const m of monitors) {
    await Check.collection.insertMany(
      Array.from({ length: PER_MONITOR }, (_, i) => ({
        monitorId: m._id,
        status: i % 50 === 0 ? 'DOWN' : 'UP',
        responseTime: 100 + ((i * 37) % 400),
        checkedAt: new Date(now - (PER_MONITOR - 10 - i) * 60000),
      }))
    );
  }

  console.log(`${MONITORS} monitors, ~${MONITORS * PER_MONITOR} checks, ${RUNS} runs each`);
  console.log('Same output:', pick(await oldSummary(userId)) === pick(await computeSummary(userId)));
  // Ek warm-up, taaki pehle wale ko nuksaan na ho
  await oldSummary(userId);
  await computeSummary(userId);
  console.log('Old (ms):', await time(() => oldSummary(userId)));
  console.log('New (ms):', await time(() => computeSummary(userId)));

  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});