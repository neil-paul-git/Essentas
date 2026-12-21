import { router, useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Allergen, RecipeItemUse } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { Icon } from '@/components/Icon';
import { expiryLabel, expiryStatus } from '@/inventory/expiry';
import { useRecipes } from '@/recipes/store';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

const allergenNames: Record<Allergen, string> = {
  gluten: 'gluten',
  crustaceans: 'crustaceans',
  eggs: 'eggs',
  fish: 'fish',
  peanuts: 'peanuts',
  soybeans: 'soy',
  milk: 'milk',
  nuts: 'nuts',
  celery: 'celery',
  mustard: 'mustard',
  sesame_seeds: 'sesame',
  sulphur_dioxide_and_sulphites: 'sulphites',
  lupin: 'lupin',
  molluscs: 'molluscs',
};

// "200 g", "1.5". Rounding hides float noise such as 0.30000000000000004.
function amountText(use: RecipeItemUse, servings: number): string {
  const amount = String(Math.round(use.amount_per_serving * servings * 100) / 100);
  return use.unit ? `${amount} ${use.unit}` : amount;
}

// One suggested recipe, opened from a card on the Recipes tab. The recipe comes from the
// store by its position in the list: recipes have no id, and are too big for the URL.
export default function RecipeScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { index } = useLocalSearchParams<{ index: string }>();
  const { recipes } = useRecipes(useAuth().session?.user.id);
  const recipe = recipes?.[Number(index)];
  const traces = recipe?.uses.filter((use) => use.may_contain.length > 0) ?? [];

  return (
    <ScrollView
      style={styles.scroll}
      // An iOS modal already starts below the status bar; on Android it needs the inset.
      contentContainerStyle={[
        styles.content,
        { paddingTop: (Platform.OS === 'ios' ? 0 : insets.top) + 16 },
      ]}
    >
      <Pressable
        onPress={() => router.back()}
        style={styles.done}
        accessibilityRole="button"
        hitSlop={8}
      >
        <Text style={styles.doneText}>Done</Text>
      </Pressable>

      {!recipe ? (
        <Text style={styles.muted}>This recipe is no longer available.</Text>
      ) : (
        <>
          <Text style={styles.title}>{recipe.title}</Text>
          <View style={styles.meta}>
            <Icon name="clock" size={14} color={colors.textMuted} />
            <Text style={styles.muted}>
              {recipe.minutes} min · {recipe.servings}{' '}
              {recipe.servings === 1 ? 'serving' : 'servings'}
            </Text>
          </View>
          <Text style={styles.body}>{recipe.description}</Text>

          <Text style={styles.section}>You have</Text>
          {recipe.uses.map((use) => {
            const status = expiryStatus(use);
            const color = status === 'expired' ? colors.danger : colors.caution;
            return (
              <View key={use.item_id} style={styles.ingredient}>
                <Text style={[styles.body, styles.grow]}>
                  {use.name}
                  {status !== 'fine' && <Text style={{ color }}> ({expiryLabel(use)})</Text>}
                </Text>
                <Text style={styles.muted}>{amountText(use, recipe.servings)}</Text>
              </View>
            );
          })}
          {recipe.staples.length > 0 && (
            <Text style={styles.muted}>Plus staples: {recipe.staples.join(', ')}</Text>
          )}
          {traces.map((use) => (
            <Text key={use.item_id} style={styles.caution}>
              {use.name} may contain{' '}
              {use.may_contain.map((allergen) => allergenNames[allergen]).join(', ')}, check
              the label.
            </Text>
          ))}

          {recipe.missing.length > 0 && (
            <>
              <Text style={styles.section}>You need</Text>
              {recipe.missing.map((item) => (
                <View key={item.name} style={styles.ingredient}>
                  <Text style={[styles.body, styles.grow]}>{item.name}</Text>
                  <Text style={styles.muted}>{item.amount}</Text>
                </View>
              ))}
            </>
          )}

          <Text style={styles.section}>Directions</Text>
          {recipe.steps.map((step, i) => (
            <View key={i} style={styles.step}>
              <Text style={styles.stepNumber}>{i + 1}</Text>
              <Text style={[styles.body, styles.grow]}>{step}</Text>
            </View>
          ))}

          <Text style={styles.footer}>
            Written by AI. Check your food before using it and cook it through.
          </Text>
        </>
      )}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.background },
  content: { paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.xxl, gap: t.spacing.sm },
  done: { alignSelf: 'flex-end' },
  doneText: { color: t.colors.accent, fontSize: 16, fontWeight: '600' },
  title: { color: t.colors.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  body: { color: t.colors.text, fontSize: 16, lineHeight: 22 },
  muted: { color: t.colors.textMuted, fontSize: 14 },
  caution: { color: t.colors.caution, fontSize: 14 },
  section: {
    color: t.colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: t.spacing.lg,
  },
  ingredient: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: t.spacing.md,
    paddingVertical: t.spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  step: { flexDirection: 'row', gap: t.spacing.md, paddingVertical: t.spacing.xs },
  stepNumber: { color: t.colors.accent, fontSize: 16, fontWeight: '700', minWidth: 18 },
  grow: { flex: 1 },
  footer: { color: t.colors.textFaint, fontSize: 12, marginTop: t.spacing.xl },
}));
