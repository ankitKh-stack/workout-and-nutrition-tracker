// The repository's SQL run against a real in-memory SQLite database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  addExercise,
  addIntensifier,
  addSet,
  computeWorkoutVolume,
  countWorkoutSets,
  createDay,
  createVariationAndSwap,
  deleteDay,
  deleteExercise,
  fillSetFromLast,
  finishWorkout,
  getCalendarWorkouts,
  getDataSummary,
  getDayDetail,
  getExerciseDeletionCounts,
  getExerciseHistory,
  getExportRows,
  getSettings,
  getLoggingData,
  getSwapData,
  getWorkoutDetail,
  getWorkoutPRs,
  listDays,
  removeSet,
  renameDay,
  renameExercise,
  reorderDays,
  reorderExercises,
  resumeWorkout,
  saveSetting,
  setVariationNote,
  startWorkout,
  swapVariation,
  updateSetField,
  ValidationError,
} from '../src/data/repository.ts';
import { backupProblem, initializeDatabase, SCHEMA_VERSION } from '../src/data/schema.ts';
import { openTestDb, tick } from './testDb.ts';

const dayOrder = async (db: SQLiteDatabase) => (await listDays(db)).map((d) => d.name);

async function threeDays(db: SQLiteDatabase) {
  const push = await createDay(db, 'Push');
  await tick();
  const pull = await createDay(db, 'Pull');
  await tick();
  const legs = await createDay(db, 'Legs');
  await tick();
  return { push, pull, legs };
}

async function logSet(db: SQLiteDatabase, workoutId: string, variationId: string, reps: number, weight: number) {
  const id = await addSet(db, workoutId, variationId);
  await updateSetField(db, id, 'reps', reps);
  await updateSetField(db, id, 'weight', weight);
  return id;
}

/**
 * The SPEC 4.3 workout: Bench 10 × 60 and 8 × 60, then on set 2 a drop set
 * 6 × 40, 4 partial reps and a superset with Curl 12 × 25. Volume 1,860.
 */
async function specWorkout(db: SQLiteDatabase) {
  const dayId = await createDay(db, 'Push');
  const bench = await addExercise(db, dayId, 'Bench');
  const curl = await addExercise(db, dayId, 'Curl');
  const workoutId = await startWorkout(db, dayId);
  const benchVar = (await getLoggingData(db, workoutId, bench))!.selectedVariationId;
  await logSet(db, workoutId, benchVar, 10, 60);
  const set2 = await logSet(db, workoutId, benchVar, 8, 60);
  const drop = await addIntensifier(db, set2, 'drop');
  await updateSetField(db, drop, 'reps', 6);
  await updateSetField(db, drop, 'weight', 40);
  const partial = await addIntensifier(db, set2, 'partial');
  await updateSetField(db, partial, 'reps', 4);
  const superset = await addIntensifier(db, set2, 'superset', curl);
  await updateSetField(db, superset, 'reps', 12);
  await updateSetField(db, superset, 'weight', 25);
  return { dayId, bench, curl, workoutId, benchVar, set2 };
}

test('a new day starts at the top, and duplicate day names are blocked', async () => {
  const db = await openTestDb();
  await threeDays(db);
  assert.deepEqual(await dayOrder(db), ['Legs', 'Pull', 'Push']);
  await assert.rejects(createDay(db, '  push '), ValidationError);
});

test('any change inside a day moves it to the top', async () => {
  const db = await openTestDb();
  const { push, pull } = await threeDays(db);
  await addExercise(db, push, 'Bench');
  assert.deepEqual(await dayOrder(db), ['Push', 'Legs', 'Pull']);
  await tick();
  await renameDay(db, pull, 'Back');
  assert.deepEqual(await dayOrder(db), ['Back', 'Push', 'Legs']);
});

