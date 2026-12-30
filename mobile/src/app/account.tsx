import { Alert } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Screen } from '@/components/Screen';

// Not built yet: the reset email needs our own email sender, which requires a domain.
function resetPassword() {
  Alert.alert('Not available yet', 'You can’t reset your password in the app yet.');
}

// Not built yet: the server would have to remove the Supabase login as well as the user's data.
// The warning is already the real one; the second alert makes clear that nothing happened.
function deleteAccount() {
  Alert.alert(
    'Delete your account?',
    'This permanently deletes your account, your food and your preferences. It can’t be undone.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          Alert.alert(
            'Not available yet',
            'You can’t delete your account in the app yet. Nothing was deleted.',
          ),
      },
    ],
  );
}

// Settings → the profile card.
export default function AccountScreen() {
  const { session, signOut } = useAuth();

  return (
    <Screen title="Account" back>
      <ListGroup>
        <ListRow icon="email" label="Email" value={session?.user.email ?? 'Unknown'} />
        <ListRow icon="password" label="Reset password" last onPress={resetPassword} />
      </ListGroup>
      <ListGroup>
        <ListRow icon="logout" label="Log out" destructive onPress={signOut} />
        <ListRow icon="delete" label="Delete account" destructive last onPress={deleteAccount} />
      </ListGroup>
    </Screen>
  );
}
