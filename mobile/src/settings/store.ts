// The user's app settings: theme, accent color and units. They belong to the account (GET and
// PATCH /me/settings), with a copy on this phone so the app starts in the right colors and a
// change shows at once.
//
// A change that couldn't be sent is remembered (pending) and tried again when the app comes
// back to the foreground or restarts. Until it's sent it wins over what the account says.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import { getSettings, patchSettings, type UnitSystem, type UserSettings } from '@/api/client';
import { accents, palettes } from '@/theme/palettes';

const KEY = 'settings';

// Mirrors the defaults in backend/app/models/user_settings.py.
const DEFAULTS: UserSettings = { theme: 'dark', accent: 'green', units: 'us' };

type Stored = {
  userId: string | null; // whose settings these are
  values: UserSettings;
  pending: Partial<UserSettings>; // changes the server doesn't have yet
};

// Keeps known settings only. An app that is older than the server may get a theme or color it
// doesn't have, and the stored copy may come from another version.
function known(raw: unknown): Partial<UserSettings> {
  const { theme, accent, units } = (raw ?? {}) as Record<string, unknown>;
  const result: Partial<UserSettings> = {};
  if (typeof theme === 'string' && Object.keys(palettes).includes(theme)) {
    result.theme = theme as UserSettings['theme'];
  }
  if (typeof accent === 'string' && Object.keys(accents).includes(accent)) {
    result.accent = accent as UserSettings['accent'];
  }
  if (units === 'us' || units === 'metric') result.units = units;
  return result;
}

// Synchronous on purpose, so the first screen is already drawn in the right theme. On web
// (a dev convenience only) SecureStore doesn't exist and this falls back to the defaults.
function readStored(): Stored {
  try {
    const raw = JSON.parse(SecureStore.getItem(KEY) ?? '{}');
    return {
      userId: typeof raw.userId === 'string' ? raw.userId : null,
      values: { ...DEFAULTS, ...known(raw.values) },
      pending: known(raw.pending),
    };
  } catch (error) {
    console.warn('Reading the settings failed:', error);
    return { userId: null, values: DEFAULTS, pending: {} };
  }
}

let stored = readStored();
let signedInAs: string | null = null;
let loadedFor: string | null = null; // whose settings were fetched since the app started
let syncing = false;
const listeners = new Set<() => void>();

function save(next: Stored) {
  stored = next;
  listeners.forEach((listener) => listener());
  SecureStore.setItemAsync(KEY, JSON.stringify(next)).catch((error: unknown) =>
    console.warn('Saving the settings on this phone failed:', error),
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Sends what's pending, then fetches the account's settings once per app start. One run at a
// time, so requests can't arrive out of order. Failures leave everything for the next run.
async function sync() {
  if (syncing) return;
  syncing = true;
  while (signedInAs) {
    const userId = signedInAs;
    try {
      const sent = stored.pending;
      if (Object.keys(sent).length > 0) {
        await patchSettings(sent);
        if (signedInAs !== userId) continue;
        // Keep what was changed again while the request was running.
        const left = Object.entries(stored.pending).filter(
          ([name, value]) => sent[name as keyof UserSettings] !== value,
        );
        save({ ...stored, pending: Object.fromEntries(left) });
      } else if (loadedFor !== userId) {
        const values = { ...DEFAULTS, ...known(await getSettings()) };
        if (signedInAs !== userId) continue;
        loadedFor = userId;
        save({ ...stored, values: { ...values, ...stored.pending } });
      } else {
        break;
      }
    } catch (error) {
      if (signedInAs !== userId) continue; // the failure was about the previous user
      console.warn('Syncing the settings failed:', error);
      break;
    }
  }
  syncing = false;
}

// Call when someone signs in or out, and on app start. Signing out keeps the settings on
// screen, so the login screen stays in the theme last used on this phone.
export function setSettingsUser(userId: string | null) {
  signedInAs = userId;
  loadedFor = null;
  if (!userId) return;
  // Someone else's unsent changes must not end up in this account.
  if (stored.userId !== userId) save({ ...stored, userId, pending: {} });
  void sync();
}

// Call when the app comes back to the foreground.
export function retrySettingsSync() {
  void sync();
}

export function updateSettings(change: Partial<UserSettings>) {
  save({
    ...stored,
    values: { ...stored.values, ...change },
    pending: { ...stored.pending, ...change },
  });
  void sync();
}

export function useSettings(): UserSettings {
  return useSyncExternalStore(
    subscribe,
    () => stored.values,
    () => stored.values,
  );
}

// Sent with recipe requests: the server reads "cup" and "tbsp" by it, and the recipes are
// written in it.
export function getUnitSystem(): UnitSystem {
  return stored.values.units;
}
