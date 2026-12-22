import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

/** How full the capsule is: a fixed share from 0 to 1, or draining to empty at `endsAt` (epoch ms), full at `fullMs` left. */
export type Fill = number | { endsAt: number; fullMs: number };

const MOVE_MS = 250;
const COVER = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;
// The web has no native animation driver.
const useNativeDriver = Platform.OS !== 'web';

type Props = {
  fill: Fill;
  trackColor: string;
  fillColor: string;
  radius: number;
  /** Fill from the bottom up instead of from the left. */
  vertical?: boolean;
  /** Size and layout of the content, which is drawn over the fill. */
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** The same content in the colours it has on the fill, when they differ: only the part the fill covers shows. */
  onFill?: ReactNode;
};

/**
 * A rounded track with a fill that moves when its value changes, never when it
 * first appears. With reduced motion on, it changes at once, and a draining
 * fill steps once a second.
 */
export function FillCapsule({ fill, trackColor, fillColor, radius, vertical, style, children, onFill }: Props) {
  const reduceMotion = useReducedMotion();
  const [size, setSize] = useState(0);
  const fixed = typeof fill === 'number' ? fill : null;
  const endsAt = typeof fill === 'number' ? 0 : fill.endsAt;
  const fullMs = typeof fill === 'number' ? 1 : fill.fullMs;
  const [level] = useState(() => new Animated.Value(0));
  const shown = useRef(false);

  useEffect(() => {
    const at = (time: number) => Math.min(1, Math.max(0, fixed ?? (endsAt - time) / fullMs));
    const jump = () => level.setValue(at(Date.now()));

    const first = !shown.current;
    shown.current = true;
    if (first || reduceMotion) jump();
    if (reduceMotion) {
      if (fixed !== null) return;
      const t = setInterval(jump, 1000);
      return () => clearInterval(t);
    }

    const now = Date.now();
    const moveMs = first ? 0 : MOVE_MS;
    const steps = first ? [] : [Animated.timing(level, { toValue: at(now + moveMs), duration: moveMs, useNativeDriver })];
    if (fixed === null) {
      const duration = Math.max(0, endsAt - now - moveMs);
      steps.push(Animated.timing(level, { toValue: 0, duration, easing: Easing.linear, useNativeDriver }));
    }
    const animation = Animated.sequence(steps);
    animation.start();
    return () => animation.stop();
  }, [fixed, endsAt, fullMs, reduceMotion, level]);

  // The fill is as big as the track and slides out of it, so its leading edge stays round.
  // One point more than the measured size, which is rounded, so an empty capsule shows no sliver of the fill.
  const outside = vertical ? size + 1 : -size - 1;
  const move = (from: number) => {
    const offset = level.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
    return { transform: [vertical ? { translateY: offset } : { translateX: offset }] };
  };
  return (
    <View
      onLayout={(e) => setSize(vertical ? e.nativeEvent.layout.height : e.nativeEvent.layout.width)}
      style={[{ backgroundColor: trackColor, borderRadius: radius, overflow: 'hidden' }, style]}
    >
      <Animated.View
        aria-hidden
        style={{
          ...COVER,
          // Over the content when it has its own copy of it, and otherwise behind it.
          zIndex: onFill ? 1 : undefined,
          overflow: 'hidden',
          borderRadius: radius,
          backgroundColor: fillColor,
          // Hidden until the track is measured.
          opacity: size === 0 ? 0 : 1,
          pointerEvents: 'none',
          ...move(outside),
        }}
      >
        {/* Moves the other way, so the copy stays exactly over the content while the fill's edge passes it. */}
        {onFill ? <Animated.View style={[style, COVER, move(-outside)]}>{onFill}</Animated.View> : null}
      </Animated.View>
      {children}
    </View>
  );
}

/** Whether the phone is set to reduce motion. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => live && setReduced(on), console.warn);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