test('a dragged day order holds until a day changes', async () => {
  const db = await openTestDb();
  const { push, pull, legs } = await threeDays(db);
  await reorderDays(db, [push, legs, pull]);
  assert.deepEqual(await dayOrder(db), ['Push', 'Legs', 'Pull']);
  await tick();
  await addExercise(db, pull, 'Rows');
  assert.deepEqual(await dayOrder(db), ['Pull', 'Push', 'Legs']);
});

test('a day with a workout in progress stays first', async () => {
  const db = await openTestDb();
  const { push, pull, legs } = await threeDays(db);
  await startWorkout(db, push);
  await tick();
  await reorderDays(db, [pull, legs, push]);
  assert.deepEqual(await dayOrder(db), ['Push', 'Pull', 'Legs']);
});

test('exercises keep the dragged order, and duplicate names in a day are blocked', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const dips = await addExercise(db, day, 'Dips');
  const fly = await addExercise(db, day, 'Fly');
  await reorderExercises(db, [fly, bench, dips]);
  assert.deepEqual((await getDayDetail(db, day))!.exercises.map((e) => e.name), ['Fly', 'Bench', 'Dips']);
  await assert.rejects(addExercise(db, day, 'dips'), ValidationError);
});

test('renaming an exercise keeps its sets and renames its original variation', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Pull');
  const rows = await addExercise(db, day, 'Rows');
  await addExercise(db, day, 'Curl');
  const workout = await startWorkout(db, day);
  await logSet(db, workout, (await getLoggingData(db, workout, rows))!.selectedVariationId, 10, 50);
  await createVariationAndSwap(db, workout, rows, 'Cable row');

  await renameExercise(db, rows, 'T-bar Rows');
  const history = (await getExerciseHistory(db, rows, null))!;
  assert.equal(history.exerciseName, 'T-bar Rows');
  assert.deepEqual(history.variations.map((v) => v.name), ['T-bar Rows', 'Cable row']);
  assert.equal((await getExerciseDeletionCounts(db, rows)).loggedSets, 1);

  await assert.rejects(renameExercise(db, rows, 'curl'), ValidationError);
  await renameExercise(db, rows, 't-bar rows'); // a change of case is allowed
});

test('workout volume follows SPEC 4.3: 1,860', async () => {
  const db = await openTestDb();
  const { dayId, workoutId } = await specWorkout(db);
  assert.equal(await computeWorkoutVolume(db, workoutId), 1860);

  // Sets so far: Bench has 2 normal sets; Curl has the superset partner set.
  const detail = (await getDayDetail(db, dayId))!;
  assert.deepEqual(detail.exercises.map((e) => [e.name, e.loggedSetCount]), [['Bench', 2], ['Curl', 1]]);

  await finishWorkout(db, workoutId);
  const [calendar] = await getCalendarWorkouts(db);
  assert.equal(calendar.volume, 1860);
  assert.equal(calendar.progress.result.kind, 'first');
});

test('the next workout shows last time\'s normal sets', async () => {
  const db = await openTestDb();
  const { dayId, bench, workoutId } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  const next = await startWorkout(db, dayId);
  const data = (await getLoggingData(db, next, bench))!;
  assert.deepEqual(data.lastTime?.sets, [
    { reps: 10, weight: 60, warmup: false, number: 1 },
    { reps: 8, weight: 60, warmup: false, number: 2 },
  ]);
});

test('history shows the variation\'s own volume, leaving out superset rows', async () => {
  const db = await openTestDb();
  const { bench, workoutId } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  const history = (await getExerciseHistory(db, bench, null))!;
  assert.equal(history.workouts.length, 1);
  assert.equal(history.workouts[0].volume, 1560);
});

test('swapping a variation never moves logged sets', async () => {
  const db = await openTestDb();
  const { bench, workoutId } = await specWorkout(db);
  await createVariationAndSwap(db, workoutId, bench, 'Incline bench');
  const data = (await getLoggingData(db, workoutId, bench))!;
  assert.equal(data.selectedVariationName, 'Incline bench');
  assert.equal(data.sets.length, 0);
  assert.deepEqual(data.alsoLogged.map((v) => [v.name, v.count]), [['Bench', 2]]);
  assert.equal(await computeWorkoutVolume(db, workoutId), 1860);
});

