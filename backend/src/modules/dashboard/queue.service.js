const Monitor = require('../monitors/monitor.model');
const { checkQueue } = require('../checks/check.queue');
const { isAwakeNow } = require('../checks/schedule.service');

// Upstash mein commands ginti hoti hain, isliye Redis se 5 minute mein ek hi baar poochte hain.
// Schedule repeat hota hai, to agla time frontend khud nikaal leta hai.
const TTL = 5 * 60 * 1000;
let cache = { at: 0, next: new Map() };

async function nextRuns(ids) {
  const age = Date.now() - cache.at;
  const missing = ids.some((id) => !cache.next.has(`monitor-${id}`));
  if (age > TTL || (missing && age > 30000)) {
    try {
      const list = await checkQueue.getJobSchedulers(0, -1);
      cache = { at: Date.now(), next: new Map(list.map((s) => [s.key, s.next])) };
    } catch (err) {
      console.error('[queue] failed:', err.message);
      cache.at = Date.now(); // Redis down ho to baar baar try na kare
    }
  }
  return cache.next;
}

async function withQueue(summary) {
  const ids = summary.monitors.filter((m) => m.isActive).map((m) => String(m._id));
  const [next, docs] = await Promise.all([
    nextRuns(ids),
    Monitor.find({ _id: { $in: ids } }).select('schedule').lean(),
  ]);
  const sleeping = new Set(docs.filter((d) => !isAwakeNow(d.schedule)).map((d) => String(d._id)));

  return {
    ...summary,
    monitors: summary.monitors.map((m) => ({
      ...m,
      nextRunAt: next.get(`monitor-${m._id}`) || null,
      sleeping: sleeping.has(String(m._id)),
    })),
  };
}

module.exports = { withQueue };