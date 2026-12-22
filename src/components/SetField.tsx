import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { CapsuleInput } from '@/components/CapsuleInput';
import { Field, InlineError } from '@/components/ui';
import { updateSetField } from '@/data/repository';
import { fromDisplayWeight, parseReps, parseWeight, toDisplayWeight } from '@/lib/format';
import { enqueueWrite } from '@/lib/writeQueue';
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
  /** Drawn inside a set's capsule, which shows the error itself: the suffix's colour, and where to send the error. */
  capsule?: { suffixColor: string; onError: (message: string | null) => void };
};

/**
 * A reps or weight input that saves itself: within 500 ms of the last
 * keystroke, on blur, and on unmount, so a restart at any moment keeps what
 * was typed (SPEC.md 3.5, 6). Invalid values are shown but never saved.
 * Weights are typed in the chosen unit and stored in kg.
 */
export function SetField({ setId, field, initial, autoFocus, onValueChange, onEdit, onBlurValue, onSaveError, capsule }: Props) {
  const db = useSQLiteContext();
  const { unit } = useSettings();
  const shown = initial === null ? null : field === 'weight' ? toDisplayWeight(initial, unit) : initial;
  const [text, setText] = useState(shown === null ? '' : String(shown));
  const [error, setErrorState] = useState<string | null>(null);
  const setError = (message: string | null) => {
    setErrorState(message);
    capsule?.onError(message);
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

  // Save anything still pending when the row goes away.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);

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

  const input = {
    value: text,
    onChangeText,
    onBlur: () => {
      flush();
      const parsed = field === 'reps' ? parseReps(text) : parseWeight(text);
      onBlurValue?.(parsed.ok ? parsed.value : null);
    },
    keyboardType: field === 'reps' ? 'number-pad' : 'decimal-pad',
    autoFocus,
    invalid: !!error,
    accessibilityLabel: field === 'reps' ? 'Reps' : `Weight in ${unit}`,
  } as const;

  if (capsule) return <CapsuleInput {...input} suffix={field === 'reps' ? 'reps' : unit} suffixColor={capsule.suffixColor} />;
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Field {...input} placeholder={field === 'reps' ? 'Reps' : unit} style={{ paddingVertical: 8 }} />
      {error ? <InlineError>{error}</InlineError> : null}
    </View>
  );
}
