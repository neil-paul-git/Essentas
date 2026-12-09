import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ApiError, listItems, type Item } from '@/api/client';
import { FoodRow } from '@/components/FoodRow';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'loaded'; items: Item[] };

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Your session has expired. Sign out and sign in again.';
  }
  return "Couldn't load your food. Check your connection and try again.";
}

// Inventory list, soonest expiry first. The search bar is a placeholder for
// search/filter/sort (GET /items?q=&sort=&location=), see docs/frontend-notes.md.
export default function FoodScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  // Starts a request and returns a cleanup that makes it ignore a late response, so an
  // old request can't overwrite newer data after the user leaves the tab.
  const load = useCallback(() => {
    let active = true;
    listItems()
      .then((items) => active && setState({ kind: 'loaded', items }))
      .catch((error: unknown) => {
        console.warn('Loading items failed:', error);
        if (active) setState({ kind: 'error', message: errorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, []);

  // Reload every time the tab comes into focus, so items added elsewhere show up. The
  // current list stays on screen while it refreshes; only the first load shows a spinner.
  useFocusEffect(load);

  const retry = () => {
    setState({ kind: 'loading' });
    load();
  };

  const items = state.kind === 'loaded' ? state.items : [];
  const subtitle =
    state.kind !== 'loaded'
      ? 'Your kitchen'
      : `${items.length} ${items.length === 1 ? 'item' : 'items'} in your kitchen`;

  return (
    <Screen title="My Food" subtitle={subtitle}>
      <View style={styles.search}>
        <Icon name="search" size={18} color={colors.textFaint} />
        <Text style={styles.searchText}>Search your food</Text>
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

      {items.map((item) => (
        <FoodRow
          key={item.id}
          item={item}
          onPress={() => router.push({ pathname: '/add-item', params: { id: item.id } })}
        />
      ))}

      {items.length > 0 && (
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
    paddingVertical: 12,
    marginBottom: t.spacing.xs,
  },
  searchText: { color: t.colors.textFaint, fontSize: 15 },
  status: { marginTop: t.spacing.lg, alignItems: 'center', gap: t.spacing.md },
  message: { color: t.colors.textMuted, fontSize: 15, textAlign: 'center' },
  button: {
    backgroundColor: t.colors.accent,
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
