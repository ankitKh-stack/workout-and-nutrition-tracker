import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';

import { FillCapsule } from '@/components/FillCapsule';
import { KeyboardAwareScroll, useRevealAboveKeyboard } from '@/components/KeyboardAwareScroll';
import { NoteWindow } from '@/components/NoteWindow';
import { RestTimerBar } from '@/components/RestTimerBar';
import { SetField } from '@/components/SetField';
import { Button, EmptyText, ErrorView, InlineError } from '@/components/ui';
import {
  addSet,
  countIntensifiers,
  fillSetFromLast,
  getLoggingData,
  removeIntensifier,
  removeSet,
  setVariationNote,
  swapVariation,
  type IntensifierRow,
  type NormalSetRow,
} from '@/data/repository';
import { newlyDone, offersRest, type RowKind } from '@/domain/restTimer';
import { confirmAsync } from '@/lib/dialogs';
import { formatDateShort, formatNumber, formatWeight, plural, toDisplayWeight, type Unit } from '@/lib/format';
import { useFocusData } from '@/lib/useFocusData';
import { useRestTimer } from '@/lib/restTimer';
import { drainWrites, enqueueWrite, requestFocus, takeFocusRequest } from '@/lib/writeQueue';
import { fonts } from '@/theme/palette';
import { useSettings, useTheme } from '@/theme/settings';

