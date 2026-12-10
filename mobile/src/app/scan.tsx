import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
  type BarcodeType,
} from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme/ThemeProvider';

// Product barcodes only, so a QR code or a shipping label doesn't trigger a lookup.
const BARCODE_TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];

// Digits only, 8-14 long (the backend's BARCODE_PATTERN), or null. iPhones report a
// 12-digit UPC-A as a 13-digit EAN-13 with a leading 0; Android doesn't. Adding the 0
// everywhere means one product is cached under one code, not two.
function normalizeBarcode(text: string): string | null {
  const digits = text.trim();
  if (!/^\d{8,14}$/.test(digits)) return null;
  return digits.length === 12 ? `0${digits}` : digits;
}

// Full-screen camera that reads one product barcode, then opens the add form with it.
// Typing the barcode works too: for codes that won't scan, a denied camera, or the
// emulator.
export default function ScanScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  // onBarcodeScanned fires many times a second while a code is in view. A ref (not state)
  // blocks the repeats at once, so one scan is one lookup, not dozens.
  const scanned = useRef(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);

  // replace, not push: Back from the form shouldn't reopen the camera.
  const openForm = (barcode: string) =>
    router.replace({ pathname: '/add-item', params: { barcode } });

  const onScanned = ({ data }: BarcodeScanningResult) => {
    const barcode = normalizeBarcode(data);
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

      <View
        style={[styles.overlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
      >
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          hitSlop={8}
          style={styles.cancel}
        >
          <Text style={styles.link}>Cancel</Text>
        </Pressable>

        <View style={styles.middle}>
          {permission?.granted && (
            <>
              <View style={styles.frame} />
              <Text style={styles.text}>Point the camera at a barcode</Text>
            </>
          )}
          {/* null while the permission is being read: show nothing rather than flash a prompt. */}
          {permission && !permission.granted && (
            <>
              <Text style={styles.text}>
                {permission.canAskAgain
                  ? 'Essentas needs the camera to scan barcodes.'
                  : 'Camera access is off. Turn it on in Settings to scan barcodes.'}
              </Text>
              <Pressable
                onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.buttonText}>
                  {permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
                </Text>
              </Pressable>
            </>
          )}
        </View>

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
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Black behind the camera in both themes, like the system camera app.
  screen: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1, paddingHorizontal: t.spacing.lg, gap: t.spacing.sm },
  cancel: { alignSelf: 'flex-end' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: t.spacing.lg },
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
    backgroundColor: t.colors.accent,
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
