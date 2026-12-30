import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { retrySettingsSync, setSettingsUser } from '@/settings/store';

// Tells the settings store who is signed in. Renders nothing. The id, not the session: the
// session changes with every token refresh.
export function SettingsSync() {
  const { session, isLoading, isRecovering } = useAuth();
  const userId = isRecovering ? null : (session?.user.id ?? null);

  useEffect(() => {
    if (!isLoading) setSettingsUser(userId);
  }, [isLoading, userId]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') retrySettingsSync();
    });
    return () => subscription.remove();
  }, []);

  return null;
}
