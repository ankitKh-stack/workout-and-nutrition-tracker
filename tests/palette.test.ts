// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onShade, palettes, type ThemeName } from '../src/theme/palette.ts';

const themes: ThemeName[] = ['light', 'dark'];
const levels = ['none', 'zero', 1, 2, 3, 4] as const;

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  assert.match(hex, /^#[0-9a-f]{6}$/);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('contrast follows WCAG', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.ok(Math.abs(contrast('#767676', '#ffffff') - 4.54) < 0.01);
});

for (const theme of themes) {
  const c = palettes[theme];

  // Every text colour the app uses, with every background it is drawn on.
  // Future dates that can't be tapped are faded on purpose and are left out.
  const pairs: Record<string, [text: string, background: string]> = {};
  const add = (name: string, text: string, backgrounds: Record<string, string>) => {
    for (const [on, background] of Object.entries(backgrounds)) pairs[`${name} on ${on}`] = [text, background];
  };
  const { background, surface, nested, raised, secondary } = c;
  add('text', c.text, { background, surface, nested, raised, secondary, inProgress: c.inProgress, logged: c.logged, warmup: c.warmup });
  add('muted', c.muted, { background, surface, nested, raised });
  add('faint', c.faint, { background, surface, nested, raised });
  add('action', c.action, { background, surface, nested });
  add('accent', c.accent, { background, surface });
  add('negative', c.negative, { background, surface, nested, raised });
  add('onPrimary', c.onPrimary, { primary: c.primary });
  add('onBlueMuted', c.onBlueMuted, { inProgress: c.inProgress, logged: c.logged, warmup: c.warmup });
  add('onFood', c.onFood, { calories: c.calories, macro: c.macro });
  add('onRest', c.onRest, { rest: c.rest, restFill: c.restFill });
  add('restButtonText', c.restButtonText, { restButton: c.onRest });
  for (const [kind, color] of Object.entries(c.kinds)) add(`${kind} label`, color, { surface, background });
  for (const level of levels) add('date', onShade(level, theme), { [`shade ${level}`]: c.shades[level] });

  test(`${theme}: every text and background pair in use is at least 4.5:1`, () => {
    const failing = Object.entries(pairs)
      .map(([name, [text, bg]]) => ({ name, ratio: contrast(text, bg) }))
      .filter((p) => p.ratio < 4.5)
      .map((p) => `${p.name}: ${p.ratio.toFixed(2)}`);
    assert.deepEqual(failing, []);
  });

  test(`${theme}: the six calendar shades differ and get steadily stronger`, () => {
    // Stronger is darker in the light theme and brighter in the dark one.
    const strength = levels.map((l) => (theme === 'light' ? -1 : 1) * luminance(c.shades[l]));
    for (let i = 1; i < strength.length; i++) {
      assert.ok(strength[i] > strength[i - 1], `${levels[i]} is not stronger than ${levels[i - 1]}`);
    }
  });
}
