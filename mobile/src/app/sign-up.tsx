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
import { isValidPassword } from '@/auth/password';
import { PasswordChecklist } from '@/components/PasswordChecklist';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Create an account with email and password. Like login, success doesn't navigate: Supabase
// returns a session and the guards in app/_layout.tsx show the tabs. If Supabase wants the
// email confirmed first there's no session yet, so this says to check the inbox.
export default function SignUpScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);

  async function handleSignUp() {
    // Checked in order, so the user sees the first thing to fix.
    if (!email.trim()) return setError('Enter your email.');
    if (!isValidPassword(password)) return setError('Your password doesn’t meet the rules below.');
    // A typo here would leave the user unable to log in without a reset.
    if (password !== confirm) return setError('Passwords don’t match.');

    setError(null);
    setSubmitting(true);
    const result = await signUp(email.trim(), password);
    if (result.kind === 'signed_in') return; // this screen is about to go away
    if (result.kind === 'error') setError(result.message);
    else setConfirmSent(true);
    setSubmitting(false);
  }

  // Reached from the login screen, so Back normally returns there.
  function goToLogin() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  if (confirmSent) {
    return (
      <ScrollView style={styles.flex} contentContainerStyle={styles.container}>
        <View style={styles.brand}>
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.tagline}>
            We sent a link to {email.trim()}. Tap it to confirm your account, then log in.
          </Text>
          {/* Supabase doesn't report a taken email here, so nobody can test who has an account. */}
          <Text style={styles.hint}>
            Nothing there? Check your spam folder. If you already have an account, just log in.
          </Text>
        </View>
        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          onPress={goToLogin}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Go to log in</Text>
        </Pressable>
      </ScrollView>
    );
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

          <PasswordChecklist password={password} />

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
  hint: { color: t.colors.textMuted, fontSize: 14 },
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
  error: { color: t.colors.danger, fontSize: 14 },
  button: {
    backgroundColor: t.colors.accentFill,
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
