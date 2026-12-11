import { useRef, useState } from 'react';
import { Linking, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { AppHeader, Avatar, Button, Icon, ScannerFrame, Screen, Text, Touchable } from '@/components';
import { registerParty, type Party } from '@/data/mock';
import { formatINR } from '@/lib/format';
import { parseUpiQr, resolveMerchantFromUpiQr } from '@/services/upi';
import { useAppState } from '@/state/AppState';
import { colors, layout, motion, radius, space, type IconName } from '@/theme';
import { logger } from '@/lib/remoteLogger';

/** A merchant built from a scanned or uploaded UPI QR. Never marked verified: a QR can't prove identity. */
function partyFromUpi(input: string): Party | null {
  const parsed = parseUpiQr(input);
  if (!parsed) return null;
  const info = resolveMerchantFromUpiQr(parsed);
  const party: Party = {
    id: info.id ?? `qr_${info.upiId.replace(/[^a-zA-Z0-9]/g, '_')}`,
    name: info.name ?? 'UPI Merchant',
    upiId: info.upiId,
    category: info.category ?? 'UPI Merchant',
    initials: info.initials,
    verified: false,
    kind: 'merchant',
    upiHandle: info.upiHandle,
    providerName: info.providerName,
    bankName: info.bankName,
    bankConfidence: info.bankConfidence,
    amount: info.amount,
  };
  registerParty(party);
  return party;
}

type Mode = 'scan' | 'upload';

export default function ScanScreen() {
  const { width } = useWindowDimensions();
  const { dispatch } = useAppState();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [detected, setDetected] = useState<Party | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The camera fires many times per second; handle one code at a time.
  const busy = useRef(false);
  const frame = Math.min(width - space.x5 - space.lg, 320);

  function detectQr(input: string, source: 'camera' | 'upload'): Party | null {
    const party = partyFromUpi(input);
    logger.action('Scanner', party ? 'UPI QR detected' : 'Not a UPI QR', { source });
    if (!party) {
      setNotice('That QR isn’t a UPI payment code. Try another, or upload a photo of it.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return null;
    }
    setNotice(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setDetected(party);
    return party;
  }

  function onCode(data: string) {
    if (busy.current || detected) return;
    busy.current = true;
    detectQr(data, 'camera');
    // A short pause so the same code isn't read again while the sheet opens.
    setTimeout(() => (busy.current = false), motion.duration.verySlow * 3);
  }

  async function uploadQr() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false, selectionLimit: 1 });
    if (picked.canceled || !picked.assets[0]) return;
    const codes = await scanFromURLAsync(picked.assets[0].uri, ['qr']).catch(() => []);
    if (!codes.length) {
      setNotice('No QR found in that image. Try a clearer photo of the code.');
      return;
    }
    detectQr(codes[0].data, 'upload');
  }

  function pay(party: Party) {
    logger.action('Scanner', 'Pay button tapped for merchant', {
      name: party.name,
      upiId: party.upiId,
      amount: party.amount,
    });
    dispatch({
      type: 'startDraft',
      partyId: party.id,
      party,
      amountInr: party.amount ?? 0,
    });
    if (party.amount && party.amount > 0) {
      router.push('/pay/confirm');
    } else {
      // The scanner sits on top of the tabs: push would only switch the hidden tab underneath.
      router.dismissTo('/(tabs)/home');
    }
  }

  const merchant = detected;

  const granted = permission?.granted;

  return (
    <View style={styles.root}>
      <Screen
        background="transparent"
        scroll={false}
        header={
          <AppHeader
            tone="dark"
            title="Scan and pay"
            leading="close"
            onLeading={() => router.back()}
            trailing={granted ? { icon: 'torch', label: torch ? 'Turn torch off' : 'Turn torch on', onPress: () => setTorch((t) => !t) } : undefined}
          />
        }
        contentStyle={styles.content}
      >
        <View style={styles.finder}>
          <ScannerFrame size={frame} scanning={granted}>
            {granted ? (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                enableTorch={torch}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={detected ? undefined : (r) => onCode(r.data)}
                accessibilityLabel="Camera viewfinder. Point at a UPI QR code."
              />
            ) : (
              <View style={styles.permission}>
                <Icon name="cameraOff" size="xl" color={colors.text.onDarkSecondary} />
                <Text variant="bodyMedium" tone="onDark" align="center">
                  {permission && !permission.canAskAgain ? 'Camera access is off' : 'Allow camera to scan'}
                </Text>
                {/* Say why before asking: the camera only reads the shop's QR. */}
                <Text variant="caption" tone="onDarkSecondary" align="center" style={styles.permissionWhy}>
                  {permission && !permission.canAskAgain
                    ? 'Turn it on in Settings to scan, or upload a photo of the QR below.'
                    : 'SolUPI uses the camera only to read the shop’s UPI QR. Nothing is recorded.'}
                </Text>
                <Button
                  label={permission && !permission.canAskAgain ? 'Open settings' : 'Allow camera'}
                  kind="secondary"
                  onPress={() => (permission && !permission.canAskAgain ? Linking.openSettings() : requestPermission())}
                />
              </View>
            )}
          </ScannerFrame>
        </View>

        <Text variant="bodyMedium" tone="onDark" align="center" accessibilityLiveRegion="polite" style={styles.hint}>
          {notice ?? (detected ? 'QR detected' : 'Point at a merchant’s UPI QR')}
        </Text>

        <View style={styles.flex} />

        <Segmented
          value="scan"
          onChange={(m) => {
            if (m === 'upload') uploadQr();
          }}
        />
      </Screen>

      {merchant && (
        <Animated.View entering={motion.sheetIn} exiting={motion.sheetOut} style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <View style={styles.merchantRow}>
            <Avatar source={merchant.logo} initials={merchant.initials} size={48} />
            <View style={styles.flex}>
              <Text variant="section" color={colors.text.primary} numberOfLines={1}>{merchant.name}</Text>
              <Text variant="bodyS" color={colors.text.secondary} numberOfLines={1}>
                {`${merchant.upiId}${merchant.bankName ? `, ${merchant.bankName}` : ''}`}
              </Text>
            </View>
          </View>

          <Button
            label={merchant.amount !== undefined ? `Pay ${formatINR(merchant.amount)}` : 'Continue'}
            commit
            onPress={() => pay(merchant)}
          />
          <Button
            label="Scan again"
            kind="secondary"
            onPress={() => setDetected(null)}
          />
        </Animated.View>
      )}

    </View>
  );
}

