import type { ShadeLevel } from '@/domain/progress';

// Colour tokens for the light and dark themes: the "Fill-up" look
// (docs/design/fill-up). Soft blue with white panels, or deep navy. Two hues
// only: blue for training and controls, orange for food.

export type ThemeName = 'light' | 'dark';

export type Palette = {
  background: string;
  /** Panels, the tab bar and sheets. */
  surface: string;
  /** An area inside a panel, such as an open Meal. */
  nested: string;
  /** Empty capsules, round buttons, toggles and fields. */
  raised: string;
  /** Hairlines between rows. */
  border: string;
  /** The soft shadow under panels; the dark theme has none. */
  shadow: string | undefined;
  /** Dims the screen behind a sheet or window. */
  scrim: string;
  text: string;
  /** Secondary text. */
  muted: string;
  /** Text actions and the current tab. */
  action: string;
  /** Fill of the one primary action. */
  primary: string;
  onPrimary: string;
  /** Fill of the other buttons. */
  secondary: string;
  /** Destructive actions and errors. */
  negative: string;
  /** Panel of a workout in progress, and the fills of logged and warm-up sets. */
  inProgress: string;
  logged: string;
  warmup: string;
  /** Secondary text on those three. */
  onBlueMuted: string;
  /** The short line that joins an intensifier's capsule to its set. */
  join: string;
  /** Calendar: "no workout", then levels 1–4, weakest to strongest. Zero volume is an outline (zeroOutline). */
  shades: Record<Exclude<ShadeLevel, 'zero'>, string>;
  /** Thin outline that marks a zero-volume capsule. */
  zeroOutline: string;
  /** Orange is only for food. */
  calories: string;
  macro: string;
  onFood: string;
  /** The rest timer: its track, its fill, and the text on both. */
  rest: string;
  restFill: string;
  /** Text on the timer, and the fill of its buttons. */
  onRest: string;
  restButtonText: string;
};

export const palettes: Record<ThemeName, Palette> = {
  light: {
    background: '#e6eff7',
    surface: '#ffffff',
    nested: '#eef4fa',
    raised: '#e2ecf6',
    border: '#e6edf4',
    shadow: '0 6px 20px rgba(40, 70, 110, 0.07)',
    scrim: 'rgba(12, 24, 38, 0.55)',
    text: '#13283d',
    muted: '#54687c',
    action: '#1a56a8',
    primary: '#1f5fb8',
    onPrimary: '#ffffff',
    secondary: '#d6e5f5',
    negative: '#b3202c',
    inProgress: '#cfe1f6',
    logged: '#b9d4f3',
    warmup: '#d6e5f5',
    join: '#8fb8e8',
    onBlueMuted: '#3b536c',
    // Darker means more progress.
    shades: { none: '#e2ecf6', 1: '#bcd6f5', 2: '#7fb0ec', 3: '#2f74d3', 4: '#174e9b' },
    zeroOutline: '#7fb0ec',
    calories: '#ffab68',
    macro: '#ffd0a8',
    onFood: '#13283d',
    rest: '#13283d',
    restFill: '#2b567f',
    onRest: '#ffffff',
    restButtonText: '#13283d',
  },
  dark: {
    background: '#0e1a27',
    surface: '#182838',
    nested: '#0e1a27',
    raised: '#26394d',
    border: '#26394d',
    shadow: undefined,
    scrim: 'rgba(0, 0, 0, 0.6)',
    text: '#eef4fa',
    muted: '#a3b5c7',
    action: '#8dbcfa',
    primary: '#8dbcfa',
    onPrimary: '#0c1c2e',
    secondary: '#24384e',
    negative: '#ff9099',
    inProgress: '#1d3f69',
    logged: '#24507f',
    warmup: '#1b3149',
    join: '#336eb0',
    onBlueMuted: '#c3d7ee',
    // On a dark ground the strongest level is the brightest.
    shades: { none: '#26394d', 1: '#24507f', 2: '#336eb0', 3: '#76b0f8', 4: '#c4defd' },
    zeroOutline: '#7fb0ec',
    calories: '#f59a55',
    macro: '#c9733a',
    onFood: '#1f1206',
    rest: '#26394d',
    restFill: '#3a6596',
    onRest: '#eef4fa',
    restButtonText: '#13283d',
  },
};

/** Drawn over the camera, which looks the same in both themes. */
export const cameraColors = { ground: '#0c1826', shade: 'rgba(12, 24, 38, 0.8)', text: '#ffffff' } as const;

/** A shade's capsule. Zero volume is an empty capsule, told apart by its outline. */
export const shadeStyle = (c: Palette, level: ShadeLevel) => ({
  backgroundColor: c.shades[level === 'zero' ? 'none' : level],
  borderWidth: level === 'zero' ? 1.5 : 0,
  borderColor: c.zeroOutline,
});

/** Text colour that stays readable (4.5:1) on a calendar shade. */
export function onShade(level: ShadeLevel, theme: ThemeName): string {
  const c = palettes[theme];
  return level === 3 || level === 4 ? c.onPrimary : c.text;
}

/** Lexend, loaded in the root layout. Each weight is its own family so it renders the same on Android, iOS and web. */
export const fonts = {
  light: 'Lexend_300Light',
  regular: 'Lexend_400Regular',
  medium: 'Lexend_500Medium',
  semibold: 'Lexend_600SemiBold',
} as const;
