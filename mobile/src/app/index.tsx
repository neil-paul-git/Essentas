import { Link } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Email/password sign-in through Supabase. On success there's no navigation here: the
// session changes and the guards in app/_layout.tsx swap this screen for the tabs.
export default function LoginScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSignIn() {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    const message = await signIn(email.trim(), password);
    // On success this screen unmounts, so only touch state on failure.
    if (message) {
      setError(message);
      setSubmitting(false);
    }
  }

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
          value={email}
          onChangeText={setEmail}
          editable={!submitting}
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={colors.textFaint}
          secureTextEntry
          autoComplete="password"
          value={password}
          onChangeText={setPassword}
          editable={!submitting}
          returnKeyType="go"
          onSubmitEditing={handleSignIn}
        />
        {error && (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        )}
        <Pressable
          style={({ pressed }) => [styles.button, (pressed || submitting) && styles.pressed]}
          onPress={handleSignIn}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityState={{ busy: submitting }}
        >
          {submitting ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <Text style={styles.buttonText}>Log in</Text>
          )}
        </Pressable>
        {/* asChild makes the Pressable the touch target, so hitSlop enlarges it. */}
        <Link href="/forgot-password" asChild>
          <Pressable hitSlop={12} accessibilityRole="link" style={styles.linkRow}>
            <Text style={styles.link}>Forgot password?</Text>
          </Pressable>
        </Link>
      </View>

      <Text style={styles.footer}>
        New here?{' '}
        <Link href="/sign-up" style={styles.footerLink} accessibilityRole="link">
          Create an account
        </Link>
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
    backgroundColor: t.colors.accentFill,
    borderRadius: t.radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: t.spacing.sm,
  },
  pressed: { opacity: 0.8 },
  error: { color: t.colors.danger, fontSize: 14 },
  buttonText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
  linkRow: { alignSelf: 'center', marginTop: t.spacing.sm },
  link: { color: t.colors.accent, fontSize: 14, fontWeight: '600' },
  footer: { color: t.colors.textMuted, fontSize: 14, textAlign: 'center' },
  footerLink: { color: t.colors.accent, fontWeight: '600' },
}));
