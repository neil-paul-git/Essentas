import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
  type BarcodeType,
} from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlwaysBlack, makeStyles, useTheme } from '@/theme/ThemeProvider';

// Product barcodes only, so a QR code or a shipping label doesn't trigger a lookup.
const BARCODE_TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];

// UPC-E is UPC-A with zeros squeezed out, used on small US packs. Open Food Facts files
// products under the full code, so expand it: "01234565" -> "012345000065". The last
// of the six middle digits says where the zeros went.
function expandUpcE(code: string): string {
  const [system, d1, d2, d3, d4, d5, d6, check] = code;
  const middle =
    d6 <= '2'
      ? `${d1}${d2}${d6}0000${d3}${d4}${d5}`
      : d6 === '3'
        ? `${d1}${d2}${d3}00000${d4}${d5}`
        : d6 === '4'
          ? `${d1}${d2}${d3}${d4}00000${d5}`
          : `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return `${system}${middle}${check}`;
}

// iOS names types like "org.gs1.UPC-E", Android like "upc_e".
function isUpcE(type: string): boolean {
  return type.toLowerCase().replace(/[^a-z0-9]/g, '').endsWith('upce');
}

// Digits only, 8-14 long (the backend's BARCODE_PATTERN), or null. iPhones report a
// 12-digit UPC-A as a 13-digit EAN-13 with a leading 0; Android doesn't. Adding the 0
// everywhere means one product is cached under one code, not two. A typed 8-digit code
// is kept as it is: it could be an EAN-8, which looks the same as a UPC-E.
function normalizeBarcode(text: string, type = ''): string | null {
  let digits = text.trim();
  if (!/^\d{8,14}$/.test(digits)) return null;
  if (digits.length === 8 && /^[01]/.test(digits) && isUpcE(type)) digits = expandUpcE(digits);
  return digits.length === 12 ? `0${digits}` : digits;
}

// Full-screen camera that reads one product barcode, then opens the add form with it.
// Typing the barcode works too: for codes that won't scan, a denied camera, or the
// emulator.
export default function ScanScreen() {
  return (
    <AlwaysBlack>
      <Scanner />
    </AlwaysBlack>
  );
}

function Scanner() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  // onBarcodeScanned fires many times a second while a code is in view. A ref (not state)
  // blocks the repeats at once, so one scan is one lookup, not dozens.
  const scanned = useRef(false);
  const [typed, setTyped] = useState('');
  const [typing, setTyping] = useState(false); // the keyboard is open
  const [error, setError] = useState<string | null>(null);

  // replace, not push: Back from the form shouldn't reopen the camera. The keyboard is
  // closed first, so it doesn't drop and pop up again as the form opens.
  const openForm = (barcode: string) => {
    Keyboard.dismiss();
    router.replace({ pathname: '/add-item', params: { barcode } });
  };

  const onScanned = ({ data, type }: BarcodeScanningResult) => {
    const barcode = normalizeBarcode(data, type);
    if (scanned.current || !barcode) return;
    scanned.current = true;
    openForm(barcode);
  };

  const submitTyped = () => {
    const barcode = normalizeBarcode(typed);
    if (!barcode) return setError('A barcode is 8 to 14 digits.');
    openForm(barcode);
  };

  return (
    <View style={styles.screen}>
      {permission?.granted && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
          onBarcodeScanned={onScanned}
        />
      )}

      {/* Keeps the typed-barcode box above the keyboard (same setup as the sign-in screen). The
          padding is on the View inside: on iOS this one replaces its own bottom padding, with 0
          while the keyboard is closed. The offset leaves out the gesture bar's space when it's
          open, because the keyboard covers the bar. */}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={-insets.bottom}
      >
        <View
          style={[
            styles.overlay,
            { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
          ]}
        >
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.cancel}
          >
            <Text style={styles.link}>Cancel</Text>
          </Pressable>

          {/* The number pad has no key to close it, so tapping or swiping here does. It only
              scrolls for that swipe, so the frame stays still while scanning. */}
          <ScrollView
            style={styles.fill}
            contentContainerStyle={styles.middle}
            scrollEnabled={typing}
            alwaysBounceVertical
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {permission?.granted && (
              <>
                <View style={styles.frame} />
                <Text style={styles.text}>Point the camera at a barcode</Text>
              </>
            )}
            {/* null while the permission is being read: show nothing, not a flash of a prompt. */}
            {permission && !permission.granted && (
              <>
                <Text style={styles.text}>
                  {permission.canAskAgain
                    ? 'Essentas needs the camera to scan barcodes.'
                    : 'Camera access is off. Turn it on in Settings to scan barcodes.'}
                </Text>
                <Pressable
                  onPress={
                    permission.canAskAgain ? requestPermission : () => Linking.openSettings()
                  }
                  style={({ pressed }) => [styles.button, pressed && styles.pressed]}
                  accessibilityRole="button"
                >
                  <Text style={styles.buttonText}>
                    {permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
                  </Text>
                </Pressable>
              </>
            )}
          </ScrollView>

          <View style={styles.typedRow}>
            <TextInput
              style={styles.input}
              placeholder="Or type the barcode"
              placeholderTextColor={colors.textFaint}
              keyboardType="number-pad"
              value={typed}
              onChangeText={(text) => {
                setTyped(text);
                setError(null);
              }}
              onSubmitEditing={submitTyped}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              maxLength={14}
            />
            <Pressable onPress={submitTyped} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.link}>Look up</Text>
            </Pressable>
          </View>
          {error && (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Black in every theme, like the system camera app.
  screen: { flex: 1, backgroundColor: '#000' },
  fill: { flex: 1 },
  overlay: { flex: 1, paddingHorizontal: t.spacing.lg, gap: t.spacing.sm },
  cancel: { alignSelf: 'flex-end' },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: t.spacing.lg },
  frame: {
    width: '85%',
    aspectRatio: 2,
    borderWidth: 3,
    borderColor: '#fff',
    borderRadius: t.radius.md,
  },
  text: { color: '#fff', fontSize: 16, textAlign: 'center' },
  link: { color: t.colors.accent, fontSize: 16, fontWeight: '600' },
  button: {
    backgroundColor: t.colors.accentFill,
    borderRadius: t.radius.md,
    paddingVertical: 12,
    paddingHorizontal: t.spacing.lg,
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: t.colors.onAccent, fontSize: 15, fontWeight: '700' },
  typedRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  input: {
    flex: 1,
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
}));
