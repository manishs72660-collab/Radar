// Purane data mein ek monitor ke 2+ OPEN incidents hon to unique index nahi banega.
// Dekhne ke liye:  node src/scripts/fix-duplicate-incidents.js
// Theek karne:     node src/scripts/fix-duplicate-incidents.js --apply
require('node:dns/promises').setServers(['1.1.1.1', '8.8.8.8']);
require('dotenv').config();
const mongoose = require('mongoose');

(async () => {
  await mongoose.connect(process.env.MONGO_URL, { autoIndex: false });
  const incidents = mongoose.connection.collection('incidents');

  const groups = await incidents
    .aggregate([
      { $match: { status: 'OPEN' } },
      { $sort: { startedAt: 1 } },
      { $group: { _id: '$monitorId', ids: { $push: '$_id' } } },
      { $match: { 'ids.1': { $exists: true } } },
    ])
    .toArray();

  console.log(`${groups.length} monitor(s) with duplicate OPEN incidents`);

  if (process.argv.includes('--apply')) {
    for (const g of groups) {
      // Sabse purana OPEN rehne do, baaki band karo
      await incidents.updateMany(
        { _id: { $in: g.ids.slice(1) } },
        { $set: { status: 'RESOLVED', resolvedAt: new Date(), durationSeconds: 0 } }
      );
    }
    console.log('Fixed');
  }

  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});