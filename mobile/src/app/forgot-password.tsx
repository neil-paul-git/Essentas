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

// Password reset in two steps: email a code, then enter the code plus a new password.
// A typed code instead of an email link avoids deep links, which are awkward in Expo Go.
// Success doesn't navigate: AuthProvider signs the user in and the guards show the tabs.
export default function ForgotPasswordScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { requestPasswordReset, resetPassword } = useAuth();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function sendCode(resend = false) {
    if (!email.trim()) return setError('Enter your email.');
    setError(null);
    setSubmitting(true);
    const message = await requestPasswordReset(email.trim());
    setSubmitting(false);
    if (message) return setError(message);
    setStep('code');
    // Same wording whether or not the account exists (Supabase doesn't tell us either).
    setNotice(
      resend
        ? 'We sent a new code. Use the latest one.'
        : `If an account exists for ${email.trim()}, we've sent it a 6-digit code.`,
    );
  }

  async function handleReset() {
    if (!/^\d{6,8}$/.test(code.trim())) return setError('Enter the code from the email.');
    if (!isValidPassword(password)) return setError('Your password doesn’t meet the rules below.');
    if (password !== confirm) return setError('Passwords don’t match.');

    setError(null);
    setSubmitting(true);
    const message = await resetPassword(email.trim(), code.trim(), password);
    // On success this screen unmounts, so only touch state on failure.
    if (message) {
      setError(message);
      setSubmitting(false);
    }
  }

  function changeEmail() {
    setStep('email');
    setCode('');
    setNotice(null);
    setError(null);
  }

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
          <Text style={styles.title}>Reset password</Text>
          <Text style={styles.tagline}>
            {step === 'email' ? 'We’ll email you a code.' : 'Enter the code and a new password.'}
          </Text>
        </View>

        <View style={styles.form}>
          {step === 'email' ? (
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
              returnKeyType="send"
              onSubmitEditing={() => sendCode()}
            />
          ) : (
            <>
              {notice && <Text style={styles.notice}>{notice}</Text>}
              <TextInput
                style={styles.input}
                placeholder="6-digit code"
                placeholderTextColor={colors.textFaint}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={8}
                value={code}
                onChangeText={setCode}
                editable={!submitting}
              />
              <TextInput
                style={styles.input}
                placeholder="New password"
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
                placeholder="Confirm new password"
                placeholderTextColor={colors.textFaint}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
                value={confirm}
                onChangeText={setConfirm}
                editable={!submitting}
                returnKeyType="go"
                onSubmitEditing={handleReset}
              />
              <PasswordChecklist password={password} />
            </>
          )}

          {error && (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          )}
          <Pressable
            style={({ pressed }) => [styles.button, (pressed || submitting) && styles.pressed]}
            onPress={step === 'email' ? () => sendCode() : handleReset}
            disabled={submitting}
            accessibilityRole="button"
            accessibilityState={{ busy: submitting }}
          >
            {submitting ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <Text style={styles.buttonText}>
                {step === 'email' ? 'Send code' : 'Reset password'}
              </Text>
            )}
          </Pressable>

          {step === 'code' && (
            <Text style={styles.links}>
              <Text style={styles.link} onPress={() => !submitting && sendCode(true)}>
                Resend code
              </Text>
              {'  ·  '}
              <Text style={styles.link} onPress={() => !submitting && changeEmail()}>
                Change email
              </Text>
            </Text>
          )}
        </View>

        <Text style={styles.footer}>
          <Text style={styles.footerLink} onPress={goToLogin} accessibilityRole="link">
            Back to login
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
  notice: { color: t.colors.textMuted, fontSize: 14 },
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
  links: { color: t.colors.textFaint, fontSize: 14, textAlign: 'center' },
  link: { color: t.colors.accent, fontWeight: '600' },
  footer: { textAlign: 'center' },
  footerLink: { color: t.colors.accent, fontSize: 14, fontWeight: '600' },
}));
