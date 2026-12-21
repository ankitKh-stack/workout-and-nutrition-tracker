// Nutrition maths (spec: docs/superpowers/specs/2026-11-13-nutrition-spec.md).
// Numbers stay unrounded here; screens round to whole values for display.

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export const MEALS: { meal: Meal; label: string }[] = [
  { meal: 'breakfast', label: 'Breakfast' },
  { meal: 'lunch', label: 'Lunch' },
  { meal: 'dinner', label: 'Dinner' },
  { meal: 'snacks', label: 'Snacks' },
];

export type AmountUnit = 'serving' | 'gram';

/** kcal and Macros (grams). */
export type Numbers = { kcal: number; protein: number; carbs: number; fat: number };

/** An Entry's kcal and Macros from its per-Serving numbers; grams are turned into Servings by the Serving weight. */
export function entryNumbers(perServing: Numbers, amount: number, unit: AmountUnit, servingGrams: number | null): Numbers {
  const servings = unit === 'gram' ? amount / servingGrams! : amount;
  return {
    kcal: perServing.kcal * servings,
    protein: perServing.protein * servings,
    carbs: perServing.carbs * servings,
    fat: perServing.fat * servings,
  };
}

/** What the food sheet's number counts: 100 g portions, Servings, or plain grams. */
export type AmountBasis = '100g' | 'serving' | 'custom';

/** The amount an Entry stores for a count of the chosen basis. */
export function basisAmount(basis: AmountBasis, count: number): { amount: number; unit: AmountUnit } {
  if (basis === 'serving') return { amount: count, unit: 'serving' };
  // Rounded to the 2 decimals an amount can have, so 1.1 × 100 g is 110 g.
  return { amount: basis === '100g' ? Math.round(count * 10000) / 100 : count, unit: 'gram' };
}

export function sumNumbers(list: Numbers[]): Numbers {
  return list.reduce(
    (t, n) => ({ kcal: t.kcal + n.kcal, protein: t.protein + n.protein, carbs: t.carbs + n.carbs, fat: t.fat + n.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

export type TargetProgress = { eaten: number; target: number; left: number; over: number; fraction: number };

/** Progress against a Target (always > 0); a blank Target has none. The bar fraction stops at 1. */
export function targetProgress(eaten: number, target: number | null): TargetProgress | null {
  if (target === null) return null;
  return {
    eaten,
    target,
    left: Math.max(target - eaten, 0),
    over: Math.max(eaten - target, 0),
    fraction: Math.min(eaten / target, 1),
  };
}
