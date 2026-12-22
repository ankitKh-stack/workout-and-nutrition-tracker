import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardLift } from '@/components/RestTimerBar';
import { Button, Field, InlineError, Segmented } from '@/components/ui';
import { addEntry, addEntryWithNewFood, deleteEntry, getEntry, getFood, updateEntry, ValidationError, type Entry, type Food, type FoodInput } from '@/data/repository';
import { basisAmount, entryNumbers, MEALS, type AmountBasis, type Meal } from '@/domain/nutrition';
import { confirmAsync } from '@/lib/dialogs';
import { formatNumber, parseWeight, whole } from '@/lib/format';
import { fonts } from '@/theme/palette';
import { useTheme } from '@/theme/settings';

// The food details sheet (SPEC.md 3.9), over the screen it was opened from: kcal and Macros
// for 100 g, a Serving or a typed amount of grams, updated live, then Add.
// With an entryId it edits that Entry instead, using the numbers the Entry was logged with.
// With a draft (a complete Open Food Facts result) the Food is saved to My foods only on Add.
export default function FoodAmountScreen() {
  const db = useSQLiteContext();
  const { styles, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const lift = useKeyboardLift();
  const { fontScale } = useWindowDimensions();
  const largeText = fontScale > 1.15;
  const { date, meal, foodId, entryId, draft } = useLocalSearchParams<{ date: string; meal: Meal; foodId?: string; entryId?: string; draft?: string }>();
  const [food, setFood] = useState<((Food | Entry) & { brand?: string }) | null>(null);
  const [basis, setBasis] = useState<AmountBasis>('serving');
  const [text, setText] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // The search field behind the sheet may still have the keyboard up.
  useEffect(() => Keyboard.dismiss(), []);

  useEffect(() => {
    if (entryId) {
      getEntry(db, entryId)
        .then((e) => {
          if (!e) return setError('This entry no longer exists.');
          setFood(e);
          setBasis(e.unit === 'gram' ? 'custom' : 'serving');
          setText(String(e.amount));
        })
        .catch(() => setError('Could not load this entry.'));
    } else if (draft) {
      try {
        setFood({ id: '', ...(JSON.parse(draft) as FoodInput & { brand?: string }) });
      } catch {
        setError('Could not load this food.');
      }
    } else {
      getFood(db, foodId!)
        .then((f) => (f ? setFood(f) : setError('This food no longer exists.')))
        .catch(() => setError('Could not load this food.'));
    }
  }, [db, foodId, entryId, draft]);

  const servingGrams = food?.servingGrams ?? null;
  const parsed = parseWeight(text);
  const count = parsed.ok && parsed.value !== null && parsed.value > 0 ? parsed.value : null;
  const chosen = count === null ? null : basisAmount(basis, count);
  const numbers = food && chosen ? entryNumbers(food, chosen.amount, chosen.unit, servingGrams) : null;
  const grams = chosen && (chosen.unit === 'gram' ? chosen.amount : servingGrams && chosen.amount * servingGrams);

  function describe() {
    if (count === null) return 'kcal';
    if (grams) return `kcal in ${formatNumber(grams)} g`;
    return count === 1 ? 'kcal in 1 serving' : `kcal in ${formatNumber(count)} servings`;
  }

  function changeBasis(next: AmountBasis) {
    // Typing grams starts from the amount on show; the other two start at one.
    setText(next === 'custom' && grams ? String(Math.round(grams * 100) / 100) : '1');
    setBasis(next);
    setError(null);
  }

  function step(by: 1 | -1) {
    setText(String(Math.round(((count ?? 0) + by) * 100) / 100));
    setError(null);
  }

  async function add() {
    if (saving || !food) return;
    if (chosen === null) return setError(parsed.ok ? 'Enter an amount above 0.' : parsed.message);
    setSaving(true);
    try {
      if (entryId) {
        await updateEntry(db, entryId, chosen.amount, chosen.unit);
        router.back();
      } else if (draft) {
        const { name, kcal, protein, carbs, fat, barcode } = food as Food & FoodInput;
        await addEntryWithNewFood(db, { name, kcal, protein, carbs, fat, servingGrams, barcode }, { date, meal, ...chosen });
        router.dismissAll();
      } else {
        await addEntry(db, { date, meal, foodId: foodId!, ...chosen });
        router.dismissAll();
      }
    } catch (e) {
      setError(e instanceof ValidationError ? e.message : entryId ? 'Could not save. Try again.' : 'Could not add. Try again.');
      setSaving(false);
    }
  }

  async function remove() {
    if (!food || saving) return;
    const ok = await confirmAsync(`Delete '${food.name}'?`, 'This removes the entry and its calories from this date.', 'Delete', true);
    if (!ok) return;
    try {
      await deleteEntry(db, entryId!);
      router.back();
    } catch {
      setError('Could not delete. Nothing was removed.');
    }
  }

  const round = { width: 48, minHeight: 48, paddingHorizontal: 0 };

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top }}>
      <Pressable
        accessibilityLabel="Close"
        accessibilityRole="button"
        onPress={() => router.back()}
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.scrim }}
      />
      <View
        ref={lift.ref}
        onLayout={lift.onLayout}
        accessibilityViewIsModal
        style={{
          backgroundColor: colors.surface,
          borderTopLeftRadius: 34,
          borderTopRightRadius: 34,
          overflow: 'hidden',
          flexShrink: 1,
          transform: [{ translateY: -lift.offset }],
        }}
      >
        {/* Scrolls only when large text makes the sheet taller than the screen. */}
        <ScrollView
          alwaysBounceVertical={false}
          keyboardShouldPersistTaps="handled"
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: insets.bottom + 20, gap: 18 }}
        >
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text role="heading" aria-level={1} numberOfLines={2} style={styles.panelTitle}>
                {food?.name ?? ' '}
              </Text>
              {food?.brand ? <Text style={styles.muted}>{food.brand}</Text> : null}
            </View>
            <Button label="" icon="close" accessibilityLabel="Close" onPress={() => router.back()} style={[round, { alignSelf: 'flex-start' }]} />
          </View>
          {servingGrams ? (
            <Segmented
              accessibilityLabel="Amount in"
              value={basis}
              onChange={changeBasis}
              stretch
              options={[
                // A 100 g Serving is the same thing, so it is offered once.
                ...(servingGrams === 100 ? [] : [{ value: '100g' as const, label: '100 g' }]),
                { value: 'serving' as const, label: servingGrams === 100 ? '100 g' : `Serving (${formatNumber(servingGrams)} g)` },
                { value: 'custom' as const, label: 'Custom' },
              ]}
            />
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: largeText ? 'wrap' : 'nowrap', alignItems: 'flex-end', gap: 10 }}>
            {/* With large text, the calories take a row of their own. */}
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: largeText ? '100%' : 0 }}>
              <Text
                style={[styles.number, { fontFamily: fonts.semibold, fontSize: 52, lineHeight: 57, letterSpacing: -1.5, color: colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {numbers ? whole(numbers.kcal) : '—'}
              </Text>
              <Text style={[styles.muted, styles.number]}>{describe()}</Text>
            </View>
            {basis === 'custom' ? null : (
              <Button label="" icon="remove" accessibilityLabel="Less" disabled={count === null || count <= 1} onPress={() => step(-1)} style={round} />
            )}
            <Field
              // Remounted per basis so Custom opens ready to type.
              key={basis}
              value={text}
              onChangeText={(t) => {
                setText(t);
                setError(null);
              }}
              keyboardType="decimal-pad"
              autoFocus={basis === 'custom' && !entryId}
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={add}
              invalid={!!error}
              accessibilityLabel={basis === 'custom' ? 'Grams' : basis === '100g' ? '100 g portions' : 'Servings'}
              style={{ width: (basis === 'custom' ? 96 : 62) * Math.max(1, fontScale), textAlign: 'center', paddingHorizontal: 4, fontSize: 19 }}
            />
            {basis === 'custom' ? (
              <Text style={[styles.body, { alignSelf: 'center' }]}>g</Text>
            ) : (
              <Button label="" icon="add" accessibilityLabel="More" onPress={() => step(1)} style={round} />
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: 9 }}>
            {(
              [
                ['Protein', 'protein'],
                ['Carbs', 'carbs'],
                ['Fat', 'fat'],
              ] as const
            ).map(([label, key]) => (
              <View key={key} accessible style={{ flex: 1, alignItems: 'center', backgroundColor: colors.macro, borderRadius: 26, paddingVertical: 12, paddingHorizontal: 4 }}>
                <Text style={[styles.title, styles.number, { fontFamily: fonts.medium, color: colors.onFood }]}>{numbers ? `${whole(numbers[key])} g` : '—'}</Text>
                <Text style={[styles.rowSubtitle, { color: colors.onFood }]}>{label}</Text>
              </View>
            ))}
          </View>
          {error ? <InlineError>{error}</InlineError> : null}
          <Button
            label={entryId ? 'Save' : `Add to ${MEALS.find((m) => m.meal === meal)?.label ?? 'meal'}`}
            variant="primary"
            onPress={add}
            disabled={!food || count === null || saving}
          />
          {entryId && food ? <Button label="Delete entry" icon="trash-outline" variant="link" onPress={remove} /> : null}
        </ScrollView>
      </View>
    </View>
  );
}
