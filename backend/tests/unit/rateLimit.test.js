jest.mock('../../src/config/redis', () => ({}));
const { slidingEstimate, createMemoryStore, rateLimit } = require('../../src/middleware/rateLimit');

const fakeRes = () => {
  const res = { headers: {}, statusCode: 200 };
  res.set = (k, v) => Object.assign(res.headers, typeof k === 'string' ? { [k]: v } : k);
  res.status = (c) => ((res.statusCode = c), res);
  res.json = (b) => ((res.body = b), res);
  return res;
};

describe('sliding window rate limiter', () => {
  test('weights the previous window by the overlap', () => {
    const r = slidingEstimate({ prev: 10, cur: 2, elapsed: 500, windowMs: 1000, max: 10 });
    expect(r.count).toBe(7);
  });

  test('gives a positive retry time when blocked', () => {
    const r = slidingEstimate({ prev: 0, cur: 11, elapsed: 100, windowMs: 1000, max: 10 });
    expect(r.resetMs).toBeGreaterThan(0);
  });

  test('blocks a 2x burst at the window boundary', async () => {
    let now = 999;
    const store = createMemoryStore(() => now);
    for (let i = 0; i < 5; i++) await store.hit('k', 1000, 5);
    now = 1000;
    const r = await store.hit('k', 1000, 5);
    expect(r.count).toBeGreaterThan(5);
  });

  test('returns 429 with Retry-After after the limit', async () => {
    const mw = rateLimit({ name: 't', windowMs: 60000, max: 1, store: createMemoryStore(() => 0) });
    const next = jest.fn();
    await mw({ ip: '1.1.1.1' }, fakeRes(), next);
    const res = fakeRes();
    await mw({ ip: '1.1.1.1' }, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(429);
    expect(res.headers['Retry-After']).toBeDefined();
  });

  test('fails open when the store is broken', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const store = { hit: async () => { throw new Error('redis down'); } };
    const next = jest.fn();
    await rateLimit({ name: 't', windowMs: 1, max: 1, store })({ ip: 'x' }, fakeRes(), next);
    expect(next).toHaveBeenCalled();
  });
});