import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { Button, CardList, CardRow, Chevron, EmptyText, Field, InlineError } from '@/components/ui';
import { listFoods } from '@/data/repository';
import type { DraftFood } from '@/domain/openFoodFacts';
import { draftRoute } from '@/lib/draftRoute';
import { whole } from '@/lib/format';
import { NOT_ANSWERING, OpenFoodFactsError, searchOpenFoodFacts } from '@/lib/openFoodFacts';
import { useFocusData } from '@/lib/useFocusData';
import { useTheme } from '@/theme/settings';

type OnlineSearch =
  | { query: string; status: 'loading' }
  | { query: string; status: 'done'; results: DraftFood[] }
  | { query: string; status: 'error'; message: string };

// Add food (SPEC.md 3.9): searches My foods as you type, offline. Picking a
// Food opens its details sheet; Create opens the food form. Open Food Facts is searched only
// when asked, by its row or the keyboard's search key (ADR 0001). Scan opens the scanner.
export default function AddFoodScreen() {
  const db = useSQLiteContext();
  const { styles, colors } = useTheme();
  const { date, meal } = useLocalSearchParams<{ date: string; meal: string }>();
  const [query, setQuery] = useState('');
  const { data: foods } = useFocusData(() => listFoods(db, query), [db, query]);
  const [online, setOnline] = useState<OnlineSearch | null>(null);
  const term = query.trim();
  const shown = online?.query === term ? online : null; // results belong to the text they were searched for

  async function searchOnline() {
    if (online?.status === 'loading') return;
    setOnline({ query: term, status: 'loading' });
    try {
      setOnline({ query: term, status: 'done', results: await searchOpenFoodFacts(term) });
    } catch (e) {
      setOnline({ query: term, status: 'error', message: e instanceof OpenFoodFactsError ? e.message : NOT_ANSWERING });
    }
  }

  async function pick(d: DraftFood) {
    router.push(await draftRoute(db, d, date, meal));
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Field
        onPage
        value={query}
        onChangeText={setQuery}
        placeholder="Search foods"
        autoFocus
        returnKeyType="search"
        onSubmitEditing={() => term && searchOnline()}
        accessibilityLabel="Search foods"
      />
      <View style={styles.buttonRow}>
        <Button
          label="Scan"
          icon="barcode-outline"
          accessibilityLabel="Scan a barcode"
          style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/scan-food', params: { date, meal } })}
        />
        <Button
          label="Create"
          icon="add"
          accessibilityLabel="Create a food"
          style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/food-form', params: { date, meal, name: term } })}
        />
      </View>
      <Text style={styles.sectionTitle}>My foods</Text>
      {foods?.length ? (
        <CardList>
          {foods.map((f) => (
            <CardRow
              key={f.id}
              title={f.name}
              subtitle={`${whole(f.kcal)} kcal per Serving${f.servingGrams ? ` (${whole(f.servingGrams)} g)` : ''}`}
              onPress={() => router.push({ pathname: '/food-amount', params: { date, meal, foodId: f.id } })}
              right={<Chevron />}
            />
          ))}
        </CardList>
      ) : null}
      {foods?.length === 0 ? <EmptyText>{term ? 'No food in My foods matches.' : 'My foods is empty.'}</EmptyText> : null}
      {term ? (
        <>
          <Text style={styles.sectionTitle}>Open Food Facts</Text>
          {shown?.status === 'error' ? <InlineError>{shown.message}</InlineError> : null}
          {shown?.status === 'done' && shown.results.length === 0 ? <EmptyText>Open Food Facts has no match.</EmptyText> : null}
          {shown?.status === 'done' && shown.results.length ? (
            <>
              <CardList>
                {shown.results.map((d, i) => (
                  <CardRow
                    key={`${d.barcode ?? ''}-${i}`}
                    title={d.name || 'Unnamed food'}
                    subtitle={[d.brand, d.kcal === null || d.missing.length ? 'Some numbers missing' : `${whole((d.kcal / d.servingGrams!) * 100)} kcal per 100 g`]
                      .filter(Boolean)
                      .join(' · ')}
                    onPress={() => pick(d)}
                    right={<Chevron />}
                  />
                ))}
              </CardList>
              <Text style={styles.muted}>Data from Open Food Facts (ODbL).</Text>
            </>
          ) : null}
          {shown?.status !== 'done' ? (
            <CardList>
              <CardRow
                title={`Look up '${term}' online`}
                onPress={searchOnline}
                disabled={online?.status === 'loading'}
                right={online?.status === 'loading' ? <ActivityIndicator color={colors.accent} /> : <Chevron />}
              />
            </CardList>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}