test('swapping away from an untouched empty set keeps the original variation\'s history and last time', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');

  // Workout 1: log Bench (original variation) and finish.
  const w1 = await startWorkout(db, day);
  const var1 = (await getLoggingData(db, w1, bench))!.selectedVariationId;
  await logSet(db, w1, var1, 10, 60);
  await finishWorkout(db, w1);
  await tick();

  // Workout 2: opening Bench adds an empty set row before the user swaps to Incline bench.
  const w2 = await startWorkout(db, day);
  await addSet(db, w2, var1);
  const var2 = await createVariationAndSwap(db, w2, bench, 'Incline bench');
  assert.deepEqual((await getLoggingData(db, w2, bench))!.alsoLogged, []);
  await logSet(db, w2, var2, 12, 50);
  await finishWorkout(db, w2);
  await tick();

  // Workout 2's detail and Bench's history should not include the untouched empty set.
  assert.deepEqual((await getWorkoutDetail(db, w2))!.exercises.map((e) => e.variationId), [var2]);
  assert.deepEqual((await getExerciseHistory(db, bench, var1))!.workouts.map((w) => w.workoutId), [w1]);

  // Workout 3: swapping back to Bench still shows Workout 1's sets as last time and PR baseline.
  const w3 = await startWorkout(db, day);
  await swapVariation(db, w3, bench, var1);
  const d3 = (await getLoggingData(db, w3, bench))!;
  assert.deepEqual(d3.lastTime?.sets, [{ reps: 10, weight: 60, warmup: false, number: 1 }]);
  await logSet(db, w3, var1, 12, 60);
  await finishWorkout(db, w3);
  assert.deepEqual(await getWorkoutPRs(db, w3), [
    { label: 'Bench', setNumber: 1, reps: 12, weight: 60, lastReps: 10, lastWeight: 60 },
  ]);

  // Swap picker's lastDone ignores workouts that only had an empty set on a variation.
  const w4 = await startWorkout(db, day);
  const var3 = await createVariationAndSwap(db, w4, bench, 'Decline bench');
  await addSet(db, w4, var3); // never typed into
  await logSet(db, w4, var2, 10, 50);
  await finishWorkout(db, w4);
  const w5 = await startWorkout(db, day);
  const swap = (await getSwapData(db, w5, bench))!;
  assert.equal(swap.variations.find((v) => v.id === var3)!.lastDone, null);
});

test('removing a set removes its intensifier rows', async () => {
  const db = await openTestDb();
  const { workoutId, set2 } = await specWorkout(db);
  await removeSet(db, set2);
  assert.equal(await computeWorkoutVolume(db, workoutId), 600);
});

test('removing an exercise takes its sets out of past volumes', async () => {
  const db = await openTestDb();
  const { curl, workoutId } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  await deleteExercise(db, curl);
  assert.equal((await getCalendarWorkouts(db))[0].volume, 1560);
});

test('deleting a day removes everything that belonged to it', async () => {
  const db = await openTestDb();
  const { dayId, workoutId } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  await deleteDay(db, dayId);
  assert.deepEqual(await getDataSummary(db), { days: 0, exercises: 0, workouts: 0, sets: 0, foods: 0, lastBackup: null });
  // No orphaned rows left in any table.
  for (const table of ['exercise', 'variation', 'workout', 'workout_set', 'intensifier']) {
    assert.deepEqual(await db.getFirstAsync(`SELECT COUNT(*) AS n FROM ${table}`), { n: 0 }, table);
  }
});

/** Makes a workout look as if its last activity was `minutes` ago. */
async function age(db: SQLiteDatabase, workoutId: string, minutes: number) {
  const then = new Date(Date.now() - minutes * 60000).toISOString();
  await db.runAsync('UPDATE workout SET started_at = ?, updated_at = ? WHERE id = ?', then, then, workoutId);
  await db.runAsync('UPDATE workout_set SET created_at = ?, updated_at = ? WHERE workout_id = ?', then, then, workoutId);
  return then;
}

