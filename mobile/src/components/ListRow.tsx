import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

type Props = {
  icon: IconName;
  label: string;
  value?: string; // current setting, shown before the chevron
  onPress?: () => void;
  destructive?: boolean;
  last?: boolean; // hides the divider under the last row of a group
};

// A settings-style row: icon, label, chevron. Wrap several in <ListGroup>.
export function ListRow({ icon, label, value, onPress, destructive, last }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const color = destructive ? colors.danger : colors.text;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <Icon name={icon} size={20} color={destructive ? colors.danger : colors.textMuted} />
      <View style={[styles.labelWrap, !last && styles.divider]}>
        <Text style={[styles.label, { color }]}>{label}</Text>
        <View style={styles.trailing}>
          {value && <Text style={styles.value}>{value}</Text>}
          {!destructive && <Icon name="chevron" size={18} color={colors.textFaint} />}
        </View>
      </View>
    </Pressable>
  );
}

export function ListGroup({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.group}>{children}</View>;
}

const useStyles = makeStyles((t) => ({
  group: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, paddingLeft: t.spacing.lg },
  pressed: { backgroundColor: t.colors.surfaceRaised },
  labelWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingRight: t.spacing.lg,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.border },
  label: { fontSize: 16 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs },
  value: { color: t.colors.textMuted, fontSize: 16 },
}));
