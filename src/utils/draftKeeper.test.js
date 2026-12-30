import test from 'node:test';
import assert from 'node:assert/strict';
import { DraftKeeper, flushDrafts } from './draftKeeper.js';

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Computers fire short timers late, so wait for the result instead of a fixed time. */
const until = async (isTrue) => {
  for (let i = 0; i < 100 && !isTrue(); i += 1) await pause(10);
};

const setUp = ({ stored, version = 'v1', json = '""', fail = {} } = {}) => {
  const server = new Map(stored ? [['k', stored]] : []);
  const calls = [];
  const api = {
    get: async (key) => { calls.push('get'); if (fail.get-- > 0) throw new Error('offline'); return server.get(key) || null; },
    save: async (key, data, base) => {
      calls.push(`save ${data}`);
      if (fail.save-- > 0) throw new Error('offline');
      await pause(fail.slow || 0);
      server.set(key, { data, base });
      return { savedAt: 'now' };
    },
    remove: async (key) => { calls.push('remove'); server.delete(key); },
  };
  const events = [];
  const keeper = new DraftKeeper({
    key: 'k', api, json, getBase: () => version, onEvent: (event) => events.push(event), wait: 10, retry: 20,
  });
  return { server, calls, events, keeper };
};

test('saves while typing, without waiting for the typing to stop', async () => {
  const { server, calls, keeper } = setUp();
  await keeper.start();
  for (let i = 1; i <= 12; i += 1) {
    keeper.update(`"${'a'.repeat(i)}"`);
    await pause(5);
  }
  assert.ok(calls.filter((call) => call.startsWith('save')).length >= 2);
  const typed = `"${'a'.repeat(12)}"`;
  await until(() => server.get('k')?.data === typed);
  assert.equal(server.get('k').data, typed);
  keeper.close();
});

test('opening a form without typing saves nothing', async () => {
  const { calls, keeper } = setUp();
  await keeper.start();
  await pause(30);
  keeper.close();
  await pause(5);
  assert.deepEqual(calls, ['get']);
});

test('gives unsaved work back when the record is still the same', async () => {
  const { events, calls, keeper } = setUp({ stored: { data: '"note"', base: 'v1' } });
  await keeper.start();
  assert.equal(events[0].type, 'found');
  keeper.update('"note"');
  await pause(30);
  assert.deepEqual(calls, ['get'], 'putting it back does not save or remove it');
  keeper.close();
});

test('only offers the work when the record changed, and does not delete it meanwhile', async () => {
  const { events, server, keeper } = setUp({ stored: { data: '"note"', base: 'v0' } });
  await keeper.start();
  await pause(30);
  assert.equal(events[0].type, 'changed');
  assert.equal(server.get('k').data, '"note"');
  keeper.close();
});

test('never overwrites what was typed before the old work arrived', async () => {
  const { events, keeper } = setUp({ stored: { data: '"old"', base: 'v1' } });
  const started = keeper.start();
  keeper.update('"new"');
  await started;
  assert.equal(events[0].type, 'changed');
  keeper.close();
});

test('a save still on its way cannot bring the draft back after it was cleared', async () => {
  const { server, calls, keeper } = setUp({ fail: { slow: 30 } });
  await keeper.start();
  keeper.update('"note"');
  await until(() => calls.includes('save "note"'));
  await keeper.clear();
  await pause(50);
  assert.equal(server.size, 0);
  keeper.close();
});

test('emptying the form again removes the draft', async () => {
  const { server, keeper } = setUp();
  await keeper.start();
  keeper.update('"a"');
  await until(() => server.has('k'));
  assert.equal(server.size, 1);
  keeper.update('""');
  await until(() => !server.has('k'));
  assert.equal(server.size, 0);
  keeper.close();
});

test('tries again after the connection was lost', async () => {
  const { server, events, keeper } = setUp({ fail: { get: 1, save: 1 } });
  keeper.start();
  keeper.update('"note"');
  await until(() => server.has('k'));
  assert.ok(events.some((event) => event.type === 'failed'));
  assert.equal(server.get('k').data, '"note"');
  keeper.close();
});

test('logging out sends the last words at once', async () => {
  const { server, keeper } = setUp();
  await keeper.start();
  keeper.update('"last words"');
  await flushDrafts();
  assert.equal(server.get('k').data, '"last words"');
  keeper.close();
});

test('leaving the page keeps the work, saving the record removes it', async () => {
  const left = setUp();
  await left.keeper.start();
  left.keeper.update('"note"');
  left.keeper.close();
  await pause(5);
  assert.equal(left.server.get('k').data, '"note"');

  const saved = setUp({ stored: { data: '"note"', base: 'v1' } });
  await saved.keeper.start();
  saved.keeper.update('"note"');
  saved.keeper.close({ discard: true });
  saved.keeper.update('"later change"');
  await pause(30);
  assert.equal(saved.server.size, 0);
});
