// Filters and sorting for My Food. Runs on the phone, like search.ts: the screen already has
// the whole list. Checked by scripts/check-filters.ts.

import type { Category, Item, Location } from '@/api/client';
// With its extension, because Node runs this file too (npm run check:filters).
import { expiryStatus, localToday, type ExpiryStatus } from './expiry.ts';

export type ExpiryFilter = ExpiryStatus | 'no_date';
export type Sort = 'expiring' | 'newest' | 'name';

// An empty list means "any".
export type Filters = {
  locations: Location[];
  expiry: ExpiryFilter[];
  categories: Category[];
};

export const noFilters: Filters = { locations: [], expiry: [], categories: [] };

export const locationOptions: { value: Location; label: string }[] = [
  { value: 'fridge', label: 'Fridge' },
  { value: 'freezer', label: 'Freezer' },
  { value: 'pantry', label: 'Pantry' },
];

export const expiryOptions: { value: ExpiryFilter; label: string }[] = [
  { value: 'expired', label: 'Expired' },
  { value: 'soon', label: 'Use soon' },
  { value: 'fine', label: 'Fine' },
  { value: 'no_date', label: 'No date' },
];

export const sortOptions: { value: Sort; label: string }[] = [
  { value: 'expiring', label: 'Expiring' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'A–Z' },
];

// Uses the same rule as the labels on the rows, so a filter never disagrees with them.
function expiryFilterOf(item: Item, today: Date): ExpiryFilter {
  return item.expires_on ? expiryStatus(item, today) : 'no_date';
}

function allows<T>(chosen: T[], value: T): boolean {
  return chosen.length === 0 || chosen.includes(value);
}

// Any choice within a group, every group at once: (fridge or freezer) and dairy.
export function filterItems(items: Item[], filters: Filters, today: Date = localToday()): Item[] {
  return items.filter(
    (item) =>
      allows(filters.locations, item.location) &&
      allows(filters.categories, item.category) &&
      allows(filters.expiry, expiryFilterOf(item, today)),
  );
}

// 'expiring' is the order the API sends (soonest first, no date last), so it's left alone.
export function sortItems(items: Item[], sort: Sort): Item[] {
  if (sort === 'expiring') return items;
  const byName = (a: Item, b: Item) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  if (sort === 'name') return [...items].sort(byName);
  // ISO dates and times sort correctly as text. created_at decides between items added on
  // the same day.
  return [...items].sort(
    (a, b) =>
      compareText(b.added_on, a.added_on) || compareText(b.created_at, a.created_at) || byName(a, b),
  );
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function countByCategory(items: Item[]): Map<Category, number> {
  const counts = new Map<Category, number>();
  for (const { category } of items) counts.set(category, (counts.get(category) ?? 0) + 1);
  return counts;
}
