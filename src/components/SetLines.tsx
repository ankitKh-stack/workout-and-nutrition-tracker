import { Text, View } from 'react-native';

import type { NormalSetRow } from '@/data/repository';
import { formatWeight } from '@/lib/format';
import { useSettings, useTheme } from '@/theme/settings';

/**
 * Read-only lines for logged sets: warm-ups ("W1", lighter), then "Set 1 · 10 × 60 kg", each followed by its
 * intensifiers, indented and named. Used by exercise history
 * and the History tab's workout screen.
 */
export function SetLines({ sets }: { sets: NormalSetRow[] }) {
  const { styles } = useTheme();
  const { unit } = useSettings();

  const w = (kg: number | null) => `${formatWeight(kg, unit)} ${unit}`;
  // `quiet`: a warm-up, in lighter text.
  const line = (label: string, value: string, { indent = false, quiet = false } = {}) => (
    <View
      key={label + value}
      accessibilityLabel={quiet ? `Warm-up ${label.slice(1)}, ${value}` : undefined}
      style={[
        { flexDirection: 'row', alignItems: 'baseline', gap: 12, minHeight: 28 },
        indent && { marginLeft: 24 },
      ]}
    >
      <Text style={[indent || quiet ? styles.muted : styles.bodyStrong, { flex: 1 }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[indent || quiet ? styles.muted : styles.body, styles.number]}>{value}</Text>
    </View>
  );

  return (
    <>
      {sets.map((s) => (
        <View key={s.setId} style={{ gap: 2 }}>
          {s.warmup
            ? line(`W${s.number}`, `${s.reps ?? '—'} × ${w(s.weight)}`, { quiet: true })
            : line(`Set ${s.number}`, `${s.reps ?? '—'} × ${w(s.weight)}`)}
          {s.intensifiers.map((i) =>
            i.type === 'drop'
              ? line('Drop set', `${i.reps ?? '—'} × ${w(i.weight)}`, { indent: true })
              : i.type === 'partial'
                ? line('Partial reps', `${i.reps ?? '—'} at ${w(s.weight)}`, { indent: true })
                : line(`Superset: ${i.partnerLabel}`, `${i.reps ?? '—'} × ${w(i.weight)}`, { indent: true }),
          )}
        </View>
      ))}
    </>
  );
}
