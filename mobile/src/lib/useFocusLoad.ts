import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { ApiError } from '@/api/client';

export type LoadState<T> =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'loaded'; data: T };

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Your session has expired. Sign out and sign in again.';
  }
  return "Couldn't load your food. Check your connection and try again.";
}

// Loads data with fetchData, and again every time the screen comes into focus, so
// changes made elsewhere show up. The current data stays on screen while it refreshes;
// only the first load shows "loading". fetchData must be stable (defined outside the
// component or memoized), or every render would start a new request.
export function useFocusLoad<T>(fetchData: () => Promise<T>) {
  const [state, setState] = useState<LoadState<T>>({ kind: 'loading' });

  // Starts a request and returns a cleanup that makes it ignore a late response, so an
  // old request can't overwrite newer data after the user leaves the screen.
  const load = useCallback(() => {
    let active = true;
    fetchData()
      .then((data) => active && setState({ kind: 'loaded', data }))
      .catch((error: unknown) => {
        console.warn('Loading failed:', error);
        if (active) setState({ kind: 'error', message: errorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [fetchData]);

  useFocusEffect(load);

  const retry = () => {
    setState({ kind: 'loading' });
    load();
  };

  return { state, retry };
}