const workoutRow = (db: SQLiteDatabase, id: string) =>
  db.getFirstAsync<{ status: string; finished_at: string | null }>('SELECT status, finished_at FROM workout WHERE id = ?', id);

test('a workout inactive for over an hour ends at its last activity', async () => {
  const db = await openTestDb();
  const { dayId, workoutId } = await specWorkout(db);
  const lastActivity = await age(db, workoutId, 61);
  await listDays(db);
  assert.deepEqual(await workoutRow(db, workoutId), { status: 'completed', finished_at: lastActivity });
  const detail = (await getDayDetail(db, dayId))!;
  assert.equal(detail.workout, null);
  assert.equal(detail.resumable, null); // ended over 30 minutes ago
  assert.equal((await getCalendarWorkouts(db))[0].volume, 1860);
});

test('an inactive workout with nothing typed in is discarded', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const workout = await startWorkout(db, day);
  await addSet(db, workout, (await getLoggingData(db, workout, bench))!.selectedVariationId); // empty row
  await age(db, workout, 61);
  await listDays(db);
  assert.equal(await workoutRow(db, workout), null);
  // Its rows go with it (through the foreign keys), not just out of the counts.
  assert.deepEqual(await db.getFirstAsync('SELECT COUNT(*) AS n FROM workout_set'), { n: 0 });
});

test('a workout active within the hour keeps going', async () => {
  const db = await openTestDb();
  const { workoutId } = await specWorkout(db);
  await age(db, workoutId, 59);
  await listDays(db);
  assert.equal((await workoutRow(db, workoutId))!.status, 'in_progress');
});

test('a workout finished within 30 minutes can be resumed, with its sets', async () => {
  const db = await openTestDb();
  const { dayId, workoutId } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  await age(db, workoutId, 70); // sets logged long ago, finished just now
  assert.equal((await getDayDetail(db, dayId))!.resumable?.id, workoutId);
  await resumeWorkout(db, workoutId);
  // Resuming counts as activity, so it is not auto-ended straight away.
  const detail = (await getDayDetail(db, dayId))!;
  assert.equal(detail.workout?.id, workoutId);
  assert.equal(detail.workout?.volume, 1860);
  assert.equal(detail.resumable, null);
});

test('resuming is refused after 30 minutes or while another workout runs', async () => {
  const db = await openTestDb();
  const { dayId, workoutId } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  const other = await startWorkout(db, dayId);
  assert.equal((await getDayDetail(db, dayId))!.resumable, null);
  await assert.rejects(resumeWorkout(db, workoutId), /already has a workout in progress/);
  await finishWorkout(db, other);
  await db.runAsync('UPDATE workout SET finished_at = ? WHERE id = ?', new Date(Date.now() - 31 * 60000).toISOString(), workoutId);
  await assert.rejects(resumeWorkout(db, workoutId), /more than 30 minutes ago/);
});

test('workout detail lists every set, with superset rows under their set', async () => {
  const db = await openTestDb();
  const { workoutId } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  const detail = (await getWorkoutDetail(db, workoutId))!;
  assert.equal(detail.volume, 1860);
  assert.deepEqual(detail.exercises.map((e) => e.label), ['Bench']); // Curl only appears as Bench's superset
  const [, set2] = detail.exercises[0].sets;
  assert.deepEqual(set2.intensifiers.map((i) => [i.type, i.partnerLabel]), [['drop', null], ['partial', null], ['superset', 'Curl']]);
});

test('auto-ending a workout leaves the day order alone', async () => {
  const db = await openTestDb();
  const { push, pull, legs } = await threeDays(db);
  const bench = await addExercise(db, push, 'Bench');
  const workout = await startWorkout(db, push);
  await logSet(db, workout, (await getLoggingData(db, workout, bench))!.selectedVariationId, 10, 60);
  await age(db, workout, 61);
  await tick();
  await reorderDays(db, [pull, legs, push]);
  // Listing days ends the stale workout first; ending it is not a change, so the dragged order holds.
  assert.deepEqual(await dayOrder(db), ['Pull', 'Legs', 'Push']);
  assert.equal((await workoutRow(db, workout))!.status, 'completed');
});

