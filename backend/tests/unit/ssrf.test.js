const { isPrivateIp, assertHostnameAllowed, validateTargetUrl } = require('../../src/modules/security/ssrf');

test.each(['127.0.0.1', '10.0.0.5', '192.168.1.1', '169.254.169.254', '::1', '::ffff:127.0.0.1'])(
  'blocks %s',
  (ip) => expect(isPrivateIp(ip)).toBe(true)
);

test('allows a public IP', () => {
  expect(isPrivateIp('8.8.8.8')).toBe(false);
});

test('blocks localhost and internal names', () => {
  expect(() => assertHostnameAllowed('localhost')).toThrow();
  expect(() => assertHostnameAllowed('db.internal')).toThrow();
});

test.each(['ftp://8.8.8.8', 'http://user:pass@8.8.8.8', 'http://[::1]/', 'not a url'])(
  'rejects %s',
  async (url) => expect((await validateTargetUrl(url)).ok).toBe(false)
);