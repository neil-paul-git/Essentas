// Amounts as a cook would read them: "½ cup", "1¼ tbsp", "900 g", "1.5 lb", "2".

// Cups and spoons are measured in fractions, so 0.333 cup reads "⅓ cup", not "0.33 cup".
// Compared after unitKey() drops a trailing "s", so "tbs" is listed as "tb".
const KITCHEN_UNITS = new Set(['cup', 'tbsp', 'tsp', 'tablespoon', 'teaspoon', 'tb']);
const FRACTIONS: [number, string][] = [
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
];
const FRACTION_SLACK = 0.04; // how close to count: 0.3 cup reads "⅓", 0.4 stays "0.4"

// "Cups." -> "cup", for comparing units and spotting cups and spoons.
function unitKey(unit: string | null): string {
  return (unit ?? '').toLowerCase().replace(/\./g, '').trim().replace(/s$/, '');
}

export function sameUnit(a: string | null, b: string | null): boolean {
  return unitKey(a) === unitKey(b);
}

// Fewer decimals for bigger numbers: 0.25, 1.5, 12.5, 900.
function rounded(amount: number): string {
  const factor = amount >= 100 ? 1 : amount >= 10 ? 10 : 100;
  return String(Math.round(amount * factor) / factor);
}

function fraction(amount: number): string {
  const whole = Math.floor(amount);
  const rest = amount - whole;
  if (rest < FRACTION_SLACK) return String(whole);
  if (rest > 1 - FRACTION_SLACK) return String(whole + 1);
  const match = FRACTIONS.find(([value]) => Math.abs(rest - value) < FRACTION_SLACK);
  if (!match) return rounded(amount);
  return whole > 0 ? `${whole}${match[1]}` : match[1];
}

export function formatAmount(amount: number, unit: string | null): string {
  const key = unitKey(unit);
  const number = KITCHEN_UNITS.has(key) ? fraction(amount) : rounded(amount);
  if (!unit) return number;
  // Only "cup" needs a plural; "tbsp", "g" and "lb" read fine as they are.
  const label = key === 'cup' ? (amount > 1 ? 'cups' : 'cup') : unit;
  return `${number} ${label}`;
}
