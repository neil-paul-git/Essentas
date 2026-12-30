// The latest recipe suggestions, kept outside any screen. Every call counts against a
// daily limit, so results must survive tab switches and leaving the screen, and only
// change when the user asks again. The recipe screen reads them from here too.
import { useSyncExternalStore } from 'react';

import {
  ApiError,
  suggestRecipes,
  type RecipeRequest,
  type RecipeSuggestion,
  type UnitSystem,
} from '@/api/client';
import { localToday, toIsoDate } from '@/inventory/expiry';
import { getUnitSystem } from '@/settings/store';

// What the user asked for; "today" and the measurement setting are added when sent.
export type RecipeAsk = Omit<RecipeRequest, 'today' | 'units'>;

export type SuggestError =
  | { kind: 'limit'; message: string } // 429: daily limit reached
  | { kind: 'no_food' } // 422: nothing usable in the inventory
  | { kind: 'failed'; message: string };

// 'cooked': its ingredients were subtracted. 'unsure': the request got no answer, so they
// may have been.
export type CookStatus = 'cooked' | 'unsure';

export type RecipesState = {
  userId: string | null; // whose results these are, so a new sign-in doesn't see them
  recipes: RecipeSuggestion[] | null; // null until the first success
  leftOut: number; // recipes dropped because they didn't fit the user's diet
  resultsFor: RecipeAsk | null; // the request that produced `recipes`, shown above them
  units: UnitSystem; // what "cup" means in `recipes`, even if the setting changed since
  cookStatus: ReadonlyMap<RecipeSuggestion, CookStatus>; // no entry: not cooked yet
  loading: boolean;
  error: SuggestError | null;
};

const EMPTY: RecipesState = {
  userId: null,
  recipes: null,
  leftOut: 0,
  resultsFor: null,
  units: 'us',
  cookStatus: new Map(),
  loading: false,
  error: null,
};

let state = EMPTY;
let requestId = 0; // only the newest request may change the state
const listeners = new Set<() => void>();

function setState(next: RecipesState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// The state for this user: another user's results read as empty.
export function useRecipes(userId: string | undefined): RecipesState {
  const current = useSyncExternalStore(subscribe, () => state);
  return current.userId === userId ? current : EMPTY;
}

export async function requestRecipes(userId: string, request: RecipeAsk) {
  const id = ++requestId;
  const units = getUnitSystem();
  // A different user starts from nothing; the same user keeps the old recipes until the
  // new ones arrive, so a failed retry doesn't wipe them.
  const base = state.userId === userId ? state : { ...EMPTY, userId };
  setState({ ...base, loading: true, error: null });
  try {
    const { recipes, left_out } = await suggestRecipes({
      ...request,
      today: toIsoDate(localToday()),
      units,
    });
    // Recipes and their request change together, so a failed retry keeps both.
    if (id === requestId) {
      setState({
        ...state,
        recipes,
        leftOut: left_out,
        resultsFor: request,
        units,
        cookStatus: new Map(),
        loading: false,
      });
    }
  } catch (error) {
    console.warn('Recipe suggestions failed:', error);
    if (id === requestId) setState({ ...state, loading: false, error: toSuggestError(error) });
  }
}

// Kept here, not on the recipe screen, so reopening a recipe can't subtract it twice unasked.
export function setCookStatus(recipe: RecipeSuggestion, status: CookStatus) {
  setState({ ...state, cookStatus: new Map(state.cookStatus).set(recipe, status) });
}

// After the diet or allergies change: old recipes may not be safe any more. Also drops the
// answer of a request still running, which was made for the old diet.
export function clearRecipes() {
  requestId++;
  setState(EMPTY);
}

function toSuggestError(error: unknown): SuggestError {
  if (!(error instanceof ApiError)) {
    return { kind: 'failed', message: "Couldn't get recipes. Try again in a moment." };
  }
  if (error.status === 429) {
    const wait = error.retryAfterSeconds;
    // The server's detail tells the user's own limit apart from the overall one.
    const when = wait === undefined ? '' : ` (back in ${waitText(wait)})`;
    return { kind: 'limit', message: `${error.detail ?? 'Too many requests'}${when}.` };
  }
  if (error.status === 422) return { kind: 'no_food' };
  if (error.status === 401) {
    return { kind: 'failed', message: 'Your session has expired. Sign out and sign in again.' };
  }
  if (error.status === undefined) {
    return { kind: 'failed', message: "Couldn't reach the server. Check your connection." };
  }
  return { kind: 'failed', message: "Couldn't get recipes right now. Try again in a moment." };
}

// "5 min", "2 h": rounded up, so the user never comes back too early.
function waitText(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.ceil(minutes / 60)} h`;
}
