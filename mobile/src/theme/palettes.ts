// Color tokens. Screens never use hex codes directly: they read these through useTheme(),
// so a light palette or a user-chosen accent is one more entry here, not a restyle.

export type Palette = {
  background: string; // screen background
  surface: string; // cards, rows, inputs
  surfaceRaised: string; // sheets and elements on top of cards
  border: string;
  text: string;
  textMuted: string; // secondary text, inactive icons
  textFaint: string; // footers, placeholders
  danger: string; // "Expired"
  caution: string; // "Use it soon"
  backdrop: string; // dims the screen behind sheets
};

export const palettes = {
  dark: {
    background: '#000000',
    surface: '#121212',
    surfaceRaised: '#1C1C1E',
    border: '#2A2A2C',
    text: '#F2F2F2',
    textMuted: '#9A9A9E',
    textFaint: '#5E5E62',
    danger: '#FF5A52',
    caution: '#FFA340',
    backdrop: 'rgba(0, 0, 0, 0.6)',
  },
} satisfies Record<string, Palette>;

export const accents = {
  green: '#3DBE6A',
} satisfies Record<string, string>;

export type ThemeMode = keyof typeof palettes;
export type AccentName = keyof typeof accents;
