// Checks every theme and accent against WCAG AA: 4.5:1 for text. Run: npm run check:contrast
// (Node runs TypeScript directly, so this needs no test framework.)
import { accents, palettes, themeColors, type AccentName, type ThemeMode } from '../src/theme/palettes.ts';

const MIN_TEXT = 4.5;

type Rgb = [number, number, number];

function parse(hex: string): { rgb: Rgb; alpha: number } {
  const part = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  return { rgb: [part(1), part(3), part(5)], alpha: hex.length === 9 ? part(7) / 255 : 1 };
}

// The color you see when a translucent one lies on an opaque one.
function over(top: string, bottom: Rgb): Rgb {
  const { rgb, alpha } = parse(top);
  return rgb.map((c, i) => c * alpha + bottom[i] * (1 - alpha)) as Rgb;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const failures: string[] = [];
let checked = 0;
let lowest = Infinity;

function check(label: string, color: string, background: Rgb) {
  const ratio = contrast(parse(color).rgb, background);
  checked++;
  lowest = Math.min(lowest, ratio);
  if (ratio < MIN_TEXT) failures.push(`${ratio.toFixed(2)}  ${label}`);
}

const texts = ['text', 'textMuted', 'textFaint', 'danger', 'caution'] as const;
const layers = ['background', 'surface', 'surfaceRaised'] as const;
// accentSoft is only used on these two.
const tintedLayers: string[] = ['background', 'surface'];

for (const mode of Object.keys(palettes) as ThemeMode[]) {
  for (const layer of layers) {
    const behind = parse(palettes[mode][layer]).rgb;
    for (const text of texts) check(`${mode}: ${text} on ${layer}`, palettes[mode][text], behind);

    for (const accent of Object.keys(accents) as AccentName[]) {
      const colors = themeColors(mode, accent);
      check(`${mode} ${accent}: accent on ${layer}`, colors.accent, behind);
      if (tintedLayers.includes(layer)) {
        const tinted = over(colors.accentSoft, behind);
        check(`${mode} ${accent}: accent on accentSoft on ${layer}`, colors.accent, tinted);
      }
    }
  }
}
for (const accent of Object.keys(accents) as AccentName[]) {
  const { accentFill, onAccent } = themeColors('light', accent);
  check(`${accent}: onAccent on accentFill`, onAccent, parse(accentFill).rgb);
}

if (failures.length > 0) {
  console.error(`Below ${MIN_TEXT}:1\n${failures.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`${checked} color pairs pass, lowest ${lowest.toFixed(2)}:1`);
}
