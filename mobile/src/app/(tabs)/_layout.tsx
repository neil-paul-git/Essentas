import { useState } from 'react';
import { Pressable, Text, type PressableProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';

import { AddSheet } from '@/components/AddSheet';
import { Icon, type IconName } from '@/components/Icon';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Custom bottom bar built on Expo Router's headless tabs. The middle "+" is a plain button,
// not a tab: it opens the add sheet instead of navigating. Tabs ignores non-trigger children.
// TabList is used without asChild: with asChild its child may not take a style array.
export default function TabsLayout() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [addOpen, setAddOpen] = useState(false);

  return (
    <Tabs style={styles.root}>
      <TabSlot />
      <TabList style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        <TabTrigger name="home" href="/home" asChild>
          <TabButton icon="home" label="Home" />
        </TabTrigger>
        <TabTrigger name="food" href="/food" asChild>
          <TabButton icon="food" label="My Food" />
        </TabTrigger>
        <Pressable
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
          onPress={() => setAddOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Add food"
        >
          <Icon name="add" size={28} color={colors.onAccent} />
        </Pressable>
        <TabTrigger name="recipes" href="/recipes" asChild>
          <TabButton icon="recipes" label="Recipes" />
        </TabTrigger>
        <TabTrigger name="settings" href="/settings" asChild>
          <TabButton icon="settings" label="Settings" />
        </TabTrigger>
      </TabList>
      <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </Tabs>
  );
}

// TabTrigger (with asChild) passes isFocused and the press handler into this component.
type TabButtonProps = PressableProps & { icon: IconName; label: string; isFocused?: boolean };

function TabButton({ icon, label, isFocused, ...pressableProps }: TabButtonProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const color = isFocused ? colors.accent : colors.textMuted;

  return (
    <Pressable {...pressableProps} style={styles.tab} accessibilityRole="tab">
      <Icon name={icon} size={24} color={color} />
      <Text style={[styles.tabLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.colors.surface,
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
    paddingTop: t.spacing.sm,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: t.spacing.xs },
  tabLabel: { fontSize: 11, fontWeight: '600' },
  addButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: t.colors.accentFill,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: t.spacing.sm,
  },
  pressed: { opacity: 0.8 },
}));
