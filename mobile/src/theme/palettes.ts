// Color tokens. Screens never use hex codes directly: they read these through useTheme(),
// so a new theme or accent is one more entry here, not a restyle.
// After changing a color, run `npm run check:contrast`.

export type Palette = {
  background: string; // screen background
  surface: string; // cards, rows, inputs
  surfaceRaised: string; // sheets and elements on top of cards
  border: string;
  text: string;
  textMuted: string; // secondary text, inactive icons
  textFaint: string; // footers, placeholders
  danger: string; // "Expired"
  onDanger: string; // text on a danger-colored button
  caution: string; // "Use it soon"
  backdrop: string; // dims the screen behind sheets
};

export const palettes = {
  // Off-white, so large areas aren't glaring.
  light: {
    background: '#F7F6F2',
    surface: '#FFFFFF',
    surfaceRaised: '#EFEDE7',
    border: '#DDDAD2',
    text: '#1A1A1A',
    textMuted: '#5C5B57',
    textFaint: '#6B6A65',
    danger: '#BF3029',
    onDanger: '#FFFFFF',
    caution: '#945000',
    backdrop: 'rgba(0, 0, 0, 0.4)',
  },
  dark: {
    background: '#1C1C1E',
    surface: '#28282B',
    surfaceRaised: '#323236',
    border: '#3E3E43',
    text: '#F2F2F2',
    textMuted: '#B4B4B9',
    textFaint: '#9C9CA2',
    danger: '#FF7A73',
    onDanger: '#F2F2F2',
    caution: '#FFA340',
    backdrop: 'rgba(0, 0, 0, 0.6)',
  },
  // True black: OLED screens turn those pixels off, which saves battery.
  midnight: {
    background: '#000000',
    surface: '#121212',
    surfaceRaised: '#1C1C1E',
    border: '#2A2A2C',
    text: '#F2F2F2',
    textMuted: '#9A9A9E',
    textFaint: '#86868B',
    danger: '#FF5A52',
    onDanger: '#F2F2F2',
    caution: '#FFA340',
    backdrop: 'rgba(0, 0, 0, 0.6)',
  },
} satisfies Record<string, Palette>;

export type ThemeMode = keyof typeof palettes;

// fill: the vibrant color, for buttons (with black text on them) and the color picker.
// text: a shade of it that is readable as text and icons, on light and on dark themes.
type Accent = { fill: string; textOnLight: string; textOnDark: string };

// In the order the picker shows them, 4 per row.
export const accents = {
  salmon: { fill: '#F0716A', textOnLight: '#B5352E', textOnDark: '#F58A84' },
  orange: { fill: '#F2913D', textOnLight: '#9A4F06', textOnDark: '#F2913D' },
  yellow: { fill: '#E8C23A', textOnLight: '#735B00', textOnDark: '#E8C23A' },
  green: { fill: '#3DBE6A', textOnLight: '#1B7339', textOnDark: '#3DBE6A' },
  cyan: { fill: '#35BFCB', textOnLight: '#0B6C76', textOnDark: '#35BFCB' },
  blue: { fill: '#5296F0', textOnLight: '#1F60B8', textOnDark: '#76AEF5' },
  purple: { fill: '#A974F0', textOnLight: '#763BC2', textOnDark: '#BE96F5' },
  pink: { fill: '#F266AE', textOnLight: '#B02370', textOnDark: '#F587C0' },
} satisfies Record<string, Accent>;

export type AccentName = keyof typeof accents;

export type ThemeColors = Palette & {
  accent: string; // accent-colored text, icons and outlines
  accentFill: string; // buttons and other filled shapes
  accentSoft: string; // translucent accent for icon tiles and highlights
  onAccent: string; // text and icons on accentFill
};

export function themeColors(mode: ThemeMode, accent: AccentName): ThemeColors {
  const { fill, textOnLight, textOnDark } = accents[accent];
  return {
    ...palettes[mode],
    accent: mode === 'light' ? textOnLight : textOnDark,
    accentFill: fill,
    accentSoft: `${fill}26`, // #RRGGBB + alpha 0x26 (about 15%)
    onAccent: '#000000',
  };
}
