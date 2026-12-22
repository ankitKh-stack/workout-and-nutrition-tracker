import Ionicons from '@expo/vector-icons/Ionicons';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { ErrorView, PageHeader } from '@/components/ui';
import { getCalendarWorkouts, type CalendarWorkout } from '@/data/repository';
import { darkerLevel, type ShadeLevel } from '@/domain/progress';
import {
  formatChange,
  formatDateWeekday,
  formatWeight,
  levelName,
  localDateString,
  monthLong,
  parseLocalDate,
  plural,
} from '@/lib/format';
import { useFocusData } from '@/lib/useFocusData';
import { fonts, onShade } from '@/theme/palette';
import { useSettings, useTheme } from '@/theme/settings';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const LEGEND: ShadeLevel[] = ['none', 'zero', 1, 2, 3, 4];

const firstOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);

/** The month's dates laid out Monday-first in weeks; null pads days outside the month. */
function monthWeeks(month: Date): (Date | null)[][] {
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const lead = (month.getDay() + 6) % 7; // blanks before the 1st, Monday = 0
  const cells: (Date | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// Calendar (SPEC.md 3.8): one month at a time, each date a capsule filled in the
// shade of its workout's progress level, with buttons to move between months.
export default function CalendarScreen() {
  const db = useSQLiteContext();
  const { styles, colors, theme } = useTheme();
  const { unit } = useSettings();
  const smallPhone = useWindowDimensions().width < 380;
  const { data: workouts, error, reload } = useFocusData(() => getCalendarWorkouts(db), [db]);
  const [month, setMonth] = useState(() => firstOfMonth(new Date()));
  const [selected, setSelected] = useState<string | null>(null);

  const { byDate, earliestMonth } = useMemo(() => {
    const map = new Map<string, CalendarWorkout[]>();
    let earliest: string | null = null;
    for (const w of workouts ?? []) {
      map.set(w.date, [...(map.get(w.date) ?? []), w]);
      if (earliest === null || w.date < earliest) earliest = w.date;
    }
    return {
      byDate: map,
      earliestMonth: earliest ? firstOfMonth(parseLocalDate(earliest)) : firstOfMonth(new Date()),
    };
  }, [workouts]);

  if (error) return <ErrorView message="Could not load the calendar." onRetry={reload} />;

  const today = localDateString(new Date());
  const currentMonth = firstOfMonth(new Date());
  // Months can be browsed from the first logged workout up to the current month.
  const canGoBack = month > earliestMonth;
  const canGoForward = month < currentMonth;
  const goTo = (n: number) => {
    setMonth((m) => addMonths(m, n));
    setSelected(null);
  };

  const levelFor = (date: string): ShadeLevel =>
    (byDate.get(date) ?? []).reduce<ShadeLevel>((acc, w) => darkerLevel(acc, w.progress.level), 'none');
  // Zero volume is an empty capsule, told apart by its outline.
  const shade = (l: ShadeLevel) => ({
    backgroundColor: colors.shades[l === 'zero' ? 'none' : l],
    borderWidth: l === 'zero' ? 1.5 : 0,
    borderColor: colors.zeroOutline,
  });

  const selectedWorkouts = selected
    ? [...(byDate.get(selected) ?? [])].sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
    : [];
  // The month answers "am I training, and how much?": days trained and the month's total volume.
  const monthKey = localDateString(month).slice(0, 7);
  const workoutsThisMonth = [...byDate.keys()].filter((d) => d.startsWith(monthKey)).length;
  const monthVolume = (workouts ?? []).filter((w) => w.date.startsWith(monthKey)).reduce((sum, w) => sum + w.volume, 0);

  const navButton = (label: string, enabled: boolean, onPress: () => void, a11y: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      hitSlop={2}
      style={({ pressed }) => [
        { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised },
        !enabled && { opacity: 0.35 },
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={label === '‹' ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.text} />
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <PageHeader title="Calendar" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {navButton('‹', canGoBack, () => goTo(-1), 'Previous month')}
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[styles.title, { fontSize: 19, textAlign: 'center' }]}>
                {monthLong(month.getMonth())} {month.getFullYear()}
              </Text>
              <Text style={[styles.muted, styles.number, { textAlign: 'center' }]}>
                {workoutsThisMonth === 0
                  ? 'No workouts'
                  : `${plural(workoutsThisMonth, 'workout day')}, ${formatWeight(monthVolume, unit)} ${unit} total`}
              </Text>
            </View>
            {navButton('›', canGoForward, () => goTo(1), 'Next month')}
          </View>

          {/* On a small phone the grid is wider than the rest of the panel, so each date keeps a 44-point touch area. */}
          <View style={{ gap: 7, marginTop: 2, marginHorizontal: smallPhone ? -12 : 0 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {WEEKDAYS.map((d, i) => (
                <Text key={i} style={[styles.label, { flex: 1, fontSize: 11, lineHeight: 15, textAlign: 'center' }]}>
                  {d}
                </Text>
              ))}
            </View>
            {monthWeeks(month).map((week, wi) => (
              <View key={wi} style={{ flexDirection: 'row', gap: 6 }}>
                {week.map((day, di) => {
                  if (!day) return <View key={di} style={{ flex: 1 }} />;
                  const date = localDateString(day);
                  const future = date > today;
                  const level = future ? 'none' : levelFor(date);
                  const isSelected = selected === date;
                  return (
                    <Pressable
                      key={di}
                      accessibilityRole="button"
                      accessibilityLabel={`${formatDateWeekday(date)}${date === today ? ', today' : ''}, ${levelName(level)}`}
                      accessibilityState={{ selected: isSelected, disabled: future }}
                      disabled={future}
                      onPress={() => setSelected(date)}
                      // The gaps between dates are part of their touch areas.
                      hitSlop={3}
                      style={{
                        flex: 1,
                        minHeight: 50,
                        borderRadius: 21,
                        alignItems: 'center',
                        justifyContent: 'center',
                        ...shade(level),
                        opacity: future ? 0.45 : 1,
                        boxShadow: isSelected ? `0 0 0 2px ${colors.surface}, 0 0 0 4px ${colors.text}` : undefined,
                      }}
                    >
                      <Text
                        style={[
                          styles.body,
                          styles.number,
                          { color: onShade(level, theme) },
                          date === today && { fontFamily: fonts.semibold },
                        ]}
                      >
                        {day.getDate()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 4 }}>
            <Text style={[styles.rowSubtitle, { marginRight: 4 }]}>Less</Text>
            {LEGEND.map((l) => (
              <View
                key={String(l)}
                accessible
                accessibilityRole="image"
                accessibilityLabel={levelName(l)}
                style={{ width: 12, height: 20, borderRadius: 6, ...shade(l) }}
              />
            ))}
            <Text style={[styles.rowSubtitle, { marginLeft: 4 }]}>More</Text>
          </View>
        </View>

        <View style={[styles.card, { paddingVertical: 14, gap: 12 }]}>
          {workouts && workouts.length === 0 ? (
            <Text style={styles.muted}>No workouts logged yet. Finish a workout to see it here.</Text>
          ) : selected === null ? (
            <Text style={styles.muted}>Tap a date to see its workouts.</Text>
          ) : (
            <>
              <Text style={styles.rowTitle}>{formatDateWeekday(selected)}</Text>
              {selectedWorkouts.length === 0 ? <Text style={styles.muted}>No workout logged</Text> : null}
              {selectedWorkouts.map((w) => (
                <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <View
                    accessible
                    accessibilityRole="image"
                    accessibilityLabel={levelName(w.progress.level)}
                    style={{ width: 26, height: 46, borderRadius: 13, ...shade(w.progress.level) }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.body, { fontSize: 16, lineHeight: 22 }]}>{w.dayName}</Text>
                    <Text style={[styles.muted, styles.number]}>{formatChange(w.progress.result)}</Text>
                  </View>
                  <Text style={[styles.title, styles.number]}>
                    {formatWeight(w.volume, unit)}
                    <Text style={styles.muted}> {unit}</Text>
                  </Text>
                </View>
              ))}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
