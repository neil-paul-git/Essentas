import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { createContext, use, useEffect, useMemo, type ReactNode } from 'react';
import {
  Appearance,
  Platform,
  StyleSheet,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useSettings } from '@/settings/store';

import { themeColors, type AccentName, type ThemeColors, type ThemeMode } from './palettes';

export type Theme = {
  scheme: 'light' | 'dark'; // for system parts, which only know these two
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
};

const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export function createTheme(mode: ThemeMode, accent: AccentName): Theme {
  return {
    scheme: mode === 'light' ? 'light' : 'dark',
    colors: themeColors(mode, accent),
    spacing,
    radius,
  };
}

const ThemeContext = createContext<Theme>(createTheme('dark', 'green'));

// The theme and accent from Settings → Appearance, for the whole app.
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { theme: mode, accent } = useSettings();
  const theme = useMemo(() => createTheme(mode, accent), [mode, accent]);
  const { scheme, colors } = theme;

  useEffect(() => {
    // The keyboard, alerts and date picker. Needs "automatic" in app.json, and doesn't exist
    // on web.
    if (Platform.OS !== 'web') Appearance.setColorScheme(scheme);
  }, [scheme]);

  useEffect(() => {
    // Behind all screens: shows for a moment while one slides in or the keyboard opens.
    SystemUI.setBackgroundColorAsync(colors.background).catch((error: unknown) =>
      console.warn('Setting the root background failed:', error),
    );
  }, [colors.background]);

  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

// Midnight whatever the user picked, with their accent. For the camera, which is always black.
export function AlwaysBlack({ children }: { children: ReactNode }) {
  const { accent } = useSettings();
  const theme = useMemo(() => createTheme('midnight', accent), [accent]);
  return (
    <ThemeContext value={theme}>
      <StatusBar style="light" />
      {children}
    </ThemeContext>
  );
}

export function useTheme(): Theme {
  return use(ThemeContext);
}

// Builds a hook that returns styles for the current theme, recomputed only when the theme
// changes. Usage: const useStyles = makeStyles((t) => ({ box: { color: t.colors.text } }));
// The `T & NamedStyles<any>` mirrors StyleSheet.create's own signature: it keeps values like
// 'row' as literal types instead of widening them to string.
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function makeStyles<T extends NamedStyles<T>>(
  factory: (theme: Theme) => T & NamedStyles<any>,
) {
  return function useStyles() {
    const theme = useTheme();
    return useMemo(() => StyleSheet.create(factory(theme)), [theme]);
  };
}
