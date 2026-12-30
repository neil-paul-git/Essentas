import { Pressable, Text, View } from 'react-native';

import { makeStyles } from '@/theme/ThemeProvider';

type Props<T> = {
  options: { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
  label: string; // for screen readers: what is being chosen
  compact?: boolean; // only as wide as its labels, for use inside a ListRow
};

// A row of options with the selected one highlighted. Applies at once, so no Save button.
export function SegmentedControl<T extends string>(props: Props<T>) {
  const { options, selected, onSelect, label, compact } = props;
  const styles = useStyles();

  return (
    <View style={styles.track} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const on = option.value === selected;
        return (
          <Pressable
            key={option.value}
            onPress={() => onSelect(option.value)}
            style={[styles.option, compact ? styles.compact : styles.wide, on && styles.optionOn]}
            hitSlop={{ top: 8, bottom: 8 }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
          >
            <Text style={[styles.text, on && styles.textOn]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  track: {
    flexDirection: 'row',
    padding: 2,
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.surfaceRaised,
  },
  option: { alignItems: 'center', borderRadius: t.radius.sm - 2 },
  optionOn: { backgroundColor: t.colors.accentFill },
  wide: { flex: 1, paddingVertical: 10 },
  compact: { paddingHorizontal: t.spacing.md, paddingVertical: 6 },
  text: { color: t.colors.textMuted, fontSize: 14, lineHeight: 18, fontWeight: '600' },
  textOn: { color: t.colors.onAccent },
}));
