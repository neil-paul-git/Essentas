import type { Category } from '@/api/client';

// In the order the filter and the edit form show them: fresh food first, then the pantry.
export const categoryOptions: { value: Category; label: string }[] = [
  { value: 'fruit', label: 'Fruit' },
  { value: 'vegetables', label: 'Vegetables' },
  { value: 'dairy_eggs', label: 'Dairy & eggs' },
  { value: 'meat_poultry', label: 'Meat & poultry' },
  { value: 'seafood', label: 'Seafood' },
  { value: 'plant_protein', label: 'Plant protein' },
  { value: 'prepared', label: 'Prepared food' },
  // What it was sold as. Fresh food kept in the freezer stays in its own category.
  { value: 'frozen', label: 'Frozen food' },
  { value: 'bakery', label: 'Bakery' },
  { value: 'grains_pasta', label: 'Grains & pasta' },
  { value: 'condiments_canned', label: 'Sauces & canned' },
  { value: 'pantry_baking', label: 'Baking & staples' },
  { value: 'snacks', label: 'Snacks' },
  { value: 'drinks', label: 'Drinks' },
  { value: 'other', label: 'Other' },
];

export function categoryLabel(category: Category): string {
  return categoryOptions.find((option) => option.value === category)?.label ?? 'Other';
}

// For My Food: the tiles and the category filters. Only emojis that phones have had since
// about 2019: a newer one shows as an empty box on an older phone.
export const categoryEmojis: Record<Category, string> = {
  fruit: '🍎',
  vegetables: '🥦',
  dairy_eggs: '🥛',
  meat_poultry: '🥩',
  seafood: '🐟',
  plant_protein: '🌱',
  prepared: '🍱',
  frozen: '🧊',
  bakery: '🥖',
  grains_pasta: '🌾',
  condiments_canned: '🥫',
  pantry_baking: '🧂',
  snacks: '🍪',
  drinks: '🥤',
  other: '🍽️',
};
