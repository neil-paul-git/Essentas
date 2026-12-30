// Names and rules for the diet options, shared by Dietary Preferences and the recipe screen.
import type { Allergen, DietaryRestriction } from '@/api/client';

// In the middle of a sentence: "Butter may contain nuts, check the label."
export const allergenNames: Record<Allergen, string> = {
  gluten: 'gluten',
  crustaceans: 'crustaceans',
  eggs: 'eggs',
  fish: 'fish',
  peanuts: 'peanuts',
  soybeans: 'soy',
  milk: 'milk',
  nuts: 'nuts',
  celery: 'celery',
  mustard: 'mustard',
  sesame_seeds: 'sesame',
  sulphur_dioxide_and_sulphites: 'sulphites',
  lupin: 'lupin',
  molluscs: 'molluscs',
};

// Both lists are A-Z by label.
export const restrictionOptions: { value: DietaryRestriction; label: string }[] = [
  { value: 'carnivore', label: 'Carnivore' },
  { value: 'dairy_free', label: 'Dairy-free' },
  { value: 'gluten_free', label: 'Gluten-free (celiac)' },
  { value: 'halal', label: 'Halal' },
  { value: 'kosher', label: 'Kosher' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'vegetarian', label: 'Vegetarian' },
];

export const allergenOptions: { value: Allergen; label: string }[] = [
  { value: 'celery', label: 'Celery' },
  { value: 'molluscs', label: 'Clams, mussels, squid' },
  { value: 'eggs', label: 'Eggs' },
  { value: 'fish', label: 'Fish' },
  { value: 'gluten', label: 'Gluten' },
  { value: 'lupin', label: 'Lupin' },
  { value: 'milk', label: 'Milk' },
  { value: 'mustard', label: 'Mustard' },
  { value: 'peanuts', label: 'Peanuts' },
  { value: 'sesame_seeds', label: 'Sesame' },
  { value: 'crustaceans', label: 'Shrimp, crab, lobster' },
  { value: 'soybeans', label: 'Soy' },
  { value: 'sulphur_dioxide_and_sulphites', label: 'Sulphites' },
  { value: 'nuts', label: 'Tree nuts' },
];

// Mirrors _CONFLICTS in backend/app/schemas/dietary_profile.py, which rejects these pairs.
const excludes: Partial<Record<DietaryRestriction, DietaryRestriction[]>> = {
  carnivore: ['vegan', 'vegetarian'],
  vegan: ['carnivore'],
  vegetarian: ['carnivore'],
};

export function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

// Turning one on turns off the ones it can't be combined with.
export function toggleRestriction(
  values: DietaryRestriction[],
  value: DietaryRestriction,
): DietaryRestriction[] {
  const next = toggle(values, value);
  return next.includes(value) ? next.filter((v) => !excludes[value]?.includes(v)) : next;
}

export function sameValues<T>(a: T[], b: T[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}
