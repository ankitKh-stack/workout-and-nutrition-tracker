// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDownloadedUpdate,
  checkAndDownloadUpdate,
  describeCurrentBuild,
  type UpdatesClient,
} from '../src/lib/appUpdates.ts';

function fakeClient(overrides: Partial<UpdatesClient> = {}): UpdatesClient {
  return {
    isEnabled: true,
    checkForUpdateAsync: async () => ({ isAvailable: false, isRollBackToEmbedded: false }),
    fetchUpdateAsync: async () => ({ isNew: false, isRollBackToEmbedded: false }),
    reloadAsync: async () => {},
    ...overrides,
  };
}

test('returns unavailable without hitting the network when expo-updates is disabled', async () => {
  let checked = false;
  const client = fakeClient({
    isEnabled: false,
    checkForUpdateAsync: async () => {
      checked = true;
      return { isAvailable: true, isRollBackToEmbedded: false };
    },
  });

  const outcome = await checkAndDownloadUpdate(client);
  assert.deepEqual(outcome, { status: 'unavailable' });
  assert.equal(checked, false);
});

test('downloads an available update and reports ready without restarting', async () => {
  let fetched = false;
  let reloaded = false;
  const client = fakeClient({
    checkForUpdateAsync: async () => ({ isAvailable: true, isRollBackToEmbedded: false }),
    fetchUpdateAsync: async () => {
      fetched = true;
      return { isNew: true, isRollBackToEmbedded: false };
    },
    reloadAsync: async () => {
      reloaded = true;
    },
  });

  const outcome = await checkAndDownloadUpdate(client);
  assert.deepEqual(outcome, { status: 'ready' });
  assert.equal(fetched, true);
  assert.equal(reloaded, false);
});

test('returns up-to-date without fetching when no update is available', async () => {
  let fetched = false;
  const client = fakeClient({
    checkForUpdateAsync: async () => ({ isAvailable: false, isRollBackToEmbedded: false }),
    fetchUpdateAsync: async () => {
      fetched = true;
      return { isNew: true, isRollBackToEmbedded: false };
    },
  });

  const outcome = await checkAndDownloadUpdate(client);
  assert.deepEqual(outcome, { status: 'up-to-date' });
  assert.equal(fetched, false);
});

test('downloads a rollback-to-embedded directive and reports ready', async () => {
  let fetched = false;
  const client = fakeClient({
    checkForUpdateAsync: async () => ({ isAvailable: false, isRollBackToEmbedded: true }),
    fetchUpdateAsync: async () => {
      fetched = true;
      return { isNew: false, isRollBackToEmbedded: true };
    },
  });

  const outcome = await checkAndDownloadUpdate(client);
  assert.deepEqual(outcome, { status: 'ready' });
  assert.equal(fetched, true);
});

test('returns an error outcome instead of throwing when checking fails offline', async () => {
  const client = fakeClient({
    checkForUpdateAsync: async () => {
      throw new Error('Network request failed');
    },
  });

  const outcome = await checkAndDownloadUpdate(client);
  assert.equal(outcome.status, 'error');
  if (outcome.status === 'error') {
    assert.match(outcome.message, /check for updates/i);
  }
});

test('applyDownloadedUpdate reloads the app and reports an error outcome on failure', async () => {
  let reloaded = false;
  const ok = await applyDownloadedUpdate({
    reloadAsync: async () => {
      reloaded = true;
    },
  });
  assert.equal(reloaded, true);
  assert.equal(ok, null);

  const err = await applyDownloadedUpdate({
    reloadAsync: async () => {
      throw new Error('Reload failed');
    },
  });
  assert.equal(err?.status, 'error');
});

test('describeCurrentBuild summarizes development, embedded, and OTA builds', () => {
  assert.equal(
    describeCurrentBuild({ isEnabled: false, isEmbeddedLaunch: true, channel: null, updateId: null }),
    'Development build',
  );
  assert.equal(
    describeCurrentBuild({ isEnabled: true, isEmbeddedLaunch: true, channel: 'preview', updateId: null }),
    'preview · Embedded build',
  );
  assert.equal(
    describeCurrentBuild({
      isEnabled: true,
      isEmbeddedLaunch: false,
      channel: 'preview',
      updateId: '12345678-aaaa-bbbb-cccc-1234567890ab',
    }),
    'preview · Update 12345678',
  );
  assert.equal(
    describeCurrentBuild({ isEnabled: true, isEmbeddedLaunch: true, channel: null, updateId: null }),
    'Embedded build',
  );
});
