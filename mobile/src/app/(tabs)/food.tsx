import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, Text, TextInput, View } from 'react-native';

import { listItems } from '@/api/client';
import { FoodRow } from '@/components/FoodRow';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { searchItems } from '@/inventory/search';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Defined outside the component so useFocusLoad gets the same function on every render.
const fetchAllItems = () => listItems();

// Inventory list, soonest expiry first, with a search box that filters it on the phone.
// Filters (category, place, expiry) come later, see docs/frontend-notes.md.
export default function FoodScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state, retry } = useFocusLoad(fetchAllItems);

  const [query, setQuery] = useState('');

  const items = state.kind === 'loaded' ? state.data : [];
  const shown = searchItems(items, query);
  const total = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  const subtitle =
    state.kind !== 'loaded'
      ? 'Your kitchen'
      : query.trim()
        ? `${shown.length} of ${total}`
        : `${total} in your kitchen`;

  const openItem = (id: string) => {
    Keyboard.dismiss(); // or it would still be up behind the edit form
    router.push({ pathname: '/add-item', params: { id } });
  };

  return (
    <Screen title="My Food" subtitle={subtitle}>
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
          <Text style={styles.message}>No food matches “{query.trim()}”.</Text>
          <Pressable
            onPress={() => setQuery('')}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>Clear search</Text>
          </Pressable>
        </View>
      )}

      {shown.map((item) => (
        <FoodRow key={item.id} item={item} onPress={() => openItem(item.id)} />
      ))}

      {shown.length > 0 && (
        <Text style={styles.disclaimer}>
          Expiry dates are estimates. Food can spoil early, so check it before eating.
        </Text>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    paddingHorizontal: t.spacing.md,
    marginBottom: t.spacing.xs,
  },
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
