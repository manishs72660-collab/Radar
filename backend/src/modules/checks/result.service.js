const Monitor = require('../monitors/monitor.model');
const { openIncident, resolveIncident } = require('../incidents/incident.service');

const FAILURE_THRESHOLD = 3;

// Check ke result se monitor aur incident update karo.
// event: 'down' | 'recovered' | null (alert sirf event aane par)
async function applyResult(monitorId, result) {
  if (result.status === 'UP') {
    await Monitor.updateOne({ _id: monitorId }, { failureCount: 0, currentStatus: 'UP' });
    const incident = await resolveIncident(monitorId);
    return { event: incident ? 'recovered' : null, incident };
  }

  // $inc database ke andar hota hai, isliye do workers ek doosre ka count overwrite nahi karte
  const monitor = await Monitor.findByIdAndUpdate(
    monitorId,
    { $inc: { failureCount: 1 } },
    { returnDocument: 'after' }
  );
  if (!monitor || monitor.failureCount < FAILURE_THRESHOLD) return { event: null, incident: null };

  await Monitor.updateOne({ _id: monitorId }, { currentStatus: 'DOWN' });
  const { incident, created } = await openIncident(monitorId, result.error);
  return { event: created ? 'down' : null, incident };
}

module.exports = { applyResult, FAILURE_THRESHOLD };