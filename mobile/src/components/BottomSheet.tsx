import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles } from '@/theme/ThemeProvider';

type Props = {
  visible: boolean;
  onClose: () => void;
  tall?: boolean; // always most of the screen, instead of only as tall as its content
  children: ReactNode;
};

// A sheet that slides up from the bottom. The Modal fades the dimmed backdrop in, and the
// sheet slides up on top using the built-in Animated API (no extra library). It moves up
// with the keyboard, and tall content should scroll: the sheet never covers the whole screen.
export function BottomSheet({ visible, onClose, tall, children }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const tallHeight = useWindowDimensions().height * 0.85;
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      slide.setValue(0);
      Animated.spring(slide, { toValue: 1, useNativeDriver: true, bounciness: 0, speed: 16 }).start();
    }
  }, [visible, slide]);

  const translateY = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [tall ? tallHeight : 320, 0],
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <Animated.View
          style={[
            styles.sheet,
            tall && { height: tallHeight },
            { paddingBottom: insets.bottom + 16, transform: [{ translateY }] },
          ]}
        >
          <View style={styles.handle} />
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  // The backdrop's color is on the container, so no gap shows behind the keyboard.
  fill: { flex: 1, backgroundColor: t.colors.backdrop },
  backdrop: { flex: 1, minHeight: 80 },
  sheet: {
    flexShrink: 1,
    backgroundColor: t.colors.surfaceRaised,
    borderTopLeftRadius: t.radius.lg + 4,
    borderTopRightRadius: t.radius.lg + 4,
    paddingHorizontal: t.spacing.lg,
    paddingTop: t.spacing.sm,
    gap: t.spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.colors.border,
    marginBottom: t.spacing.sm,
  },
}));
