import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';

import { CapsuleInput } from '@/components/CapsuleInput';
import { updateSetField } from '@/data/repository';
import { fromDisplayWeight, parseReps, parseWeight, toDisplayWeight } from '@/lib/format';
import { enqueueWrite, onDrain } from '@/lib/writeQueue';
import { useSettings } from '@/theme/settings';

const SAVE_DELAY_MS = 500;

type Props = {
  setId: string;
  field: 'reps' | 'weight';
  /** Stored value; weights are in kg. */
  initial: number | null;
  autoFocus?: boolean;
  /** Called with every valid value as typed, in the display unit (used to show a parent weight on partial rows). */
  onValueChange?: (value: number | null) => void;
  /** Called on every keystroke, valid or not (hides "Use last" once the set is typed into). */
  onEdit?: () => void;
  /** Called when the field is left, with its valid value (null when empty or invalid). */
  onBlurValue?: (value: number | null) => void;
  /** Called when a write fails, with a function that retries it. */
  onSaveError: (retry: () => Promise<void>) => void;
  /** Called with what is wrong with the typed value, or null; the capsule around the field shows it. */
  onError: (message: string | null) => void;
  /** Colour of the unit after the number, readable on the capsule. */
  suffixColor: string;
  small?: boolean;
};

/**
 * A reps or weight input inside a capsule that saves itself: within 500 ms of the last
 * keystroke, on blur, and on unmount, so a restart at any moment keeps what
 * was typed (SPEC.md 3.5, 6). Invalid values are shown but never saved.
 * Weights are typed in the chosen unit and stored in kg.
 */
export function SetField({ setId, field, initial, autoFocus, onValueChange, onEdit, onBlurValue, onSaveError, onError, suffixColor, small }: Props) {
  const db = useSQLiteContext();
  const { unit } = useSettings();
  const shown = initial === null ? null : field === 'weight' ? toDisplayWeight(initial, unit) : initial;
  const [text, setText] = useState(shown === null ? '' : String(shown));
  const [invalid, setInvalid] = useState(false);
  const setError = (message: string | null) => {
    setInvalid(message !== null);
    onError(message);
  };
  const pending = useRef<{ value: number | null } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    const write = () => enqueueWrite(() => updateSetField(db, setId, field, p.value));
    write().catch(() => onSaveError(write));
  };

  // Save anything still pending when the row goes away, or when a reload is about to read the stored values.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const stop = onDrain(() => flushRef.current());
    return () => {
      stop();
      flushRef.current();
    };
  }, []);

  function onChangeText(t: string) {
    setText(t);
    onEdit?.();
    const parsed = field === 'reps' ? parseReps(t) : parseWeight(t);
    if (!parsed.ok) {
      setError(parsed.message);
      pending.current = null;
      if (timer.current) clearTimeout(timer.current);
      return;
    }
    setError(null);
    onValueChange?.(parsed.value);
    const stored = field === 'weight' && parsed.value !== null ? fromDisplayWeight(parsed.value, unit) : parsed.value;
    pending.current = { value: stored };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  }

  return (
    <CapsuleInput
      value={text}
      onChangeText={onChangeText}
      onBlur={() => {
        flush();
        const parsed = field === 'reps' ? parseReps(text) : parseWeight(text);
        onBlurValue?.(parsed.ok ? parsed.value : null);
      }}
      keyboardType={field === 'reps' ? 'number-pad' : 'decimal-pad'}
      autoFocus={autoFocus}
      invalid={invalid}
      accessibilityLabel={field === 'reps' ? 'Reps' : `Weight in ${unit}`}
      suffix={field === 'reps' ? 'reps' : unit}
      suffixColor={suffixColor}
      small={small}
    />
  );
}
