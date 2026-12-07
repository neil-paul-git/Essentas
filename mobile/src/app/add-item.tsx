import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, createItem, type FoodSuggestion, type Location } from '@/api/client';
import { Icon } from '@/components/Icon';
import { localToday, toIsoDate } from '@/inventory/expiry';
import { useFoodSuggestions } from '@/inventory/useFoodSuggestions';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

const locations: Location[] = ['fridge', 'freezer', 'pantry'];

// Mirrors the Quantity limits in backend/app/schemas/item.py.
const MAX_QUANTITY = 100_000;

function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Your session has expired. Sign out and sign in again.';
  }
  if (error instanceof ApiError && error.status === 422) {
    return 'Some details look wrong. Check them and try again.';
  }
  return "Couldn't save. Check your connection and try again.";
}

function foodLabel(food: FoodSuggestion): string {
  return food.subtitle ? `${food.name} · ${food.subtitle}` : food.name;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Modal form for typing an item in. The server fills in the category, and estimates the
// expiry date from FoodKeeper when none is given.
export default function AddItemScreen() {
  const styles = useStyles();
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  // The FoodKeeper food picked from the suggestions. Typing in the name clears it, so a
  // pick can never describe a different name than the one saved.
  const [picked, setPicked] = useState<FoodSuggestion | null>(null);
  const { foods, noMatch } = useFoodSuggestions(name, !picked);
  const [location, setLocation] = useState<Location>('fridge');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('');
  const [expiry, setExpiry] = useState<Date | null>(null); // null = let the server estimate
  const [showIosPicker, setShowIosPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changeName = (text: string) => {
    setName(text);
    setPicked(null);
  };

  const pickFood = (food: FoodSuggestion) => {
    setName(food.name);
    setPicked(food);
  };

  const handleSave = async () => {
    // Accept "1,5" too: many keyboards outside the US type a decimal comma.
    const amount = Number(quantity.replace(',', '.'));
    if (!name.trim()) return setError('Enter a name.');
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_QUANTITY) {
      return setError('Enter a quantity above 0.');
    }

    setError(null);
    setSaving(true); // also disables Save, so a double tap can't add the item twice
    try {
      await createItem({
        name: name.trim(),
        location,
        quantity: amount,
        ...(unit.trim() && { unit: unit.trim() }),
        ...(expiry && { expires_on: toIsoDate(expiry) }),
        ...(picked && { foodkeeper_id: picked.id }),
      });
      // My Food reloads when it regains focus, so the new item shows up there.
      router.back();
    } catch (e) {
      console.warn('Saving item failed:', e);
      setError(saveErrorMessage(e));
      setSaving(false);
    }
  };

  const onPickDate = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type === 'set' && date) setExpiry(date);
  };

  // Android shows the picker as a system dialog, opened imperatively. iOS has no dialog,
  // so the calendar is shown inline under the field and the field toggles it.
  const openPicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: expiry ?? localToday(), mode: 'date', onChange: onPickDate });
    } else {
      setShowIosPicker((open) => !open);
    }
  };

  const clearExpiry = () => {
    setExpiry(null);
    setShowIosPicker(false);
  };

  return (
    <ScrollView
      style={styles.scroll}
      // An iOS modal is a card that already starts below the status bar; on Android it
      // covers the whole screen, so it needs the top inset.
      contentContainerStyle={[
        styles.content,
        { paddingTop: (Platform.OS === 'ios' ? 0 : insets.top) + 16 },
      ]}
      // Without this, the first tap on Save only closes the keyboard.
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.title}>Add food</Text>
        <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>

      <Text style={styles.label}>Name</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Greek yogurt"
        placeholderTextColor={colors.textFaint}
        value={name}
        onChangeText={changeName}
        editable={!saving}
        autoFocus
        maxLength={200}
      />
      {picked ? (
        <View style={styles.matched}>
          <Text style={styles.matchedText} numberOfLines={2}>
            Matched: {foodLabel(picked)}
          </Text>
          <Pressable
            onPress={() => setPicked(null)}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Remove match"
            hitSlop={8}
          >
            <Icon name="close" size={18} color={colors.accent} />
          </Pressable>
        </View>
      ) : (
        foods.map((food) => (
          <Pressable
            key={food.id}
            onPress={() => pickFood(food)}
            style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.suggestionName}>{food.name}</Text>
            {/* A ternary, not &&: an empty-string subtitle would render bare text and crash. */}
            {food.subtitle ? (
              <Text style={styles.suggestionSubtitle} numberOfLines={1}>
                {food.subtitle}
              </Text>
            ) : null}
          </Pressable>
        ))
      )}

      <Text style={styles.label}>Where is it?</Text>
      <View style={styles.segments}>
        {locations.map((loc) => (
          <Pressable
            key={loc}
            onPress={() => setLocation(loc)}
            style={[styles.segment, loc === location && styles.segmentOn]}
            accessibilityRole="radio"
            accessibilityState={{ selected: loc === location }}
            disabled={saving}
          >
            <Text style={[styles.segmentText, loc === location && styles.segmentTextOn]}>
              {loc}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.row}>
        <View style={styles.rowField}>
          <Text style={styles.label}>Quantity</Text>
          <TextInput
            style={styles.input}
            keyboardType="decimal-pad"
            value={quantity}
            onChangeText={setQuantity}
            editable={!saving}
          />
        </View>
        <View style={styles.rowField}>
          <Text style={styles.label}>Unit (optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="g, bag, L"
            placeholderTextColor={colors.textFaint}
            autoCapitalize="none"
            value={unit}
            onChangeText={setUnit}
            editable={!saving}
            maxLength={20}
          />
        </View>
      </View>

      <Text style={styles.label}>Expiry date (optional)</Text>
      <View style={styles.row}>
        <Pressable
          onPress={openPicker}
          disabled={saving}
          style={[styles.input, styles.dateField]}
          accessibilityRole="button"
          accessibilityLabel="Expiry date"
        >
          <Text style={expiry ? styles.dateText : styles.datePlaceholder}>
            {expiry ? formatDate(expiry) : 'Pick a date'}
          </Text>
        </Pressable>
        {expiry && (
          <Pressable onPress={clearExpiry} disabled={saving} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.cancel}>Clear</Text>
          </Pressable>
        )}
      </View>
      {Platform.OS === 'ios' && showIosPicker && (
        <DateTimePicker
          value={expiry ?? localToday()}
          mode="date"
          display="inline"
          onChange={onPickDate}
          themeVariant={mode}
          accentColor={colors.accent}
        />
      )}
      {!expiry &&
        (noMatch ? (
          <Text style={[styles.hint, styles.caution]}>No match found. Adding a date is safer.</Text>
        ) : (
          <Text style={styles.hint}>Leave it blank and we&apos;ll estimate it for you.</Text>
        ))}

      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}

      <Pressable
        onPress={handleSave}
        disabled={saving}
        style={({ pressed }) => [styles.button, (pressed || saving) && styles.pressed]}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Save'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.background },
  content: { paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.xxl, gap: t.spacing.sm },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.spacing.md,
  },
  title: { color: t.colors.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.5 },
  cancel: { color: t.colors.accent, fontSize: 16, fontWeight: '600' },
  label: { color: t.colors.textMuted, fontSize: 13, fontWeight: '600', marginTop: t.spacing.sm },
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
  segmentText: { color: t.colors.textMuted, fontSize: 15, textTransform: 'capitalize' },
  segmentTextOn: { color: t.colors.accent, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  rowField: { flex: 1, gap: t.spacing.sm },
  dateField: { flex: 1 },
  dateText: { color: t.colors.text, fontSize: 16 },
  datePlaceholder: { color: t.colors.textFaint, fontSize: 16 },
  hint: { color: t.colors.textFaint, fontSize: 13 },
  caution: { color: t.colors.caution },
  suggestion: {
    paddingHorizontal: t.spacing.lg,
    paddingVertical: 10,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surface,
    gap: 2,
  },
  suggestionName: { color: t.colors.text, fontSize: 15 },
  suggestionSubtitle: { color: t.colors.textMuted, fontSize: 13 },
  matched: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    paddingHorizontal: t.spacing.lg,
    paddingVertical: 10,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.accentSoft,
  },
  matchedText: { flex: 1, color: t.colors.accent, fontSize: 14, fontWeight: '600' },
  error: { color: t.colors.danger, fontSize: 14 },
  button: {
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: t.spacing.md,
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
}));
