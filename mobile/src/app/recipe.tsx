import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Allergen, RecipeItemUse } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { CookedSheet } from '@/components/CookedSheet';
import { Icon } from '@/components/Icon';
import { expiryLabel, expiryStatus } from '@/inventory/expiry';
import { formatAmount, sameUnit } from '@/recipes/format';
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

// The amount as the recipe writes it ("½ cup"), and under it the same amount in the
// item's own unit when that differs: "= 2 lb" for an exact conversion, "≈ 120 g" for the
// AI's estimate, or "all 1 lb you have" when the recipe wanted more than is on hand.
function Amount({ use, servings }: { use: RecipeItemUse; servings: number }) {
  const styles = useStyles();
  const recipeText = formatAmount(use.recipe_amount * servings, use.recipe_unit);
  const itemText = formatAmount(use.amount_per_serving * servings, use.unit);
  let note: string | null = null;
  if (use.capped) note = `all ${itemText} you have`;
  else if (use.approximate) note = `≈ ${itemText}`;
  else if (!sameUnit(use.recipe_unit, use.unit)) note = `= ${itemText}`;

  return (
    <View style={styles.amount}>
      <Text style={styles.muted}>{recipeText}</Text>
      {note && <Text style={[styles.note, use.capped && styles.caution]}>{note}</Text>}
    </View>
  );
}

// One suggested recipe, opened from a card on the Recipes tab. The recipe comes from the
// store by its position in the list: recipes have no id, and are too big for the URL.
export default function RecipeScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { index } = useLocalSearchParams<{ index: string }>();
  const { recipes, cookStatus } = useRecipes(useAuth().session?.user.id);
  const recipe = recipes?.[Number(index)];
  const traces = recipe?.uses.filter((use) => use.may_contain.length > 0) ?? [];
  const cooked = recipe && cookStatus.get(recipe);
  // opened gives the sheet a new key each time, so it always starts from fresh amounts.
  const [sheet, setSheet] = useState({ visible: false, opened: 0 });
  const openSheet = () => setSheet({ visible: true, opened: sheet.opened + 1 });

  const handleCooked = () => {
    if (!cooked) return openSheet();
    // Its ingredients were (or may have been) subtracted already.
    const [title, message] =
      cooked === 'cooked'
        ? ['Cooked it again?', 'You already subtracted these ingredients once.']
        : [
            'Check your food first',
            'The last try may have gone through. If your food already went down, don’t subtract it again.',
          ];
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', onPress: openSheet },
    ]);
  };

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
                <Amount use={use} servings={recipe.servings} />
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

          <Pressable
            onPress={handleCooked}
            style={({ pressed }) => [
              styles.button,
              cooked === 'cooked' && styles.buttonDone,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <Text style={[styles.buttonText, cooked === 'cooked' && styles.buttonTextDone]}>
              {cooked === 'cooked' ? 'Cooked ✓' : 'Cooked this'}
            </Text>
          </Pressable>
          <CookedSheet
            key={sheet.opened}
            recipe={recipe}
            visible={sheet.visible}
            onClose={() => setSheet({ ...sheet, visible: false })}
          />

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
  amount: { alignItems: 'flex-end' },
  note: { color: t.colors.textFaint, fontSize: 13 },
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
  button: {
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.accent,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: t.spacing.xl,
  },
  buttonDone: { backgroundColor: t.colors.accentSoft },
  buttonText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
  buttonTextDone: { color: t.colors.accent },
  pressed: { opacity: 0.8 },
  footer: { color: t.colors.textFaint, fontSize: 12, marginTop: t.spacing.xl },
}));
