// Field edits are saved in the background. Running them one at a time, in
// order, means a reload that waits for drainWrites() always sees the latest values.

let tail: Promise<unknown> = Promise.resolve();

export function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task, task);
  tail = run.catch(() => undefined);
  return run;
}

/** Fields that may hold a typed value still waiting out its save delay. */
const flushes = new Set<() => void>();

/** Registers a field's "save now", which must queue its write at once. Returns the way to unregister it. */
export function onDrain(flush: () => void): () => void {
  flushes.add(flush);
  return () => {
    flushes.delete(flush);
  };
}

/** Saves what is typed but not saved yet, then waits for every write. */
export function drainWrites(): Promise<unknown> {
  flushes.forEach((flush) => flush());
  return tail;
}

// The set whose Reps field should receive focus when the logging screen next
// reloads (after "+ Add set" or adding an intensifier from the picker).
let pendingFocusSetId: string | null = null;

export function requestFocus(setId: string) {
  pendingFocusSetId = setId;
}

export function takeFocusRequest(): string | null {
  const id = pendingFocusSetId;
  pendingFocusSetId = null;
  return id;
}
