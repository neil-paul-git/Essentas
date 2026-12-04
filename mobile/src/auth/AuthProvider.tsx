import { isAuthRetryableFetchError, type AuthError, type Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';

type AuthContextValue = {
  session: Session | null;
  // True until the saved session has been read from SecureStore on startup.
  isLoading: boolean;
  // Resolves to a message to show the user, or null on success.
  signIn: (email: string, password: string) => Promise<string | null>;
  // Same contract. "Confirm email" is off in Supabase, so success also signs the user in.
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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

  async function signUp(email: string, password: string): Promise<string | null> {
    try {
      const { error } = await supabase.auth.signUp({ email, password });
      return error ? friendlyMessage(error) : null;
    } catch {
      return 'Something went wrong. Please try again.';
    }
  }

  async function signOut(): Promise<void> {
    // The default also revokes the refresh token on the server. If that call fails (e.g.
    // offline) Supabase keeps the session, so fall back to clearing it on this device only.
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: 'local' });
  }

  return (
    <AuthContext.Provider value={{ session, isLoading, signIn, signUp, signOut }}>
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
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Try logging in.';
    case 'email_address_invalid':
      return 'That email address doesn’t look right.';
    case 'weak_password':
      return 'That password is too weak. Try a longer one.';
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a minute and try again.';
    default:
      return error.message;
  }
}
