import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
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
  createItem,
  deleteItem,
  getItem,
  getProduct,
  updateItem,
  type Category,
  type FoodSuggestion,
  type Item,
  type ItemUpdate,
  type Location,
  type Product,
} from '@/api/client';
import { Chips } from '@/components/Chips';
import { Icon } from '@/components/Icon';
import { ModalStatusBar } from '@/components/ModalStatusBar';
import { parseAmount, roundAmount } from '@/inventory/amount';
import { categoryLabel, categoryOptions } from '@/inventory/categories';
import { localToday, parseLocalDate, toIsoDate } from '@/inventory/expiry';
import { useExpiryEstimate } from '@/inventory/useExpiryEstimate';
import { useFoodSuggestions } from '@/inventory/useFoodSuggestions';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

const locations: Location[] = ['fridge', 'freezer', 'pantry'];

// Mirrors the Quantity limits in backend/app/schemas/item.py.
const MAX_QUANTITY = 100_000;

function requestErrorMessage(error: unknown, action = 'save'): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Your session has expired. Sign out and sign in again.';
  }
  if (error instanceof ApiError && error.status === 422) {
    return 'Some details look wrong. Check them and try again.';
  }
  // 409: the kitchen is full. The server's detail says so.
  if (error instanceof ApiError && error.status === 409 && error.detail) {
    return `${error.detail}.`;
  }
  // 429: too many requests in a minute.
  if (error instanceof ApiError && error.status === 429) {
    return `${error.detail ?? 'Too many requests'}. Try again in a minute.`;
  }
  return `Couldn't ${action}. Check your connection and try again.`;
}

function loadErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) return 'This item no longer exists.';
  return requestErrorMessage(error, 'load this item');
}

type ProductLookup =
  | { kind: 'loading' }
  | { kind: 'found'; product: Product }
  | { kind: 'failed'; message: string };

function lookupFailedMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return "We don't know this product yet. Type its name.";
  }
  if (error instanceof ApiError && (error.status === 503 || error.status === 429)) {
    return 'The product database is busy. Type the name, or try again in a minute.';
  }
  return "Couldn't look up the product. Type its name instead.";
}

function productLabel(product: Product): string {
  return [product.name, product.brand, product.quantity_text].filter(Boolean).join(' · ');
}

