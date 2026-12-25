const { buildRollup, hourStart } = require('../../src/modules/checks/rollup.service');

const check = (status, responseTime, extra = {}) => ({
  status,
  responseTime,
  timings: { dns: 1, tcp: 2, tls: 3, ttfb: 4, download: 5 },
  ...extra,
});

test('returns null for an empty hour', () => {
  expect(buildRollup([])).toBeNull();
});

test('excludes DOWN checks from speed numbers', () => {
  const r = buildRollup([check('UP', 100), check('UP', 300), check('DOWN', 30000)]);
  expect(r).toMatchObject({ total: 3, up: 2, down: 1, rtSum: 400, rtMin: 100, rtMax: 300 });
});

test('keeps cold starts out of the normal timing sums', () => {
  const r = buildRollup([check('UP', 100), check('UP', 5000, { isColdStart: true })]);
  expect(r).toMatchObject({ coldStarts: 1, normalCount: 1, ttfbSum: 4, coldTtfbSum: 4 });
});

test('rounds a date down to the hour', () => {
  expect(hourStart('2026-01-01T10:59:59Z').toISOString()).toBe('2026-01-01T10:00:00.000Z');
});