import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, Text, TextInput, View } from 'react-native';

import { listItems } from '@/api/client';
import { Chips } from '@/components/Chips';
import { FilterSheet } from '@/components/FilterSheet';
import { FoodRow } from '@/components/FoodRow';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { categoryLabel } from '@/inventory/categories';
import {
  countByCategory,
  expiryOptions,
  filterItems,
  locationOptions,
  noFilters,
  sortItems,
  type Filters,
  type Sort,
} from '@/inventory/filters';
import { searchItems } from '@/inventory/search';
import { toggle } from '@/lib/toggle';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Defined outside the component so useFocusLoad gets the same function on every render.
const fetchAllItems = () => listItems();

// Inventory list, soonest expiry first, with search, filters and sorting, all done on the phone.
// They last until the app restarts: old filters shouldn't make food look missing the next day.
export default function FoodScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state, retry } = useFocusLoad(fetchAllItems);

  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(noFilters);
  const [sort, setSort] = useState<Sort>('expiring');
  const [sheetOpen, setSheetOpen] = useState(false);

  const items = state.kind === 'loaded' ? state.data : [];
  const found = searchItems(items, query);
  const shown = sortItems(filterItems(found, filters), sort);

  const searching = query.trim() !== '';
  const inSheet = filters.expiry.length + filters.categories.length;
  const filtering = inSheet + filters.locations.length > 0;

  // Every category in the kitchen, plus chosen ones whose last item is gone, so those can
  // still be turned off. The counts follow the search and the other filters.
  const counts = countByCategory(filterItems(found, { ...filters, categories: [] }));
  const categories = new Map(
    [...items.map((item) => item.category), ...filters.categories].map((category) => [
      category,
      counts.get(category) ?? 0,
    ]),
  );

  const clearAll = () => {
    setQuery('');
    setFilters(noFilters);
  };

  const total = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  const subtitle =
    state.kind !== 'loaded'
      ? 'Your kitchen'
      : searching || filtering
        ? `${shown.length} of ${total}`
        : `${total} in your kitchen`;

  const openItem = (id: string) => {
    Keyboard.dismiss(); // or it would still be up behind the edit form
    router.push({ pathname: '/add-item', params: { id } });
  };

  return (
    <Screen title="My Food" subtitle={subtitle}>
      <View style={styles.searchRow}>
        <View style={styles.search}>
          <Icon name="search" size={18} color={colors.textFaint} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search your food"
            placeholderTextColor={colors.textFaint}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            maxLength={100}
          />
          {query !== '' && (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={12}
            >
              <Icon name="close" size={18} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={() => {
            Keyboard.dismiss(); // or it would push the sheet up
            setSheetOpen(true);
          }}
          disabled={state.kind !== 'loaded'}
          style={({ pressed }) => [
            styles.filterButton,
            inSheet > 0 && styles.filterButtonOn,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={inSheet > 0 ? `Sort and filter, ${inSheet} on` : 'Sort and filter'}
        >
          <Icon name="filter" size={20} color={inSheet > 0 ? colors.accent : colors.textMuted} />
          {inSheet > 0 && <Text style={styles.filterCount}>{inSheet}</Text>}
        </Pressable>
      </View>

      <Chips
        options={locationOptions}
        selected={filters.locations}
        onToggle={(value) =>
          setFilters({ ...filters, locations: toggle(filters.locations, value) })
        }
      />

      {inSheet > 0 && (
        <View style={styles.active}>
          {expiryOptions
            .filter(({ value }) => filters.expiry.includes(value))
            .map(({ value, label }) => (
              <ActiveFilter
                key={value}
                label={label}
                onRemove={() =>
                  setFilters({ ...filters, expiry: toggle(filters.expiry, value) })
                }
              />
            ))}
          {filters.categories.map((value) => (
            <ActiveFilter
              key={value}
              label={categoryLabel(value)}
              onRemove={() =>
                setFilters({ ...filters, categories: toggle(filters.categories, value) })
              }
            />
          ))}
        </View>
      )}

      {state.kind === 'loading' && <ActivityIndicator style={styles.status} color={colors.accent} />}

      {state.kind === 'error' && (
        <View style={styles.status}>
          <Text style={styles.message}>{state.message}</Text>
          <Pressable
            onPress={retry}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {state.kind === 'loaded' && items.length === 0 && (
        <Text style={[styles.status, styles.message]}>Nothing here yet. Tap + to add food.</Text>
      )}

      {items.length > 0 && shown.length === 0 && (
        <View style={styles.status}>
          <Text style={styles.message}>
            {!searching
              ? 'No food matches these filters.'
              : filtering
                ? `No food matches “${query.trim()}” with these filters.`
                : `No food matches “${query.trim()}”.`}
          </Text>
          <Pressable
            onPress={clearAll}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>
              {!searching ? 'Clear filters' : filtering ? 'Clear search and filters' : 'Clear search'}
            </Text>
          </Pressable>
        </View>
      )}

      {shown.map((item) => (
        <FoodRow key={item.id} item={item} onPress={() => openItem(item.id)} emoji />
      ))}

      {shown.length > 0 && (
        <Text style={styles.disclaimer}>
          Expiry dates are estimates. Food can spoil early, so check it before eating.
        </Text>
      )}

      <FilterSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        filters={filters}
        onChange={setFilters}
        sort={sort}
        onSort={setSort}
        categories={categories}
        showing={shown.length}
      />
    </Screen>
  );
}

// A filter that's on. Tapping it turns it off.
function ActiveFilter({ label, onRemove }: { label: string; onRemove: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onRemove}
      style={({ pressed }) => [styles.activeFilter, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`Remove filter: ${label}`}
      hitSlop={4}
    >
      <Text style={styles.activeText}>{label}</Text>
      <Icon name="close" size={12} color={colors.accent} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  searchRow: { flexDirection: 'row', gap: t.spacing.sm },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    paddingHorizontal: t.spacing.md,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.spacing.xs,
    minWidth: 48,
    paddingHorizontal: t.spacing.md,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  filterButtonOn: { borderColor: t.colors.accent },
  filterCount: { color: t.colors.accent, fontSize: 15, fontWeight: '700' },
  active: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm },
  activeFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: t.spacing.md,
    paddingVertical: 6,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.accentSoft,
  },
  activeText: { color: t.colors.accent, fontSize: 13, fontWeight: '600' },
  // The padding is on the input, not the box, so the whole height can be tapped.
  searchInput: { flex: 1, paddingVertical: 12, color: t.colors.text, fontSize: 15 },
  status: { marginTop: t.spacing.lg, alignItems: 'center', gap: t.spacing.md },
  message: { color: t.colors.textMuted, fontSize: 15, textAlign: 'center' },
  button: {
    backgroundColor: t.colors.accentFill,
    borderRadius: t.radius.md,
    paddingVertical: 12,
    paddingHorizontal: t.spacing.lg,
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: t.colors.onAccent, fontSize: 15, fontWeight: '700' },
  disclaimer: {
    color: t.colors.textFaint,
    fontSize: 12,
    textAlign: 'center',
    marginTop: t.spacing.lg,
  },
}));
