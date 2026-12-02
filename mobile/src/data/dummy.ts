// Placeholder content for the static screens. Replaced by API data when inventory and
// recipes are wired up. Dates are stored as "days from today" so the labels stay believable.

import type { IconName } from '@/components/Icon';

export type Location = 'fridge' | 'freezer' | 'pantry';

export type DummyItem = {
  id: string;
  name: string;
  quantity: string;
  location: Location;
  icon: IconName;
  expiresInDays: number;
};

export type DummyRecipe = {
  id: string;
  title: string;
  minutes: number;
  uses: string[];
  icon: IconName;
};

export const dummyItems: DummyItem[] = [
  { id: '1', name: 'Greek yogurt', quantity: '1 tub', location: 'fridge', icon: 'dairy', expiresInDays: -1 },
  { id: '2', name: 'Baby spinach', quantity: '1 bag', location: 'fridge', icon: 'produce', expiresInDays: 0 },
  { id: '3', name: 'Chicken thighs', quantity: '500 g', location: 'fridge', icon: 'meat', expiresInDays: 1 },
  { id: '4', name: 'Leftover curry', quantity: '2 portions', location: 'fridge', icon: 'leftovers', expiresInDays: 2 },
  { id: '5', name: 'Sourdough loaf', quantity: '1/2 loaf', location: 'pantry', icon: 'bakery', expiresInDays: 3 },
  { id: '6', name: 'Whole milk', quantity: '1 L', location: 'fridge', icon: 'dairy', expiresInDays: 5 },
  { id: '7', name: 'Carrots', quantity: '6', location: 'fridge', icon: 'produce', expiresInDays: 12 },
  { id: '8', name: 'Orange juice', quantity: '1 carton', location: 'fridge', icon: 'drinks', expiresInDays: 9 },
  { id: '9', name: 'Frozen salmon', quantity: '2 fillets', location: 'freezer', icon: 'meat', expiresInDays: 60 },
  { id: '10', name: 'Rolled oats', quantity: '1 kg', location: 'pantry', icon: 'produce', expiresInDays: 180 },
];

export const dummyRecipes: DummyRecipe[] = [
  { id: '1', title: 'Spinach and chicken skillet', minutes: 25, uses: ['Chicken thighs', 'Baby spinach'], icon: 'leftovers' },
  { id: '2', title: 'Curry-stuffed flatbreads', minutes: 15, uses: ['Leftover curry', 'Sourdough loaf'], icon: 'bakery' },
  { id: '3', title: 'Overnight oats with yogurt', minutes: 5, uses: ['Rolled oats', 'Greek yogurt', 'Whole milk'], icon: 'dairy' },
  { id: '4', title: 'Roasted carrot soup', minutes: 40, uses: ['Carrots', 'Whole milk'], icon: 'produce' },
];

export type ExpiryStatus = 'expired' | 'soon' | 'fine';

// Simplified version of the rules in docs/frontend-notes.md (no estimate ranges yet).
export function expiryStatus(days: number): ExpiryStatus {
  if (days < 0) return 'expired';
  if (days <= 1) return 'soon';
  return 'fine';
}

export function expiryText(days: number): string {
  if (days < -1) return `Expired ${-days} days ago`;
  if (days === -1) return 'Expired yesterday';
  if (days === 0) return 'Expires today';
  if (days === 1) return 'Expires tomorrow';
  return `${days} days left`;
}
