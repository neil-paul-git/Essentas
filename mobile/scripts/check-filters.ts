// Checks the filters and sorting of My Food. Run: npm run check:filters
// (Node runs TypeScript directly, so this needs no test framework.)
import type { Category, Item, Location } from '../src/api/client.ts';
import {
  countByCategory,
  filterItems,
  noFilters,
  sortItems,
  type Filters,
  type Sort,
} from '../src/inventory/filters.ts';

const today = new Date(2026, 11, 10); // Dec 10, local time

type Fields = Partial<Item> & { name: string; location: Location; category: Category };

function item(fields: Fields): Item {
  return {
    id: fields.name,
    quantity: 1,
    unit: null,
    added_on: '2026-12-01',
    stored_since: null,
    expires_on: null,
    expiry_estimated: false,
    expires_on_latest: null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    barcode: null,
    foodkeeper_id: null,
    product: null,
    ...fields,
  };
}

// In the order the API sends them: soonest expiry first, no date last.
const items = [
  // An estimate whose range started in the past: "use soon", not expired.
  item({
    name: 'Chicken',
    location: 'fridge',
    category: 'meat_poultry',
    expires_on: '2026-12-08',
    expires_on_latest: '2026-12-11',
    expiry_estimated: true,
  }),
  item({ name: 'milk', location: 'fridge', category: 'dairy_eggs', expires_on: '2026-12-09' }),
  item({
    name: 'Yogurt',
    location: 'fridge',
    category: 'dairy_eggs',
    expires_on: '2026-12-11',
    added_on: '2026-12-09',
  }),
  item({
    name: 'Butter',
    location: 'freezer',
    category: 'dairy_eggs',
    expires_on: '2027-03-01',
    added_on: '2026-12-09',
    created_at: '2026-12-09T18:00:00Z',
  }),
  item({ name: 'Apples', location: 'pantry', category: 'fruit' }),
];

const failures: string[] = [];
let checked = 0;

function expectSame(what: string, actual: unknown, expected: unknown) {
  checked++;
  const [got, wanted] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (got !== wanted) failures.push(`${what}: got ${got}, expected ${wanted}`);
}

function expectFilter(what: string, filters: Partial<Filters>, expected: string[]) {
  const names = filterItems(items, { ...noFilters, ...filters }, today).map((i) => i.name);
  expectSame(what, names, expected);
}

function expectSort(sort: Sort, expected: string[]) {
  const names = sortItems(items, sort).map((i) => i.name);
  expectSame(`sorted by ${sort}`, names, expected);
}

const all = items.map((i) => i.name);

expectFilter('no filters keep everything', {}, all);
expectFilter('one place', { locations: ['fridge'] }, ['Chicken', 'milk', 'Yogurt']);
expectFilter('two places', { locations: ['freezer', 'pantry'] }, ['Butter', 'Apples']);
expectFilter('expired', { expiry: ['expired'] }, ['milk']);
expectFilter('use soon', { expiry: ['soon'] }, ['Chicken', 'Yogurt']);
expectFilter('fine leaves out items without a date', { expiry: ['fine'] }, ['Butter']);
expectFilter('no date', { expiry: ['no_date'] }, ['Apples']);
expectFilter('every expiry choice', { expiry: ['expired', 'soon', 'fine', 'no_date'] }, all);
expectFilter('two categories', { categories: ['fruit', 'meat_poultry'] }, ['Chicken', 'Apples']);
expectFilter(
  'groups narrow each other',
  { locations: ['fridge', 'freezer'], expiry: ['soon'], categories: ['dairy_eggs'] },
  ['Yogurt'],
);
expectFilter('nothing matches', { locations: ['pantry'], categories: ['seafood'] }, []);

expectSort('expiring', all);
expectSort('newest', ['Butter', 'Yogurt', 'Apples', 'Chicken', 'milk']); // same day: created_at
expectSort('name', ['Apples', 'Butter', 'Chicken', 'milk', 'Yogurt']); // ignores case
const after = items.map((i) => i.name);
expectSame('sorting leaves the loaded list alone', after, all);

const counts = countByCategory(items);
expectSame('counts dairy', counts.get('dairy_eggs'), 3);
expectSame('no count without items', counts.has('seafood'), false);

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`${checked} filter and sort checks pass`);
}