test('removing a set counts as activity', async () => {
  const db = await openTestDb();
  const { workoutId, set2 } = await specWorkout(db);
  await age(db, workoutId, 61);
  await removeSet(db, set2);
  await listDays(db);
  assert.equal((await workoutRow(db, workoutId))!.status, 'in_progress');
});

test('only a finished workout can be resumed', async () => {
  const db = await openTestDb();
  const { workoutId } = await specWorkout(db);
  await assert.rejects(resumeWorkout(db, workoutId), /cannot be resumed/); // still in progress
  await assert.rejects(resumeWorkout(db, 'no-such-workout'), /cannot be resumed/);
});

test('Finish on a workout that already auto-ended changes nothing', async () => {
  const db = await openTestDb();
  const { workoutId } = await specWorkout(db);
  const lastActivity = await age(db, workoutId, 61);
  assert.equal(await finishWorkout(db, workoutId), false);
  // Still ended at its last activity, so it stays out of the resume window.
  assert.deepEqual(await workoutRow(db, workoutId), { status: 'completed', finished_at: lastActivity });
});

test('Finish on an empty workout that already auto-ended does not save it', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const workout = await startWorkout(db, day);
  await age(db, workout, 61);
  assert.equal(await finishWorkout(db, workout), false);
  assert.equal(await workoutRow(db, workout), null);
});

test('Finish on an active workout finishes it', async () => {
  const db = await openTestDb();
  const { workoutId } = await specWorkout(db);
  assert.equal(await finishWorkout(db, workoutId), true);
  assert.equal((await workoutRow(db, workoutId))!.status, 'completed');
});

test('workout detail shows its change against the previous workout of the day', async () => {
  const db = await openTestDb();
  const { dayId, workoutId, benchVar } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  const next = await startWorkout(db, dayId);
  await logSet(db, next, benchVar, 10, 186); // 1,860 → 1,860: no change
  await finishWorkout(db, next);
  const progress = (await getWorkoutDetail(db, next))!.progress!;
  assert.equal(progress.result.kind, 'change');
  assert.ok(progress.result.kind === 'change' && Math.abs(progress.result.percent) < 1e-9);
  assert.equal((await getWorkoutDetail(db, workoutId))!.progress!.result.kind, 'first');
});

test('the rest length is remembered, and a bad stored value is ignored', async () => {
  const db = await openTestDb();
  assert.equal((await getSettings(db)).restSeconds, null);
  await saveSetting(db, 'restSeconds', '150');
  assert.equal((await getSettings(db)).restSeconds, 150);
  await saveSetting(db, 'restSeconds', '9999');
  assert.equal((await getSettings(db)).restSeconds, null); // outside 30–300
});

test('a variation note is saved trimmed, shown while logging and on history, and kept across workouts', async () => {
  const db = await openTestDb();
  const { dayId, bench, workoutId, benchVar } = await specWorkout(db);
  await setVariationNote(db, benchVar, '  Bench at notch 3\nseat 2  ');
  assert.equal((await getLoggingData(db, workoutId, bench))!.selectedVariationNote, 'Bench at notch 3\nseat 2');
  assert.equal((await getExerciseHistory(db, bench, null))!.note, 'Bench at notch 3\nseat 2');
  await finishWorkout(db, workoutId);
  const next = await startWorkout(db, dayId);
  assert.equal((await getLoggingData(db, next, bench))!.selectedVariationNote, 'Bench at notch 3\nseat 2');
});

test('each variation has its own note', async () => {
  const db = await openTestDb();
  const { bench, workoutId, benchVar } = await specWorkout(db);
  await setVariationNote(db, benchVar, 'notch 3');
  await createVariationAndSwap(db, workoutId, bench, 'Incline DB');
  assert.equal((await getLoggingData(db, workoutId, bench))!.selectedVariationNote, null);
  assert.equal((await getExerciseHistory(db, bench, benchVar))!.note, 'notch 3');
});

