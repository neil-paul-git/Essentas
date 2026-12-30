import { router, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ApiError,
  getDietaryProfile,
  saveDietaryProfile,
  type DietaryProfile,
} from '@/api/client';
import { SectionTitle } from '@/components/Screen';
import {
  allergenOptions,
  restrictionOptions,
  sameValues,
  toggle,
  toggleRestriction,
} from '@/recipes/diet';
import { clearRecipes } from '@/recipes/store';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

const MAX_TEXT = 300; // MAX_FREE_TEXT in backend/app/models/dietary_profile.py

function errorMessage(error: unknown, action: 'load' | 'save'): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Your session has expired. Sign out and sign in again.';
  }
  if (error instanceof ApiError && error.status === 429) {
    return `${error.detail ?? 'Too many requests'}. Try again in a minute.`;
  }
  return `Couldn't ${action} your preferences. Check your connection and try again.`;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'loaded'; profile: DietaryProfile };

// Settings → Dietary Preferences. Only affects recipe suggestions, never the inventory.
// Saving replaces the whole profile, so the form is shown only once the saved one has
// loaded: an empty form after a failed load would wipe the user's allergies on Save.
// It loads once, not on every focus, so a reload can't overwrite edits.
export default function DietaryPreferencesScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  const load = useCallback(() => {
    let active = true;
    getDietaryProfile()
      .then((profile) => {
        if (active) setState({ kind: 'loaded', profile });
      })
      .catch((error: unknown) => {
        console.warn('Loading dietary preferences failed:', error);
        if (active) setState({ kind: 'error', message: errorMessage(error, 'load') });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => load(), [load]);

  if (state.kind === 'loaded') return <PreferencesForm saved={state.profile} />;

  const retry = () => {
    setState({ kind: 'loading' });
    load();
  };

  return (
    <Page>
      {state.kind === 'loading' ? (
        <ActivityIndicator color={colors.accent} style={styles.status} />
      ) : (
        <View style={styles.status}>
          <Text style={styles.error} accessibilityRole="alert">
            {state.message}
          </Text>
          <Pressable onPress={retry} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.link}>Retry</Text>
          </Pressable>
        </View>
      )}
    </Page>
  );
}

function PreferencesForm({ saved }: { saved: DietaryProfile }) {
  const styles = useStyles();
  const [restrictions, setRestrictions] = useState(saved.restrictions);
  const [allergens, setAllergens] = useState(saved.allergens);
  const [preferences, setPreferences] = useState(saved.preferences ?? '');
  const [dislikes, setDislikes] = useState(saved.dislikes ?? '');
  const [saving, setSaving] = useState(false);
  const [finished, setFinished] = useState(false); // saved or discarded: free to leave
  const [error, setError] = useState<string | null>(null);

  const strictChanged =
    !sameValues(restrictions, saved.restrictions) || !sameValues(allergens, saved.allergens);
  const changed =
    strictChanged ||
    preferences.trim() !== (saved.preferences ?? '') ||
    dislikes.trim() !== (saved.dislikes ?? '');

  // Covers Cancel, Android's back button and swiping the screen down.
  const allowLeaving = usePreventRemove(changed && !finished, ({ repeat }) => {
    if (saving) return; // it's about to close by itself, or show an error
    Alert.alert('Discard changes?', 'Your dietary preferences haven’t been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setFinished(true);
          repeat();
        },
      },
    ]);
  });

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      await saveDietaryProfile({
        restrictions,
        allergens,
        preferences: preferences.trim() || null,
        dislikes: dislikes.trim() || null,
      });
      // The recipes on screen were made for the old diet and may not be safe any more.
      if (strictChanged) clearRecipes();
      setFinished(true);
      allowLeaving();
      router.back();
    } catch (e) {
      console.warn('Saving dietary preferences failed:', e);
      // No answer: it may have been saved all the same.
      if (strictChanged && !(e instanceof ApiError && e.status !== undefined)) clearRecipes();
      setError(errorMessage(e, 'save'));
      setSaving(false);
    }
  };

  return (
    <Page>
      <SectionTitle>Diet</SectionTitle>
      <Chips
        options={restrictionOptions}
        selected={restrictions}
        onToggle={(value) => setRestrictions(toggleRestriction(restrictions, value))}
        disabled={saving}
      />

      <SectionTitle>Allergies</SectionTitle>
      <Chips
        options={allergenOptions}
        selected={allergens}
        onToggle={(value) => setAllergens(toggle(allergens, value))}
        disabled={saving}
      />
      <Text style={styles.hint}>
        We leave out recipes that don’t fit these, but can miss things. Always check the
        ingredients and labels yourself.
      </Text>

      <SectionTitle>Preferences</SectionTitle>
      <FreeText
        label="Preferences"
        placeholder="e.g. high protein, Mediterranean, whole foods, sweet tooth"
        value={preferences}
        onChange={setPreferences}
        disabled={saving}
      />

      <SectionTitle>Dislikes</SectionTitle>
      <FreeText
        label="Dislikes"
        placeholder="e.g. mushrooms, olives, very spicy food"
        value={dislikes}
        onChange={setDislikes}
        disabled={saving}
      />
      <Text style={styles.hint}>
        The recipe AI reads these two as wishes, and we don’t check them. Pick allergies above.
      </Text>

      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Pressable
        onPress={handleSave}
        disabled={saving || !changed}
        style={({ pressed }) => [
          styles.button,
          (pressed || saving || !changed) && styles.buttonDim,
        ]}
        accessibilityRole="button"
        accessibilityState={{ disabled: saving || !changed }}
      >
        <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Save'}</Text>
      </Pressable>
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    // Same keyboard handling as the add form (add-item.tsx): this for Android, the
    // ScrollView's own insets for iOS.
    <KeyboardAvoidingView
      style={styles.grow}
      behavior={Platform.OS === 'android' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          // An iOS modal already starts below the status bar; on Android it needs the inset.
          {
            paddingTop: (Platform.OS === 'ios' ? 0 : insets.top) + 16,
            paddingBottom: insets.bottom + 32,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.header}>
          <Text style={[styles.title, styles.grow]}>Dietary Preferences</Text>
          <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.link}>Cancel</Text>
          </Pressable>
        </View>
        <Text style={styles.subtitle}>
          Customize how recipes are generated to fit your needs. This doesn’t change the food you
          can add or use.
        </Text>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type ChipsProps<T> = {
  options: { value: T; label: string }[];
  selected: T[];
  onToggle: (value: T) => void;
  disabled: boolean;
};

function Chips<T extends string>({ options, selected, onToggle, disabled }: ChipsProps<T>) {
  const styles = useStyles();
  return (
    <View style={styles.chips}>
      {options.map(({ value, label }) => {
        const on = selected.includes(value);
        return (
          <Pressable
            key={value}
            onPress={() => onToggle(value)}
            disabled={disabled}
            style={[styles.chip, on && styles.chipOn]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled }}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type FreeTextProps = {
  label: string;
  placeholder: string;
  value: string;
  onChange: (text: string) => void;
  disabled: boolean;
};

function FreeText({ label, placeholder, value, onChange, disabled }: FreeTextProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        editable={!disabled}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        accessibilityLabel={label}
        maxLength={MAX_TEXT}
        multiline
      />
      <Text style={styles.counter}>
        {value.length}/{MAX_TEXT}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  grow: { flex: 1 },
  scroll: { flex: 1, backgroundColor: t.colors.background },
  content: { paddingHorizontal: t.spacing.lg, gap: t.spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  title: { color: t.colors.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { color: t.colors.textMuted, fontSize: 15 },
  link: { color: t.colors.accent, fontSize: 16, fontWeight: '600' },
  status: { marginTop: t.spacing.xl, alignItems: 'center', gap: t.spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: t.radius.pill,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  chipOn: { borderColor: t.colors.accent, backgroundColor: t.colors.accentSoft },
  chipText: { color: t.colors.text, fontSize: 15 },
  chipTextOn: { color: t.colors.accent, fontWeight: '700' },
  input: {
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.md,
    paddingHorizontal: t.spacing.lg,
    paddingVertical: 14,
    minHeight: 80,
    textAlignVertical: 'top',
    color: t.colors.text,
    fontSize: 16,
  },
  counter: { color: t.colors.textFaint, fontSize: 12, alignSelf: 'flex-end', marginTop: 4 },
  hint: { color: t.colors.textMuted, fontSize: 13 },
  error: { color: t.colors.danger, fontSize: 14 },
  button: {
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: t.spacing.md,
  },
  buttonDim: { opacity: 0.6 },
  buttonText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
}));
