import { Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Screen, SectionTitle } from '@/components/Screen';
import { dummyRecipes } from '@/data/dummy';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Recipe ideas. "Generate" will call the LLM endpoint; the two smaller buttons are
// placeholders for features that are still TBD.
export default function RecipesScreen() {
  const styles = useStyles();
  const { colors } = useTheme();

  return (
    <Screen title="Recipes" subtitle="Ideas built from what you already have.">
      <Pressable style={({ pressed }) => [styles.generate, pressed && styles.pressed]}>
        <Icon name="sparkles" size={22} color={colors.onAccent} />
        <Text style={styles.generateText}>Generate recipes</Text>
      </Pressable>

      <View style={styles.extras}>
        <ExtraButton icon="dice" label="Surprise me" />
        <ExtraButton icon="book" label="Cookbook" />
      </View>

      <SectionTitle>Suggestions</SectionTitle>
      {dummyRecipes.map((recipe) => (
        <Pressable
          key={recipe.id}
          style={({ pressed }) => [styles.recipe, pressed && styles.pressed]}
        >
          <View style={styles.tile}>
            <Icon name={recipe.icon} size={22} color={colors.accent} />
          </View>
          <View style={styles.recipeBody}>
            <Text style={styles.recipeTitle}>{recipe.title}</Text>
            <Text style={styles.recipeMeta} numberOfLines={1}>
              Uses {recipe.uses.join(', ')}
            </Text>
          </View>
          <View style={styles.time}>
            <Icon name="clock" size={14} color={colors.textMuted} />
            <Text style={styles.timeText}>{recipe.minutes} min</Text>
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}

function ExtraButton({ icon, label }: { icon: IconName; label: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable style={({ pressed }) => [styles.extra, pressed && styles.pressed]}>
      <Icon name={icon} size={20} color={colors.accent} />
      <Text style={styles.extraText}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  generate: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.spacing.sm,
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.md,
    paddingVertical: 16,
  },
  generateText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  extras: { flexDirection: 'row', gap: t.spacing.md },
  extra: {
    borderRadius: t.radius.md,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.spacing.sm,
    backgroundColor: t.colors.surface,
    borderColor: t.colors.border,
    paddingVertical: 14,
  },
  extraText: { color: t.colors.text, fontSize: 15, fontWeight: '600' },
  recipe: {
    borderRadius: t.radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    padding: t.spacing.md,
    backgroundColor: t.colors.surface,
    borderColor: t.colors.border,
  },
  tile: {
    width: 44,
    height: 44,
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipeBody: { flex: 1, gap: 2 },
  recipeTitle: { color: t.colors.text, fontSize: 16, fontWeight: '600' },
  recipeMeta: { color: t.colors.textMuted, fontSize: 13 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timeText: { color: t.colors.textMuted, fontSize: 13 },
}));
