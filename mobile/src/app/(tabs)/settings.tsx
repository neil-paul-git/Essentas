import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ApiError, getHealth, getMe } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Screen, SectionTitle } from '@/components/Screen';
import { updateSettings, useSettings } from '@/settings/store';
import { makeStyles } from '@/theme/ThemeProvider';

// Settings menu. Several rows don't open anything yet. Signing out clears the
// session, and the guards in app/_layout.tsx then swap the tabs for the login screen.
export default function SettingsScreen() {
  const { signOut } = useAuth();
  const { units } = useSettings();

  return (
    <Screen title="Settings">
      <ProfileCard />

      <SectionTitle>Account</SectionTitle>
      <ListGroup>
        <ListRow icon="account" label="Account info" />
        <ListRow icon="security" label="Security" last />
      </ListGroup>

      <SectionTitle>App</SectionTitle>
      <ListGroup>
        <ListRow
          icon="preferences"
          label="Dietary Preferences"
          onPress={() => router.push('/dietary-preferences')}
        />
        {/* Two options, so a tap switches between them. Used by recipe suggestions. */}
        <ListRow
          icon="measure"
          label="Measurements"
          value={units === 'us' ? 'US' : 'Metric'}
          onPress={() => updateSettings({ units: units === 'us' ? 'metric' : 'us' })}
        />
        <ListRow icon="appearance" label="Appearance" last />
      </ListGroup>

      <SectionTitle>Support</SectionTitle>
      <ListGroup>
        <ListRow icon="report" label="Report an issue" />
        <ListRow icon="about" label="About Essentas" last />
      </ListGroup>

      <ListGroup>
        <ListRow icon="logout" label="Log out" destructive last onPress={signOut} />
      </ListGroup>

      <AppInfo />
    </Screen>
  );
}

// Shows the account as our backend sees it. The email is fetched from GET /me rather than
// read from the local Supabase session on purpose: it proves the API accepts our token.
function ProfileCard() {
  const styles = useStyles();
  const [email, setEmail] = useState<string | null>(null);
  const [status, setStatus] = useState('Loading…');

  useEffect(() => {
    let active = true;
    getMe()
      .then((me) => {
        if (!active) return;
        setEmail(me.email);
        setStatus('Signed in');
      })
      .catch((error) => {
        if (!active) return;
        // Shows up in the `npx expo start` terminal, with the status code and URL.
        console.warn('GET /me failed:', error instanceof Error ? error.message : error);
        const rejected = error instanceof ApiError && error.status === 401;
        setStatus(rejected ? 'Session not accepted by the API' : 'Couldn’t load account');
      });
    // Ignore a late response if the screen unmounts first (e.g. right after logging out).
    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={styles.profile}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{email?.[0]?.toUpperCase() ?? '?'}</Text>
      </View>
      <View style={styles.profileText}>
        <Text style={styles.name}>{status}</Text>
        {email && <Text style={styles.email}>{email}</Text>}
      </View>
    </View>
  );
}

// The status line for the backend check. Never rejects: a failure is a status too.
async function apiStatus(): Promise<string> {
  try {
    const health = await getHealth();
    return `API connected · v${health.version} (${health.environment})`;
  } catch {
    return 'API not reachable · tap to retry';
  }
}

// Version line plus a small backend status check, like the "about" footer in many apps.
function AppInfo() {
  const styles = useStyles();
  const [status, setStatus] = useState('Checking API…');

  // State is set only in the promise callback, never synchronously in the effect
  // (react-hooks/set-state-in-effect); the initial state already says "Checking API…".
  useEffect(() => {
    let active = true;
    apiStatus().then((next) => {
      if (active) setStatus(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const retry = () => {
    setStatus('Checking API…');
    apiStatus().then(setStatus);
  };

  return (
    <Pressable onPress={retry} style={styles.info}>
      <Text style={styles.infoText}>Essentas v{Constants.expoConfig?.version ?? '?'}</Text>
      <Text style={styles.infoText}>{status}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    padding: t.spacing.lg,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: t.colors.accent, fontSize: 20, fontWeight: '700' },
  profileText: { flex: 1, gap: 2 },
  name: { color: t.colors.text, fontSize: 17, fontWeight: '600' },
  email: { color: t.colors.textMuted, fontSize: 14 },
  info: { alignItems: 'center', gap: 2, marginTop: t.spacing.lg },
  infoText: { color: t.colors.textFaint, fontSize: 12 },
}));
