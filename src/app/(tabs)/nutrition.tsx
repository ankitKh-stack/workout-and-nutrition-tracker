import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { FillCapsule } from '@/components/FillCapsule';
import { Button, ErrorView, PageHeader } from '@/components/ui';
import { WeekPicker } from '@/components/WeekStrip';
import { getFoodLog, getTargets, type FoodLog, type Targets } from '@/data/repository';
import { MEALS, targetProgress, type Meal, type Numbers } from '@/domain/nutrition';
import { formatNumber, localDateString, whole } from '@/lib/format';
import { useFocusData } from '@/lib/useFocusData';
import { fonts } from '@/theme/palette';
import { useTheme } from '@/theme/settings';

const formatAmount = (amount: number, unit: 'serving' | 'gram') =>
  unit === 'gram' ? `${formatNumber(amount)} g` : `${formatNumber(amount)} serving${amount === 1 ? '' : 's'}`;

// Food log (SPEC.md 3.9): the selected Date's Entries (today by default; future Dates view-only) in the four Meals, with totals for the Date.
export default function NutritionScreen() {
  const db = useSQLiteContext();
  const { styles } = useTheme();
  const today = localDateString(new Date());
  const [date, setDate] = useState(today);
  const future = date > today;
  // The one Meal showing its Entries; undefined means the user hasn't chosen, so the first with any is open.
  const [openMeal, setOpenMeal] = useState<Meal | null>();
  const { data, error, reload } = useFocusData(
    () => Promise.all([getFoodLog(db, date), getTargets(db)]),
    [db, date],
  );
  const [log, targets] = data ?? [];

  const open = openMeal === undefined ? log?.meals.find((m) => m.entries.length > 0)?.meal : openMeal;
  const shownMeal = log?.meals.find((m) => m.meal === open && m.entries.length > 0)?.meal;
  const noTargets = targets && Object.values(targets).every((t) => t === null);

  return (
    <View style={styles.screen}>
      <PageHeader title="Nutrition" />
      <ScrollView contentContainerStyle={styles.content}>
        <WeekPicker selected={date} onSelect={setDate} />
        {error ? (
          <ErrorView message="Could not load the food log." onRetry={reload} />
        ) : (
          <>
            {/* The key starts the capsules afresh once there is something to show, so nothing moves when the screen opens. */}
            <TargetCapsules key={data ? 'loaded' : 'loading'} totals={log?.totals} targets={targets} />
            {noTargets ? <Button label="Set targets" variant="link" onPress={() => router.push('/more/targets', { withAnchor: true })} /> : null}
            <View style={[styles.card, { paddingVertical: 4, gap: 0 }]}>
              {MEALS.map(({ meal, label }, i) => (
                <MealRow
                  key={meal}
                  label={label}
                  section={log?.meals.find((m) => m.meal === meal)}
                  // The nested area of an open Meal already sets it apart from the next one.
                  divider={i > 0 && shownMeal !== MEALS[i - 1].meal}
                  open={open === meal}
                  onToggle={() => setOpenMeal(open === meal ? null : meal)}
                  addDisabled={future}
                  onAdd={() => {
                    setOpenMeal(meal); // so the new Entry is in view on the way back
                    router.push({ pathname: '/add-food', params: { date, meal } });
                  }}
                />
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

// One Meal in the panel: its name over the foods in it, its kcal and a + button. Tapping it shows the Entries, each opening its amount.
function MealRow({
  label,
  section,
  divider,
  open,
  onToggle,
  addDisabled,
  onAdd,
}: {
  label: string;
  section: FoodLog['meals'][number] | undefined;
  /** A hairline above it. */
  divider: boolean;
  open: boolean;
  onToggle: () => void;
  addDisabled: boolean;
  onAdd: () => void;
}) {
  const { styles, colors } = useTheme();
  const entries = section?.entries ?? [];
  const empty = entries.length === 0;
  const showEntries = open && !empty;
  return (
    <View style={divider && { borderTopWidth: 1, borderTopColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showEntries, disabled: empty }}
          disabled={empty}
          onPress={onToggle}
          style={({ pressed }) => [
            { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingVertical: 11 },
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{label}</Text>
            {showEntries ? null : (
              <Text style={styles.rowSubtitle} numberOfLines={1}>
                {section ? entries.map((e) => e.name).join(', ') || 'Nothing yet' : ' '}
              </Text>
            )}
          </View>
          {empty ? null : (
            <Text style={[styles.rowTitle, styles.number]} accessibilityLabel={`${whole(section!.totals.kcal)} kcal`}>
              {whole(section!.totals.kcal)}
            </Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add food to ${label}`}
          accessibilityState={{ disabled: addDisabled }}
          disabled={addDisabled}
          onPress={onAdd}
          hitSlop={6}
          style={({ pressed }) => [
            { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
            addDisabled && styles.buttonDisabled,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </Pressable>
      </View>
      {showEntries ? (
        <View style={{ backgroundColor: colors.nested, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 14, marginBottom: 12 }}>
          {entries.map((e, i) => (
            <Pressable
              key={e.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/food-amount', params: { entryId: e.id } })}
              style={({ pressed }) => [
                { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8 },
                // The usual hairline colour doesn't show on the nested area.
                i > 0 && { borderTopWidth: 1, borderTopColor: colors.raised },
                pressed && styles.pressed,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.body} numberOfLines={1}>
                  {e.name}
                </Text>
                <Text style={[styles.rowSubtitle, styles.number]}>{formatAmount(e.amount, e.unit)}</Text>
              </View>
              <Text style={[styles.bodyStrong, styles.number]}>{whole(e.kcal)} kcal</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const MACROS = [
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
] as const;

// Calories and each Macro, filling a capsule towards their Target. A blank Target shows its total alone, with no fill.
// Going over says so in words, in the same orange: a surplus isn't a failure.
function TargetCapsules({ totals, targets }: { totals: Numbers | undefined; targets: Targets | undefined }) {
  const { styles, colors } = useTheme();
  // With large text, calories take a row of their own.
  const stacked = useWindowDimensions().fontScale > 1.15;

  const capsule = (key: keyof Numbers, label: string) => {
    const calories = key === 'kcal';
    const eaten = totals ? whole(totals[key]) : '—';
    const p = totals && targets ? targetProgress(totals[key], targets[key]) : null;
    const over = p !== null && Math.round(p.over) > 0;
    const progress = calories
      ? [p && (over ? `${whole(p.over)} over` : `${whole(p.left)} left`)]
      : [p && `of ${whole(p.target)} g`, over && `${whole(p.over)} g over`];
    const lines = calories ? ['kcal eaten', ...progress] : [...progress, label];
    const content = (color: string) => (
      <>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.number,
            calories
              ? { fontFamily: fonts.semibold, fontSize: 34, lineHeight: 38, letterSpacing: -1 }
              : { fontFamily: fonts.medium, fontSize: 19, lineHeight: 24, textAlign: 'center' },
            { color },
          ]}
        >
          {calories || p || !totals ? eaten : `${eaten} g`}
        </Text>
        {lines.map((line) =>
          line ? (
            <Text key={line} style={[styles.rowSubtitle, styles.number, { color, textAlign: calories ? 'left' : 'center' }]}>
              {line}
            </Text>
          ) : null,
        )}
      </>
    );
    return (
      <View
        key={key}
        accessible
        role="group"
        accessibilityLabel={[label, `${eaten} ${calories ? 'kcal' : 'g'} eaten`, ...progress].filter(Boolean).join(', ')}
        style={{ flexGrow: calories ? 1.9 : 1, flexShrink: 1, flexBasis: calories && stacked ? '100%' : 0 }}
      >
        <FillCapsule
          vertical
          fill={p?.fraction ?? 0}
          trackColor={colors.surface}
          fillColor={calories ? colors.calories : colors.macro}
          radius={30}
          style={{ flexGrow: 1, minHeight: 178, justifyContent: 'flex-end', paddingVertical: 16, paddingLeft: calories ? 20 : 3, paddingRight: 3 }}
          onFill={content(colors.onFood)}
        >
          {content(colors.text)}
        </FillCapsule>
      </View>
    );
  };

  return (
    <View style={{ flexDirection: 'row', flexWrap: stacked ? 'wrap' : 'nowrap', gap: 9 }}>
      {capsule('kcal', 'Calories')}
      {MACROS.map(({ key, label }) => capsule(key, label))}
    </View>
  );
}
