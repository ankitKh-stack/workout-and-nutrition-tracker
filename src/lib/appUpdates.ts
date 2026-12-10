// Over-the-air update checks and build status formatting for the More screen.
// Takes an expo-updates compatible client so the logic can be tested in Node without native bindings.

export type UpdatesClient = {
  isEnabled: boolean;
  checkForUpdateAsync: () => Promise<{ isAvailable: boolean; isRollBackToEmbedded?: boolean }>;
  fetchUpdateAsync: () => Promise<{ isNew: boolean; isRollBackToEmbedded?: boolean }>;
  reloadAsync: () => Promise<void>;
};

export type UpdateOutcome =
  | { status: 'unavailable' }
  | { status: 'up-to-date' }
  | { status: 'ready' }
  | { status: 'error'; message: string };

export type CurrentBuildInfo = {
  isEnabled: boolean;
  isEmbeddedLaunch: boolean;
  channel: string | null;
  updateId: string | null;
};

export async function checkAndDownloadUpdate(client: UpdatesClient): Promise<UpdateOutcome> {
  if (!client.isEnabled) return { status: 'unavailable' };
  try {
    const check = await client.checkForUpdateAsync();
    if (!check.isAvailable && !check.isRollBackToEmbedded) return { status: 'up-to-date' };
    const fetched = await client.fetchUpdateAsync();
    return fetched.isNew || fetched.isRollBackToEmbedded ? { status: 'ready' } : { status: 'up-to-date' };
  } catch {
    return { status: 'error', message: 'Could not check for updates. Try again when online.' };
  }
}

export async function applyDownloadedUpdate(
  client: Pick<UpdatesClient, 'reloadAsync'>,
): Promise<{ status: 'error'; message: string } | null> {
  try {
    await client.reloadAsync();
    return null;
  } catch {
    return { status: 'error', message: 'Could not restart to apply the update. Close and reopen the app.' };
  }
}

export function describeCurrentBuild(info: CurrentBuildInfo): string {
  if (!info.isEnabled) return 'Development build';
  const version = info.isEmbeddedLaunch || !info.updateId ? 'Embedded build' : `Update ${info.updateId.slice(0, 8)}`;
  return info.channel ? `${info.channel} · ${version}` : version;
}
