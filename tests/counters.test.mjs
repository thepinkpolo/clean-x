import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCounters, hideTypes } from '../background/counters.mjs';

function storageWith(stats) {
  const data = { stats };
  return {
    local: {
      async get(key) { return { [key]: structuredClone(data[key]) }; },
      async set(changes) { Object.assign(data, structuredClone(changes)); }
    }
  };
}

test('concurrent batches update the breakdown and its derived total together', async () => {
  const storage = storageWith();
  const update = createCounters({ storage });
  await Promise.all(Array.from({ length: 100 }, () => update({ ads: 2, tooltips: 1 })));
  const stats = await update();
  assert.equal(stats.total, 300);
  assert.equal(stats.totalsByType.ads, 200);
  assert.equal(stats.totalsByType.tooltips, 100);
  assert.deepEqual(await storage.local.get('stats'), { stats: { format: 1, totalsByType: stats.totalsByType } });
});

test('legacy stats reset once, even when the first event and reads are queued together', async () => {
  const storage = storageWith({
    total: 64, day: '2026-11-25', epoch: 'legacy', today: 24, session: 12,
    totalsByType: { ads: 22, tooltips: 42 }
  });
  const update = createCounters({ storage });
  const [first, second, third] = await Promise.all([update({ ads: 3 }), update(), update({ tooltips: 7 })]);
  assert.equal(first.total, 3);
  assert.equal(second.total, 3);
  assert.equal(third.total, 10);
  assert.equal(third.totalsByType.ads, 3);
  assert.equal(third.totalsByType.tooltips, 7);
  assert.deepEqual(await createCounters({ storage })(), third);
});

test('a legacy total-only record resets to zero without adding an unknown category', async () => {
  const storage = storageWith({ total: 64 });
  const stats = await createCounters({ storage })();
  assert.equal(stats.total, 0);
  assert.equal(Object.keys(stats.totalsByType).length, hideTypes.length);
  assert.ok(Object.values(stats.totalsByType).every(count => count === 0));
});

test('a failed write leaves the queue available for a successful retry', async () => {
  const storage = storageWith();
  const update = createCounters({ storage });
  await update({ ads: 3 });
  const originalSet = storage.local.set;
  storage.local.set = async () => { throw new Error('temporary failure'); };
  await assert.rejects(update({ ads: 2 }), /temporary failure/);
  storage.local.set = originalSet;
  const stats = await update({ ads: 2 });
  assert.equal(stats.total, 5);
  assert.equal(stats.totalsByType.ads, 5);
});

test('the total stays a safe integer', async () => {
  const storage = storageWith();
  const update = createCounters({ storage });
  await update({ ads: Number.MAX_SAFE_INTEGER - 1 });
  assert.equal((await update({ ads: 8 })).total, Number.MAX_SAFE_INTEGER);
  assert.equal((await update()).total, Number.MAX_SAFE_INTEGER);
});

test('reset clears all counters in queue order', async () => {
  const storage = storageWith();
  const update = createCounters({ storage });
  await update({ ads: 3, tooltips: 2 });
  const [beforeReset, resetResult] = await Promise.all([update({ ads: 1 }), update.reset()]);
  assert.equal(beforeReset.total, 6);
  assert.equal(resetResult.total, 0);
  const stats = await update();
  assert.equal(stats.total, 0);
  assert.ok(Object.values(stats.totalsByType).every(count => count === 0));
  assert.equal((await update({ ads: 2 })).total, 2);
});
