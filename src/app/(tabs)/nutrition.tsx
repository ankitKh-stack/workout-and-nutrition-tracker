import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button, CardList, ErrorView, PageHeader } from '@/components/ui';
import { WeekPicker } from '@/components/WeekStrip';
import { getFoodLog, getTargets, type FoodLog, type Targets } from '@/data/repository';
import { MEALS, targetProgress, type Meal, type Numbers } from '@/domain/nutrition';
import { formatDayHeading, formatNumber, localDateString, parseLocalDate, whole } from '@/lib/format';
import { useFocusData } from '@/lib/useFocusData';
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

  const stat = (label: string, value: string) => (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.title, styles.number]}>{value}</Text>
    </View>
  );
  const open = openMeal === undefined ? log?.meals.find((m) => m.entries.length > 0)?.meal : openMeal;
  const totals: Numbers | undefined = log?.totals;
  const hasTargets = targets && Object.values(targets).some((t) => t !== null);

  return (
    <View style={styles.screen}>
      <PageHeader title="Nutrition" subtitle={formatDayHeading(parseLocalDate(date))} />
      <ScrollView contentContainerStyle={styles.content}>
        <WeekPicker selected={date} onSelect={setDate} />
        {error ? (
          <ErrorView message="Could not load the food log." onRetry={reload} />
        ) : (
          <>
            {totals && hasTargets ? (
              <TargetSummary totals={totals} targets={targets} />
            ) : (
              <View style={styles.card}>
                <View style={{ flexDirection: 'row' }}>
                  {stat('Calories', totals ? `${whole(totals.kcal)} kcal` : '—')}
                  {stat('Protein', totals ? `${whole(totals.protein)} g` : '—')}
                  {stat('Carbs', totals ? `${whole(totals.carbs)} g` : '—')}
                  {stat('Fat', totals ? `${whole(totals.fat)} g` : '—')}
                </View>
                {targets ? <Button label="Set targets" variant="link" onPress={() => router.push('/more/targets', { withAnchor: true })} /> : null}
              </View>
            )}
            <CardList>
              {MEALS.map(({ meal, label }) => (
                <MealRow
                  key={meal}
                  label={label}
                  section={log?.meals.find((m) => m.meal === meal)}
                  open={open === meal}
                  onToggle={() => setOpenMeal(open === meal ? null : meal)}
                  addDisabled={future}
                  onAdd={() => {
                    setOpenMeal(meal); // so the new Entry is in view on the way back
                    router.push({ pathname: '/add-food', params: { date, meal } });
                  }}
                />
              ))}
            </CardList>
          </>
        )}
      </ScrollView>
    </View>
  );
}

// One Meal in the card: its name over the foods in it, its kcal and a + button. Tapping it shows the Entries, each opening its amount.
function MealRow({
  label,
  section,
  open,
  onToggle,
  addDisabled,
  onAdd,
}: {
  label: string;
  section: FoodLog['meals'][number] | undefined;
  open: boolean;
  onToggle: () => void;
  addDisabled: boolean;
  onAdd: () => void;
}) {
  const { styles, colors } = useTheme();
  const entries = section?.entries ?? [];
  const empty = entries.length === 0;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open && !empty, disabled: empty }}
          disabled={empty}
          onPress={onToggle}
          style={({ pressed }) => [
            { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10 },
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{label}</Text>
            <Text style={styles.rowSubtitle} numberOfLines={1}>
              {section ? entries.map((e) => e.name).join(', ') || 'Nothing yet' : ' '}
            </Text>
          </View>
          {empty ? null : (
            <Text style={[styles.body, styles.number]} accessibilityLabel={`${whole(section!.totals.kcal)} kcal`}>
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
            { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
            addDisabled && styles.buttonDisabled,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </Pressable>
      </View>
      {open && !empty ? (
        <View style={{ backgroundColor: colors.background, borderRadius: 12, paddingHorizontal: 12, marginBottom: 12 }}>
          {entries.map((e, i) => (
            <Pressable
              key={e.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/food-amount', params: { entryId: e.id } })}
              style={({ pressed }) => [
                { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8 },
                i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                pressed && styles.pressed,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.body} numberOfLines={1}>
                  {e.name}
                </Text>
                <Text style={[styles.small, styles.number]}>{formatAmount(e.amount, e.unit)}</Text>
              </View>
              <Text style={[styles.body, styles.number]}>{whole(e.kcal)} kcal</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// Progress against the Targets: Calories with a bar and what's left or over, then a thin bar per Macro.
// A blank Target shows its total alone. Going over is the accent colour: a surplus isn't a failure.
function TargetSummary({ totals, targets }: { totals: Numbers; targets: Targets }) {
  const { styles, colors } = useTheme();
  const bar = (fraction: number, height: number) => (
    <View aria-hidden style={{ height, borderRadius: height / 2, backgroundColor: colors.raised, overflow: 'hidden' }}>
      <View style={{ width: `${fraction * 100}%`, height, backgroundColor: colors.accent }} />
    </View>
  );
  const kcal = targetProgress(totals.kcal, targets.kcal);
  const kcalOver = kcal !== null && Math.round(kcal.over) > 0;
  const macros = [
    { key: 'protein', label: 'Protein' },
    { key: 'carbs', label: 'Carbs' },
    { key: 'fat', label: 'Fat' },
  ] as const;

  return (
    <View style={[styles.card, { gap: 12 }]}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={[styles.title, styles.number, { flex: 1 }]}>
            {kcal ? `${whole(kcal.eaten)} of ${whole(kcal.target)} kcal` : `${whole(totals.kcal)} kcal`}
          </Text>
          {kcal ? (
            <Text style={[styles.muted, styles.number, kcalOver && { color: colors.accent }]}>
              {kcalOver ? `${whole(kcal.over)} over` : `${whole(kcal.left)} left`}
            </Text>
          ) : null}
        </View>
        {kcal ? bar(kcal.fraction, 8) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {macros.map(({ key, label }) => {
          const p = targetProgress(totals[key], targets[key]);
          const over = p !== null && Math.round(p.over) > 0;
          return (
            <View key={key} style={{ flex: 1, gap: 4 }}>
              <Text style={styles.label}>{label}</Text>
              <Text style={[styles.bodyStrong, styles.number, over && { color: colors.accent }]}>
                {p ? `${whole(p.eaten)} / ${whole(p.target)} g` : `${whole(totals[key])} g`}
              </Text>
              {p ? bar(p.fraction, 4) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}
