import { Pressable, Text, View } from 'react-native';

import type { Category, Item } from '@/api/client';
import { Icon, type IconName } from '@/components/Icon';
import { categoryEmojis } from '@/inventory/categories';
import { expiryLabel, expiryStatus } from '@/inventory/expiry';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// 15 categories, 7 food icons: the closest match until there are more icons.
const categoryIcons: Record<Category, IconName> = {
  dairy_eggs: 'dairy',
  meat_poultry: 'meat',
  seafood: 'seafood',
  fruit: 'produce',
  vegetables: 'produce',
  bakery: 'bakery',
  grains_pasta: 'bakery',
  plant_protein: 'produce',
  condiments_canned: 'leftovers',
  drinks: 'drinks',
  prepared: 'leftovers',
  frozen: 'leftovers',
  snacks: 'bakery',
  pantry_baking: 'bakery',
  other: 'food',
};

// "1.5 kg", "2", "1 bag". Rounding hides float noise such as 0.30000000000000004.
function quantityText(item: Item): string {
  const amount = String(Math.round(item.quantity * 100) / 100);
  return item.unit ? `${amount} ${item.unit}` : amount;
}

type Props = {
  item: Item;
  onPress?: () => void;
  emoji?: boolean; // the category's emoji in the tile instead of an icon
};

// One inventory item: icon tile, name, quantity and location, and an expiry label.
export function FoodRow({ item, onPress, emoji }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const status = expiryStatus(item);
  const statusColor =
    status === 'expired' ? colors.danger : status === 'soon' ? colors.caution : colors.textMuted;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      <View style={styles.tile}>
        {emoji ? (
          // Decoration: hidden from screen readers, and kept at a size that fits the tile.
          <Text style={styles.emoji} allowFontScaling={false} aria-hidden>
            {categoryEmojis[item.category]}
          </Text>
        ) : (
          <Icon name={categoryIcons[item.category]} size={22} color={colors.accent} />
        )}
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.meta}>
          {quantityText(item)} · {item.location}
        </Text>
      </View>
      <Text style={[styles.expiry, { color: statusColor }]}>{expiryLabel(item)}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    padding: t.spacing.md,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  pressed: { opacity: 0.7 },
  tile: {
    width: 44,
    height: 44,
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 24 },
  body: { flex: 1, gap: 2 },
  name: { color: t.colors.text, fontSize: 16, fontWeight: '600' },
  meta: { color: t.colors.textMuted, fontSize: 13, textTransform: 'capitalize' },
  expiry: { fontSize: 13, fontWeight: '600' },
}));
