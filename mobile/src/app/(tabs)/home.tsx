import { Link, router } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { countItems, listItems } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { FoodRow } from '@/components/FoodRow';
import { Icon } from '@/components/Icon';
import { RecipeCard, RecipeCardSkeleton } from '@/components/RecipeCard';
import { Screen, SectionTitle } from '@/components/Screen';
import { expiryStatus, localToday, toIsoDate } from '@/inventory/expiry';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { useRecipes } from '@/recipes/store';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Items that expire by tomorrow, expired ones included: exactly the items labelled "Use
// it soon" or "Expired". The date is the phone's local tomorrow (the server's "today" is
// UTC), worked out on every load so a screen left open past midnight stays right.
function fetchUseSoon() {
  const tomorrow = localToday();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return listItems({ expiresBy: toIsoDate(tomorrow) });
}

// A separate load from the list, so the two requests run in parallel and a failed count
// only blanks its tile. The database counts the rows; nothing is downloaded.
const fetchTotal = () => countItems();

// Overview: counts, the items to use first, and the top recipe from the Recipes tab.
export default function HomeScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state, retry } = useFocusLoad(fetchUseSoon);
  const { state: totalState } = useFocusLoad(fetchTotal);
  // Read from the recipes store, never fetched here: each suggestion is a paid LLM call.
  const recipes = useRecipes(useAuth().session?.user.id);

  const items = state.kind === 'loaded' ? state.data : [];
  const expired = items.filter((i) => expiryStatus(i) === 'expired').length;
  const soon = items.length - expired;
  // Everything not in the list. Two requests can briefly disagree (an add in between),
  // hence the floor at 0.
  const other =
    state.kind === 'loaded' && totalState.kind === 'loaded'
      ? Math.max(0, totalState.data - items.length)
      : '–';
  const idea = recipes.recipes?.[0];

  return (
    <Screen title="Home" subtitle="An overview of your food and recipes">
      <View style={styles.stats}>
        <Stat value={other} label="Other Items" color={colors.text} />
        <Stat value={soon} label="Use soon" color={colors.caution} />
        <Stat value={expired} label="Expired" color={colors.danger} />
      </View>

      <SectionTitle>Use Soon<Script:module></Script:module>oon</SectionTitle>
      {state.kind === 'loading' && <ActivityIndicator color={colors.accent} />}
      {state.kind === 'error' && (
        <View style={styles.status}>
          <Text style={styles.message}>{state.message}</Text>
          <Pressable onPress={retry} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.seeAllText}>Retry</Text>
          </Pressable>
        </View>
      )}
      {state.kind === 'loaded' && items.length === 0 && (
        <Text style={styles.message}>Nothing needs using soon.</Text>
      )}
      {items.map((item) => (
        <FoodRow
          key={item.id}
          item={item}
          onPress={() => router.push({ pathname: '/add-item', params: { id: item.id } })}
        />
      ))}
      <Link href="/food" asChild>
        <Pressable style={styles.seeAll}>
          <Text style={styles.seeAllText}>See all food</Text>
        </Pressable>
      </Link>

      <SectionTitle>Top Recipe</SectionTitle>
      {recipes.loading ? (
        <RecipeCardSkeleton />
      ) : idea ? (
        <>
          <RecipeCard
            recipe={idea}
            onPress={() => router.push({ pathname: '/recipe', params: { index: '0' } })}
          />
          <Link href="/recipes" asChild>
            <Pressable style={styles.seeAll}>
              <Text style={styles.seeAllText}>See all recipes</Text>
            </Pressable>
          </Link>
        </>
      ) : (
        <Link href="/recipes" asChild>
          <Pressable style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
            <Icon name="sparkles" size={22} color={colors.accent} />
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>Get Recipe Ideas</Text>
              <Text style={styles.cardMeta}>Using ingredients you already have.</Text>
            </View>
          </Pressable>
        </Link>
      )}
    </Screen>
  );
}

function Stat({ value, label, color }: { value: number | string; label: string; color: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: 'row', gap: t.spacing.md },
  stat: {
    flex: 1,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: t.spacing.md,
    gap: 2,
  },
  statValue: { fontSize: 26, fontWeight: '700' },
  statLabel: { color: t.colors.textMuted, fontSize: 13 },
  status: { alignItems: 'center', gap: t.spacing.sm },
  message: { color: t.colors.textMuted, fontSize: 15, textAlign: 'center' },
  seeAll: { alignSelf: 'flex-start', paddingVertical: t.spacing.xs },
  seeAllText: { color: t.colors.accent, fontSize: 15, fontWeight: '600' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    padding: t.spacing.lg,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  pressed: { opacity: 0.8 },
  cardBody: { flex: 1, gap: 2 },
  cardTitle: { color: t.colors.text, fontSize: 16, fontWeight: '600' },
  cardMeta: { color: t.colors.textMuted, fontSize: 13 },
}));
