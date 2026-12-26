const Monitor = require('../monitors/monitor.model');
const Check = require('../checks/check.model');
const Incident = require('../incidents/incident.model');
const { withQueue } = require('./queue.service');
const DAY = 24 * 60 * 60 * 1000;

// ---------- CACHE ----------
// Frontend har 15s mein call karta hai. 20s TTL.
//
// Do patterns yahan combine hain:
// 1) Stampede protection: agar 5 users ek saath cache expiry pe aayein,
//    sirf pehla compute karta hai, baaki uska result wait karte hain.
// 2) Stale-while-revalidate: agar cache stale hai (20s+ purana),
//    purana data turant serve karo + background mein fresh compute karo.
//    Isse KABHI BHI koi request 500ms wait nahi karti.
//
// Trade-off: user ko max 40s tak purana dashboard dikh sakta hai.
// Monitoring ke liye theek hai (frontend 15s pe poll karta hai).
const CACHE_TTL_MS = 20000;
const summaryCache = new Map(); // userId -> { data, expiresAt }
const inflight = new Map();     // userId -> Promise (stampede protection)
const versions = new Map();     // userId -> number, cache clear hone par badhta hai

function clearSummaryCache(userId) {
  if (userId) {
    versions.set(String(userId), (versions.get(String(userId)) || 0) + 1);
    summaryCache.delete(String(userId));
    inflight.delete(String(userId));
  } else {
    summaryCache.clear();
    inflight.clear();
  }
}

// ---------- ACTUAL KAAM ----------
// Hisaab MongoDB ke andar hota hai: har monitor ke 10-minute ke tukde.
// Inhi se monitor ke totals aur timeline dono ban jaate hain (data ek hi baar padhna padta hai).
function bucketStats(match) {
  return Check.aggregate([
    { $match: match },
    {
      $group: {
        _id: { m: '$monitorId', t: { $dateTrunc: { date: '$checkedAt', unit: 'minute', binSize: 10 } } },
        total: { $sum: 1 },
        up: { $sum: { $cond: [{ $eq: ['$status', 'UP'] }, 1, 0] } },
        sum: { $sum: '$responseTime' },
      },
    },
  ]);
}

// Sirf aakhri 40 checks, { monitorId, checkedAt } index se
function recentChecks(monitorId, since) {
  return Check.find({ monitorId, checkedAt: { $gte: since } })
    .sort({ checkedAt: -1 })
    .limit(40)
    .select('-_id status responseTime checkedAt')
    .lean();
}

async function computeSummary(userId) {
  const monitors = await Monitor.find({ userId }).sort({ createdAt: -1 }).lean();
  const ids = monitors.map((m) => m._id);
  const since = new Date(Date.now() - DAY);

  const [rows, recent, openIncidents] = await Promise.all([
    bucketStats({ monitorId: { $in: ids }, checkedAt: { $gte: since } }),
    Promise.all(ids.map((id) => recentChecks(id, since))),
    Incident.countDocuments({ monitorId: { $in: ids }, status: 'OPEN' }),
  ]);

  const byMonitor = new Map();
  const byTime = new Map();
  rows.forEach((r) => {
    const key = String(r._id.m);
    const time = r._id.t.getTime();
    const m = byMonitor.get(key) || { total: 0, up: 0, sum: 0 };
    const b = byTime.get(time) || { total: 0, up: 0, sum: 0 };
    for (const x of [m, b]) {
      x.total += r.total;
      x.up += r.up;
      x.sum += r.sum;
    }
    byMonitor.set(key, m);
    byTime.set(time, b);
  });

  let totalUp = 0;
  let totalChecks = 0;
  let totalTime = 0;

  const items = monitors.map((m, i) => {
    const s = byMonitor.get(String(m._id)) || { total: 0, up: 0, sum: 0 };
    const list = recent[i].reverse(); // purane se naye
    const last = list[list.length - 1];

    totalUp += s.up;
    totalChecks += s.total;
    totalTime += s.sum;

    return {
      _id: m._id,
      name: m.name,
      url: m.url,
      intervalMinutes: m.intervalMinutes,
      isActive: m.isActive,
      currentStatus: m.currentStatus,
      uptime24h: s.total ? Math.round((s.up / s.total) * 10000) / 100 : null,
      avgResponse: s.total ? Math.round(s.sum / s.total) : null,
      lastResponse: last ? last.responseTime : null,
      lastCheckedAt: last ? last.checkedAt : null,
      history: list.map((c) => c.status),
      spark: list.slice(-30).map((c) => c.responseTime),
    };
  });

  const timeline = [...byTime.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([time, b]) => ({ time, avg: Math.round(b.sum / b.total), down: b.total - b.up }));

  return {
    totals: {
      monitors: monitors.length,
      up: monitors.filter((m) => m.currentStatus === 'UP').length,
      down: monitors.filter((m) => m.currentStatus === 'DOWN').length,
      paused: monitors.filter((m) => !m.isActive).length,
      uptime24h: totalChecks ? Math.round((totalUp / totalChecks) * 10000) / 100 : null,
      avgResponse: totalChecks ? Math.round(totalTime / totalChecks) : null,
      openIncidents,
    },
    monitors: items,
    timeline,
  };
}

// Background refresh: cache ko naye data se update karta hai, caller ko nahi rokta
function startBackgroundRefresh(key, userId) {
  if (inflight.has(key)) return;

  const version = versions.get(key);
  const promise = computeSummary(userId)
    .then((data) => {
      if (versions.get(key) === version) {
        summaryCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
      }
      inflight.delete(key);
      return data;
    })
    .catch((err) => {
      console.error('Dashboard background refresh failed:', err.message);
      inflight.delete(key);
      // Purana data serve karte rahenge
    });

  inflight.set(key, promise);
}

// ---------- CACHE WRAPPER (stale-while-revalidate) ----------
async function getSummary(userId) {
  const key = String(userId);
  const now = Date.now();
  const cached = summaryCache.get(key);

  // 1) Fresh cache — turant serve
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  // 2) Stale cache — purana data turant serve + background refresh
  if (cached && cached.data) {
    startBackgroundRefresh(key, userId);
    return cached.data;
  }

  // 3) No cache at all — pehli baar. Compute karo, baaki wait karein (stampede protection)
  if (inflight.has(key)) {
    return inflight.get(key);
  }

  const version = versions.get(key);
  const promise = computeSummary(userId)
    .then((data) => {
      if (versions.get(key) === version) {
        summaryCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
      }
      inflight.delete(key);
      return data;
    })
    .catch((err) => {
      inflight.delete(key);
      throw err;
    });

  inflight.set(key, promise);
  return promise;
}

async function getIncidents(userId, monitorId) {
  const monitors = await Monitor.find({ userId }).select('name').lean();
  const names = {};
  monitors.forEach((m) => (names[String(m._id)] = m.name));

  const filter = { monitorId: { $in: monitors.map((m) => m._id) } };
  if (monitorId) filter.monitorId = monitorId;

  const incidents = await Incident.find(filter).sort({ startedAt: -1 }).limit(100).lean();
  return incidents.map((i) => ({ ...i, monitorName: names[String(i.monitorId)] || 'Deleted monitor' }));
}

module.exports = {
  getSummary: async (userId) => withQueue(await getSummary(userId)),
  getIncidents, clearSummaryCache, computeSummary,
};