import { Pressable, Text, View } from 'react-native';

import { makeStyles } from '@/theme/ThemeProvider';

type Props<T> = {
  options: { value: T; label: string; emoji?: string }[];
  selected: T[];
  onToggle: (value: T) => void;
  disabled?: boolean;
  single?: boolean; // only one can be on; for screen readers, the caller keeps the rule
};

// Rounded buttons that wrap over several lines. Each one turns on or off.
export function Chips<T extends string>(props: Props<T>) {
  const { options, selected, onToggle, disabled = false, single = false } = props;
  const styles = useStyles();
  return (
    <View style={styles.chips} accessibilityRole={single ? 'radiogroup' : undefined}>
      {options.map(({ value, label, emoji }) => {
        const on = selected.includes(value);
        return (
          <View key={value} style={styles.behind}>
            <Pressable
              onPress={() => onToggle(value)}
              disabled={disabled}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole={single ? 'radio' : 'checkbox'}
              accessibilityState={{ checked: on, disabled }}
              accessibilityLabel={label} // without the emoji
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>
                {emoji ? `${emoji} ${label}` : label}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm },
  // accentSoft is see-through, and accent text on it is only readable over the background or
  // surface colors (npm run check:contrast), not over a sheet. So every chip brings its own.
  behind: { borderRadius: t.radius.pill, backgroundColor: t.colors.surface },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: t.radius.pill,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  chipOn: { borderColor: t.colors.accent, backgroundColor: t.colors.accentSoft },
  chipText: { color: t.colors.text, fontSize: 15 },
  chipTextOn: { color: t.colors.accent, fontWeight: '700' },
}));
