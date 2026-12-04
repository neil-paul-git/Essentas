import { Text, View } from 'react-native';

import { PASSWORD_RULES } from '@/auth/password';
import { makeStyles } from '@/theme/ThemeProvider';

// Live checklist of the password rules, ticking each one off as the user types.
// Shared by sign-up and password reset so the two screens can't drift apart.
export function PasswordChecklist({ password }: { password: string }) {
  const styles = useStyles();

  return (
    <View style={styles.rules} accessibilityLabel="Password rules">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <Text
            key={rule.label}
            style={[styles.rule, met && styles.ruleMet]}
            accessibilityLabel={`${rule.label}: ${met ? 'met' : 'not met'}`}
          >
            {met ? '✓' : '○'} {rule.label}
          </Text>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  rules: { gap: t.spacing.xs },
  rule: { color: t.colors.textMuted, fontSize: 14 },
  ruleMet: { color: t.colors.accent },
}));