test('a blank note removes it, and a note over 500 characters is refused', async () => {
  const db = await openTestDb();
  const { bench, benchVar } = await specWorkout(db);
  await setVariationNote(db, benchVar, 'x');
  await setVariationNote(db, benchVar, '  \n ');
  assert.equal((await getExerciseHistory(db, bench, null))!.note, null);
  await assert.rejects(setVariationNote(db, benchVar, 'a'.repeat(501)), ValidationError);
  await setVariationNote(db, benchVar, 'a'.repeat(500)); // exactly 500 is fine
  await assert.rejects(setVariationNote(db, 'no-such-variation', 'x'), ValidationError);
  assert.equal((await getExerciseHistory(db, bench, null))!.note?.length, 500);
});

test('writing a note moves its day to the top', async () => {
  const db = await openTestDb();
  const { push, pull } = await threeDays(db);
  const bench = await addExercise(db, push, 'Bench');
  const benchVar = (await getExerciseHistory(db, bench, null))!.selectedVariationId;
  await tick();
  await renameDay(db, pull, 'Back');
  await tick();
  assert.equal((await dayOrder(db))[0], 'Back');
  await setVariationNote(db, benchVar, 'notch 3');
  assert.equal((await dayOrder(db))[0], 'Push');
});

test('a v3 database gains notes and keeps its data', async () => {
  const db = await openTestDb();
  const { bench, workoutId, benchVar } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  await db.execAsync('DROP TABLE food_entry; DROP TABLE food; ALTER TABLE variation DROP COLUMN note; ALTER TABLE workout_set DROP COLUMN is_warmup; PRAGMA user_version = 3;');
  await initializeDatabase(db);
  assert.equal((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version, SCHEMA_VERSION);
  assert.equal(await computeWorkoutVolume(db, workoutId), 1860);
  assert.equal((await getExerciseHistory(db, bench, null))!.note, null); // existing variations start with no note
  await setVariationNote(db, benchVar, 'notch 3');
  assert.equal((await getExerciseHistory(db, bench, null))!.note, 'notch 3');
});

test('filling from last time fills empty fields and never overwrites', async () => {
  const db = await openTestDb();
  const { dayId, workoutId, benchVar } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  const next = await startWorkout(db, dayId);
  const empty = await addSet(db, next, benchVar);
  assert.deepEqual(await fillSetFromLast(db, empty, 10, 60), { reps: 10, weight: 60, changed: true });
  const half = await addSet(db, next, benchVar);
  await updateSetField(db, half, 'reps', 7);
  assert.deepEqual(await fillSetFromLast(db, half, 8, 60), { reps: 7, weight: 60, changed: true }); // typed reps win
  assert.deepEqual(await fillSetFromLast(db, empty, 1, 1), { reps: 10, weight: 60, changed: false }); // a second tap changes nothing
});

test('filling from a last set with only reps fills only reps', async () => {
  const db = await openTestDb();
  const { workoutId, benchVar } = await specWorkout(db);
  const s = await addSet(db, workoutId, benchVar);
  assert.deepEqual(await fillSetFromLast(db, s, 12, null), { reps: 12, weight: null, changed: true });
});

test('empty set rows do not count as logged sets when finishing', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const workout = await startWorkout(db, day);
  const benchVar = (await getLoggingData(db, workout, bench))!.selectedVariationId;
  const empty = await addSet(db, workout, benchVar); // what opening an exercise does
  assert.equal(await countWorkoutSets(db, workout), 0);
  await updateSetField(db, empty, 'reps', 8);
  assert.equal(await countWorkoutSets(db, workout), 1);
});

