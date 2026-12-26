import { isAuthRetryableFetchError, type AuthError, type Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';

export type SignUpResult =
  | { kind: 'signed_in' } // the guards show the tabs
  | { kind: 'confirm_email' } // the account needs the link in the email first
  | { kind: 'error'; message: string };

type AuthContextValue = {
  session: Session | null;
  // True until the saved session has been read from SecureStore on startup.
  isLoading: boolean;
  // Resolves to a message to show the user, or null on success.
  signIn: (email: string, password: string) => Promise<string | null>;
  // Works with Supabase's "Confirm email" setting on or off.
  signUp: (email: string, password: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  // Emails a 6-digit recovery code (template in Supabase: Auth -> Emails -> Reset Password).
  // Succeeds for unknown emails too, so the app can't be used to check who has an account.
  requestPasswordReset: (email: string) => Promise<string | null>;
  // Checks the code, which signs the user in, then sets the new password.
  resetPassword: (email: string, code: string, newPassword: string) => Promise<string | null>;
  // True while resetPassword runs. The code check creates a session before the new password
  // is saved, so the route guards use this to stay on the reset screen until it finishes.
  isRecovering: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRecovering, setIsRecovering] = useState(false);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .finally(() => setIsLoading(false));

    // Fires on sign-in, sign-out and token refresh, so `session` always holds the latest token.
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function signIn(email: string, password: string): Promise<string | null> {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return error ? friendlyMessage(error) : null;
    } catch {
      // Supabase returns most errors, but a storage failure can throw. Never leave a spinner stuck.
      return 'Something went wrong. Please try again.';
    }
  }

  async function signUp(email: string, password: string): Promise<SignUpResult> {
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) return { kind: 'error', message: friendlyMessage(error) };
      // No error but no session either means "Confirm email" is on.
      return { kind: data.session ? 'signed_in' : 'confirm_email' };
    } catch {
      return { kind: 'error', message: 'Something went wrong. Please try again.' };
    }
  }

  async function signOut(): Promise<void> {
    // The default also revokes the refresh token on the server. If that call fails (e.g.
    // offline) Supabase keeps the session, so fall back to clearing it on this device only.
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: 'local' });
  }

  async function requestPasswordReset(email: string): Promise<string | null> {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      return error ? friendlyMessage(error) : null;
    } catch {
      return 'Something went wrong. Please try again.';
    }
  }

  async function resetPassword(
    email: string,
    code: string,
    newPassword: string,
  ): Promise<string | null> {
    // Set before verifyOtp, so the guards already know when the session appears.
    setIsRecovering(true);
    try {
      const { error: codeError } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: 'recovery',
      });
      if (codeError) return friendlyMessage(codeError);

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      // same_password: they typed the password they already have, so they know it. Let them in.
      if (error && error.code !== 'same_password') {
        // The code is used up now. Don't leave a half-finished reset signed in.
        await supabase.auth.signOut({ scope: 'local' });
        return `${friendlyMessage(error)} Request a new code and try again.`;
      }
      return null;
    } catch {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      return 'Something went wrong. Please try again.';
    } finally {
      // On success this lets the guards swap to the tabs, since a session now exists.
      setIsRecovering(false);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        isLoading,
        signIn,
        signUp,
        signOut,
        requestPasswordReset,
        resetPassword,
        isRecovering,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}

function friendlyMessage(error: AuthError): string {
  if (isAuthRetryableFetchError(error)) return "Couldn't reach the server. Check your connection.";
  switch (error.code) {
    case 'invalid_credentials':
      return 'Incorrect email or password.';
    case 'email_not_confirmed':
      return 'Confirm your email first: tap the link we sent you, then log in.';
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Try logging in.';
    case 'email_address_invalid':
      return 'That email address doesn’t look right.';
    case 'weak_password':
      return 'That password is too weak. Try a longer one.';
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a minute and try again.';
    case 'over_email_send_rate_limit':
      return 'Too many emails sent. Wait a few minutes and try again.';
    // Supabase uses this code for wrong codes as well as expired ones.
    case 'otp_expired':
      return 'That code is wrong or has expired.';
    default:
      return error.message;
  }
}
