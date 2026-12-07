// Placeholder content for the screens not yet wired to the API. Item dates are built from
// "days from today" so the labels stay believable.

import type { Category, Item, Location } from '@/api/client';
import type { IconName } from '@/components/Icon';

// Local "YYYY-MM-DD" for today plus n days.
function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dummyItem(
  id: string,
  name: string,
  quantity: number,
  unit: string | null,
  location: Location,
  category: Category,
  expiresInDays: number,
): Item {
  return {
    id,
    name,
    location,
    category,
    quantity,
    unit,
    added_on: inDays(-3),
    stored_since: null,
    expires_on: inDays(expiresInDays),
    expiry_estimated: false,
    expires_on_latest: null,
    created_at: '',
    updated_at: '',
    barcode: null,
    product: null,
  };
}

export type DummyRecipe = {
  id: string;
  title: string;
  minutes: number;
  uses: string[];
  icon: IconName;
};

export const dummyItems: Item[] = [
  dummyItem('1', 'Greek yogurt', 1, 'tub', 'fridge', 'dairy_eggs', -1),
  dummyItem('2', 'Baby spinach', 1, 'bag', 'fridge', 'vegetables', 0),
  dummyItem('3', 'Chicken thighs', 500, 'g', 'fridge', 'meat_poultry', 1),
  dummyItem('4', 'Leftover curry', 2, 'portions', 'fridge', 'prepared', 2),
  dummyItem('5', 'Sourdough loaf', 0.5, 'loaf', 'pantry', 'bakery', 3),
  dummyItem('6', 'Whole milk', 1, 'L', 'fridge', 'dairy_eggs', 5),
  dummyItem('7', 'Carrots', 6, null, 'fridge', 'vegetables', 12),
  dummyItem('8', 'Orange juice', 1, 'carton', 'fridge', 'drinks', 9),
  dummyItem('9', 'Frozen salmon', 2, 'fillets', 'freezer', 'seafood', 60),
  dummyItem('10', 'Rolled oats', 1, 'kg', 'pantry', 'grains_pasta', 180),
];

export const dummyRecipes: DummyRecipe[] = [
  { id: '1', title: 'Spinach and chicken skillet', minutes: 25, uses: ['Chicken thighs', 'Baby spinach'], icon: 'leftovers' },
  { id: '2', title: 'Curry-stuffed flatbreads', minutes: 15, uses: ['Leftover curry', 'Sourdough loaf'], icon: 'bakery' },
  { id: '3', title: 'Overnight oats with yogurt', minutes: 5, uses: ['Rolled oats', 'Greek yogurt', 'Whole milk'], icon: 'dairy' },
  { id: '4', title: 'Roasted carrot soup', minutes: 40, uses: ['Carrots', 'Whole milk'], icon: 'produce' },
];
