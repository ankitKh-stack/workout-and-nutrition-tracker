import * as Updates from 'expo-updates';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Button, InlineError } from '@/components/ui';
import { applyDownloadedUpdate, checkAndDownloadUpdate, describeCurrentBuild, type UpdateOutcome } from '@/lib/appUpdates';
import { useTheme } from '@/theme/settings';

// App updates (docs/distribution.md), opened from More: the build in use, and checking for and applying a newer one.
export default function UpdatesScreen() {
  const { styles } = useTheme();
  const { isUpdatePending } = Updates.useUpdates();
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateOutcome, setUpdateOutcome] = useState<UpdateOutcome | null>(null);
  const updateReady = isUpdatePending || updateOutcome?.status === 'ready';

  async function onCheckUpdate() {
    if (updateBusy) return;
    setUpdateBusy(true);
    const outcome = await checkAndDownloadUpdate(Updates);
    setUpdateOutcome(outcome);
    setUpdateBusy(false);
  }

  async function onApplyUpdate() {
    if (updateBusy) return;
    setUpdateBusy(true);
    const err = await applyDownloadedUpdate(Updates);
    if (err) {
      setUpdateOutcome(err);
      setUpdateBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={{ gap: 2 }}>
          <Text style={styles.bodyStrong}>Preview updates</Text>
          <Text style={styles.small}>{describeCurrentBuild(Updates)}</Text>
        </View>
        {updateReady ? (
          <Text style={styles.small}>Update downloaded. Restart to apply.</Text>
        ) : updateOutcome?.status === 'up-to-date' ? (
          <Text style={styles.small}>You are on the latest update.</Text>
        ) : updateOutcome?.status === 'unavailable' ? (
          <Text style={styles.small}>Over-the-air updates only run in installed preview builds.</Text>
        ) : null}
        {updateOutcome?.status === 'error' ? <InlineError>{updateOutcome.message}</InlineError> : null}
        {updateReady ? (
          <Button
            label="Restart to apply"
            icon="refresh"
            onPress={onApplyUpdate}
            disabled={updateBusy}
          />
        ) : (
          <Button
            label={updateBusy ? 'Checking…' : 'Check for updates'}
            icon="cloud-download-outline"
            onPress={onCheckUpdate}
            disabled={updateBusy}
          />
        )}
      </View>
    </ScrollView>
  );
}
