import { useEffect, useState } from 'react';

import { searchFoods, type FoodSuggestion } from '@/api/client';

const DEBOUNCE_MS = 300; // wait for a pause in typing instead of a request per keystroke
const MIN_LENGTH = 2; // the server's minimum for q
const LIMIT = 5;

type Result = { query: string; foods: FoodSuggestion[] };

// FoodKeeper suggestions for the text typed so far. noMatch is true only once the search
// for exactly the current text has come back empty. Failures are logged and otherwise
// ignored: suggestions are a convenience, and the form works without them.
export function useFoodSuggestions(text: string, enabled: boolean) {
  const query = text.trim();
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!enabled || query.length < MIN_LENGTH) return;
    // Ignore a response that arrives after the text has changed again, so a slow reply
    // for "che" can't replace the results for "cheese".
    let active = true;
    const timer = setTimeout(() => {
      searchFoods(query, LIMIT)
        .then((foods) => active && setResult({ query, foods }))
        .catch((error: unknown) => console.warn('Food suggestions failed:', error));
    }, DEBOUNCE_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, enabled]);

  const searching = enabled && query.length >= MIN_LENGTH;
  return {
    // The previous results stay up while the next search runs, so the list doesn't flicker.
    foods: searching && result ? result.foods : [],
    noMatch: searching && result?.query === query && result.foods.length === 0,
  };
}
