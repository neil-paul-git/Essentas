import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Placeholder login: the fields accept text but nothing is checked yet.
// "Log in" replaces this screen with the tabs, so Back doesn't return here.
export default function LoginScreen() {
  const styles = useStyles();
  const { colors } = useTheme();

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.brand}>
        <Text style={styles.logo}>Essentas</Text>
        <Text style={styles.tagline}>Use what you have. Waste less.</Text>
      </View>

      <View style={styles.form}>
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.textFaint}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={colors.textFaint}
          secureTextEntry
          autoComplete="password"
        />
        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          onPress={() => router.replace('/home')}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Log in</Text>
        </Pressable>
        <Text style={styles.link}>Forgot password?</Text>
      </View>

      <Text style={styles.footer}>
        New here? <Text style={styles.footerLink}>Create an account</Text>
      </Text>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.background,
    paddingHorizontal: t.spacing.xl,
    justifyContent: 'center',
    gap: t.spacing.xxl,
  },
  brand: { gap: t.spacing.sm },
  logo: { color: t.colors.text, fontSize: 36, fontWeight: '800', letterSpacing: -1 },
  tagline: { color: t.colors.textMuted, fontSize: 16 },
  form: { gap: t.spacing.md },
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
  button: {
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: t.spacing.sm,
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
  link: { color: t.colors.textMuted, fontSize: 14, textAlign: 'center', marginTop: t.spacing.sm },
  footer: { color: t.colors.textMuted, fontSize: 14, textAlign: 'center' },
  footerLink: { color: t.colors.accent, fontWeight: '600' },
}));
