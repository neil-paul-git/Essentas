import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Options without an href are placeholders until their feature is built.
const options: { icon: IconName; label: string; hint: string; href?: Href }[] = [
  { icon: 'edit', label: 'Add by name', hint: 'Type a food and how much you have', href: '/add-item' },
  { icon: 'receipt', label: 'Receipt scan', hint: 'Add everything from a shopping receipt' },
  { icon: 'barcode', label: 'Barcode scan', hint: 'Scan a product barcode', href: '/scan' },
];

type Props = { visible: boolean; onClose: () => void };

// Bottom sheet opened by the "+" tab. The Modal fades the dimmed backdrop in, and the
// sheet slides up on top using the built-in Animated API (no extra library).
export function AddSheet({ visible, onClose }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      slide.setValue(0);
      Animated.spring(slide, { toValue: 1, useNativeDriver: true, bounciness: 0, speed: 16 }).start();
    }
  }, [visible, slide]);

  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [320, 0] });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <Animated.View
        style={[styles.sheet, { paddingBottom: insets.bottom + 16, transform: [{ translateY }] }]}
      >
        <View style={styles.handle} />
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
      </Animated.View>
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  backdrop: { flex: 1, backgroundColor: t.colors.backdrop },
  sheet: {
    backgroundColor: t.colors.surfaceRaised,
    borderTopLeftRadius: t.radius.lg + 4,
    borderTopRightRadius: t.radius.lg + 4,
    paddingHorizontal: t.spacing.lg,
    paddingTop: t.spacing.sm,
    gap: t.spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.colors.border,
    marginBottom: t.spacing.sm,
  },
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