const SEGMENTS: { value: Mode; label: string; icon: IconName }[] = [
  { value: 'scan', label: 'Scan QR', icon: 'scanQr' },
  { value: 'upload', label: 'Upload QR', icon: 'uploadImage' },
];

function Segmented({ value, onChange }: { value: Mode; onChange: (m: Mode) => void }) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {SEGMENTS.map((s) => {
        const active = s.value === value;
        const fg = active ? colors.selected.fg : colors.text.secondary;
        return (
          <Touchable
            key={s.value}
            onPress={() => onChange(s.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={s.label}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Icon name={s.icon} size="sm" color={fg} />
            <Text variant="captionMedium" color={fg} numberOfLines={1}>{s.label}</Text>
          </Touchable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.scanner.backdrop },
  content: { alignItems: 'center', gap: space.lg, paddingBottom: space.md },
  finder: { marginTop: space.lg },
  hint: { paddingHorizontal: space.lg },
  permissionWhy: { maxWidth: 280 },
  permission: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.lg, backgroundColor: colors.scanner.backdrop },
  flex: { flex: 1 },
  segmented: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    padding: space.xxs,
    borderRadius: radius.pill,
    backgroundColor: colors.scanner.chip,
  },
  segment: {
    flex: 1,
    minHeight: layout.buttonHeightSm + 4,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  segmentActive: { backgroundColor: colors.card },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.raised,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: layout.screenX,
    gap: space.md,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.grabber },
  merchantRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  shrink: { flexShrink: 1 },
  amountBox: {
    padding: space.md,
    borderRadius: radius.tile,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: space.xxs,
  },
  enterUpiBody: { gap: space.sm, width: '100%' },
  resultsScroll: { maxHeight: 250, width: '100%' },
  resultTextCol: { flex: 1, minWidth: 0, justifyContent: 'center' },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radius.md,
  },
  noMatch: { paddingVertical: space.md },
});
