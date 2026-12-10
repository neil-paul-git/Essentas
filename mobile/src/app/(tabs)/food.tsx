import { router } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { listItems } from '@/api/client';
import { FoodRow } from '@/components/FoodRow';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Defined outside the component so useFocusLoad gets the same function on every render.
const fetchAllItems = () => listItems();

// Inventory list, soonest expiry first. The search bar is a placeholder for
// search/filter/sort (GET /items?q=&sort=&location=), see docs/frontend-notes.md.
export default function FoodScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state, retry } = useFocusLoad(fetchAllItems);

  const items = state.kind === 'loaded' ? state.data : [];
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
