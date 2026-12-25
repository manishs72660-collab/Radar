const { syncSchedulers } = require('../../src/modules/checks/schedulerSync');

test('schedules active monitors and removes stale schedulers only', async () => {
  const Monitor = { find: () => ({ select: () => ({ lean: async () => [{ _id: 'a' }] }) }) };
  const queue = {
    getJobSchedulers: async () => [{ key: 'monitor-a' }, { key: 'monitor-old' }, { key: 'rollup-hourly' }],
    removeJobScheduler: jest.fn(),
  };
  const schedule = jest.fn();

  const result = await syncSchedulers({ Monitor, queue, schedule });

  expect(result).toEqual({ active: 1, removed: 1 });
  expect(schedule).toHaveBeenCalledTimes(1);
  expect(queue.removeJobScheduler).toHaveBeenCalledWith('monitor-old');
});