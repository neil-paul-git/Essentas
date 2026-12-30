import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { SettingsSync } from '@/settings/SettingsSync';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

// Keep the native splash up until we know whether the user is signed in, so the login
// screen doesn't flash before jumping to the tabs. Called at module scope, as Expo advises.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SettingsSync />
        <RootStack />
      </AuthProvider>
    </ThemeProvider>
  );
}

// Signed out: login (index), sign-up and forgot-password. Signed in: the tabbed app ((tabs)). Each is guarded, so
// signing in or out swaps between them and clears the history: Back can't undo either.
// A password reset signs in before the new password is saved, so while it runs
// (isRecovering) we stay on the signed-out screens even though a session exists.
function RootStack() {
  const { colors, scheme } = useTheme();
  const { session, isLoading, isRecovering } = useAuth();
  const signedIn = !!session && !isRecovering;

  useEffect(() => {
    if (!isLoading) SplashScreen.hide();
  }, [isLoading]);

  if (isLoading) return null;

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        <Stack.Protected guard={!signedIn} redirectTo="/home">
          <Stack.Screen name="index" />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="forgot-password" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn} redirectTo="/">
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add-item" options={{ presentation: 'modal' }} />
          <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="recipe" options={{ presentation: 'modal' }} />
          <Stack.Screen name="dietary-preferences" options={{ presentation: 'modal' }} />
          <Stack.Screen name="account" />
          <Stack.Screen name="appearance" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
