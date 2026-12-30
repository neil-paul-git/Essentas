import { router } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';

import type { RecipeMode } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { Icon } from '@/components/Icon';
import { RecipeCard, RecipeCardSkeleton } from '@/components/RecipeCard';
import { Screen } from '@/components/Screen';
import { requestRecipes, useRecipes, type RecipeAsk } from '@/recipes/store';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

const modes: { value: RecipeMode; label: string }[] = [
  { value: 'cook_now', label: 'Ready to Cook' },
  { value: 'need_some', label: 'Need 1–3 Items' },
];
const MAX_MOOD = 100; // RecipeRequest.request max_length on the server
const MIN_SERVINGS = 1;
const MAX_SERVINGS = 8;

// A short request form that returns up to 3 recipe cards. Not a chat: each Suggest is one
// LLM call against a daily limit, so results stay (src/recipes/store.ts) until asked again.
export default function RecipesScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const userId = useAuth().session?.user.id;
  const { recipes, leftOut, resultsFor, loading, error } = useRecipes(userId);

  // Start from the request behind the results, so the form matches the cards on screen.
  const [mode, setMode] = useState<RecipeMode>(resultsFor?.mode ?? 'cook_now');
  const [mood, setMood] = useState(resultsFor?.request ?? '');
  const [servings, setServings] = useState(resultsFor?.servings ?? 2);

  // Both Suggest and Try again send what the form says now; the summary line above the
  // cards says which request they came from.
  const suggest = () => {
    if (!userId) return;
    Keyboard.dismiss(); // so it doesn't cover the new cards
    requestRecipes(userId, { mode, request: mood.trim() || undefined, servings });
  };

  return (
    <Screen title="Recipes" subtitle="Generate ideas based on what you have.">
      <View style={styles.segments}>
        {modes.map(({ value, label }) => (
          <Pressable
            key={value}
            onPress={() => setMode(value)}
            style={[styles.segment, value === mode && styles.segmentOn]}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === mode }}
          >
            <Text style={[styles.segmentText, value === mode && styles.segmentTextOn]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View>
        <TextInput
          value={mood}
          onChangeText={setMood}
          maxLength={MAX_MOOD}
          placeholder="What are you in the mood for?"
          placeholderTextColor={colors.textFaint}
          style={styles.input}
          returnKeyType="done"
        />
        <Text style={styles.counter}>
          {mood.length}/{MAX_MOOD}
        </Text>
      </View>

      <View style={styles.row}>
        <Text style={styles.label}>Servings</Text>
        <StepButton
          icon="minus"
          label="Fewer servings"
          disabled={servings <= MIN_SERVINGS}
          onPress={() => setServings(servings - 1)}
        />
        <Text style={styles.servings}>{servings}</Text>
        <StepButton
          icon="add"
          label="More servings"
          disabled={servings >= MAX_SERVINGS}
          onPress={() => setServings(servings + 1)}
        />
        <Pressable
          onPress={suggest}
          disabled={loading}
          style={({ pressed }) => [styles.suggest, (pressed || loading) && styles.pressed]}
          accessibilityRole="button"
        >
          <Icon name="sparkles" size={18} color={colors.onAccent} />
          <Text style={styles.suggestText}>Suggest recipes</Text>
        </Pressable>
      </View>

      {error?.kind === 'no_food' && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>Add some food first, then ask for recipes.</Text>
          <Pressable onPress={() => router.push('/add-item')} accessibilityRole="button">
            <Text style={styles.link}>Add food</Text>
          </Pressable>
        </View>
      )}
      {error && error.kind !== 'no_food' && <Text style={styles.error}>{error.message}</Text>}

      {!loading && recipes && resultsFor && (
        <Text style={styles.summary}>{summaryText(resultsFor)}</Text>
      )}
      {!loading && leftOut > 0 && <Text style={styles.summary}>{leftOutText(leftOut)}</Text>}
      {loading ? (
        [0, 1, 2].map((i) => <RecipeCardSkeleton key={i} />)
      ) : recipes?.length === 0 ? (
        <Text style={styles.hint}>No recipes matched. Try again or change your request.</Text>
      ) : (
        recipes?.map((recipe, i) => (
          <RecipeCard
            key={`${i}-${recipe.title}`}
            recipe={recipe}
            onPress={() => router.push({ pathname: '/recipe', params: { index: String(i) } })}
          />
        ))
      )}

      {!loading && recipes && (
        <Pressable
          onPress={suggest}
          style={({ pressed }) => [styles.again, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.againText}>Try again</Text>
        </Pressable>
      )}
      {!loading && !recipes && !error && (
        <Text style={styles.hint}>Pick a mode and tap Suggest recipes to get up to 3 ideas.</Text>
      )}
    </Screen>
  );
}

// "Ready To Cook · 2 servings · “veg”"
function summaryText({ mode, servings, request }: RecipeAsk): string {
  const parts = [
    modes.find((m) => m.value === mode)?.label ?? mode,
    `${servings} ${servings === 1 ? 'serving' : 'servings'}`,
  ];
  if (request) parts.push(`“${request}”`);
  return parts.join(' · ');
}

function leftOutText(count: number): string {
  return count === 1
    ? '1 recipe was left out because it didn’t fit your diet.'
    : `${count} recipes were left out because they didn’t fit your diet.`;
}

type StepProps ={ icon: 'minus' | 'add'; label: string; disabled: boolean; onPress: () => void };

function StepButton({ icon, label, disabled, onPress }: StepProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.step, disabled && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon name={icon} size={16} color={disabled ? colors.textFaint : colors.text} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  segments: { flexDirection: 'row', gap: t.spacing.sm },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  segmentOn: { borderColor: t.colors.accent, backgroundColor: t.colors.accentSoft },
  segmentText: { color: t.colors.textMuted, fontSize: 15 },
  segmentTextOn: { color: t.colors.accent, fontWeight: '700' },
  input: {
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.md,
    paddingHorizontal: t.spacing.lg,
    paddingVertical: 14,
    color: t.colors.text,
    fontSize: 16,
  },
  counter: { color: t.colors.textFaint, fontSize: 12, alignSelf: 'flex-end', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  label: { color: t.colors.textMuted, fontSize: 15 },
  step: {
    width: 32,
    height: 32,
    borderRadius: t.radius.pill,
    borderWidth: 1,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  servings: {
    color: t.colors.text,
    fontSize: 16,
    fontWeight: '600',
    minWidth: 16,
    textAlign: 'center',
  },
  suggest: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.spacing.xs,
    marginLeft: t.spacing.sm,
    backgroundColor: t.colors.accentFill,
    borderRadius: t.radius.md,
    paddingVertical: 12,
  },
  suggestText: { color: t.colors.onAccent, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.6 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.spacing.md,
  },
  noticeText: { flex: 1, color: t.colors.caution, fontSize: 14 },
  link: { color: t.colors.accent, fontSize: 14, fontWeight: '700' },
  error: { color: t.colors.danger, fontSize: 14 },
  hint: { color: t.colors.textFaint, fontSize: 14, textAlign: 'center' },
  summary: { color: t.colors.textMuted, fontSize: 14 },
  again: {
    alignSelf: 'center',
    paddingHorizontal: t.spacing.xl,
    paddingVertical: 10,
    borderRadius: t.radius.pill,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  againText: { color: t.colors.text, fontSize: 15, fontWeight: '600' },
}));
