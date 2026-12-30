import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, Text, View } from 'react-native';

import { ApiError, getHealth, getMe, type UnitSystem } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { Icon } from '@/components/Icon';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Screen, SectionTitle } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { updateSettings, useSettings } from '@/settings/store';
import { makeStyles, useTheme } from '@/theme/ThemeProvider';

const REPO_URL = 'https://github.com/neil-paul-git/Essentas';

const unitOptions: { value: UnitSystem; label: string }[] = [
  { value: 'us', label: 'US' },
  { value: 'metric', label: 'Metric' },
];

function openLink(url: string) {
  Linking.openURL(url).catch((error: unknown) => {
    console.warn('Opening a link failed:', error);
    Alert.alert('Couldn’t open the link', url);
  });
}

// Issues are public, so only what helps to find a bug is filled in, nothing about the user.
function reportIssue() {
  const version = Constants.expoConfig?.version ?? '?';
  const phone = `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Platform.Version}`;
  const body = `**What happened?**\n\n\n**What did you expect?**\n\n\nEssentas v${version}, ${phone}`;
  openLink(`${REPO_URL}/issues/new?body=${encodeURIComponent(body)}`);
}

// Settings menu. Signing out clears the session, and the guards in app/_layout.tsx then swap
// the tabs for the login screen.
export default function SettingsScreen() {
  const { signOut } = useAuth();
  const { units } = useSettings();

  return (
    <Screen title="Settings">
      <SectionTitle>Account</SectionTitle>
      <ProfileCard />

      <SectionTitle>App</SectionTitle>
      <ListGroup>
        <ListRow
          icon="diet"
          label="Dietary Preferences"
          onPress={() => router.push('/dietary-preferences')}
        />
        <ListRow
          icon="measure"
          label="Measurements"
          trailing={
            <SegmentedControl
              label="Measurements"
              options={unitOptions}
              selected={units}
              onSelect={(value) => updateSettings({ units: value })}
              compact
            />
          }
        />
        <ListRow
          icon="appearance"
          label="Appearance"
          last
          onPress={() => router.push('/appearance')}
        />
      </ListGroup>

      <SectionTitle>Support</SectionTitle>
      <ListGroup>
        <ListRow icon="report" label="Report an issue" onPress={reportIssue} />
        <ListRow icon="about" label="About Essentas" last onPress={() => openLink(REPO_URL)} />
      </ListGroup>

      <ListGroup>
        <ListRow icon="logout" label="Log out" destructive last onPress={signOut} />
      </ListGroup>

      <AppInfo />
    </Screen>
  );
}

// Opens the account screen. The status comes from GET /me rather than the local Supabase
// session on purpose: "Signed in" then also means that the API accepts our token.
function ProfileCard() {
  const styles = useStyles();
  const { colors } = useTheme();
  const email = useAuth().session?.user.email;
  const [status, setStatus] = useState('Loading…');

  useEffect(() => {
    let active = true;
    getMe()
      .then(() => {
        if (active) setStatus('Signed in');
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
    <Pressable
      onPress={() => router.push('/account')}
      style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="Opens your account"
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{email?.[0]?.toUpperCase() ?? '?'}</Text>
      </View>
      <View style={styles.profileText}>
        <Text style={styles.email} numberOfLines={1}>
          {email ?? 'Your account'}
        </Text>
        <Text style={styles.status}>{status}</Text>
      </View>
      <Icon name="chevron" size={18} color={colors.textFaint} />
    </Pressable>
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
  email: { color: t.colors.text, fontSize: 17, fontWeight: '600' },
  status: { color: t.colors.textMuted, fontSize: 14 },
  pressed: { backgroundColor: t.colors.surfaceRaised },
  info: { alignItems: 'center', gap: 2, marginTop: t.spacing.lg },
  infoText: { color: t.colors.textFaint, fontSize: 12 },
}));
