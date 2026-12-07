import { Text, View } from 'react-native';

import { FoodRow } from '@/components/FoodRow';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { dummyItems } from '@/data/dummy';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Inventory list, soonest expiry first. The search bar is a placeholder for
// search/filter/sort (GET /items?q=&sort=&location=), see docs/frontend-notes.md.
export default function FoodScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const items = [...dummyItems].sort((a, b) => (a.expires_on ?? '').localeCompare(b.expires_on ?? ''));

  return (
    <Screen title="My Food" subtitle={`${items.length} items in your kitchen`}>
      <View style={styles.search}>
        <Icon name="search" size={18} color={colors.textFaint} />
        <Text style={styles.searchText}>Search your food</Text>
      </View>

      {items.map((item) => (
        <FoodRow key={item.id} item={item} />
      ))}

      <Text style={styles.disclaimer}>
        Expiry dates are estimates. Food can spoil early, so check it before eating.
      </Text>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    paddingHorizontal: t.spacing.md,
    paddingVertical: 12,
    marginBottom: t.spacing.xs,
  },
  searchText: { color: t.colors.textFaint, fontSize: 15 },
  disclaimer: {
    color: t.colors.textFaint,
    fontSize: 12,
    textAlign: 'center',
    marginTop: t.spacing.lg,
  },
}));
