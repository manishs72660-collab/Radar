const { addClient, handleMessage } = require('../../src/modules/events/events.hub');

const client = () => ({ write: jest.fn() });
const message = (userId) => JSON.stringify({ userId, monitorId: 'm1', statusChanged: false });

test("sends an update only to that user's open tabs", () => {
  const mine = client();
  const other = client();
  const removeMine = addClient('u1', mine);
  const removeOther = addClient('u2', other);

  handleMessage(message('u1'));
  expect(mine.write).toHaveBeenCalledWith('data: {"monitorId":"m1","statusChanged":false}\n\n');
  expect(other.write).not.toHaveBeenCalled();

  removeMine();
  handleMessage(message('u1'));
  expect(mine.write).toHaveBeenCalledTimes(1);
  removeOther();
});

test('limits connections per user and ignores bad messages', () => {
  const removers = Array.from({ length: 5 }, () => addClient('u3', client()));
  expect(addClient('u3', client())).toBeNull();
  expect(() => handleMessage('not json')).not.toThrow();
  removers.forEach((remove) => remove());
});