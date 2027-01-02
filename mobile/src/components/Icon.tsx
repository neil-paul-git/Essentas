import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { useTheme } from '@/theme/ThemeProvider';

type PlatformSymbol = Exclude<SymbolViewProps['name'], string>;

// One name per icon in the app, mapped to an SF Symbol (iOS) and a Material Symbol (Android/web).
const icons = {
  home: { ios: 'house', android: 'home' },
  food: { ios: 'refrigerator', android: 'kitchen' },
  add: { ios: 'plus', android: 'add' },
  minus: { ios: 'minus', android: 'remove' },
  recipes: { ios: 'fork.knife', android: 'restaurant' },
  settings: { ios: 'gearshape', android: 'settings' },
  receipt: { ios: 'doc.text.viewfinder', android: 'receipt_long' },
  barcode: { ios: 'barcode.viewfinder', android: 'barcode_scanner' },
  search: { ios: 'magnifyingglass', android: 'search' },
  filter: { ios: 'line.3.horizontal.decrease', android: 'filter_list' },
  edit: { ios: 'pencil', android: 'edit' },
  close: { ios: 'xmark', android: 'close' },
  check: { ios: 'checkmark', android: 'check' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome' },
  clock: { ios: 'clock', android: 'schedule' },
  chevron: { ios: 'chevron.right', android: 'chevron_right' },
  back: { ios: 'chevron.left', android: 'arrow_back' },
  email: { ios: 'envelope', android: 'mail' },
  password: { ios: 'lock', android: 'lock' },
  delete: { ios: 'trash', android: 'delete' },
  diet: { ios: 'leaf', android: 'eco' },
  appearance: { ios: 'paintpalette', android: 'palette' },
  measure: { ios: 'ruler', android: 'straighten' },
  report: { ios: 'exclamationmark.bubble', android: 'bug_report' },
  about: { ios: 'info.circle', android: 'info' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout' },
  produce: { ios: 'carrot', android: 'nutrition' },
  dairy: { ios: 'drop', android: 'water_drop' },
  // SF Symbols has no meat glyph; a flame (grilling) is the closest.
  meat: { ios: 'flame', android: 'kebab_dining' },
  seafood: { ios: 'fish', android: 'set_meal' },
  bakery: { ios: 'birthday.cake', android: 'bakery_dining' },
  leftovers: { ios: 'frying.pan', android: 'skillet' },
  drinks: { ios: 'cup.and.saucer', android: 'local_cafe' },
} satisfies Record<string, PlatformSymbol>;

export type IconName = keyof typeof icons;

type Props = {
  name: IconName;
  size?: number;
  color?: string;
};

export function Icon({ name, size = 24, color }: Props) {
  const theme = useTheme();
  const symbol = icons[name];
  return (
    <SymbolView
      name={{ ios: symbol.ios, android: symbol.android, web: symbol.android }}
      size={size}
      tintColor={color ?? theme.colors.text}
    />
  );
}
