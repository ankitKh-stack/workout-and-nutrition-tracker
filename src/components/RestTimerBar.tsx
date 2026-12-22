import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';

import { FillCapsule } from '@/components/FillCapsule';
import { formatClock, remainingSeconds, REST_STEP_SECONDS } from '@/domain/restTimer';
import { useRestTimer } from '@/lib/restTimer';
import { fonts } from '@/theme/palette';
import { useSettings, useTheme } from '@/theme/settings';

/**
 * The rest timer's capsule at the bottom of the logging and day screens: the
 * "Start rest?" prompt, the countdown, which drains it, or "Rest over". Shows
 * only what belongs to this screen's day.
 */
export function RestTimerBar({ dayId }: { dayId: string }) {
  const { styles, colors } = useTheme();
  const { restSeconds } = useSettings();
  const { prompt, countdown, over, start, dismiss, adjust, skip, reportBarHeight } = useRestTimer();
  const lift = useKeyboardLift();

  // Re-render every second while counting down; the time is always read from the clock.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!countdown) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [countdown]);

  // What a full capsule stands for: the rest length, or more once +15s has gone past it.
  // shortcut: a screen opened after that starts from the time left then; move this to RestTimerProvider if it shows.
  const [full, setFull] = useState<{ countdown: typeof countdown; ms: number }>({ countdown: null, ms: 0 });
  if (full.countdown !== countdown) {
    // −15s and +15s move the end by whole steps; anything else is a new rest.
    const adjusted =
      countdown && full.countdown && (countdown.endsAt - full.countdown.endsAt) % (REST_STEP_SECONDS * 1000) === 0;
    const left = countdown ? countdown.endsAt - Date.now() : 0;
    setFull({ countdown, ms: Math.max(adjusted ? full.ms : restSeconds * 1000, left) });
  }

  const mine = <T extends { owner: { dayId: string } }>(x: T | null) => (x && x.owner.dayId === dayId ? x : null);
  const shownPrompt = mine(prompt);
  const shownCountdown = mine(countdown);
  const shownOver = mine(over);

  const textStyle = { color: colors.onRest, fontFamily: fonts.medium };
  let content = null;
  if (shownPrompt) {
    content = (
      <>
        <Text style={[styles.body, textStyle, { flex: 1 }]}>
          Set {shownPrompt.setNumber} done · {shownCountdown ? 'Restart rest?' : `Start ${formatClock(restSeconds)} rest?`}
        </Text>
        <RestButton label="Start" onPress={start} />
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={dismiss} style={{ padding: 12 }}>
          <Ionicons name="close" size={20} color={colors.onRest} />
        </Pressable>
      </>
    );
  } else if (shownCountdown) {
    const clock = formatClock(remainingSeconds(shownCountdown, Date.now()));
    content = (
      <>
        <Text
          style={[styles.number, textStyle, { flexGrow: 1, fontSize: 28, lineHeight: 36 }]}
          accessibilityLabel={`Rest ${clock}`}
          accessibilityLiveRegion="polite"
        >
          {clock}
        </Text>
        <RestButton label="−15s" onPress={() => adjust(-15)} />
        <RestButton label="+15s" onPress={() => adjust(15)} />
        <RestButton label="Skip" onPress={skip} />
      </>
    );
  } else if (shownOver) {
    content = <Text style={[styles.title, textStyle, { flex: 1 }]}>Rest over</Text>;
  }

  return (
    <View
      ref={lift.ref}
      onLayout={(e) => {
        lift.onLayout();
        reportBarHeight(e.nativeEvent.layout.height);
      }}
      style={{ transform: [{ translateY: -lift.offset }] }}
    >
      {content ? (
        <FillCapsule
          fill={shownCountdown ? { endsAt: shownCountdown.endsAt, fullMs: full.ms } : 0}
          trackColor={colors.rest}
          fillColor={colors.restFill}
          radius={31}
          style={{
            flexDirection: 'row',
            // With large text the buttons go under the time instead of being cut off.
            flexWrap: 'wrap',
            alignContent: 'center',
            alignItems: 'center',
            gap: 8,
            minHeight: 62,
            marginHorizontal: 14,
            marginBottom: 10,
            paddingVertical: 9,
            paddingLeft: 26,
            paddingRight: 10,
          }}
        >
          {content}
        </FillCapsule>
      ) : null}
    </View>
  );
}

/** A light pill on the dark capsule. */
function RestButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { styles, colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.onRest },
        pressed && styles.pressed,
      ]}
    >
      <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.restButtonText }}>{label}</Text>
    </Pressable>
  );
}

/**
 * How far to raise a view at the bottom of the screen (this bar, the food sheet)
 * so the on-screen keyboard doesn't cover it. Android
 * apps draw edge to edge, so the keyboard covers the bottom of the screen, and
 * the prompt often appears while the keyboard is still open.
 */
export function useKeyboardLift() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const keyboardTop = useRef<number | null>(null);
  const offsetRef = useRef(0);
  const [offset, setOffset] = useState(0);

  const measure = () => {
    const top = keyboardTop.current;
    if (top === null) return;
    ref.current?.measureInWindow((_x, y, _w, h) => {
      // measureInWindow includes the current lift, so add it back to get the resting position.
      const next = Math.max(0, y + offsetRef.current + h - top);
      offsetRef.current = next;
      setOffset(next);
    });
  };

  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardDidShow', (e) => {
        keyboardTop.current = e.endCoordinates.screenY;
        measure();
      }),
      Keyboard.addListener('keyboardDidHide', () => {
        keyboardTop.current = null;
        offsetRef.current = 0;
        setOffset(0);
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  return { ref, offset, onLayout: measure };
}
