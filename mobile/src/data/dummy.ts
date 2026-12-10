// Placeholder content for the screens not yet wired to the API.

import type { IconName } from '@/components/Icon';

export type DummyRecipe = {
  id: string;
  title: string;
  minutes: number;
  uses: string[];
  icon: IconName;
};

export const dummyRecipes: DummyRecipe[] = [
  { id: '1', title: 'Spinach and chicken skillet', minutes: 25, uses: ['Chicken thighs', 'Baby spinach'], icon: 'leftovers' },
  { id: '2', title: 'Curry-stuffed flatbreads', minutes: 15, uses: ['Leftover curry', 'Sourdough loaf'], icon: 'bakery' },
  { id: '3', title: 'Overnight oats with yogurt', minutes: 5, uses: ['Rolled oats', 'Greek yogurt', 'Whole milk'], icon: 'dairy' },
  { id: '4', title: 'Roasted carrot soup', minutes: 40, uses: ['Carrots', 'Whole milk'], icon: 'produce' },
];
