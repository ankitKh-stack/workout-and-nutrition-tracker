import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { ReorderableList, type DragHandlers } from '@/components/ReorderableList';
import { Button, CardList, Chevron, DraggableRow, ErrorView, PageHeader } from '@/components/ui';
import { WeekStrip } from '@/components/WeekStrip';
import { getCalendarWorkouts, listDays, reorderDays, type DaySummary } from '@/data/repository';
import { formatDateWeekday, formatTime, plural } from '@/lib/format';
import { useFocusData } from '@/lib/useFocusData';
import { fonts } from '@/theme/palette';
import { useTheme } from '@/theme/settings';

const openDay = (dayId: string) => router.push({ pathname: '/workouts/day/[dayId]', params: { dayId } });

// Home / Day list (SPEC.md 3.1). A day with a workout in progress comes first,
// in its own blue panel, so the user can get back to it in one tap. The other
// days share one panel. Holding a day and dragging it moves it.
export default function HomeScreen() {
  const db = useSQLiteContext();
  const { styles } = useTheme();
  const { data, error, reload } = useFocusData(
    async () => ({ days: await listDays(db), workouts: await getCalendarWorkouts(db) }),
    [db],
  );
  const days = data?.days;
  // Memoised: a list that is new on every render would drop the order just dragged before it is saved.
  const [active, others] = useMemo(
    () => [days?.filter((d) => d.inProgressSince !== null) ?? [], days?.filter((d) => d.inProgressSince === null) ?? []],
    [days],
  );
  const [dragging, setDragging] = useState(false);
  // The two lists are saved as one order; days in progress always come first.
  const reorder = (activeIds: string[], otherIds: string[]) => reorderDays(db, [...activeIds, ...otherIds]).then(reload, reload);
  const ids = (list: DaySummary[]) => list.map((d) => d.id);

  if (error) return <ErrorView message="Could not load your days." onRetry={reload} />;

  return (
    <View style={styles.screen}>
      <PageHeader title="Workouts" />
      <ScrollView contentContainerStyle={styles.content} scrollEnabled={!dragging}>
        {/* The week sits above the days so it is the first thing seen. */}
        {data && data.workouts.length > 0 ? <WeekStrip workouts={data.workouts} /> : null}
        {active.length > 0 ? (
          <ReorderableList
            items={active}
            keyOf={(day) => day.id}
            onDragChange={setDragging}
            onReorder={(keys) => reorder(keys, ids(others))}
            renderItem={(day, drag) => <InProgressPanel day={day} lifted={drag.active} handlers={drag.handlers} />}
          />
        ) : null}
        {others.length > 0 ? (
          <CardList>
            <ReorderableList
              items={others}
              gap={0}
              keyOf={(day) => day.id}
              onDragChange={setDragging}
              onReorder={(keys) => reorder(ids(active), keys)}
              renderItem={(day, drag) => (
                <DraggableRow
                  {...drag.handlers}
                  lifted={drag.active}
                  first={drag.index === 0}
                  title={day.name}
                  subtitle={`${plural(day.exerciseCount, 'exercise')}, ${
                    day.lastWorkoutDate ? `last ${formatDateWeekday(day.lastWorkoutDate)}` : 'no workouts yet'
                  }`}
                  right={<Chevron />}
                  onPress={() => openDay(day.id)}
                />
              )}
            />
          </CardList>
        ) : null}
        {days ? (
          <Button
            label="New day"
            icon={days.length === 0 ? 'add' : undefined}
            variant={days.length === 0 ? 'primary' : 'link'}
            onPress={() => router.push('/name-day')}
          />
        ) : null}
        {days ? <GettingStarted days={days} /> : null}
        {days && days.length === 0 ? (
          <Text style={[styles.muted, { textAlign: 'center' }]}>Common splits: Push day, Pull day, Leg day, Upper, Lower, Full body.</Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** A day with a workout in progress. The whole panel is one button, so Continue goes where tapping the day goes. */
function InProgressPanel({ day, lifted, handlers }: { day: DaySummary; lifted: boolean; handlers: DragHandlers }) {
  const { styles, colors } = useTheme();
  const small = [styles.muted, styles.number, { color: colors.onBlueMuted }];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openDay(day.id)}
      {...handlers}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.inProgress, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
        lifted ? { boxShadow: `0 0 0 1.5px ${colors.text}` } : pressed && styles.pressed,
      ]}
    >
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 150 }}>
        <Text style={small}>In progress since {formatTime(day.inProgressSince!)}</Text>
        <Text style={[styles.panelTitle, { marginVertical: 2 }]} numberOfLines={2}>
          {day.name}
        </Text>
        <Text style={small}>{plural(day.exerciseCount, 'exercise')}</Text>
      </View>
      <View style={{ backgroundColor: colors.primary, borderRadius: 999, paddingVertical: 15, paddingHorizontal: 22 }}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.onPrimary }}>Continue</Text>
      </View>
    </Pressable>
  );
}

/**
 * First-run checklist (shown until the first workout is finished). Each step's
 * tick is computed from the real data, so it doubles as the empty state.
 */
function GettingStarted({ days }: { days: DaySummary[] }) {
  const { styles, colors } = useTheme();
  const steps = [
    { label: 'Name a day, like Push day', done: days.length > 0 },
    { label: 'Add the exercises you do that day', done: days.some((d) => d.exerciseCount > 0) },
    { label: 'Start a workout and log your sets', done: days.some((d) => d.inProgressSince !== null || d.lastWorkoutDate !== null) },
    { label: 'Finish it to see it on the calendar', done: days.some((d) => d.lastWorkoutDate !== null) },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Text style={[styles.rowTitle, { flex: 1 }]}>Getting started</Text>
        <Text style={[styles.muted, styles.number]}>
          {doneCount} of {steps.length} done
        </Text>
      </View>
      {steps.map((s) => (
        <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 }}>
          <Ionicons
            name={s.done ? 'checkmark-circle' : 'ellipse-outline'}
            size={20}
            color={s.done ? colors.action : colors.muted}
          />
          <Text style={[styles.body, { flex: 1 }, s.done && { color: colors.muted, textDecorationLine: 'line-through' }]}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}
