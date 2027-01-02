// The only place the app talks to our backend. (Sign-in itself goes to Supabase Auth.)
import { supabase } from '@/lib/supabase';
import type { AccentName, ThemeMode } from '@/theme/palettes';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

// fetch() in React Native has no default timeout, so a wrong IP would hang for a long time.
const TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    // FastAPI's "detail" when it's a plain string, e.g. a 429's "You've used today's
    // recipe suggestions". Validation errors (a list) are left out.
    public readonly detail?: string,
    // From the Retry-After header (seconds), sent with 429s.
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function errorFromResponse(response: Response, method: string, url: string) {
  let detail: string | undefined;
  try {
    const body = await response.json();
    if (typeof body?.detail === 'string') detail = body.detail;
  } catch {
    // Not JSON (e.g. a proxy's HTML error page): the status code is all we have.
  }
  const retryAfter = Number(response.headers.get('Retry-After') ?? NaN);
  return new ApiError(
    `${response.status} from ${method} ${url}`,
    response.status,
    detail,
    Number.isFinite(retryAfter) ? retryAfter : undefined,
  );
}

export function apiBaseUrl(): string {
  if (!API_URL) {
    throw new ApiError('EXPO_PUBLIC_API_URL is not set. Copy mobile/.env.example to mobile/.env.');
  }
  return `${API_URL.replace(/\/+$/, '')}/api/v1`;
}

