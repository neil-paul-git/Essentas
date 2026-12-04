// Supabase client, used only for sign-in and session handling. Data still goes through our API.
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
// The publishable (anon) key is meant to be public. It can't read our tables: the Data API is off.
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error(
    'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY must be set. See mobile/.env.example.',
  );
}

// SecureStore (iOS Keychain / Android Keystore) can reject values over about 2 KB, and a
// Supabase session is often bigger. So each value is split across numbered keys:
// "<key>.count" holds the number of chunks, "<key>.0", "<key>.1", ... hold the text.
const CHUNK_SIZE = 1000; // characters; well under the limit even if a few are multi-byte

async function removeItem(key: string): Promise<void> {
  const count = Number(await SecureStore.getItemAsync(`${key}.count`)) || 0;
  await SecureStore.deleteItemAsync(`${key}.count`);
  for (let i = 0; i < count; i++) {
    await SecureStore.deleteItemAsync(`${key}.${i}`);
  }
}

async function setItem(key: string, value: string): Promise<void> {
  await removeItem(key); // a shorter new value must not leave old chunks behind
  const count = Math.ceil(value.length / CHUNK_SIZE);
  for (let i = 0; i < count; i++) {
    await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
  }
  // Written last: if the app dies mid-write, there's no count and the value reads as missing.
  await SecureStore.setItemAsync(`${key}.count`, String(count));
}

async function getItem(key: string): Promise<string | null> {
  const count = Number(await SecureStore.getItemAsync(`${key}.count`)) || 0;
  if (count === 0) return null;
  const chunks: string[] = [];
  for (let i = 0; i < count; i++) {
    const chunk = await SecureStore.getItemAsync(`${key}.${i}`);
    if (chunk === null) return null; // incomplete: treat as signed out
    chunks.push(chunk);
  }
  return chunks.join('');
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    // SecureStore has no web version. On web (a dev convenience only), leaving storage unset
    // makes Supabase use the browser's localStorage, or memory during server rendering.
    storage: Platform.OS === 'web' ? undefined : { getItem, setItem, removeItem },
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false, // no browser URL in a native app
  },
});

// Access tokens expire after about an hour. Refresh them only while the app is in the
// foreground; timers don't run reliably in the background.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
