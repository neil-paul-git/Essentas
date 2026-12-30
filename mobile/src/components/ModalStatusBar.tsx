import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';

// For screens shown as a modal. On iOS a modal is a card with black behind its top edge, where
// the light theme's dark clock and battery would be invisible. On Android it fills the screen,
// so the app's own setting is right.
export function ModalStatusBar() {
  return Platform.OS === 'ios' ? <StatusBar style="light" /> : null;
}