// Exercise logging (SPEC.md 3.5)
export default function LogScreen() {
  const db = useSQLiteContext();
  const { styles, colors } = useTheme();
  const { unit } = useSettings();
  const { workoutId, exerciseId } = useLocalSearchParams<{ workoutId: string; exerciseId: string }>();
  const [focusId, setFocusId] = useState<string | null>(null);
  const [failedWrites, setFailedWrites] = useState<(() => Promise<void>)[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // "Add set" asks for a working set or a warm-up set.
  const [adding, setAdding] = useState(false);
  /** The note window: closed, or open to read (Edit) or straight to editing (Write). */
  const [noteWindow, setNoteWindow] = useState<'closed' | 'read' | 'write'>('closed');
  const opened = useRef(false);
  // Whether each set is done, as of the last time one of its fields was left. The screen doesn't reload on
  // each save, so this stands in for the stored values until they change.
  const [doneById, setDoneById] = useState<Record<string, { key: string; done: boolean }>>({});

  const { data, error, reload } = useFocusData(async () => {
    // Field edits save in the background; wait so the reload sees them.
    await drainWrites();
    const firstLoad = !opened.current;
    opened.current = true;
    let d = await getLoggingData(db, workoutId, exerciseId);
    // A freshly opened exercise with nothing logged gets one empty set row,
    // so the reps and weight fields are visible straight away.
    if (d && firstLoad && d.workoutStatus === 'in_progress' && d.sets.length === 0 && d.partnerSets.length === 0) {
      requestFocus(await addSet(db, workoutId, d.selectedVariationId));
      d = await getLoggingData(db, workoutId, exerciseId);
    }
    setFocusId(takeFocusRequest());
    const keys = new Set(d?.sets.map((s) => valuesKeyOf(s, unit)));
    setDoneById((all) => Object.fromEntries(Object.entries(all).filter(([, v]) => keys.has(v.key))));
    return d;
  }, [db, workoutId, exerciseId, unit]);

  const rest = useRestTimer();
  const { cancelFor } = rest;
  // A workout that ended (finished, auto-ended or discarded) has no rest to time.
  useEffect(() => {
    if (data === null || (data && data.workoutStatus !== 'in_progress')) cancelFor({ workoutId });
  }, [data, workoutId, cancelFor]);

  if (error) return <ErrorView message="Could not load this exercise." onRetry={reload} />;
  if (data === undefined) return <View style={styles.screen} />;
  if (data === null) {
    return (
      <View style={styles.centered}>
        {/* Also reached when an empty workout was discarded after an hour of no activity. */}
        <EmptyText>This workout or exercise no longer exists.</EmptyText>
      </View>
    );
  }
  if (data.workoutStatus !== 'in_progress') {
    return (
      <View style={styles.centered}>
        <Stack.Screen options={{ title: data.exerciseName }} />
        <EmptyText>This workout has been finished. Start a new workout from the day screen to log more sets.</EmptyText>
      </View>
    );
  }

  const onSaveError = (retry: () => Promise<void>) => setFailedWrites((list) => [...list, retry]);

  async function retryWrites() {
    const list = failedWrites;
    setFailedWrites([]);
    for (const write of list) {
      try {
        await write();
      } catch {
        onSaveError(write);
      }
    }
  }

  async function run(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
      await reload();
    } catch {
      setActionError('Last change was not saved. Try again.');
    }
  }

  async function onRemoveSet(set: NormalSetRow) {
    const n = await countIntensifiers(db, set.setId);
    if (n > 0) {
      const ok = await confirmAsync(
        `Remove ${setName(set)}?`,
        `Remove ${setName(set)} and its ${plural(n, 'intensifier')}?`,
        'Remove',
        true,
      );
      if (!ok) return;
    }
    await run(() => removeSet(db, set.setId));
  }

  /** Last time's set in the same place: W1 with W1, Set 1 with Set 1. */
  const lastFor = (set: NormalSetRow) =>
    data?.lastTime?.sets.find((l) => l.warmup === set.warmup && l.number === set.number) ?? null;

  /**
   * Fill from last time (SPEC.md 3.5): only for a set with nothing stored and a
   * set with the same number last time. Filling means the set was done, so the
   * rest starts straight away when the set is complete and nothing follows it.
   */
  function fillFor(set: NormalSetRow) {
    const last = lastFor(set);
    if (!data || !last || (last.reps === null && last.weight === null)) return undefined;
    if (set.reps !== null || set.weight !== null) return undefined;
    const owner = { dayId: data.dayId, workoutId };
    return () => {
      Keyboard.dismiss();
      run(async () => {
        // Queued behind any field saves, so typed values land first and are never overwritten.
        const row = await enqueueWrite(() => fillSetFromLast(db, set.setId, last.reps, last.weight));
        // Only a fill that changed the set starts the rest, so a second tap does nothing.
        // Warm-ups never offer rest.
        const done = row.changed && !set.warmup && newlyDone(false, 'normal', row.reps, row.weight);
        if (done && offersRest(0, 1 + set.intensifiers.length)) {
          rest.startNow(owner);
        }
      });
    };
  }

  const lastTimeText = data.lastTime
    ? `Last done ${formatDateShort(data.lastTime.date)}, ${plural(data.lastTime.sets.length, 'set')}`
    : 'No history for this variation yet';

  const isDone = (set: NormalSetRow) =>
    doneById[set.setId]?.key === valuesKeyOf(set, unit) ? doneById[set.setId].done : newlyDone(false, 'normal', set.reps, set.weight);
  const nextSet = data.sets.find((s) => !isDone(s));

  const showWriteError = failedWrites.length > 0 || actionError;

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: data.exerciseName,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Variation options"
              accessibilityState={{ expanded: menuOpen }}
              onPress={() => setMenuOpen((o) => !o)}
              style={({ pressed }) => [{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, pressed && styles.pressed]}
            >
              <Ionicons name="ellipsis-vertical" size={20} color={colors.text} />
            </Pressable>
          ),
        }}
      />
      {showWriteError ? (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.card, { marginHorizontal: 18, marginTop: 4, paddingVertical: 12, flexDirection: 'row', alignItems: 'center' }]}
        >
          <Ionicons name="alert-circle" size={20} color={colors.negative} />
          <Text style={[styles.body, { flex: 1 }]}>Last change was not saved.</Text>
          {failedWrites.length > 0 ? <Button label="Retry" compact onPress={retryWrites} /> : null}
        </View>
      ) : null}
      {menuOpen ? (
        <View style={[styles.card, { marginHorizontal: 18, marginTop: 4, padding: 8, gap: 4 }]}>
          <Button
            label="Swap"
            icon="swap-horizontal"
            variant="link"
            style={{ alignItems: 'flex-start' }}
            onPress={() => {
              setMenuOpen(false);
              router.push({ pathname: '/swap-variation', params: { workoutId, exerciseId } });
            }}
          />
          <Button
            label={data.selectedVariationNote === null ? 'Write' : 'Edit'}
            icon={data.selectedVariationNote === null ? 'create-outline' : 'document-text-outline'}
            variant="link"
            style={{ alignItems: 'flex-start' }}
            accessibilityLabel={data.selectedVariationNote === null ? 'Write a note' : 'Edit the note'}
            onPress={() => {
              setMenuOpen(false);
              setNoteWindow(data.selectedVariationNote === null ? 'write' : 'read');
            }}
          />
        </View>
      ) : null}
      <KeyboardAwareScroll contentContainerStyle={[styles.content, { paddingTop: 8 }]}>
        <View>
          <Text role="heading" aria-level={2} style={styles.panelTitle}>
            {data.selectedVariationName}
          </Text>
          <Text style={[styles.muted, styles.number]}>{lastTimeText}</Text>
          {data.alsoLogged.length > 0 ? (
            <Text style={[styles.muted, { marginTop: 4 }]}>
              Also logged this workout:{' '}
              {data.alsoLogged.map((v, i) => (
                <Text key={v.variationId}>
                  {i > 0 ? ', ' : ''}
                  <Text
                    accessibilityRole="link"
                    style={{ color: colors.action, fontFamily: fonts.medium, textDecorationLine: 'underline' }}
                    onPress={() => {
                      // The menu belongs to the variation on show.
                      setMenuOpen(false);
                      run(() => swapVariation(db, workoutId, exerciseId, v.variationId));
                    }}
                  >
                    {v.name} ({plural(v.count, 'set')})
                  </Text>
                </Text>
              ))}
            </Text>
          ) : null}
        </View>

        {data.sets.length > 0 ? (
          <View>
            {data.sets.map((set) => (
              <SetBlock
                key={set.setId}
                set={set}
                done={isDone(set)}
                next={set === nextSet}
                last={lastFor(set)}
                focusId={focusId}
                onLeave={(done) => setDoneById((all) => ({ ...all, [set.setId]: { key: valuesKeyOf(set, unit), done } }))}
                onSaveError={onSaveError}
                onAddIntensifier={() => router.push({ pathname: '/intensifier', params: { workoutId, setId: set.setId } })}
                onRemove={() => onRemoveSet(set)}
                onRemoveIntensifier={(i) => run(() => removeIntensifier(db, i.intensifierId))}
                onRest={(n) => rest.offer({ dayId: data.dayId, workoutId }, n)}
                onFill={fillFor(set)}
              />
            ))}
          </View>
        ) : null}

        {data.partnerSets.map((p) => (
          <AttachedCapsule
            key={p.setId}
            label={p.label}
            kind="superset"
            setId={p.setId}
            reps={p.reps}
            weight={p.weight}
            onSaveError={onSaveError}
            // The parent set's other rows are on its own exercise's screen; from here the pair ends with this row.
            onDone={() => rest.offer({ dayId: data.dayId, workoutId }, p.setNumber)}
          />
        ))}

        <Button label="Add set" variant="link" onPress={() => setAdding((a) => !a)} />
        {adding ? (
          <AddSetChooser
            onPick={(warmup) => {
              setAdding(false);
              // The new set's Reps field takes focus, which scrolls it into view.
              run(async () => {
                requestFocus(await addSet(db, workoutId, data.selectedVariationId, warmup));
              });
            }}
          />
        ) : null}
      </KeyboardAwareScroll>
      <RestTimerBar dayId={data.dayId} />
      {noteWindow !== 'closed' ? (
        <NoteWindow
          title={data.selectedVariationName}
          note={data.selectedVariationNote}
          startEditing={noteWindow === 'write'}
          onSave={async (text) => {
            await setVariationNote(db, data.selectedVariationId, text);
            await reload();
          }}
          onClose={() => setNoteWindow('closed')}
        />
      ) : null}
    </View>
  );
}

