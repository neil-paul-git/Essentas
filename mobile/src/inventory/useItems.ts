import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { ApiError, type Item } from '@/api/client';

export type ItemsState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'loaded'; items: Item[] };

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Your session has expired. Sign out and sign in again.';
  }
  return "Couldn't load your food. Check your connection and try again.";
}

// Loads items with fetchItems, and again every time the screen comes into focus, so
// changes made elsewhere show up. The current list stays on screen while it refreshes;
// only the first load shows "loading". fetchItems must be stable (defined outside the
// component or memoized), or every render would start a new request.
export function useItems(fetchItems: () => Promise<Item[]>) {
  const [state, setState] = useState<ItemsState>({ kind: 'loading' });

  // Starts a request and returns a cleanup that makes it ignore a late response, so an
  // old request can't overwrite newer data after the user leaves the screen.
  const load = useCallback(() => {
    let active = true;
    fetchItems()
      .then((items) => active && setState({ kind: 'loaded', items }))
      .catch((error: unknown) => {
        console.warn('Loading items failed:', error);
        if (active) setState({ kind: 'error', message: errorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [fetchItems]);

  useFocusEffect(load);

  const retry = () => {
    setState({ kind: 'loading' });
    load();
  };

  return { state, retry };
}
