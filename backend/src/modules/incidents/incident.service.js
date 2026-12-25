const Incident = require('./incident.model');

// created: true sirf us ek caller ko milta hai jisne incident banaya (alert wahi bhejta hai)
async function openIncident(monitorId, cause) {
  const existing = await Incident.findOne({ monitorId, status: 'OPEN' });
  if (existing) return { incident: existing, created: false };

  try {
    const incident = await Incident.create({ monitorId, startedAt: new Date(), cause });
    return { incident, created: true };
  } catch (err) {
    if (err.code !== 11000) throw err; // 11000 = kisi aur worker ne pehle bana diya
    const incident = await Incident.findOne({ monitorId, status: 'OPEN' });
    return { incident, created: false };
  }
}

// Incident sirf ek hi worker resolve kar paata hai, baaki ko null milta hai
async function resolveIncident(monitorId) {
  const open = await Incident.findOne({ monitorId, status: 'OPEN' });
  if (!open) return null;

  const resolvedAt = new Date();
  return Incident.findOneAndUpdate(
    { _id: open._id, status: 'OPEN' },
    { status: 'RESOLVED', resolvedAt, durationSeconds: Math.round((resolvedAt - open.startedAt) / 1000) },
    { returnDocument: 'after' }
  );
}

module.exports = { openIncident, resolveIncident };