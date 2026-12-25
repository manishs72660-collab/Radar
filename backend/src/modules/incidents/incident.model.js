const mongoose = require('mongoose');

const incidentSchema = new mongoose.Schema(
  {
    monitorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true, index: true },
    startedAt: { type: Date, required: true },
    resolvedAt: { type: Date, default: null },
    durationSeconds: { type: Number, default: null },
    cause: { type: String, default: null },
    status: { type: String, enum: ['OPEN', 'RESOLVED'], default: 'OPEN' },
  },
  { timestamps: true }
);

// Ek monitor ka ek hi OPEN incident ho sakta hai. Ye rule database khud lagata hai,
// isliye kitne bhi workers ek saath chalein, duplicate nahi banega.
incidentSchema.index(
  { monitorId: 1 },
  { name: 'one_open_incident_per_monitor', unique: true, partialFilterExpression: { status: 'OPEN' } }
);

module.exports = mongoose.model('Incident', incidentSchema);