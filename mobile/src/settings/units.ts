// The user's measurement system (Settings → Measurements). Sent with recipe requests: the
// server reads "cup" and "tbsp" by it and Haiku writes recipes in it. Saved on this phone
// only for now; it can move to the user's profile later.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import type { UnitSystem } from '@/api/client';

const KEY = 'settings.units';

let units: UnitSystem = 'us'; // until the saved value is read, and if there is none
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Read once at startup. A failed read just keeps the default.
SecureStore.getItemAsync(KEY)
  .then((saved) => {
    if (saved === 'us' || saved === 'metric') {
      units = saved;
      emit();
    }
  })
  .catch((error: unknown) => console.warn('Reading the measurement setting failed:', error));

export function getUnitSystem(): UnitSystem {
  return units;
}

export function setUnitSystem(next: UnitSystem): void {
  units = next;
  emit();
  SecureStore.setItemAsync(KEY, next).catch((error: unknown) =>
    console.warn('Saving the measurement setting failed:', error),
  );
}

export function useUnitSystem(): UnitSystem {
  return useSyncExternalStore(subscribe, () => units);
}
