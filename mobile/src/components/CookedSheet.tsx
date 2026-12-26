import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ApiError, consumeItems, listItems, type RecipeSuggestion } from '@/api/client';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { collectUses, cookedRows, usesItUp, type CookedRow } from '@/recipes/cooked';
import { formatAmount } from '@/recipes/format';
import { setCookStatus } from '@/recipes/store';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

type Props = { recipe: RecipeSuggestion; visible: boolean; onClose: () => void };

// Confirms what a cooked recipe used before subtracting it. Nothing is subtracted silently:
// the amounts are filled in, some are the AI's estimates, and each can be changed or cleared.
export function CookedSheet({ recipe, visible, onClose }: Props) {
  const [saving, setSaving] = useState(false);
  // Closing mid-request would hide whether it worked.
  const close = () => {
    if (!saving) onClose();
  };
  return (
    <BottomSheet visible={visible} onClose={close}>
      <CookedForm
        recipe={recipe}
        saving={saving}
        setSaving={setSaving}
        onCancel={close}
        onDone={onClose}
      />
    </BottomSheet>
  );
}

type FormProps = {
  recipe: RecipeSuggestion;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onCancel: () => void;
  onDone: () => void;
};

function CookedForm({ recipe, saving, setSaving, onCancel, onDone }: FormProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [rows, setRows] = useState<CookedRow[] | null>(null); // null while loading
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Each change loads the inventory again. blank: leave every amount empty.
  const [request, setRequest] = useState({ blank: false });
  // The last try got no answer, so it may have gone through.
  const [unsure, setUnsure] = useState(false);

  useEffect(() => {
    let active = true;
    listItems()
      .then((items) => {
        if (active) setRows(cookedRows(recipe, items, request));
      })
      .catch((e: unknown) => {
        console.warn('Loading food for a cooked recipe failed:', e);
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [recipe, request]);

  const reload = (blank: boolean) => {
    setRows(null);
    setLoadFailed(false);
    setRequest({ blank });
  };

  const setText = (index: number, text: string) => {
    setRows((current) => current?.map((row, i) => (i === index ? { ...row, text } : row)) ?? null);
  };

  const confirm = async () => {
    if (!rows) return;
    Keyboard.dismiss(); // so it can't cover an error message
    const result = collectUses(rows);
    if ('error' in result) return setError(result.error);

    setError(null);
    setSaving(true); // also disables the button, so a double tap can't send it twice
    try {
      await consumeItems(result.uses);
      setCookStatus(recipe, 'cooked');
      setSaving(false);
      onDone();
    } catch (e) {
      console.warn('Subtracting a cooked recipe failed:', e);
      setSaving(false);
      const status = e instanceof ApiError ? e.status : undefined;
      if (status === 404 || status === 409) {
        // The server subtracted nothing this time. After a try without an answer, the
        // likely reason is that the first one worked, so don't offer the amounts again.
        setError(
          unsure
            ? 'Your last try probably went through, so the amounts are cleared. Check what you have left.'
            : 'Your food changed in the meantime. Check the amounts and try again.',
        );
        reload(unsure);
      } else if (status === undefined || status >= 500) {
        setUnsure(true);
        setCookStatus(recipe, 'unsure');
        setError("Couldn't confirm it was saved. Check your connection and try again.");
      } else {
        setError(errorMessage(e));
      }
    }
  };

  return (
    <>
      <View style={styles.header}>
        <Pressable
          onPress={onCancel}
          disabled={saving}
          style={({ pressed }) => [styles.round, (pressed || saving) && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          hitSlop={8}
        >
          <Icon name="close" size={18} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>What did you use?</Text>
        <Pressable
          onPress={confirm}
          disabled={saving || !rows}
          style={({ pressed }) => [
            styles.round,
            styles.confirm,
            (pressed || saving || !rows) && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Subtract from my food"
          accessibilityState={{ busy: saving }}
          hitSlop={8}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.onAccent} />
          ) : (
            <Icon name="check" size={18} color={colors.onAccent} />
          )}
        </Pressable>
      </View>
      <Text style={styles.hint}>
        For {recipe.servings} {recipe.servings === 1 ? 'serving' : 'servings'}. Clear an amount to
        leave that food as it is.
      </Text>

      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}

      {loadFailed ? (
        <View style={styles.status}>
          <Text style={styles.hint}>Couldn&apos;t load your food.</Text>
          <Pressable
            onPress={() => reload(request.blank)}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Text style={styles.link}>Retry</Text>
          </Pressable>
        </View>
      ) : !rows ? (
        <ActivityIndicator style={styles.status} color={colors.accent} />
      ) : (
        // Without "handled", the first tap on a field's neighbour only closes the keyboard.
        <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
          {rows.map((row, index) => (
            <Row
              key={row.use.item_id}
              row={row}
              disabled={saving}
              onChange={(text) => setText(index, text)}
            />
          ))}
        </ScrollView>
      )}
    </>
  );
}

type RowProps = { row: CookedRow; disabled: boolean; onChange: (text: string) => void };

function Row({ row, disabled, onChange }: RowProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { use, item, unitChanged, text } = row;

  if (!item) {
    return (
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text style={[styles.name, styles.gone]}>{use.name}</Text>
          <Text style={styles.hint}>No longer in your kitchen</Text>
        </View>
      </View>
    );
  }

  let note: string | null = null;
  if (unitChanged) note = 'You changed its unit. Enter how much you used.';
  else if (!text.trim()) note = "Won't be subtracted";
  else if (usesItUp(row)) note = 'Uses it up';
  else if (use.approximate) note = '≈ Estimate, check this';

  return (
    <View style={styles.row}>
      <View style={styles.grow}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.hint}>You have {formatAmount(item.quantity, item.unit)}</Text>
        {note && <Text style={styles.note}>{note}</Text>}
      </View>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={onChange}
        editable={!disabled}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={colors.textFaint}
        selectTextOnFocus
        maxLength={10}
        accessibilityLabel={`Amount of ${item.name} used${item.unit ? `, in ${item.unit}` : ''}`}
      />
      <Text style={styles.unit} numberOfLines={1}>
        {item.unit ?? ''}
      </Text>
    </View>
  );
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Your session has expired. Sign out and sign in again.';
  }
  if (error instanceof ApiError && error.status === 429) {
    return 'Too many requests. Try again in a minute.';
  }
  if (error instanceof ApiError && error.status === 422) {
    return 'Some amounts look wrong. Check them and try again.';
  }
  return "Couldn't subtract these. Try again in a moment.";
}

const useStyles = makeStyles((t) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  title: {
    flex: 1,
    color: t.colors.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.border,
  },
  confirm: { backgroundColor: t.colors.accent },
  pressed: { opacity: 0.6 },
  hint: { color: t.colors.textMuted, fontSize: 13 },
  note: { color: t.colors.caution, fontSize: 13 },
  error: { color: t.colors.danger, fontSize: 14 },
  link: { color: t.colors.accent, fontSize: 15, fontWeight: '700' },
  status: { alignItems: 'center', gap: t.spacing.md, paddingVertical: t.spacing.xl },
  // Shrinks (and scrolls) instead of pushing the header off a small screen.
  list: { flexGrow: 0, flexShrink: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    paddingVertical: t.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  grow: { flex: 1, gap: 2 },
  name: { color: t.colors.text, fontSize: 16 },
  gone: { color: t.colors.textFaint },
  input: {
    width: 84,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.md,
    paddingHorizontal: t.spacing.md,
    paddingVertical: 10,
    color: t.colors.text,
    fontSize: 16,
    textAlign: 'right',
  },
  unit: { width: 48, color: t.colors.textMuted, fontSize: 14 },
}));