test('empty set rows are not counted as logged on the day screen or in the data summary', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const workout = await startWorkout(db, day);
  const benchVar = (await getLoggingData(db, workout, bench))!.selectedVariationId;
  await addSet(db, workout, benchVar); // left empty
  await logSet(db, workout, benchVar, 8, 60);
  assert.equal((await getDayDetail(db, day))!.exercises[0].loggedSetCount, 1);
  await finishWorkout(db, workout);
  assert.equal((await getDataSummary(db)).sets, 1);
});

/** A finished workout on `day` with Bench sets [reps, weight][] and the Bench variation id. */
async function benchWorkout(db: SQLiteDatabase, day: string, bench: string, sets: [number, number][]) {
  await tick(); // a later start time than the previous workout
  const w = await startWorkout(db, day);
  const v = (await getLoggingData(db, w, bench))!.selectedVariationId;
  const ids = [];
  for (const [reps, weight] of sets) ids.push(await logSet(db, w, v, reps, weight));
  return { w, v, ids };
}

test('a set that beats the same set last time is a PR; a tie is not', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const w1 = await benchWorkout(db, day, bench, [[10, 60], [5, 70]]);
  await finishWorkout(db, w1.w);
  const w2 = await benchWorkout(db, day, bench, [[10, 60], [8, 70], [12, 50]]);
  await finishWorkout(db, w2.w);
  assert.deepEqual(await getWorkoutPRs(db, w2.w), [
    { label: 'Bench', setNumber: 2, reps: 8, weight: 70, lastReps: 5, lastWeight: 70 },
  ]);
});

test('PRs ignore intensifier rows, empty last sets and older workouts', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const w1 = await benchWorkout(db, day, bench, [[8, 100]]);
  await finishWorkout(db, w1.w);
  const w2 = await benchWorkout(db, day, bench, [[5, 60]]);
  const drop = await addIntensifier(db, w2.ids[0], 'drop');
  await updateSetField(db, drop, 'reps', 20);
  await updateSetField(db, drop, 'weight', 40);
  await addSet(db, w2.w, w2.v); // Set 2 left empty
  await finishWorkout(db, w2.w);
  const w3 = await benchWorkout(db, day, bench, [[6, 60], [10, 60]]);
  await finishWorkout(db, w3.w);
  // Compared with w2 only (w1's 8×100 doesn't count); w2's Set 2 was empty, so no PR there.
  assert.deepEqual(await getWorkoutPRs(db, w3.w), [
    { label: 'Bench', setNumber: 1, reps: 6, weight: 60, lastReps: 5, lastWeight: 60 },
  ]);
});

test('a first workout has no PRs', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const w1 = await benchWorkout(db, day, bench, [[8, 100]]);
  await finishWorkout(db, w1.w);
  assert.deepEqual(await getWorkoutPRs(db, w1.w), []);
});

test('warm-ups are numbered apart, sit above working sets and add no volume', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const w = await startWorkout(db, day);
  const v = (await getLoggingData(db, w, bench))!.selectedVariationId;
  await logSet(db, w, v, 8, 60);
  for (const [reps, weight] of [[10, 20], [8, 40]]) {
    const id = await addSet(db, w, v, true);
    await updateSetField(db, id, 'reps', reps);
    await updateSetField(db, id, 'weight', weight);
  }
  const sets = (await getLoggingData(db, w, bench))!.sets;
  assert.deepEqual(sets.map((s) => [s.warmup, s.number, s.reps]), [[true, 1, 10], [true, 2, 8], [false, 1, 8]]);
  assert.equal(await computeWorkoutVolume(db, w), 480);
  await finishWorkout(db, w);
  assert.equal((await getCalendarWorkouts(db))[0].volume, 480);
  assert.equal((await getExerciseHistory(db, bench, null))!.workouts[0].volume, 480);
});

test('last time lists warm-ups and working sets with their own numbers', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const w1 = await startWorkout(db, day);
  const v = (await getLoggingData(db, w1, bench))!.selectedVariationId;
  const wu = await addSet(db, w1, v, true);
  await updateSetField(db, wu, 'reps', 10);
  await updateSetField(db, wu, 'weight', 20);
  await logSet(db, w1, v, 8, 60);
  await finishWorkout(db, w1);
  await tick();
  const w2 = await startWorkout(db, day);
  assert.deepEqual((await getLoggingData(db, w2, bench))!.lastTime?.sets, [
    { reps: 10, weight: 20, warmup: true, number: 1 },
    { reps: 8, weight: 60, warmup: false, number: 1 },
  ]);
});

