import { Fragment } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { RecipeItemUse, RecipeSuggestion } from '@/api/client';
import { Icon } from '@/components/Icon';
import { expiryLabel, expiryStatus } from '@/inventory/expiry';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// One suggested recipe: title, time, the user's items it uses (with an expiry note on
// those about to go off) and, in "Need 1–3 items" mode, what to buy.
type Props = { recipe: RecipeSuggestion; onPress?: () => void };

export function RecipeCard({ recipe, onPress }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      <View style={styles.header}>
        <Text style={styles.title}>{recipe.title}</Text>
        <View style={styles.time}>
          <Icon name="clock" size={14} color={colors.textMuted} />
          <Text style={styles.meta}>{recipe.minutes} min</Text>
        </View>
      </View>
      {recipe.uses.length > 0 && (
        <Text style={styles.meta}>
          <Text style={styles.label}>Uses: </Text>
          {recipe.uses.map((use, i) => (
            <Fragment key={use.item_id}>
              {i > 0 && ', '}
              <UsedItem use={use} />
            </Fragment>
          ))}
        </Text>
      )}
      {recipe.missing.length > 0 && (
        <Text style={styles.meta}>
          <Text style={styles.label}>Need: </Text>
          {recipe.missing.map((m) => m.name).join(', ')}
        </Text>
      )}
    </Pressable>
  );
}

// "spinach (2 days left)" for items going off soon; just the name otherwise.
function UsedItem({ use }: { use: RecipeItemUse }) {
  const { colors } = useTheme();
  const status = expiryStatus(use);
  if (status === 'fine') return use.name;
  const color = status === 'expired' ? colors.danger : colors.caution;
  return (
    <>
      {use.name} <Text style={{ color }}>({expiryLabel(use)})</Text>
    </>
  );
}

// Grey stand-in shown while suggestions load (a call takes a few seconds).
export function RecipeCardSkeleton() {
  const styles = useStyles();
  return (
    <View style={styles.card} accessibilityLabel="Loading recipe">
      <View style={[styles.bar, { width: '60%', height: 18 }]} />
      <View style={[styles.bar, { width: '85%' }]} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    gap: t.spacing.xs,
    padding: t.spacing.md,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  pressed: { opacity: 0.7 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.md },
  title: { flex: 1, color: t.colors.text, fontSize: 16, fontWeight: '600' },
  time: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 2 },
  meta: { color: t.colors.textMuted, fontSize: 13, lineHeight: 18 },
  label: { color: t.colors.text, fontWeight: '600' },
  bar: { height: 13, borderRadius: t.radius.sm, backgroundColor: t.colors.surfaceRaised },
}));
