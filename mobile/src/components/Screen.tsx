import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles } from '@/theme/ThemeProvider';

type Props = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

// Standard tab screen: large title, scrolling content, top safe-area padding.
// The tab bar handles the bottom inset, so screens don't need to.
export function Screen({ title, subtitle, children }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
      // With the keyboard open, the first tap on a button or row works instead of only
      // closing the keyboard. Scrolling closes it.
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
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
