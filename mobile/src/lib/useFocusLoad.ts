import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { ApiError, inventoryVersion } from '@/api/client';

// Data older than this is reloaded, to pick up changes made on another device.
const MAX_AGE_MS = 5 * 60 * 1000;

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

// Loads data with fetchData when the screen comes into focus or the app comes back from
// the background, but only if it may be out of date: the inventory changed since the
// last load, the data is over 5 minutes old, or the last load failed. The current data
// stays on screen while it refreshes; only the first load shows "loading". fetchData
// must be stable (defined outside the component or memoized).
export function useFocusLoad<T>(fetchData: () => Promise<T>) {
  const [state, setState] = useState<LoadState<T>>({ kind: 'loading' });
  // The inventory version when the data on screen was requested, and when it arrived.
  // null until a load succeeds, and again after one fails.
  const loaded = useRef<{ version: number; at: number } | null>(null);
  const focused = useRef(false);

  // Starts a request and returns a cleanup that makes it ignore a late response, so an
  // old request can't overwrite newer data after the user leaves the screen.
  const load = useCallback(() => {
    let active = true;
    // Read at the start: an edit made while this request is running must still count
    // as "not loaded yet", so the next focus reloads.
    const version = inventoryVersion();
    fetchData()
      .then((data) => {
        if (!active) return;
        loaded.current = { version, at: Date.now() };
        setState({ kind: 'loaded', data });
      })
      .catch((error: unknown) => {
        console.warn('Loading failed:', error);
        if (!active) return;
        loaded.current = null;
        setState({ kind: 'error', message: errorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [fetchData]);

  const isStale = useCallback(() => {
    const last = loaded.current;
    return !last || last.version !== inventoryVersion() || Date.now() - last.at > MAX_AGE_MS;
  }, []);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      const cancel = isStale() ? load() : undefined;
      return () => {
        focused.current = false;
        cancel?.();
      };
    }, [isStale, load]),
  );

  // Coming back from the background doesn't count as a focus, so without this, reopening
  // the app the next morning would show yesterday's list. Only the visible screen reloads.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active' && focused.current && isStale()) load();
    });
    return () => subscription.remove();
  }, [isStale, load]);

  const retry = () => {
    setState({ kind: 'loading' });
    load();
  };

  // For a change made without leaving the screen (in a sheet). The current data stays on
  // screen meanwhile, and nothing happens if the inventory didn't change.
  const refresh = () => {
    if (isStale()) load();
  };

  return { state, retry, refresh };
}
