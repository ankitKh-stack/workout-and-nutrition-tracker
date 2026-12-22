import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Updates from 'expo-updates';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, CardList, CardRow, Chevron, PageHeader, Segmented, type IconName } from '@/components/ui';
import { getDataSummary, getTargets } from '@/data/repository';
import { formatClock, MAX_REST_SECONDS, MIN_REST_SECONDS, stepRest } from '@/domain/restTimer';
import { formatDateShort, localDateString, plural, whole } from '@/lib/format';
import { useRestTimer } from '@/lib/restTimer';
import { useFocusData } from '@/lib/useFocusData';
import { useSettings, useTheme } from '@/theme/settings';

// More (SPEC.md 3.10): tiles for History, Daily targets, My foods and Backup, then the
// settings. Theme, unit and rest length apply immediately and are saved.
export default function MoreScreen() {
  const db = useSQLiteContext();
  const { styles } = useTheme();
  const { theme, setTheme, unit, setUnit, restSeconds, setRestSeconds } = useSettings();
  const { data } = useFocusData(() => Promise.all([getDataSummary(db), getTargets(db)]), [db]);
  const [summary, targets] = data ?? [];
  const { alertsAllowed } = useRestTimer();
  const { isUpdatePending } = Updates.useUpdates();
  const hasTargets = targets && Object.values(targets).some((t) => t !== null);

  return (
    <View style={styles.screen}>
      <PageHeader title="More" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Tile icon="time-outline" title="History" detail={summary && plural(summary.workouts, 'workout')} href="/more/history" />
          <Tile
            icon="flag-outline"
            title="Daily targets"
            detail={targets && (targets.kcal !== null ? `${whole(targets.kcal)} kcal` : hasTargets ? 'Macros only' : 'Not set')}
            href="/more/targets"
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Tile icon="restaurant-outline" title="My foods" detail={summary && `${summary.foods} saved`} href="/more/foods" />
          <Tile
            icon="cloud-upload-outline"
            title="Backup"
            detail={summary && (summary.lastBackup ? `Last ${formatDateShort(localDateString(new Date(summary.lastBackup)))}` : 'No backup yet')}
            href="/more/backup"
          />
        </View>

        <Text style={styles.sectionTitle}>Settings</Text>
        <CardList>
          <CardRow
            title="Theme"
            right={
              <Segmented
                accessibilityLabel="Theme"
                options={[
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
                value={theme}
                onChange={setTheme}
              />
            }
          />
          <CardRow
            title="Weight"
            right={
              <Segmented
                accessibilityLabel="Weight unit"
                options={[
                  { value: 'kg', label: 'kg' },
                  { value: 'lb', label: 'lb' },
                ]}
                value={unit}
                onChange={setUnit}
              />
            }
          />
          <CardRow
            title="Rest between sets"
            subtitle={alertsAllowed === false ? 'Notifications are off, so it only vibrates while the app is open.' : undefined}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Button
                  label=""
                  icon="remove"
                  compact
                  accessibilityLabel="Shorter rest"
                  disabled={restSeconds <= MIN_REST_SECONDS}
                  onPress={() => setRestSeconds(stepRest(restSeconds, -1))}
                  style={{ width: 36, paddingHorizontal: 0 }}
                />
                <Text style={[styles.rowTitle, styles.number, { minWidth: 40, textAlign: 'center' }]}>{formatClock(restSeconds)}</Text>
                <Button
                  label=""
                  icon="add"
                  compact
                  accessibilityLabel="Longer rest"
                  disabled={restSeconds >= MAX_REST_SECONDS}
                  onPress={() => setRestSeconds(stepRest(restSeconds, 1))}
                  style={{ width: 36, paddingHorizontal: 0 }}
                />
              </View>
            }
          />
          {Platform.OS !== 'web' ? (
            <CardRow
              title="App updates"
              subtitle={isUpdatePending ? 'Update downloaded. Restart to apply.' : undefined}
              right={<Chevron />}
              onPress={() => router.push('/more/updates')}
            />
          ) : null}
        </CardList>
        <Text style={[styles.rowSubtitle, { textAlign: 'center' }]}>Stored only on this phone. Nothing is uploaded.</Text>
      </ScrollView>
    </View>
  );
}

function Tile({ icon, title, detail, href }: { icon: IconName; title: string; detail: string | undefined; href: Href }) {
  const { styles, colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.card, { flex: 1, minHeight: 112, paddingVertical: 16, paddingHorizontal: 18, justifyContent: 'space-between' }, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={colors.primary} />
      <View>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={[styles.muted, styles.number]}>{detail ?? ' '}</Text>
      </View>
    </Pressable>
  );
}
