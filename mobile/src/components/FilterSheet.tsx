import { Pressable, ScrollView, Text, View } from 'react-native';

import type { Category } from '@/api/client';
import { BottomSheet } from '@/components/BottomSheet';
import { Chips } from '@/components/Chips';
import { Icon } from '@/components/Icon';
import { SectionTitle } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { categoryEmojis, categoryOptions } from '@/inventory/categories';
import { expiryOptions, sortOptions, type Filters, type Sort } from '@/inventory/filters';
import { toggle } from '@/lib/toggle';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

type Props = {
  visible: boolean;
  onClose: () => void;
  filters: Filters;
  onChange: (filters: Filters) => void;
  sort: Sort;
  onSort: (sort: Sort) => void;
  // The categories to offer, with how many items each would show given the other filters.
  categories: Map<Category, number>;
  showing: number; // how many items the list shows now
};

// Sorting and filters for My Food. Every tap applies at once, so closing it any way is fine.
// Places aren't in here: they're always visible on the screen itself.
export function FilterSheet(props: Props) {
  const { visible, onClose, filters, onChange, sort, onSort, categories, showing } = props;
  const styles = useStyles();
  const { colors } = useTheme();

  const active = filters.expiry.length + filters.categories.length > 0;
  const options = categoryOptions
    .filter(({ value }) => categories.has(value))
    .map(({ value, label }) => ({
      value,
      label: `${label} ${categories.get(value)}`,
      emoji: categoryEmojis[value],
    }));

  return (
    <BottomSheet visible={visible} onClose={onClose} tall>
      <View style={styles.header}>
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.round, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={8}
        >
          <Icon name="close" size={18} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Sort and filter</Text>
        <Pressable
          onPress={() => onChange({ ...filters, expiry: [], categories: [] })}
          disabled={!active}
          style={[styles.clear, !active && styles.disabled]}
          accessibilityRole="button"
          accessibilityLabel="Clear filters"
          accessibilityState={{ disabled: !active }}
          hitSlop={8}
        >
          <Text style={styles.clearText}>Clear</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <SectionTitle>Sort by</SectionTitle>
        <SegmentedControl options={sortOptions} selected={sort} onSelect={onSort} label="Sort by" />

        <SectionTitle>Expiry</SectionTitle>
        <Chips
          options={expiryOptions}
          selected={filters.expiry}
          onToggle={(value) => onChange({ ...filters, expiry: toggle(filters.expiry, value) })}
        />

        {options.length > 0 && (
          <>
            <SectionTitle>Category</SectionTitle>
            <Chips
              options={options}
              selected={filters.categories}
              onToggle={(value) =>
                onChange({ ...filters, categories: toggle(filters.categories, value) })
              }
            />
          </>
        )}
      </ScrollView>

      <Pressable
        onPress={onClose}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>
          Show {showing} {showing === 1 ? 'item' : 'items'}
        </Text>
      </Pressable>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  title: {
    flex: 1,
    color: t.colors.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.border,
  },
  // At least as wide as the round button, so the title stays centered.
  clear: { minWidth: 40, alignItems: 'flex-end' },
  clearText: { color: t.colors.accent, fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0 },
  pressed: { opacity: 0.6 },
  scroll: { flex: 1 },
  content: { gap: t.spacing.md, paddingBottom: t.spacing.lg },
  button: {
    backgroundColor: t.colors.accentFill,
    borderRadius: t.radius.md,
    paddingVertical: 15,
    alignItems: 'center',
  },
  buttonText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
}));
