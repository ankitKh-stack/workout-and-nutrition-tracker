// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drainWrites, enqueueWrite, onDrain } from '../src/lib/writeQueue.ts';

test('draining first saves a typed value that is still waiting to be saved', async () => {
  let stored: number | null = null;
  const stop = onDrain(() => {
    enqueueWrite(async () => {
      await new Promise((r) => setTimeout(r, 5));
      stored = 70;
    });
  });
  await drainWrites();
  assert.equal(stored, 70);

  // A field that has gone away is no longer asked.
  stop();
  stored = null;
  await drainWrites();
  assert.equal(stored, null);
});
