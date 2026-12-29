import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type {
  Allergen,
  ItemAvailability,
  RecipeItemUse,
  RecipeSuggestion,
  UnitSystem,
} from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { CookedSheet } from '@/components/CookedSheet';
import { Icon } from '@/components/Icon';
import { expiryLabel, expiryStatus } from '@/inventory/expiry';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { checkRecipe, needsMore } from '@/recipes/cooked';
import { formatAmount, sameUnit } from '@/recipes/format';
import { useRecipes, type CookStatus } from '@/recipes/store';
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
// AI's estimate. When there's too little it says so instead.
type AmountProps = { use: RecipeItemUse; servings: number; check?: ItemAvailability };

function Amount({ use, servings, check }: AmountProps) {
  const styles = useStyles();
  const recipeText = formatAmount(use.recipe_amount * servings, use.recipe_unit);
  const { note, tone } = amountNote(use, servings, check);

  return (
    <View style={styles.amount}>
      <Text style={styles.muted}>{recipeText}</Text>
      {note && <Text style={[styles.note, tone && styles[tone]]}>{note}</Text>}
    </View>
  );
}

function amountNote(
  use: RecipeItemUse,
  servings: number,
  check: ItemAvailability | undefined, // undefined until loaded
): { note: string | null; tone?: 'caution' | 'danger' } {
  if (check?.status === 'gone') return { note: 'none left', tone: 'danger' };
  if (check?.item && check.needed !== null) {
    const { needed, item, status } = check;
    if (status === 'short' || status === 'low') {
      const have = formatAmount(item.quantity, item.unit);
      const text = sameUnit(use.recipe_unit, item.unit)
        ? `you have ${have}`
        : `= ${formatAmount(needed, item.unit)}, you have ${have}`;
      return { note: text, tone: status === 'short' ? 'danger' : 'caution' };
    }
    const converted = !sameUnit(use.recipe_unit, item.unit);
    return { note: converted ? `= ${formatAmount(needed, item.unit)}` : null };
  }
  if (check?.item && !sameUnit(check.item.unit, use.unit)) {
    return { note: 'check the amount', tone: 'caution' }; // its unit was changed
  }
  const itemText = formatAmount(use.amount_per_serving * servings, use.unit);
  if (use.approximate) return { note: `≈ ${itemText}` };
  // Cut to what was on hand, so it isn't what the recipe needs. The check will tell.
  if (use.capped || sameUnit(use.recipe_unit, use.unit)) return { note: null };
  return { note: `= ${itemText}` };
}

// One suggested recipe, opened from a card on the Recipes tab. The recipe comes from the
// store by its position in the list: recipes have no id, and are too big for the URL.
export default function RecipeScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { index } = useLocalSearchParams<{ index: string }>();
  const { recipes, units, cookStatus } = useRecipes(useAuth().session?.user.id);
  const recipe = recipes?.[Number(index)];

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
        <RecipeDetails recipe={recipe} units={units} cooked={cookStatus.get(recipe)} />
      )}
    </ScrollView>
  );
}

type DetailsProps = { recipe: RecipeSuggestion; units: UnitSystem; cooked?: CookStatus };

function RecipeDetails({ recipe, units, cooked }: DetailsProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state, retry, refresh } = useFocusLoad(
    useCallback(() => checkRecipe(recipe, units), [recipe, units]),
  );
  const checks = state.kind === 'loaded' ? state.data : undefined;
  const blocked = needsMore(recipe, checks);
  const traces = recipe.uses.filter((use) => use.may_contain.length > 0);
  // opened gives the sheet a new key each time, so it always starts from fresh amounts.
  const [sheet, setSheet] = useState({ visible: false, opened: 0 });
  const openSheet = () => setSheet({ visible: true, opened: sheet.opened + 1 });
  const closeSheet = () => {
    setSheet({ ...sheet, visible: false });
    refresh(); // the sheet isn't a screen, so closing it doesn't count as a focus
  };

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
    <>
      <Text style={styles.title}>{recipe.title}</Text>
      <View style={styles.meta}>
        <Icon name="clock" size={14} color={colors.textMuted} />
        <Text style={styles.muted}>
          {recipe.minutes} min · {recipe.servings} {recipe.servings === 1 ? 'serving' : 'servings'}
        </Text>
      </View>
      <Text style={styles.body}>{recipe.description}</Text>

      <Text style={styles.section}>You have</Text>
      {recipe.uses.map((use, i) => {
        const status = expiryStatus(use);
        const color = status === 'expired' ? colors.danger : colors.caution;
        return (
          <View key={use.item_id} style={styles.ingredient}>
            <Text style={[styles.body, styles.grow]}>
              {use.name}
              {status !== 'fine' && <Text style={{ color }}> ({expiryLabel(use)})</Text>}
            </Text>
            <Amount use={use} servings={recipe.servings} check={checks?.[i]} />
          </View>
        );
      })}
      {recipe.staples.length > 0 && (
        <Text style={styles.muted}>Plus staples: {recipe.staples.join(', ')}</Text>
      )}
      {traces.map((use) => (
        <Text key={use.item_id} style={styles.caution}>
          {use.name} may contain{' '}
          {use.may_contain.map((allergen) => allergenNames[allergen]).join(', ')}, check the label.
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

      <CookedButton
        cooked={cooked}
        blocked={blocked}
        ready={checks !== undefined}
        onPress={handleCooked}
      />
      {/* Without the answer the button stays off, so say why and offer another try. */}
      {state.kind === 'error' && !blocked && (
        <View style={styles.checkFailed}>
          <Text style={[styles.danger, styles.grow]}>{state.message}</Text>
          <Pressable onPress={retry} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.doneText}>Retry</Text>
          </Pressable>
        </View>
      )}
      {/* Cooking uses food up, so a cooked recipe is often blocked next: explain that. */}
      {blocked && cooked && (
        <Text style={cooked === 'cooked' ? styles.muted : styles.caution}>
          {cooked === 'cooked'
            ? 'Cooked ✓ You’d need more ingredients to make it again.'
            : 'Your last try may have gone through, so its ingredients may already be subtracted.'}
        </Text>
      )}
      <CookedSheet
        key={sheet.opened}
        recipe={recipe}
        units={units}
        visible={sheet.visible}
        onClose={closeSheet}
      />

      <Text style={styles.footer}>
        Written by AI. Check your food before using it and cook it through.
      </Text>
    </>
  );
}

type CookedButtonProps = {
  cooked?: CookStatus;
  blocked: boolean;
  ready: boolean; // false until the kitchen has been checked
  onPress: () => void;
};

function CookedButton({ cooked, blocked, ready, onPress }: CookedButtonProps) {
  const styles = useStyles();
  const done = cooked === 'cooked' && !blocked;
  const disabled = blocked || !ready;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        done && styles.buttonDone,
        blocked && styles.buttonBlocked,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      <Text
        style={[
          styles.buttonText,
          done && styles.buttonTextDone,
          blocked && styles.buttonTextBlocked,
        ]}
      >
        {blocked ? 'Needs More Ingredients' : done ? 'Cooked ✓' : 'Cooked this'}
      </Text>
    </Pressable>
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
  danger: { color: t.colors.danger, fontSize: 14 },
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
  buttonBlocked: { backgroundColor: t.colors.danger, borderColor: t.colors.danger },
  buttonText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
  buttonTextDone: { color: t.colors.accent },
  buttonTextBlocked: { color: t.colors.text },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
  checkFailed: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  footer: { color: t.colors.textFaint, fontSize: 12, marginTop: t.spacing.xl },
}));
