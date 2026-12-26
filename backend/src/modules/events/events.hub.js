const { CHANNEL } = require('./events.publisher');
const { clearSummaryCache } = require('../dashboard/dashboard.service');

const MAX_PER_USER = 5;
const clients = new Map(); // userId -> Set of SSE responses (sirf is API process ke)

function addClient(userId, res) {
  const key = String(userId);
  const set = clients.get(key) || new Set();
  if (set.size >= MAX_PER_USER) return null;
  clients.set(key, set.add(res));

  return () => {
    set.delete(res);
    if (!set.size && clients.get(key) === set) clients.delete(key);
  };
}

// Redis se aaya message: is user ka cache hatao aur uske khule tabs ko bhejo
function handleMessage(raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    return;
  }
  clearSummaryCache(msg.userId);

  const data = JSON.stringify({ monitorId: msg.monitorId, statusChanged: msg.statusChanged });
  for (const res of clients.get(msg.userId) || []) res.write(`data: ${data}\n\n`);
}

// Subscribe wale connection pe baaki commands nahi chalte, isliye alag connection
function subscribe(redis) {
  const sub = redis.duplicate();
  sub.on('error', (err) => console.error('Redis subscriber error:', err.message));
  sub.on('message', (channel, raw) => handleMessage(raw));
  sub.subscribe(CHANNEL).catch((err) => console.error('Subscribe failed:', err.message));
  return sub;
}

module.exports = { addClient, handleMessage, subscribe };