// Read the token per request instead of caching it: getSession() refreshes an expired
// access token first, so we never send a stale one. No session means no header, which is
// fine for public endpoints like /health.
async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// All requests go through here, so timeout, auth and error handling live in one place.
async function apiRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  timeoutMs: number = TIMEOUT_MS,
): Promise<T> {
  const url = `${apiBaseUrl()}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(await authHeaders()),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!response.ok) throw await errorFromResponse(response, method, url);
    // 204 No Content (e.g. DELETE) has an empty body, which response.json() would reject.
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const reason = controller.signal.aborted ? 'timed out' : 'could not connect';
    throw new ApiError(`Request to ${url} ${reason}.`);
  } finally {
    clearTimeout(timer);
  }
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>('GET', path);
}

export function apiPost<T>(path: string, body: unknown, timeoutMs?: number): Promise<T> {
  return apiRequest<T>('POST', path, body, timeoutMs);
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return apiRequest<T>('PUT', path, body);
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return apiRequest<T>('PATCH', path, body);
}

export function apiDelete(path: string): Promise<void> {
  return apiRequest<void>('DELETE', path);
}

// Mirrors HealthResponse in backend/app/schemas/health.py.
export type HealthResponse = {
  status: 'ok';
  version: string;
  environment: string;
};

export function getHealth(): Promise<HealthResponse> {
  return apiGet<HealthResponse>('/health');
}

// Mirrors MeResponse in backend/app/schemas/user.py.
export type MeResponse = {
  id: string;
  email: string | null;
};

export function getMe(): Promise<MeResponse> {
  return apiGet<MeResponse>('/me');
}

// Mirror Location and Category in backend/app/models/item.py.
export type Location = 'fridge' | 'freezer' | 'pantry';

export type Category =
  | 'dairy_eggs'
  | 'meat_poultry'
  | 'seafood'
  | 'fruit'
  | 'vegetables'
  | 'bakery'
  | 'grains_pasta'
  | 'plant_protein'
  | 'condiments_canned'
  | 'drinks'
  | 'prepared'
  | 'frozen'
  | 'snacks'
  | 'pantry_baking'
  | 'other';

// Mirrors ItemRead in backend/app/schemas/item.py. Dates are "YYYY-MM-DD" strings; parse
// them with parseLocalDate (src/inventory/expiry.ts), not new Date().
export type Item = {
  id: string;
  name: string;
  location: Location;
  category: Category;
  quantity: number;
  unit: string | null;
  added_on: string;
  stored_since: string | null;
  expires_on: string | null; // for an estimate, the early end of the range
  expiry_estimated: boolean;
  expires_on_latest: string | null; // late end of an estimate; null for confirmed dates
  created_at: string;
  updated_at: string;
  barcode: string | null;
  foodkeeper_id: number | null; // the FoodKeeper food picked from suggestions
  product: { name: string | null; brand: string | null; image_url: string | null } | null;
};

// Soonest expiry first; items with no expiry date come last. expiresBy ("YYYY-MM-DD")
// keeps only items expiring on or before that date, expired ones included.
export function listItems(options: { expiresBy?: string } = {}): Promise<Item[]> {
  const params = new URLSearchParams({ sort: 'expiring' });
  if (options.expiresBy) params.set('expires_by', options.expiresBy);
  return apiGet<Item[]>(`/items?${params}`);
}

// Mirrors ItemCreate in backend/app/schemas/item.py. Leave out expires_on to have the
// server estimate it (FoodKeeper); category and added_on are filled in by the server too.
export type ItemCreate = {
  name: string;
  location: Location;
  quantity?: number;
  unit?: string;
  expires_on?: string; // "YYYY-MM-DD"
  foodkeeper_id?: number; // a FoodSuggestion id: the estimate then uses exactly that food
  barcode?: string; // links the product; the server uses it for the category and estimate
};

// Goes up after every add, edit or delete, so screens can tell their data may be out of
// date (see src/lib/useFocusLoad.ts). It also goes up when the request fails: a request
// that timed out may still have reached the server, and one extra reload is cheap.
let inventoryChanges = 0;

export function inventoryVersion(): number {
  return inventoryChanges;
}

function changesInventory<T>(request: Promise<T>): Promise<T> {
  return request.finally(() => {
    inventoryChanges += 1;
  });
}

export function createItem(data: ItemCreate): Promise<Item> {
  return changesInventory(apiPost<Item>('/items', data));
}

// Mirrors ItemCount in backend/app/schemas/item.py.
export async function countItems(): Promise<number> {
  return (await apiGet<{ total: number }>('/items/count')).total;
}

export function getItem(id: string): Promise<Item> {
  return apiGet<Item>(`/items/${encodeURIComponent(id)}`);
}

// Mirrors ItemUpdate in backend/app/schemas/item.py. Only the fields sent are changed;
// null clears an optional field. Sending expires_on (a date or null) marks the expiry as
// the user's own, so leave it out unless the user changed it. A new name without
// foodkeeper_id unlinks the picked food, so resend the id to keep it.
export type ItemUpdate = {
  name?: string;
  location?: Location;
  category?: Category; // left out with a new name, the server works it out again
  quantity?: number;
  unit?: string | null;
  expires_on?: string | null;
  foodkeeper_id?: number | null;
};

export function updateItem(id: string, changes: ItemUpdate): Promise<Item> {
  return changesInventory(apiPatch<Item>(`/items/${encodeURIComponent(id)}`, changes));
}

export function deleteItem(id: string): Promise<void> {
  return changesInventory(apiDelete(`/items/${encodeURIComponent(id)}`));
}

// Mirrors ItemAvailability in backend/app/schemas/item.py: whether one item covers what a
// recipe needs. needed is in the item's own unit; null when 'gone' or 'unclear'.
export type ItemAvailability = {
  item_id: string;
  // low: less than needed, but enough to cook with. short: too little.
  // unclear: there is some, but its unit can't be compared ("cup" and "bag").
  status: 'enough' | 'low' | 'short' | 'gone' | 'unclear';
  needed: number | null;
  item: { name: string; quantity: number; unit: string | null; updated_at: string } | null;
};

// Mirrors ItemNeed: amount for all servings, in the recipe's own unit ("" for a count).
export type ItemNeed = { item_id: string; amount: number; unit: string };

// Changes nothing. The answer is in the same order as items. units is the measurement
// system the recipe was written in.
export function checkAvailability(
  items: ItemNeed[],
  units: UnitSystem,
): Promise<ItemAvailability[]> {
  return apiPost<ItemAvailability[]>('/items/availability', { items, units });
}

// Mirrors ItemUse in backend/app/schemas/item.py. updated_at is the item's own, passed back
// untouched: if the item changed since it was loaded, the server subtracts nothing.
export type ItemUse = {
  item_id: string;
  amount: number; // in the item's own unit
  updated_at: string;
};

// Subtracts everything a cooked recipe used, or nothing at all if it fails. An item that
// reaches 0 is removed. Errors: 404 = an item is gone, 409 = an item changed.
export function consumeItems(items: ItemUse[]): Promise<void> {
  return changesInventory(apiPost<void>('/items/consume', { items }));
}

// Mirrors ProductRead in backend/app/schemas/product.py.
export type Product = {
  barcode: string;
  name: string | null;
  brand: string | null;
  quantity_text: string | null; // as printed on the pack, e.g. "400 g"
  categories: string[];
  image_url: string | null;
  source: string;
  fetched_at: string;
};

// Served from our products table when cached, otherwise from Open Food Facts. 404 means
// no one knows the product; 503 means Open Food Facts is busy or down.
export function getProduct(barcode: string): Promise<Product> {
  return apiGet<Product>(`/products/${encodeURIComponent(barcode)}`);
}

// Mirrors FoodKeeperFood in backend/app/schemas/spoilage.py. Several foods share a name
// ("Cheese"); the subtitle tells them apart.
export type FoodSuggestion = {
  id: number;
  name: string;
  subtitle: string | null;
  category: string | null;
};

// q needs at least 2 characters (the server returns 422 otherwise).
export function searchFoods(q: string, limit: number): Promise<FoodSuggestion[]> {
  const params = new URLSearchParams({ q, limit: String(limit) });
  return apiGet<FoodSuggestion[]>(`/foods?${params}`);
}

// From SpoilageEstimateRead in backend/app/schemas/spoilage.py (only the field we use).
export type ExpiryEstimate = {
  expires_on: string | null; // null: the food is known, but has no storage time for this place
};

export type EstimateInput = {
  name: string;
  location: Location;
  foodkeeperId?: number; // the food picked from suggestions, if any
  barcode?: string;
};

// The estimate createItem would fill in for the same input. 404: no FoodKeeper food matches.
export function estimateExpiry(input: EstimateInput): Promise<ExpiryEstimate> {
  const params = new URLSearchParams({ name: input.name, location: input.location });
  if (input.foodkeeperId) params.set('foodkeeper_id', String(input.foodkeeperId));
  if (input.barcode) params.set('barcode', input.barcode);
  return apiGet<ExpiryEstimate>(`/spoilage/estimate?${params}`);
}

// Mirrors Allergen in backend/app/models/dietary_profile.py.
export type Allergen =
  | 'gluten'
  | 'crustaceans'
  | 'eggs'
  | 'fish'
  | 'peanuts'
  | 'soybeans'
  | 'milk'
  | 'nuts'
  | 'celery'
  | 'mustard'
  | 'sesame_seeds'
  | 'sulphur_dioxide_and_sulphites'
  | 'lupin'
  | 'molluscs';

// Mirrors DietaryRestriction in backend/app/models/dietary_profile.py.
export type DietaryRestriction =
  | 'vegetarian'
  | 'vegan'
  | 'gluten_free'
  | 'dairy_free'
  | 'halal'
  | 'kosher'
  | 'carnivore';

// Mirrors DietaryProfileUpdate. Only used for recipe suggestions.
export type DietaryProfile = {
  restrictions: DietaryRestriction[];
  allergens: Allergen[];
  preferences: string | null; // free text for the recipe AI, max 300 characters
  dislikes: string | null; // same
};

// An empty profile if the user never saved one.
export function getDietaryProfile(): Promise<DietaryProfile> {
  return apiGet<DietaryProfile>('/me/dietary-profile');
}

// Replaces the whole profile: a field left out would be cleared.
export function saveDietaryProfile(profile: DietaryProfile): Promise<DietaryProfile> {
  return apiPut<DietaryProfile>('/me/dietary-profile', profile);
}

// Mirrors RecipeMode in backend/app/schemas/recipe.py.
export type RecipeMode = 'cook_now' | 'need_some';

// Mirrors UnitSystem in backend/app/services/units.py. US: cup = 236.6 ml; metric: 250 ml.
export type UnitSystem = 'us' | 'metric';

// Mirrors UserSettings in backend/app/models/user_settings.py. The theme and accent names are
// the keys in src/theme/palettes.ts.
export type UserSettings = { theme: ThemeMode; accent: AccentName; units: UnitSystem };

// The defaults if the user never changed anything.
export function getSettings(): Promise<UserSettings> {
  return apiGet<UserSettings>('/me/settings');
}

// Changes only the settings sent.
export function patchSettings(changes: Partial<UserSettings>): Promise<UserSettings> {
  return apiPatch<UserSettings>('/me/settings', changes);
}

// Mirrors RecipeRequest. today is the app's local date ("YYYY-MM-DD"), used to drop
// expired items.
export type RecipeRequest = {
  mode: RecipeMode;
  request?: string; // "What are you in the mood for?", max 120 characters
  servings: number; // 1-8
  today: string;
  units?: UnitSystem; // the server assumes 'us' when left out
};

// Mirrors RecipeItemUse: an inventory item the recipe uses, with its expiry fields so
// the app can show the usual chip (expiryLabel in src/inventory/expiry.ts).
export type RecipeItemUse = {
  item_id: string;
  name: string;
  amount_per_serving: number; // in the item's own unit
  unit: string | null;
  approximate: boolean; // amount_per_serving is the AI's estimate (e.g. cups of a food kept in g)
  capped: boolean; // the recipe wanted more than is on hand: amount_per_serving is all of it
  recipe_amount: number; // per serving, as the recipe writes it
  recipe_unit: string; // "" for a count
  expires_on: string | null;
  expires_on_latest: string | null;
  expiry_estimated: boolean;
  may_contain: Allergen[]; // the user's allergens this item lists as traces
};

// Mirrors RecipeSuggestion. steps are unnumbered: the app adds the numbers.
export type RecipeSuggestion = {
  title: string;
  description: string;
  minutes: number;
  servings: number;
  uses: RecipeItemUse[];
  staples: string[];
  missing: { name: string; amount: string }[]; // only in need_some mode
  steps: string[];
};

// Mirrors RecipeSuggestions. left_out: how many recipes were dropped for breaking the
// user's strict diet or allergies.
export type RecipeSuggestions = { recipes: RecipeSuggestion[]; left_out: number };

// The backend gives the LLM 30 s and retries once, so the default 15 s would give up on
// slow answers that would still have arrived (and still been counted against the limit).
// It may also ask again to replace recipes that break the user's diet, but only if the first
// answer took under 20 s: 80 s at worst.
const RECIPE_TIMEOUT_MS = 85000;

// Each call counts against a daily limit, so only call this when the user asks.
// Errors: 429 = limit reached (detail + retryAfterSeconds), 422 = no usable food,
// 503 = the LLM couldn't answer.
export function suggestRecipes(data: RecipeRequest): Promise<RecipeSuggestions> {
  return apiPost<RecipeSuggestions>('/recipes/suggestions', data, RECIPE_TIMEOUT_MS);
}