/** The two choices under "Add set"; scrolls itself above the keyboard when it opens. */
function AddSetChooser({ onPick }: { onPick: (warmup: boolean) => void }) {
  const { styles } = useTheme();
  const reveal = useRevealAboveKeyboard();
  const ref = useRef<ComponentRef<typeof View>>(null);
  return (
    <View ref={ref} onLayout={() => reveal(ref.current)} style={[styles.card, { padding: 8, gap: 4 }]}>
      {[
        { label: 'Working set', warmup: false },
        { label: 'Warm-up set', warmup: true },
      ].map((o) => (
        <Button
          key={o.label}
          label={o.label}
          accessibilityLabel={`Add ${o.label.toLowerCase()}`}
          variant="link"
          style={{ alignItems: 'flex-start' }}
          onPress={() => onPick(o.warmup)}
        />
      ))}
    </View>
  );
}

/** Changes with the unit and with anything stored on the set or its rows; what was typed then gives way to the stored values. */
const valuesKeyOf = (set: NormalSetRow, unit: Unit) =>
  `${unit}:${set.setId}:${set.reps}:${set.weight}:${set.intensifiers.map((i) => `${i.reps}/${i.weight}`).join()}`;

/** "W1" for a warm-up, "Set 1" for a working set. */
const setName = (set: { warmup: boolean; number: number }) => (set.warmup ? `W${set.number}` : `Set ${set.number}`);

