// "Cooked this": whether the kitchen covers a recipe, and the amounts to subtract.
import {
  checkAvailability,
  type ItemAvailability,
  type ItemUse,
  type RecipeItemUse,
  type RecipeSuggestion,
  type UnitSystem,
} from '@/api/client';
import { parseAmount, roundAmount } from '@/inventory/amount';
import { formatAmount, sameUnit } from '@/recipes/format';

// Using this much of an item counts as all of it, so 3 x 0.33 lb of a 1 lb pack doesn't
// leave 0.01 lb behind. Matches ENOUGH_SHARE in backend/app/services/items.py.
const ALL_OF_IT = 0.98;

// The recipe can be hours old, so this asks about the kitchen as it is now. One entry per
// recipe.uses, in the same order.
export function checkRecipe(
  recipe: RecipeSuggestion,
  units: UnitSystem,
): Promise<ItemAvailability[]> {
  const needs = recipe.uses.map((use) => ({
    item_id: use.item_id,
    amount: use.recipe_amount * recipe.servings,
    unit: use.recipe_unit,
  }));
  return checkAvailability(needs, units);
}

// Ingredients the user never had ("You need") block it as much as ones that ran out.
// checks is undefined until loaded.
export function needsMore(recipe: RecipeSuggestion, checks: ItemAvailability[] | undefined) {
  return (
    recipe.missing.length > 0 ||
    (checks?.some(({ status }) => status === 'short' || status === 'gone') ?? false)
  );
}

export type CookedRow = {
  use: RecipeItemUse;
  check: ItemAvailability;
  text: string; // the amount field; blank subtracts nothing
};

export function cookedRows(
  recipe: RecipeSuggestion,
  checks: ItemAvailability[],
  options: { blank: boolean },
): CookedRow[] {
  return recipe.uses.map((use, i) => {
    const check = checks[i];
    const amount = options.blank ? null : amountToUse(use, check, recipe.servings);
    const text =
      amount === null || !check.item ? '' : startingAmount(amount, check.item.quantity);
    return { use, check, text };
  });
}

// In the item's own unit: exact when the units convert, otherwise the AI's estimate. null
// when that estimate is for a unit the item no longer has.
export function amountToUse(
  use: RecipeItemUse,
  { needed, item }: ItemAvailability,
  servings: number,
): number | null {
  if (needed !== null) return needed;
  return item && sameUnit(item.unit, use.unit) ? use.amount_per_serving * servings : null;
}

function startingAmount(needed: number, onHand: number): string {
  const amount = roundAmount(needed >= onHand * ALL_OF_IT ? onHand : needed);
  return amount > 0 ? String(amount) : ''; // a pinch of a big bag rounds to nothing
}

export function usesItUp({ check: { item }, text }: CookedRow): boolean {
  return item !== null && parseAmount(text) >= roundAmount(item.quantity);
}

// What to send, or a message about the first amount that can't be right.
export function collectUses(rows: CookedRow[]): { uses: ItemUse[] } | { error: string } {
  const uses: ItemUse[] = [];
  for (const { use, check, text } of rows) {
    const { item } = check;
    if (!item || !text.trim()) continue;
    const amount = parseAmount(text);
    if (!Number.isFinite(amount) || amount < 0) {
      return { error: `Check the amount of ${item.name}.` };
    }
    if (amount > roundAmount(item.quantity)) {
      return { error: `You only have ${formatAmount(item.quantity, item.unit)} of ${item.name}.` };
    }
    if (amount > 0) uses.push({ item_id: use.item_id, amount, updated_at: item.updated_at });
  }
  return uses.length > 0 ? { uses } : { error: 'Enter at least one amount, or close this.' };
}
