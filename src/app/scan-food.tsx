import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, InlineError } from '@/components/ui';
import { findFoodByBarcode } from '@/data/repository';
import { draftRoute } from '@/lib/draftRoute';
import { lookupBarcode, NOT_ANSWERING, OpenFoodFactsError } from '@/lib/openFoodFacts';
import { cameraColors, fonts } from '@/theme/palette';
import { useTheme } from '@/theme/settings';

type Scan =
  | { status: 'scanning' }
  | { status: 'looking' }
  | { status: 'not-found'; barcode: string }
  | { status: 'error'; barcode: string; message: string };

/** The box to aim at, and how far the shade around it reaches (past the edge of any phone or tablet). */
const BOX = { width: 300, height: 170, radius: 30 };
const SHADE = 1500;

// Scan a barcode (issue #17): My foods first, offline, then Open Food Facts (ADR 0001).
// A found product continues like a search result; an unknown one offers Create a food,
// which keeps the barcode so the next scan finds the user's own copy.
export default function ScanFoodScreen() {
  const db = useSQLiteContext();
  const { styles } = useTheme();
  const insets = useSafeAreaInsets();
  const { date, meal } = useLocalSearchParams<{ date: string; meal: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [scan, setScan] = useState<Scan>({ status: 'scanning' });

  useEffect(() => {
    if (permission?.status === 'undetermined') requestPermission();
  }, [permission?.status, requestPermission]);

  async function scanned({ data }: BarcodeScanningResult) {
    const barcode = data.trim();
    setScan({ status: 'looking' }); // also stops further scans while this one is handled
    try {
      const mine = await findFoodByBarcode(db, barcode).catch(() => null); // a local read failure just falls through to online
      if (mine) return router.replace({ pathname: '/food-amount', params: { date, meal, foodId: mine.id } });
      const draft = await lookupBarcode(barcode);
      if (!draft) return setScan({ status: 'not-found', barcode });
      router.replace(await draftRoute(db, draft, date, meal));
    } catch (e) {
      setScan({ status: 'error', barcode, message: e instanceof OpenFoodFactsError ? e.message : NOT_ANSWERING });
    }
  }

  if (!permission) return <View style={styles.screen} />;
  if (!permission.granted) {
    return (
      <View style={[styles.screen, styles.content]}>
        <View style={styles.card}>
          <Text style={styles.body}>
            {permission.canAskAgain
              ? 'Scanning needs the camera.'
              : "Camera access is off, so scanning can't work. Search still does, or allow the camera in your phone's settings."}
          </Text>
          {permission.canAskAgain ? <Button label="Allow camera" icon="camera-outline" variant="primary" onPress={requestPermission} /> : null}
          <Button label="Back to search" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const failed = scan.status === 'not-found' || scan.status === 'error';

  return (
    <View style={{ flex: 1, backgroundColor: cameraColors.ground }}>
      <Stack.Screen options={{ headerTransparent: true, headerStyle: { backgroundColor: 'transparent' }, headerTintColor: cameraColors.text, headerTitleStyle: { color: cameraColors.text, fontFamily: fonts.semibold, fontSize: 17 } }} />
      <StatusBar style="light" />
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={scan.status === 'scanning' ? scanned : undefined}
      />
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {/* One view whose huge border darkens everything but the box. Darkened, not blurred:
            Android draws the camera on its own surface, which a blur view can't read. */}
        <View
          style={{
            position: 'absolute',
            width: BOX.width + 2 * SHADE,
            height: BOX.height + 2 * SHADE,
            borderWidth: SHADE,
            borderRadius: SHADE + BOX.radius,
            borderColor: cameraColors.shade,
          }}
        />
        <View style={{ width: BOX.width, height: BOX.height, borderRadius: BOX.radius, borderWidth: 3, borderColor: cameraColors.text, justifyContent: 'center' }}>
          {scan.status === 'looking' ? <ActivityIndicator size="large" color={cameraColors.text} /> : null}
        </View>
        <Text accessibilityLiveRegion="polite" style={[styles.rowTitle, { position: 'absolute', left: 24, right: 24, textAlign: 'center', top: '50%', marginTop: BOX.height / 2 + 20, color: cameraColors.text }]}>
          {scan.status === 'scanning' ? 'Fit the barcode inside the box' : scan.status === 'looking' ? 'Looking it up…' : ''}
        </Text>
      </View>
      {/* Offline or not answering, the user can still log it by hand under the scanned barcode. */}
      {failed ? (
        <View style={[styles.card, { position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }]}>
          {scan.status === 'error' ? <InlineError>{scan.message}</InlineError> : <Text style={styles.body}>This barcode isn&apos;t in Open Food Facts.</Text>}
          <Button
            label="Create a food"
            icon="add"
            variant="primary"
            onPress={() => router.replace({ pathname: '/food-form', params: { date, meal, barcode: scan.barcode } })}
          />
          <Button label="Scan again" icon="barcode-outline" onPress={() => setScan({ status: 'scanning' })} />
        </View>
      ) : null}
    </View>
  );
}
