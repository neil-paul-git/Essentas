// "Cooked this": from a recipe and the current inventory to the amounts to subtract.
import type { Item, ItemUse, RecipeItemUse, RecipeSuggestion } from '@/api/client';
import { parseAmount, roundAmount } from '@/inventory/amount';
import { formatAmount, sameUnit } from '@/recipes/format';

// Using this much of an item counts as all of it, so 3 x 0.33 lb of a 1 lb pack doesn't
// leave 0.01 lb behind. Matches CAP_TOLERANCE in backend/app/services/recipes.py.
const ALL_OF_IT = 0.98;

export type CookedRow = {
  use: RecipeItemUse;
  item: Item | null; // as it is now; null when it's no longer in the kitchen
  unitChanged: boolean; // the recipe's amount means nothing in the item's new unit
  text: string; // the amount field; blank subtracts nothing
};

// The recipe can be hours old, so every row uses the item as it is now.
export function cookedRows(
  recipe: RecipeSuggestion,
  items: Item[],
  options: { blank: boolean },
): CookedRow[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return recipe.uses.map((use) => {
    const item = byId.get(use.item_id) ?? null;
    const unitChanged = item !== null && !sameUnit(item.unit, use.unit);
    const text =
      item === null || unitChanged || options.blank
        ? ''
        : startingAmount(use.amount_per_serving * recipe.servings, item.quantity);
    return { use, item, unitChanged, text };
  });
}

function startingAmount(needed: number, onHand: number): string {
  const amount = roundAmount(needed >= onHand * ALL_OF_IT ? onHand : needed);
  return amount > 0 ? String(amount) : ''; // a pinch of a big bag rounds to nothing
}

export function usesItUp(row: CookedRow): boolean {
  return row.item !== null && parseAmount(row.text) >= roundAmount(row.item.quantity);
}

// What to send, or a message about the first amount that can't be right.
export function collectUses(rows: CookedRow[]): { uses: ItemUse[] } | { error: string } {
  const uses: ItemUse[] = [];
  for (const { item, text } of rows) {
    if (!item || !text.trim()) continue;
    const amount = parseAmount(text);
    if (!Number.isFinite(amount) || amount < 0) {
      return { error: `Check the amount of ${item.name}.` };
    }
    if (amount > roundAmount(item.quantity)) {
      return { error: `You only have ${formatAmount(item.quantity, item.unit)} of ${item.name}.` };
    }
    if (amount > 0) uses.push({ item_id: item.id, amount, updated_at: item.updated_at });
  }
  return uses.length > 0 ? { uses } : { error: 'Enter at least one amount, or close this.' };
}
