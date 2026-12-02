import { Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { expiryStatus, expiryText, type DummyItem } from '@/data/dummy';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// One inventory item: icon tile, name, quantity and location, and an expiry label.
export function FoodRow({ item }: { item: DummyItem }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const status = expiryStatus(item.expiresInDays);
  const statusColor =
    status === 'expired' ? colors.danger : status === 'soon' ? colors.caution : colors.textMuted;

  return (
    <View style={styles.row}>
      <View style={styles.tile}>
        <Icon name={item.icon} size={22} color={colors.accent} />
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.meta}>
          {item.quantity} · {item.location}
        </Text>
      </View>
      <Text style={[styles.expiry, { color: statusColor }]}>{expiryText(item.expiresInDays)}</Text>
    </View>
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
  tile: {
    width: 44,
    height: 44,
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 2 },
  name: { color: t.colors.text, fontSize: 16, fontWeight: '600' },
  meta: { color: t.colors.textMuted, fontSize: 13, textTransform: 'capitalize' },
  expiry: { fontSize: 13, fontWeight: '600' },
}));