test('warm-ups never count as PRs', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  for (const reps of [5, 10]) {
    await tick();
    const w = await startWorkout(db, day);
    const v = (await getLoggingData(db, w, bench))!.selectedVariationId;
    const wu = await addSet(db, w, v, true);
    await updateSetField(db, wu, 'reps', reps);
    await updateSetField(db, wu, 'weight', 20);
    await finishWorkout(db, w);
    if (reps === 10) assert.deepEqual(await getWorkoutPRs(db, w), []);
  }
});

test('a v4 database gains warm-ups with every old set a working set', async () => {
  const db = await openTestDb();
  const { workoutId } = await specWorkout(db);
  await finishWorkout(db, workoutId);
  await db.execAsync('DROP TABLE food_entry; DROP TABLE food; ALTER TABLE workout_set DROP COLUMN is_warmup; PRAGMA user_version = 4;');
  await initializeDatabase(db);
  assert.equal((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version, SCHEMA_VERSION);
  assert.equal(await computeWorkoutVolume(db, workoutId), 1860);
});

test('a warm-up set cannot take an intensifier', async () => {
  const db = await openTestDb();
  const day = await createDay(db, 'Push');
  const bench = await addExercise(db, day, 'Bench');
  const w = await startWorkout(db, day);
  const v = (await getLoggingData(db, w, bench))!.selectedVariationId;
  const wu = await addSet(db, w, v, true);
  await assert.rejects(addIntensifier(db, wu, 'drop'), ValidationError);
});

test('a backup must come from this app and not from a newer version', () => {
  const tables = ['day_basket', 'exercise', 'variation', 'workout', 'workout_set', 'intensifier', 'settings'];
  assert.equal(backupProblem(SCHEMA_VERSION, ['photos']), "This file isn't a backup from this app.");
  assert.equal(backupProblem(SCHEMA_VERSION + 1, tables), 'This backup is from a newer version of the app. Update the app first.');
  assert.equal(backupProblem(SCHEMA_VERSION, tables), null);
  assert.equal(backupProblem(3, tables), null); // older backups are upgraded on restore
});

test('the CSV export has one row per set row of finished workouts', async () => {
  const db = await openTestDb();
  const { workoutId, dayId, benchVar } = await specWorkout(db);
  const wu = await addSet(db, workoutId, benchVar, true);
  await updateSetField(db, wu, 'reps', 10);
  await updateSetField(db, wu, 'weight', 20);
  await addSet(db, workoutId, benchVar); // left empty: not exported and takes no number
  await finishWorkout(db, workoutId);
  await startWorkout(db, dayId); // in progress: not exported
  const rows = await getExportRows(db, 'kg');
  const date = rows[1][0];
  assert.deepEqual(rows[0], ['date', 'day', 'exercise', 'variation', 'set', 'type', 'reps', 'weight', 'unit', 'note']);
  assert.deepEqual(rows.slice(1), [
    [date, 'Push', 'Bench', 'Bench', 'W1', 'warm-up', 10, 20, 'kg', null],
    [date, 'Push', 'Bench', 'Bench', 'Set 1', 'working', 10, 60, 'kg', null],
    [date, 'Push', 'Bench', 'Bench', 'Set 2', 'working', 8, 60, 'kg', null],
    [date, 'Push', 'Bench', 'Bench', 'Set 2', 'drop', 6, 40, 'kg', null],
    [date, 'Push', 'Bench', 'Bench', 'Set 2', 'partial', 4, null, 'kg', null],
    [date, 'Push', 'Curl', 'Curl', 'Set 2', 'superset', 12, 25, 'kg', null],
  ]);
});
