import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Icon, type IconName } from '@/components/Icon';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Options without an href are placeholders until their feature is built.
const options: { icon: IconName; label: string; hint: string; href?: Href }[] = [
  { icon: 'edit', label: 'Add by name', hint: 'Type a food and how much you have', href: '/add-item' },
  { icon: 'receipt', label: 'Receipt scan', hint: 'Add everything from a shopping receipt' },
  { icon: 'barcode', label: 'Barcode scan', hint: 'Scan a product barcode', href: '/scan' },
];

type Props = { visible: boolean; onClose: () => void };

// Bottom sheet opened by the "+" tab.
export function AddSheet({ visible, onClose }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.title}>Add food</Text>
      {options.map((option) => (
        <Pressable
          key={option.label}
          onPress={() => {
            onClose();
            if (option.href) router.push(option.href);
          }}
          style={({ pressed }) => [styles.option, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <View style={styles.tile}>
            <Icon name={option.icon} size={22} color={colors.accent} />
          </View>
          <View style={styles.optionText}>
            <Text style={styles.label}>{option.label}</Text>
            <Text style={styles.hint}>{option.hint}</Text>
          </View>
          <Icon name="chevron" size={18} color={colors.textFaint} />
        </Pressable>
      ))}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  title: { color: t.colors.text, fontSize: 18, fontWeight: '700', marginBottom: t.spacing.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    padding: t.spacing.md,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surface,
  },
  pressed: { opacity: 0.7 },
  tile: {
    width: 44,
    height: 44,
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { flex: 1, gap: 2 },
  label: { color: t.colors.text, fontSize: 16, fontWeight: '600' },
  hint: { color: t.colors.textMuted, fontSize: 13 },
}));
