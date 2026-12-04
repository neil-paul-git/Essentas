import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { isValidPassword, PASSWORD_RULES } from '@/auth/password';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Create an account with email and password. Like login, success doesn't navigate: Supabase
// returns a session (email confirmation is off), and the guards in app/_layout.tsx show the tabs.
export default function SignUpScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSignUp() {
    // Checked in order, so the user sees the first thing to fix.
    if (!email.trim()) return setError('Enter your email.');
    if (!isValidPassword(password)) return setError('Your password doesn’t meet the rules below.');
    // There's no "forgot password" yet, so catching a typo here matters.
    if (password !== confirm) return setError('Passwords don’t match.');

    setError(null);
    setSubmitting(true);
    const message = await signUp(email.trim(), password);
    if (message) {
      setError(message);
      setSubmitting(false);
    }
  }

  // Reached from the login screen, so Back normally returns there.
  function goToLogin() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <Text style={styles.title}>Create account</Text>
          <Text style={styles.tagline}>Start tracking what’s in your kitchen.</Text>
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
            autoComplete="new-password"
            textContentType="newPassword"
            value={password}
            onChangeText={setPassword}
            editable={!submitting}
          />
          <TextInput
            style={styles.input}
            placeholder="Confirm password"
            placeholderTextColor={colors.textFaint}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            value={confirm}
            onChangeText={setConfirm}
            editable={!submitting}
            returnKeyType="go"
            onSubmitEditing={handleSignUp}
          />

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

          {error && (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          )}
          <Pressable
            style={({ pressed }) => [styles.button, (pressed || submitting) && styles.pressed]}
            onPress={handleSignUp}
            disabled={submitting}
            accessibilityRole="button"
            accessibilityState={{ busy: submitting }}
          >
            {submitting ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <Text style={styles.buttonText}>Create account</Text>
            )}
          </Pressable>
        </View>

        <Text style={styles.footer}>
          Already have an account?{' '}
          <Text style={styles.footerLink} onPress={goToLogin} accessibilityRole="link">
            Log in
          </Text>
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1, backgroundColor: t.colors.background },
  container: {
    flexGrow: 1,
    paddingHorizontal: t.spacing.xl,
    paddingVertical: t.spacing.xxl,
    justifyContent: 'center',
    gap: t.spacing.xxl,
  },
  brand: { gap: t.spacing.sm },
  title: { color: t.colors.text, fontSize: 32, fontWeight: '800', letterSpacing: -1 },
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
  rules: { gap: t.spacing.xs },
  rule: { color: t.colors.textMuted, fontSize: 14 },
  ruleMet: { color: t.colors.accent },
  error: { color: t.colors.danger, fontSize: 14 },
  button: {
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: t.spacing.sm,
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: t.colors.onAccent, fontSize: 16, fontWeight: '700' },
  footer: { color: t.colors.textMuted, fontSize: 14, textAlign: 'center' },
  footerLink: { color: t.colors.accent, fontWeight: '600' },
}));