function foodLabel(food: FoodSuggestion): string {
  return food.subtitle ? `${food.name} · ${food.subtitle}` : food.name;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Modal form for typing an item in. The server fills in the category, and estimates the
// expiry date from FoodKeeper when none is given. With an `id` param it edits that item;
// with a `barcode` param (from the scan screen) it looks up the product and fills in the name.
export default function AddItemScreen() {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { id, barcode } = useLocalSearchParams<{ id?: string; barcode?: string }>();
  const editing = Boolean(id);
  const [original, setOriginal] = useState<Item | null>(null); // the item as loaded

  const [name, setName] = useState('');
  // The FoodKeeper food picked from the suggestions. Typing in the name clears it, so a
  // pick can never describe a different name than the one saved.
  const [picked, setPicked] = useState<FoodSuggestion | null>(null);
  const foods = useFoodSuggestions(name, !picked);
  const [location, setLocation] = useState<Location>('fridge');
  // Only a category picked on this form. Until then null, so the server works it out again if
  // the name changes.
  const [category, setCategory] = useState<Category | null>(null);
  const [pickingCategory, setPickingCategory] = useState(false); // the list of them is open
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('');
  const [expiry, setExpiry] = useState<Date | null>(null); // null = let the server estimate
  // The date the item will get if the field is left blank. Asked for rather than guessed from
  // the suggestions: a name without any can have an estimate ("canned chickpeas"), and a
  // picked food may have no storage time for the chosen place.
  const newEstimate = useExpiryEstimate(
    { name, location, foodkeeperId: picked?.id, barcode },
    !editing && !expiry,
  );
  const [showIosPicker, setShowIosPicker] = useState(false);
  const [usingSome, setUsingSome] = useState(false); // the "Used some" amount box is open
  const [used, setUsed] = useState('');
  const scrollView = useRef<ComponentRef<typeof ScrollView>>(null);
  const usedInput = useRef<ComponentRef<typeof TextInput>>(null);
  // Starts as 'loading' rather than being set in the effect, so there's no extra render.
  const [lookup, setLookup] = useState<ProductLookup | null>(barcode ? { kind: 'loading' } : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // In edit mode, load the item and fill in the form with it.
  useEffect(() => {
    if (!id) return;
    let active = true;
    getItem(id)
      .then((item) => {
        if (!active) return;
        setOriginal(item);
        setName(item.name);
        // Picking a food sets the name to the food's name and renaming clears the pick,
        // so a linked item's name is the food's name. (The subtitle isn't in ItemRead.)
        setPicked(
          item.foodkeeper_id
            ? { id: item.foodkeeper_id, name: item.name, subtitle: null, category: null }
            : null,
        );
        setLocation(item.location);
        setQuantity(String(roundAmount(item.quantity)));
        setUnit(item.unit ?? '');
        // Only a date the user set goes in the field; an estimate is shown as a hint.
        const ownDate = item.expiry_estimated ? null : item.expires_on;
        setExpiry(ownDate ? parseLocalDate(ownDate) : null);
      })
      .catch((e: unknown) => {
        console.warn('Loading item failed:', e);
        if (active) setError(loadErrorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [id]);

  // From a scan: look up the product and use its name, unless the user already typed one.
  useEffect(() => {
    if (!barcode) return;
    let active = true;
    getProduct(barcode)
      .then((product) => {
        if (!active) return;
        setLookup({ kind: 'found', product });
        if (product.name) setName((typed) => typed || (product.name ?? ''));
      })
      .catch((e: unknown) => {
        if (!active) return;
        if (!(e instanceof ApiError && e.status === 404)) console.warn('Product lookup failed:', e);
        setLookup({ kind: 'failed', message: lookupFailedMessage(e) });
      });
    return () => {
      active = false;
    };
  }, [barcode]);

  // The "Used some" amount is near the bottom, where the keyboard would cover it, so scroll
  // down when the keyboard opens for it. On iOS that's "will show", so the form moves
  // together with the keyboard; "did show" comes after it and made a second jump. Android
  // has no "will show", but there the ScrollView shrinks, which calls its onLayout.
  const showUsedInput = useCallback(() => {
    if (usedInput.current?.isFocused()) scrollView.current?.scrollToEnd();
  }, []);

  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardWillShow', showUsedInput);
    return () => subscription.remove();
  }, [showUsedInput]);

  const changeName = (text: string) => {
    setName(text);
    setPicked(null);
  };

  // The form's ScrollView keeps the keyboard open when a button is tapped (see
  // keyboardShouldPersistTaps), so anything that ends the typing closes it itself.
  const pickFood = (food: FoodSuggestion) => {
    Keyboard.dismiss();
    setName(food.name);
    setPicked(food);
  };

  const pickLocation = (next: Location) => {
    Keyboard.dismiss();
    setLocation(next);
  };

  // newQuantity is set by "Used some"; any other edits on the form are saved with it.
  const handleSave = async (newQuantity?: number) => {
    Keyboard.dismiss(); // so it can't cover an error message
    const amount = newQuantity ?? parseAmount(quantity);
    if (!name.trim()) return setError('Enter a name.');
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_QUANTITY) {
      return setError('Enter a quantity above 0.');
    }

    setError(null);
    setSaving(true); // also disables Save, so a double tap can't add the item twice
    try {
      if (original) {
        const changes = editChanges(original, {
          name: name.trim(),
          location,
          category,
          quantity: amount,
          unit: unit.trim() || null,
          expires_on: expiry ? toIsoDate(expiry) : null,
          foodkeeper_id: picked?.id ?? null,
        });
        if (Object.keys(changes).length > 0) await updateItem(original.id, changes);
        router.back();
        return;
      }
      await createItem({
        name: name.trim(),
        location,
        quantity: amount,
        ...(unit.trim() && { unit: unit.trim() }),
        ...(expiry && { expires_on: toIsoDate(expiry) }),
        ...(picked && { foodkeeper_id: picked.id }),
        // Sent even when the lookup failed: the server tries once more, and if that fails
        // too, it saves the item without the barcode.
        ...(barcode && { barcode }),
      });
      // My Food reloads when it regains focus, so the new item shows up there.
      router.back();
    } catch (e) {
      console.warn('Saving item failed:', e);
      setError(requestErrorMessage(e));
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!original) return;
    setError(null);
    setSaving(true);
    try {
      await deleteItem(original.id);
      router.back();
    } catch (e) {
      console.warn('Deleting item failed:', e);
      setError(requestErrorMessage(e, 'delete'));
      setSaving(false);
    }
  };

  // "Used it all", "Threw it away" and "Delete" all remove the item for now. Recording
  // which one happened (for waste stats) needs a schema change; see docs/frontend-notes.md.
  const confirmRemove = (action: string, message = 'It will be removed from your kitchen.') => {
    if (!original) return;
    Alert.alert(`Remove ${original.name}?`, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: action, style: 'destructive', onPress: handleDelete },
    ]);
  };

  // Subtracts from the quantity on the form. Using all of it (or more) removes the item, but
  // asks first: it may be a typo, such as 20 for 2.
  const handleUseSome = () => {
    const amount = parseAmount(used);
    if (!Number.isFinite(amount) || amount <= 0) return setError('Enter how much you used.');
    // Rounded so 0.3 - 0.1 doesn't leave 0.19999999999999998 behind.
    const left = roundAmount(parseAmount(quantity) - amount);
    if (left <= 0) {
      const have = [quantity.trim(), unit.trim()].filter(Boolean).join(' ');
      const message =
        left < 0
          ? `You entered ${used.trim()}, but only have ${have}. Removing it takes it out of your kitchen.`
          : `That's all you have (${have}). It will be removed from your kitchen.`;
      return confirmRemove('Used it all', message);
    }
    void handleSave(left);
  };

  const removalActions = [
    { label: 'Used some', onPress: () => setUsingSome((open) => !open), on: usingSome },
    { label: 'Used it all', onPress: () => confirmRemove('Used it all'), on: false },
    { label: 'Threw it away', onPress: () => confirmRemove('Threw it away'), on: false },
  ];

  const onPickDate = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type !== 'set' || !date) return;
    setExpiry(date);
    // Close the iOS calendar once a day is tapped. Its month/year wheel can report a change
    // too, but keeps the day number, so the calendar stays open while choosing a month.
    if (date.getDate() !== (expiry ?? localToday()).getDate()) setShowIosPicker(false);
  };

  // Android shows the picker as a system dialog, opened imperatively. iOS has no dialog,
  // so the calendar is shown inline under the field and the field toggles it.
  const openPicker = () => {
    Keyboard.dismiss();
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

  // An estimate isn't put in the date field (saving it would turn it into the user's own
  // date), so it's shown as the field's placeholder instead.
  const estimate =
    original?.expiry_estimated && original.expires_on ? parseLocalDate(original.expires_on) : null;

  // Mirrors when the server works the category out again (see editChanges).
  const recategorizes =
    original !== null &&
    (name.trim() !== original.name || (picked?.id ?? null) !== original.foodkeeper_id);

  const header = (
    <View style={styles.header}>
      <ModalStatusBar />
      <Text style={styles.title}>{editing ? 'Edit food' : 'Add food'}</Text>
      <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={8}>
        <Text style={styles.cancel}>Cancel</Text>
      </Pressable>
    </View>
  );

  const contentStyle = [
    styles.content,
    // An iOS modal is a card that already starts below the status bar; on Android it
    // covers the whole screen, so it needs the top inset.
    { paddingTop: (Platform.OS === 'ios' ? 0 : insets.top) + 16 },
  ];

  if (editing && !original) {
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={contentStyle}>
        {header}
        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </ScrollView>
    );
  }

  return (
    // Android doesn't shrink the screen for the keyboard, so this does. Not on iOS, where it
    // misjudges the height inside a modal; the ScrollView handles it there.
    <KeyboardAvoidingView
      style={styles.grow}
      behavior={Platform.OS === 'android' ? 'padding' : undefined}
    >
      <ScrollView
        ref={scrollView}
        style={styles.scroll}
        contentContainerStyle={contentStyle}
        // Without this, the first tap on Save only closes the keyboard.
        keyboardShouldPersistTaps="handled"
        // Scrolling closes the keyboard. The iPhone number pad has no Done key to do it.
        keyboardDismissMode="on-drag"
        // Leaves room to scroll the last fields above the keyboard (iOS; Android: see above).
        automaticallyAdjustKeyboardInsets
        onLayout={showUsedInput}
      >
        {header}

        {lookup?.kind === 'loading' && <Text style={styles.hint}>Looking up product…</Text>}
        {lookup?.kind === 'found' && (
          <View style={styles.matched}>
            <Icon name="barcode" size={18} color={colors.accent} />
            <Text style={styles.matchedText} numberOfLines={2}>
              Scanned: {productLabel(lookup.product) || barcode}
            </Text>
          </View>
        )}
        {lookup?.kind === 'failed' && (
          <Text style={[styles.hint, styles.caution]}>{lookup.message}</Text>
        )}

        <Text style={styles.label}>Name</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Greek yogurt"
          placeholderTextColor={colors.textFaint}
          value={name}
          onChangeText={changeName}
          editable={!saving}
          // Not after a scan: the name is about to be filled in from the product, so the
          // keyboard would only pop up and get in the way.
          autoFocus={!editing && !barcode}
          returnKeyType="done"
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
              onPress={() => pickLocation(loc)}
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

        {original && (
          <>
            <Text style={styles.label}>Category</Text>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                setPickingCategory((open) => !open);
              }}
              disabled={saving}
              style={styles.input}
              accessibilityRole="button"
              accessibilityLabel="Category"
              accessibilityState={{ expanded: pickingCategory }}
            >
              <Text style={styles.dateText}>
                {category
                  ? categoryLabel(category)
                  : recategorizes
                    ? 'Automatic, from the name'
                    : categoryLabel(original.category)}
              </Text>
            </Pressable>
            {pickingCategory && (
              <>
                <Chips
                  single
                  options={categoryOptions}
                  selected={category ? [category] : recategorizes ? [] : [original.category]}
                  onToggle={(value) => {
                    setCategory(value);
                    setPickingCategory(false);
                  }}
                  disabled={saving}
                />
                <Text style={styles.hint}>
                  If you set a diet, recipes can use the category to decide whether this fits it.
                </Text>
              </>
            )}
          </>
        )}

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
              {expiry
                ? formatDate(expiry)
                : estimate
                  ? `Estimated: ${formatDate(estimate)}`
                  : 'Pick a date'}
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
            themeVariant={scheme}
            accentColor={colors.accent}
          />
        )}
        {!expiry && estimate && (
          <Text style={styles.hint}>This is our estimate. Pick a date to set your own.</Text>
        )}
        {!expiry &&
          !editing &&
          (newEstimate.kind === 'loading' ? (
            <Text style={styles.hint}>Estimating…</Text>
          ) : newEstimate.kind === 'none' && foods.length > 0 ? (
            // Often a half-typed word, so no warning yet.
            <Text style={styles.hint}>Pick a match above to get an estimate, or add a date.</Text>
          ) : newEstimate.kind === 'none' ? (
            <Text style={[styles.hint, styles.caution]}>
              We can&apos;t estimate this in the {location}. Check the package for a date.
            </Text>
          ) : newEstimate.kind === 'date' ? (
            <Text style={styles.hint}>
              Leave it blank and we&apos;ll use our estimate:{' '}
              {formatDate(parseLocalDate(newEstimate.date))}.
            </Text>
          ) : (
            <Text style={styles.hint}>Leave it blank and we&apos;ll estimate it for you.</Text>
          ))}

        {error && (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        )}

        <Pressable
          // Not onPress={handleSave}: onPress passes the press event as the first argument,
          // which handleSave would take for a new quantity.
          onPress={() => handleSave()}
          disabled={saving}
          style={({ pressed }) => [styles.button, (pressed || saving) && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Save'}</Text>
        </Pressable>

        {editing && (
          <>
            <Text style={styles.label}>Used or thrown away?</Text>
            <View style={styles.segments}>
              {removalActions.map((action) => (
                <Pressable
                  key={action.label}
                  onPress={action.onPress}
                  disabled={saving}
                  style={[styles.segment, action.on && styles.segmentOn]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.actionText, action.on && styles.segmentTextOn]}>
                    {action.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            {usingSome && (
              <View
                style={styles.row}
                // Only if the keyboard is already open; otherwise opening it does the scroll.
                onLayout={() => {
                  if (Keyboard.isVisible()) scrollView.current?.scrollToEnd();
                }}
              >
                <TextInput
                  ref={usedInput}
                  style={[styles.input, styles.grow]}
                  keyboardType="decimal-pad"
                  placeholder={unit.trim() ? `Amount used (${unit.trim()})` : 'Amount used'}
                  placeholderTextColor={colors.textFaint}
                  value={used}
                  onChangeText={setUsed}
                  editable={!saving}
                  autoFocus
                />
                <Pressable
                  onPress={handleUseSome}
                  disabled={saving}
                  accessibilityRole="button"
                  hitSlop={8}
                >
                  <Text style={styles.cancel}>Subtract</Text>
                </Pressable>
              </View>
            )}
          </>
        )}

        {editing && (
          <Pressable
            onPress={() => confirmRemove('Delete')}
            disabled={saving}
            style={({ pressed }) => [styles.deleteButton, (pressed || saving) && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.deleteText}>Delete</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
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
  grow: { flex: 1 },
  actionText: { color: t.colors.text, fontSize: 14, fontWeight: '600' },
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
    backgroundColor: t.colors.accentFill,
    borderRadius: t.radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: t.spacing.md,
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
  deleteButton: { paddingVertical: 15, alignItems: 'center' },
  deleteText: { color: t.colors.danger, fontSize: 16, fontWeight: '700' },
}));

// category: null means it wasn't picked on the form.
type EditValues = Required<Omit<ItemUpdate, 'category'>> & { category: Category | null };

// The PATCH body: only the fields that differ from the loaded item. Leaving expires_on
// out when it's unchanged matters most: sending an estimate back would mark it as the
// user's own date, and the item would never be re-estimated again.
function editChanges(original: Item, form: EditValues): ItemUpdate {
  const changes: ItemUpdate = {};
  if (form.name !== original.name) changes.name = form.name;
  if (form.location !== original.location) changes.location = form.location;
  if (form.quantity !== original.quantity) changes.quantity = form.quantity;
  if (form.unit !== original.unit) changes.unit = form.unit;
  const ownDate = original.expiry_estimated ? null : original.expires_on;
  if (form.expires_on !== ownDate) changes.expires_on = form.expires_on;
  // Resent with a rename, since a new name without it unlinks the food on the server.
  if (form.foodkeeper_id !== original.foodkeeper_id || changes.name) {
    changes.foodkeeper_id = form.foodkeeper_id;
  }
  // A new name or food makes the server work the category out again, so a picked one is sent
  // then even if it's the same as before.
  const recategorizes = changes.name !== undefined || changes.foodkeeper_id !== undefined;
  if (form.category && (form.category !== original.category || recategorizes)) {
    changes.category = form.category;
  }
  return changes;
}