/**
 * Calls onDone once, when leaving a field leaves the row with its values for
 * the first time (SPEC.md 3.5 rest timer). Seeded from the stored values, so
 * a row that was already done never reports again.
 */
function useRowDone(
  kind: RowKind,
  reps: number | null,
  weight: number | null,
  onDone?: () => void,
  /** Called each time a field is left, with whether the row counts as done now. */
  onLeave?: (done: boolean) => void,
) {
  const values = useRef({ reps, weight });
  const wasDone = useRef(newlyDone(false, kind, reps, weight));
  return (field: 'reps' | 'weight') => (value: number | null) => {
    values.current[field] = value;
    onLeave?.(newlyDone(false, kind, values.current.reps, values.current.weight));
    if (newlyDone(wasDone.current, kind, values.current.reps, values.current.weight)) {
      wasDone.current = true;
      onDone?.();
    }
  };
}

/**
 * A smaller capsule for an intensifier, or for a set logged through another
 * exercise's superset. It fills like a set's capsule once its row is done.
 */
function AttachedCapsule({
  label,
  kind,
  setId,
  reps,
  weight,
  atWeight,
  autoFocus = false,
  onSaveError,
  onDone,
  onRemove,
}: {
  label: string;
  kind: Exclude<RowKind, 'normal'>;
  setId: string;
  reps: number | null;
  weight: number | null;
  /** Partial reps only: their set's weight in words, in place of a weight field. */
  atWeight?: string;
  autoFocus?: boolean;
  onSaveError: (retry: () => Promise<void>) => void;
  /** Called once, when this row is done for the first time. */
  onDone?: () => void;
  onRemove?: () => void;
}) {
  const { styles, colors } = useTheme();
  const { unit } = useSettings();
  // As on a set: what was typed gives way when the stored values or the unit change.
  const key = `${unit}:${reps}:${weight}`;
  const fresh = { key, done: newlyDone(false, kind, reps, weight), errors: NO_ERRORS };
  const [local, setLocal] = useState(fresh);
  if (local.key !== key) setLocal(fresh);

  const { done } = local;
  const quiet = done ? colors.onBlueMuted : colors.muted;
  const errors = errorList(local.errors);
  return (
    <View>
      <FillCapsule
        fill={done ? 1 : 0}
        trackColor={colors.surface}
        fillColor={colors.logged}
        radius={26}
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingLeft: 20, paddingRight: 9 }}
      >
        {/* With large text the numbers go under the label. */}
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
          <Text
            // Another exercise's superset ends with its set number, which must stay in view.
            numberOfLines={onRemove ? 1 : undefined}
            accessibilityLabel={`${label}, ${done ? 'logged' : 'not logged'}`}
            style={[
              styles.bodyStrong,
              { fontSize: 13, lineHeight: 18, minWidth: 86, paddingRight: 4 },
              // The other exercise's name needs the whole line.
              kind === 'superset' && { width: '100%', marginTop: 10, marginBottom: -6 },
            ]}
          >
            {label}
          </Text>
          <SetInputs
            key={key}
            small
            kind={kind}
            setId={setId}
            reps={reps}
            weight={weight}
            atWeight={atWeight}
            autoFocus={autoFocus}
            suffixColor={quiet}
            onError={(field, message) => setLocal((l) => ({ ...l, errors: { ...l.errors, [field]: message } }))}
            onLeave={(nowDone) => setLocal((l) => ({ ...l, done: nowDone }))}
            onSaveError={onSaveError}
            onDone={onDone}
          />
        </View>
        {onRemove ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${label}`}
            onPress={onRemove}
            style={({ pressed }) => [{ width: 44, height: 50, alignItems: 'center', justifyContent: 'center' }, pressed && styles.pressed]}
          >
            <Ionicons name="close" size={18} color={quiet} />
          </Pressable>
        ) : null}
        {errors.length > 0 ? <CapsuleOutline color={colors.negative} radius={26} /> : null}
      </FillCapsule>
      <CapsuleErrors errors={errors} />
    </View>
  );
}

type FieldErrors = Record<'reps' | 'weight', string | null>;
const NO_ERRORS: FieldErrors = { reps: null, weight: null };
const errorList = (e: FieldErrors) => [e.reps, e.weight].filter((m) => m !== null);

function CapsuleOutline({ color, radius }: { color: string; radius: number }) {
  return (
    <View
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius, borderWidth: 2, borderColor: color, pointerEvents: 'none' }}
    />
  );
}

/** What is wrong with the values in the capsule above. */
function CapsuleErrors({ errors }: { errors: string[] }) {
  return errors.map((e) => (
    <View key={e} style={{ paddingTop: 5, paddingHorizontal: 4 }}>
      <InlineError underField>{e}</InlineError>
    </View>
  ));
}

type SetBlockProps = {
  set: NormalSetRow;
  /** It counts as done, so its capsule is filled. */
  done: boolean;
  /** The first set that isn't done, which is outlined. */
  next: boolean;
  /** Last time's set in the same place (W1 with W1, Set 1 with Set 1), if there was one. */
  last: { reps: number | null; weight: number | null } | null;
  focusId: string | null;
  /** One of the set's own fields was left; says whether the set now counts as done. */
  onLeave: (done: boolean) => void;
  onSaveError: (retry: () => Promise<void>) => void;
  onAddIntensifier: () => void;
  onRemove: () => void;
  onRemoveIntensifier: (i: IntensifierRow) => void;
  /** Offer a rest after this set number. */
  onRest: (setNumber: number) => void;
  /** Fills the set from last time; only given when the set is empty and last time had this set. */
  onFill?: () => void;
};

/** A normal set: its capsule, its intensifiers' capsules, then last time's numbers and its actions. */
function SetBlock(props: SetBlockProps) {
  const { set, done, next, last, focusId, onLeave, onSaveError, onAddIntensifier, onRemove, onRemoveIntensifier, onRest, onFill } = props;
  const { styles, colors } = useTheme();
  const { unit } = useSettings();

  // Everything typed starts again from the stored values when they or the unit change. The capsule itself stays, so its fill can move.
  const valuesKey = valuesKeyOf(set, unit);
  const fresh = {
    key: valuesKey,
    // Typing in the set hides "Use last": the screen doesn't reload on each save, so stored values can't tell.
    typed: false,
    // In the display unit, so partial-reps rows show the parent weight as it is typed.
    weight: set.weight === null ? null : toDisplayWeight(set.weight, unit),
    errors: NO_ERRORS,
  };
  const [local, setLocal] = useState(fresh);
  if (local.key !== valuesKey) setLocal(fresh);

  // The rest comes after the set's last row: the set itself, or its last drop, partial or superset row.
  const rowCount = 1 + set.intensifiers.length;
  // Warm-ups never offer rest.
  const restAfter = (rowIndex: number) =>
    !set.warmup && offersRest(rowIndex, rowCount) ? () => onRest(set.number) : undefined;

  const name = setName(set);
  const lastText = last ? `${last.reps ?? '—'} × ${formatWeight(last.weight, unit)}` : null;
  const errors = errorList(local.errors);
  const outline = errors.length > 0 ? colors.negative : next ? colors.primary : null;

  return (
    <View>
      <FillCapsule
        fill={done ? 1 : 0}
        trackColor={colors.surface}
        fillColor={set.warmup ? colors.warmup : colors.logged}
        radius={38}
        // With large text "Use last" goes under the numbers.
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', minHeight: next ? 76 : 66, paddingRight: 8 }}
      >
        <Text
          style={[styles.rowTitle, styles.number, { minWidth: 58, textAlign: 'center' }]}
          accessibilityLabel={`${set.warmup ? `Warm-up ${set.number}` : name}, ${done ? 'logged' : 'not logged'}`}
        >
          {set.warmup ? name : set.number}
        </Text>
        <SetInputs
          key={valuesKey}
          kind="normal"
          setId={set.setId}
          reps={set.reps}
          weight={set.weight}
          autoFocus={focusId === set.setId}
          suffixColor={done ? colors.onBlueMuted : colors.muted}
          onWeightChange={(weight) => setLocal((l) => ({ ...l, weight }))}
          onEdit={() => setLocal((l) => ({ ...l, typed: true }))}
          onError={(field, message) => setLocal((l) => ({ ...l, errors: { ...l.errors, [field]: message } }))}
          onLeave={onLeave}
          onSaveError={onSaveError}
          onDone={restAfter(0)}
        >
          {last && onFill && !local.typed ? (
            <Button
              label="Use last"
              variant="primary"
              compact
              style={{ marginLeft: 'auto', marginVertical: 8 }}
              accessibilityLabel={`Use last time's ${lastText} ${unit} for ${name}`}
              onPress={onFill}
            />
          ) : null}
        </SetInputs>
        {outline ? <CapsuleOutline color={outline} radius={38} /> : null}
      </FillCapsule>
      <CapsuleErrors errors={errors} />
      {set.intensifiers.map((i, index) => (
        <View key={i.intensifierId} style={{ marginLeft: 34 }}>
          {/* The short line that joins it to the capsule above. */}
          <View style={{ width: 3, height: 8, marginLeft: 30, backgroundColor: colors.join }} />
          <AttachedCapsule
            label={i.type === 'drop' ? 'Drop set' : i.type === 'partial' ? 'Partial reps' : `Superset: ${i.partnerLabel}`}
            kind={i.type}
            setId={i.childSetId}
            reps={i.reps}
            weight={i.weight}
            // Partial reps have no weight field: they use the parent set's weight.
            atWeight={i.type === 'partial' ? `at ${local.weight === null ? '—' : formatNumber(local.weight)} ${unit}` : undefined}
            autoFocus={focusId === i.childSetId}
            onSaveError={onSaveError}
            onDone={restAfter(index + 1)}
            onRemove={() => onRemoveIntensifier(i)}
          />
        </View>
      ))}
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, minHeight: 33, paddingLeft: 22, paddingRight: 14 }}
      >
        <Text style={[styles.muted, styles.number, { flexGrow: 1, fontSize: 13 }]}>{lastText ? `Last ${lastText}` : ''}</Text>
        {/* Warm-ups have no intensifiers. */}
        {set.warmup ? null : <SetAction label="+ Intensifier" accessibilityLabel="Intensifier" onPress={onAddIntensifier} />}
        <SetAction label="Remove set" onPress={onRemove} />
      </View>
    </View>
  );
}

