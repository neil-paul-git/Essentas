import { createContext, use, useMemo, type ReactNode } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { accents, palettes, type AccentName, type Palette, type ThemeMode } from './palettes';

export type Theme = {
  mode: ThemeMode;
  colors: Palette & {
    accent: string;
    accentSoft: string; // translucent accent for icon tiles and highlights
    onAccent: string; // text/icons drawn on top of the accent
  };
  spacing: typeof spacing;
  radius: typeof radius;
};

const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export function createTheme(mode: ThemeMode, accent: AccentName): Theme {
  const accentColor = accents[accent];
  return {
    mode,
    colors: {
      ...palettes[mode],
      accent: accentColor,
      accentSoft: `${accentColor}26`, // #RRGGBB + alpha 0x26 (about 15%)
      onAccent: '#000000',
    },
    spacing,
    radius,
  };
}

const defaultTheme = createTheme('dark', 'green');
const ThemeContext = createContext<Theme>(defaultTheme);

// Fixed to dark + green for now. A settings screen can later hold mode/accent in state
// (and persist it) and pass the result of createTheme() here.
export function ThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeContext value={defaultTheme}>{children}</ThemeContext>;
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
