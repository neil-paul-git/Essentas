import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Screen, SectionTitle } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { updateSettings, useSettings } from '@/settings/store';
import { accents, type AccentName, type ThemeMode } from '@/theme/palettes';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

const themeOptions: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'midnight', label: 'Midnight' },
];

// The colors have no visible label, so these are for screen readers.
const accentNames: Record<AccentName, string> = {
  salmon: 'Salmon red',
  orange: 'Orange',
  yellow: 'Yellow',
  green: 'Green',
  cyan: 'Cyan',
  blue: 'Blue',
  purple: 'Purple',
  pink: 'Pink',
};

// Settings → Appearance. Changes apply to the whole app at once and are saved to the account.
export default function AppearanceScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { theme, accent } = useSettings();

  return (
    <Screen title="Appearance" back>
      <SectionTitle>Theme</SectionTitle>
      <SegmentedControl
        label="Theme"
        options={themeOptions}
        selected={theme}
        onSelect={(value) => updateSettings({ theme: value })}
      />

      <SectionTitle>Accent Color</SectionTitle>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Accent color">
        {(Object.keys(accents) as AccentName[]).map((name) => {
          const selected = name === accent;
          return (
            <Pressable
              key={name}
              onPress={() => updateSettings({ accent: name })}
              style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={accentNames[name]}
            >
              <View style={[styles.ring, selected && styles.ringOn]}>
                <View style={[styles.swatch, { backgroundColor: accents[name].fill }]}>
                  {selected && <Icon name="check" size={30} color={colors.onAccent} />}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: t.spacing.sm,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  cell: { width: '25%', padding: 2 },
  pressed: { opacity: 0.7 },
  // Always there, so selecting a color doesn't move the others.
  // Its corners are rounder by its padding and border, to follow the swatch's.
  ring: { padding: 3, borderRadius: t.radius.md + 5, borderWidth: 2, borderColor: 'transparent' },
  ringOn: { borderColor: t.colors.text },
  swatch: {
    aspectRatio: 1, // as wide as the cell allows, and square
    borderRadius: t.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
