import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { FoodRow } from '@/components/FoodRow';
import { Icon } from '@/components/Icon';
import { Screen, SectionTitle } from '@/components/Screen';
import { dummyItems, dummyRecipes } from '@/data/dummy';
import { expiryStatus } from '@/inventory/expiry';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Overview: a few counts, the items to use first, and one recipe idea. Content is TBD.
export default function HomeScreen() {
  const styles = useStyles();
  const { colors } = useTheme();

  const expired = dummyItems.filter((i) => expiryStatus(i) === 'expired').length;
  const soon = dummyItems.filter((i) => expiryStatus(i) === 'soon').length;
  // Placeholder until task 4 loads GET /items?expires_by=...
  const useFirst = dummyItems.filter((i) => expiryStatus(i) !== 'fine');
  const idea = dummyRecipes[0];

  return (
    <Screen title="Home" subtitle="Here's what's in your kitchen today.">
      <View style={styles.stats}>
        <Stat value={dummyItems.length} label="Items" color={colors.text} />
        <Stat value={soon} label="Use soon" color={colors.caution} />
        <Stat value={expired} label="Expired" color={colors.danger} />
      </View>

      <SectionTitle>Use it soon</SectionTitle>
      {useFirst.map((item) => (
        <FoodRow key={item.id} item={item} />
      ))}
      <Link href="/food" asChild>
        <Pressable style={styles.seeAll}>
          <Text style={styles.seeAllText}>See all food</Text>
        </Pressable>
      </Link>

      <SectionTitle>Recipe idea</SectionTitle>
      <Link href="/recipes" asChild>
        <Pressable style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
          <Icon name="sparkles" size={22} color={colors.accent} />
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>{idea.title}</Text>
            <Text style={styles.cardMeta}>Uses {idea.uses.join(', ')}</Text>
          </View>
        </Pressable>
      </Link>
    </Screen>
  );
}

function Stat({ value, label, color }: { value: number; label: string; color: string }) {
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
