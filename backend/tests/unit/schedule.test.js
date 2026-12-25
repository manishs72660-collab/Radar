const { isAwakeNow, shouldRunNow } = require('../../src/modules/checks/schedule.service');

const at = (time) => new Date(`2026-01-01T${time}:00Z`);
const schedule = { enabled: true, startHour: 9, endHour: 23, timezone: 'UTC', prewarmMinutes: 5 };

test('respects the window and pre-warm', () => {
  expect(isAwakeNow(schedule, at('08:54'))).toBe(false);
  expect(isAwakeNow(schedule, at('08:55'))).toBe(true);
  expect(isAwakeNow(schedule, at('23:00'))).toBe(false);
});

test('handles a window crossing midnight', () => {
  const night = { ...schedule, startHour: 22, endHour: 6 };
  expect(isAwakeNow(night, at('02:00'))).toBe(true);
  expect(isAwakeNow(night, at('12:00'))).toBe(false);
});

test('runs an off-hours check only when due', () => {
  const monitor = { schedule: { ...schedule, offHoursEveryMinutes: 60 } };
  expect(shouldRunNow(monitor, at('02:30'), at('03:00')).run).toBe(false);
  expect(shouldRunNow(monitor, at('02:00'), at('03:00')).run).toBe(true);
});