/** A small text action under a set. */
function SetAction({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  const { styles, colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      // Reaches up into the empty edge of the capsule, for a 44-point touch area.
      hitSlop={{ top: 11, left: 8, right: 8 }}
      style={({ pressed }) => [{ minHeight: 33, justifyContent: 'center' }, pressed && styles.pressed]}
    >
      <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.action }}>{label}</Text>
    </Pressable>
  );
}

/** The reps and weight inputs inside a capsule, with "Use last" (the children) after them. */
function SetInputs({
  setId,
  kind,
  reps,
  weight,
  atWeight,
  small,
  autoFocus,
  suffixColor,
  onWeightChange,
  onEdit,
  onError,
  onLeave,
  onSaveError,
  onDone,
  children,
}: {
  setId: string;
  kind: RowKind;
  reps: number | null;
  weight: number | null;
  /** Shown in place of the weight field, for partial reps. */
  atWeight?: string;
  small?: boolean;
  autoFocus: boolean;
  suffixColor: string;
  onWeightChange?: (value: number | null) => void;
  /** Called on any keystroke in either field. */
  onEdit?: () => void;
  onError: (field: 'reps' | 'weight', message: string | null) => void;
  onLeave: (done: boolean) => void;
  onSaveError: (retry: () => Promise<void>) => void;
  /** Called once, when the row is done for the first time. */
  onDone?: () => void;
  children?: ReactNode;
}) {
  const { styles } = useTheme();
  const left = useRowDone(kind, reps, weight, onDone, onLeave);
  const field = (name: 'reps' | 'weight') => ({
    setId,
    field: name,
    small,
    suffixColor,
    onEdit,
    onError: (message: string | null) => onError(name, message),
    onBlurValue: left(name),
    onSaveError,
  });
  return (
    <>
      <View style={{ width: '28%', paddingRight: 4 }}>
        <SetField {...field('reps')} initial={reps} autoFocus={autoFocus} />
      </View>
      <View style={{ flex: 1, minWidth: small ? 64 : 80 }}>
        {atWeight === undefined ? (
          <SetField {...field('weight')} initial={weight} onValueChange={onWeightChange} />
        ) : (
          <Text style={[styles.muted, styles.number, { fontSize: 13, color: suffixColor }]}>{atWeight}</Text>
        )}
      </View>
      {children}
    </>
  );
}
