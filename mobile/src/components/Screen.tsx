import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

type Props = {
  title: string;
  subtitle?: string;
  back?: boolean; // opened from another screen: adds a back arrow
  children: ReactNode;
};

// Standard screen: large title, scrolling content, top safe-area padding. On tabs the tab bar
// handles the bottom inset; screens opened on top of them (back) have no tab bar.
export function Screen({ title, subtitle, back, children }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 16 },
        back && { paddingBottom: insets.bottom + 32 },
      ]}
      // With the keyboard open, the first tap on a button or row works instead of only
      // closing the keyboard. Scrolling closes it.
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      {back && (
        <Pressable
          onPress={() => router.back()}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
        >
          <Icon name="back" size={24} color={colors.accent} />
        </Pressable>
      )}
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      {children}
    </ScrollView>
  );
}

// Section heading used inside screens.
export function SectionTitle({ children }: { children: string }) {
  const styles = useStyles();
  return <Text style={styles.section}>{children}</Text>;
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.background },
  content: { paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.xxl, gap: t.spacing.md },
  back: { alignSelf: 'flex-start' },
  header: { marginBottom: t.spacing.sm, gap: t.spacing.xs },
  title: { color: t.colors.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { color: t.colors.textMuted, fontSize: 15 },
  section: {
    color: t.colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: t.spacing.md,
  },
}));
