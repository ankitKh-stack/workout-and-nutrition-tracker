import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import type { CalendarWorkout } from '@/data/repository';
import { darkerLevel, type ShadeLevel } from '@/domain/progress';
import { formatDateShort, formatDateWeekday, levelName, localDateString, plural } from '@/lib/format';
import { fonts, shadeStyle } from '@/theme/palette';
import { useTheme } from '@/theme/settings';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** This week's dates, Monday to Sunday, and today. */
function thisWeek() {
  const now = new Date();
  const monday = now.getDate() - ((now.getDay() + 6) % 7);
  const dates = WEEKDAYS.map((_, i) => localDateString(new Date(now.getFullYear(), now.getMonth(), monday + i)));
  return { dates, today: localDateString(now) };
}

/**
 * This week as seven capsules in the calendar's own shading: the home
 * screen's answer to "when did I last train, and how did it go?". Tapping it
 * opens the Calendar.
 */
export function WeekStrip({ workouts }: { workouts: CalendarWorkout[] }) {
  const { styles, colors } = useTheme();
  const { dates, today } = thisWeek();
  const levels = dates.map((date) =>
    workouts.filter((w) => w.date === date).reduce<ShadeLevel>((acc, w) => darkerLevel(acc, w.progress.level), 'none'),
  );
  const count = workouts.filter((w) => w.date >= dates[0] && w.date <= dates[6]).length;
  const latest = workouts.reduce<string | null>((d, w) => (d === null || w.date > d ? w.date : d), null);
  const trained = dates.flatMap((date, i) => (levels[i] === 'none' ? [] : `${formatDateShort(date)} ${levelName(levels[i])}`));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`This week: ${plural(count, 'workout')}. ${trained.length > 0 ? `${trained.join(', ')}. ` : ''}Today is ${formatDateWeekday(today)}. Open the calendar.`}
      onPress={() => router.push('/calendar')}
      style={({ pressed }) => [styles.card, { gap: 12 }, pressed && styles.pressed]}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12 }}>
        <Text style={[styles.rowTitle, { flexGrow: 1 }]}>This week</Text>
        <Text style={[styles.muted, styles.number]}>
          {plural(count, 'workout')}
          {latest ? `, last ${formatDateShort(latest)}` : ''}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {dates.map((date, i) => {
          const level = levels[i];
          const isToday = date === today;
          const future = date > today;
          return (
            // At least the capsule's width; large text makes it wider.
            <View key={date} style={{ minWidth: 38, alignItems: 'center' }}>
              <View
                style={{
                  width: 38,
                  height: 82,
                  marginBottom: 7,
                  borderRadius: 19,
                  // Zero volume is an empty capsule, told apart by its outline.
                  backgroundColor: shadeStyle(colors, level).backgroundColor,
                  borderWidth: isToday ? 2 : 0,
                  borderColor: colors.text,
                  opacity: future ? 0.55 : 1,
                }}
              >
                {level === 'zero' ? (
                  <View style={{ flex: 1, margin: isToday ? 2 : 0, borderRadius: 19, borderWidth: 1.5, borderColor: colors.zeroOutline }} />
                ) : null}
              </View>
              <Text style={{ fontFamily: fonts.light, fontSize: 11, lineHeight: 15, color: colors.muted }}>{WEEKDAYS[i]}</Text>
              <Text style={[styles.bodyStrong, styles.number, future && { opacity: 0.6 }]}>{Number(date.slice(8))}</Text>
            </View>
          );
        })}
      </View>
    </Pressable>
  );
}

/** This week's letters and dates, each tapped on its own (the Nutrition tab); `selected` is filled in, and today is outlined. */
export function WeekPicker({ selected, onSelect }: { selected: string; onSelect: (date: string) => void }) {
  const { styles, colors } = useTheme();
  const { dates, today } = thisWeek();
  return (
    // Each date's touch area is a seventh of the width; the outer ones reach past the panels' edges so the capsules line up with them.
    <View style={{ flexDirection: 'row', marginHorizontal: -6 }}>
      {dates.map((date, i) => {
        const isSelected = date === selected;
        const color = isSelected ? colors.background : colors.text;
        return (
          <Pressable
            key={date}
            accessibilityRole="button"
            accessibilityLabel={`${formatDateWeekday(date)}${date === today ? ', today' : ''}`}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(date)}
            style={({ pressed }) => [{ flex: 1, alignItems: 'center' }, pressed && styles.pressed]}
          >
            <View
              style={{
                minWidth: 38,
                paddingVertical: 6,
                borderRadius: 19,
                alignItems: 'center',
                backgroundColor: isSelected ? colors.text : 'transparent',
                borderWidth: 1.5,
                borderColor: date === today ? colors.text : 'transparent',
              }}
            >
              <Text style={{ fontFamily: fonts.light, fontSize: 11, lineHeight: 15, color }}>{WEEKDAYS[i]}</Text>
              <Text style={[styles.bodyStrong, styles.number, { color }]}>{Number(date.slice(8))}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
