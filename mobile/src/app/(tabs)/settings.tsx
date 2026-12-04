import Constants from 'expo-constants';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { getHealth } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Screen, SectionTitle } from '@/components/Screen';
import { makeStyles } from '@/theme/ThemeProvider';

// Settings menu. Rows don't open anything yet, except "Log out". Signing out clears the
// session, and the guards in app/_layout.tsx then swap the tabs for the login screen.
export default function SettingsScreen() {
  const styles = useStyles();
  const { signOut } = useAuth();

  return (
    <Screen title="Settings">
      <View style={styles.profile}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>Y</Text>
        </View>
        <View style={styles.profileText}>
          <Text style={styles.name}>Your name</Text>
          <Text style={styles.email}>you@example.com</Text>
        </View>
      </View>

      <SectionTitle>Account</SectionTitle>
      <ListGroup>
        <ListRow icon="account" label="Account info" />
        <ListRow icon="security" label="Security" last />
      </ListGroup>

      <SectionTitle>App</SectionTitle>
      <ListGroup>
        <ListRow icon="preferences" label="My preferences" />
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

// Version line plus a small backend status check, like the "about" footer in many apps.
function AppInfo() {
  const styles = useStyles();
  const [status, setStatus] = useState('Checking API…');

  const check = useCallback(async () => {
    setStatus('Checking API…');
    try {
      const health = await getHealth();
      setStatus(`API connected · v${health.version} (${health.environment})`);
    } catch {
      setStatus('API not reachable · tap to retry');
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  return (
    <Pressable onPress={check} style={styles.info}>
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
