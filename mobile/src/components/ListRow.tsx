import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

type Props = {
  icon: IconName;
  label: string;
  value?: string; // shown at the end of the row
  trailing?: ReactNode; // a control at the end of the row, instead of a value
  onPress?: () => void; // without it the row only shows something, and has no chevron
  destructive?: boolean;
  last?: boolean; // hides the divider under the last row of a group
};

// A settings-style row: icon, label, chevron. Wrap several in <ListGroup>.
export function ListRow(props: Props) {
  const { icon, label, value, trailing, onPress, destructive, last } = props;
  const styles = useStyles();
  const { colors } = useTheme();
  const color = destructive ? colors.danger : colors.text;

  const content = (
    <>
      <Icon name={icon} size={20} color={destructive ? colors.danger : colors.textMuted} />
      <View style={[styles.labelWrap, !last && styles.divider]}>
        <Text style={[styles.label, { color }]}>{label}</Text>
        <View style={styles.trailing}>
          {value && (
            <Text style={styles.value} numberOfLines={1}>
              {value}
            </Text>
          )}
          {trailing && <View style={styles.control}>{trailing}</View>}
          {onPress && !destructive && <Icon name="chevron" size={18} color={colors.textFaint} />}
        </View>
      </View>
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      {content}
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
    gap: t.spacing.md,
    paddingVertical: 14,
    paddingRight: t.spacing.lg,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.border },
  label: { fontSize: 16 },
  // Shrinks, so a long value (an email address) is cut short instead of pushing the label out.
  trailing: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, flexShrink: 1 },
  value: { color: t.colors.textMuted, fontSize: 16, flexShrink: 1 },
  // Reaches into the row's padding, so a row with a control is as tall as the others.
  control: { marginVertical: -8 },
}));
