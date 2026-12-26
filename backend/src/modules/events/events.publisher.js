const CHANNEL = 'radar:updates';

// Worker yahan se batata hai ki kisi monitor ka naya check aaya hai
function publishUpdate(redis, { userId, monitorId, statusChanged }) {
  const message = JSON.stringify({ userId: String(userId), monitorId: String(monitorId), statusChanged });
  return redis.publish(CHANNEL, message).catch((err) => console.error('Publish error:', err.message));
}

module.exports = { CHANNEL, publishUpdate };