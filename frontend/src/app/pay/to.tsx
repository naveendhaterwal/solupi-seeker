import { useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { scanFromURLAsync } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Avatar, BottomSheet, Icon, Screen, Text, Touchable } from '@/components';
import { parties, type Party } from '@/data/mock';
import { floorTokenAmount, formatFallbackName, formatINR, getInitials } from '@/lib/format';
import { resolvePartyVisual } from '@/lib/brands';
import { isValidUpiId, parseUpiQr, resolveMerchantFromUpiQr } from '@/services/upi';
import { useAppState } from '@/state/AppState';
import { colors, fonts, inputReset, layout, radius, space, tokenLogos, type } from '@/theme';

export default function PayToScreen() {
  const params = useLocalSearchParams<{ amount?: string; token?: string; clearUpi?: string }>();
  const { usdc, sol, transactions, draft, dispatch } = useAppState();

  const amountNum = parseFloat(params.amount ?? (draft?.amountInr ? draft.amountInr.toString() : '0')) || 0;

  const [toInput, setToInput] = useState('');
  const [selectedToken, setSelectedToken] = useState<'USDC' | 'SOL'>((params.token as 'USDC' | 'SOL') ?? 'USDC');
  const [payWithSheetOpen, setPayWithSheetOpen] = useState(false);
  const inputRef = useRef<TextInput>(null);

  // Live validation of UPI input
  const trimmed = toInput.trim();
  const isValidUpi = isValidUpiId(trimmed);

  function handleProceedWithUpi(upiId: string, name?: string) {
    const rawName = (name ?? '').trim();
    // A bare UPI ID of a known brand shows the brand's name ("Amazon"), not its handle ("Amazonupi").
    const visual = resolvePartyVisual(upiId, rawName);
    const displayName =
      rawName.length > 0 && !rawName.includes('@')
        ? rawName
        : visual.kind === 'brand'
          ? visual.name
          : formatFallbackName(rawName.length > 0 ? rawName : upiId);
    const initials = getInitials(displayName);
    const party: Party = {
      id: `manual_${upiId.replace(/[^a-zA-Z0-9]/g, '_')}`,
      name: displayName,
      upiId,
      kind: 'merchant',
      category: 'UPI Merchant',
      initials,
      verified: false,
    };
    dispatch({
      type: 'startDraft',
      partyId: party.id,
      party,
      amountInr: amountNum,
    });
    router.push({ pathname: '/pay/confirm' as any, params: { token: selectedToken } });
  }

  async function handleUploadQr() {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false, selectionLimit: 1 });
      if (picked.canceled || !picked.assets[0]) return;
      const codes = await scanFromURLAsync(picked.assets[0].uri, ['qr']).catch(() => []);
      if (!codes || !codes.length) return;
      const parsed = parseUpiQr(codes[0].data);
      if (!parsed) return;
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
        amount: info.amount,
      };
      dispatch({
        type: 'startDraft',
        partyId: party.id,
        party,
        amountInr: party.amount || amountNum,
      });
      router.push({ pathname: '/pay/confirm' as any, params: { token: selectedToken } });
    } catch {
      // Best-effort image QR scanning
    }
  }

  // Derive distinct recent payees from real transaction history (max 6)
  const recentPayees = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; name: string; upiId: string; initials: string; logo?: Party['logo']; badge?: string; tintIndex?: number }[] = [];

    for (let i = 0; i < transactions.length && list.length < 6; i++) {
      const tx = transactions[i];
      const p = tx.partyId ? parties[tx.partyId] : undefined;
      // The payee's UPI ID: from the known party, or partyId when it is one (backend history stores merchantUpi there).
      // Never tx.upiRef: that is the payment's bank reference (UTR), not where to pay.
      const upi = p?.upiId ?? (isValidUpiId(tx.partyId) ? tx.partyId : undefined);
      // No real UPI ID means we can't repeat this payment safely, so it isn't offered.
      if (!upi || seen.has(upi)) continue;
      const key = upi;
      seen.add(key);

      const name = p?.name ?? tx.merchantName ?? key;
      const initials = p?.initials ?? name.slice(0, 2).toUpperCase();
      list.push({
        id: p?.id ?? tx.partyId,
        name,
        upiId: upi,
        initials,
        logo: p?.logo,
        badge: p?.upiHandle,
        tintIndex: i % colors.avatarTints.length,
      });
    }
    return list;
  }, [transactions]);

  function handleSelectRecent(payee: (typeof recentPayees)[0]) {
    if (!payee.upiId) return;
    const party: Party = {
      id: payee.id,
      name: payee.name,
      // Only ever a real UPI ID from history (recentPayees filters out entries without one). Never invent one.
      upiId: payee.upiId,
      kind: 'merchant',
      category: 'Recent',
      initials: payee.initials,
      verified: false,
      logo: payee.logo,
    };
    dispatch({
      type: 'startDraft',
      partyId: party.id,
      party,
      amountInr: amountNum,
    });
    router.push({ pathname: '/pay/confirm' as any, params: { token: selectedToken } });
  }

  return (
    <Screen edges={['top']} scroll={true} contentStyle={styles.screenContent}>
      {/* Header with back arrow */}
      <View style={styles.header}>
        <Touchable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.backButton}
        >
          <Icon name="back" size={24} color={colors.text.primary} />
        </Touchable>
        <Text variant="title" color={colors.text.primary} style={styles.headerTitle}>
          {/* No "Pay ₹0": until there is an amount, the title is just who you're paying. */}
          {amountNum > 0 ? `Pay ${formatINR(amountNum)}` : 'Pay to'}
        </Text>
      </View>

      {/* From Row */}
      <Touchable
        onPress={() => setPayWithSheetOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`From ${selectedToken}, ${floorTokenAmount(selectedToken === 'USDC' ? usdc : sol, selectedToken === 'USDC' ? 2 : 4)} ${selectedToken} available. Tap to change token`}
        style={styles.fromRow}
      >
        <View style={styles.fromLeft}>
          <Text variant="body" color={colors.text.secondary}>From: </Text>
          <Image
            source={selectedToken === 'USDC' ? tokenLogos.usdc : tokenLogos.sol}
            style={styles.tokenPillLogo}
          />
          <Text variant="bodyMedium" color={colors.text.primary}>
            {`${floorTokenAmount(selectedToken === 'USDC' ? usdc : sol, selectedToken === 'USDC' ? 2 : 4)} ${selectedToken}`}
          </Text>
        </View>
        <Icon name="chevronDown" size={20} color={colors.text.secondary} />
      </Touchable>

      {/* To Field */}
      <View style={styles.toField}>
        <Text variant="body" color={colors.text.secondary} style={styles.toPrefix}>
          To:
        </Text>
        <TextInput
          ref={inputRef}
          value={toInput}
          onChangeText={setToInput}
          placeholder="UPI ID or shop name"
          placeholderTextColor={colors.text.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={() => {
            if (isValidUpi) handleProceedWithUpi(trimmed);
          }}
          style={styles.toInput}
          accessibilityLabel="UPI ID or shop name"
        />
        {toInput.length > 0 && (
          <Touchable
            onPress={() => {
              setToInput('');
              inputRef.current?.focus();
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear UPI input"
            hitSlop={8}
            style={styles.toClearInputButton}
          >
            <Icon name="close" size={18} color={colors.text.secondary} />
          </Touchable>
        )}
        {isValidUpi && (
          <Touchable
            onPress={() => handleProceedWithUpi(trimmed)}
            accessibilityRole="button"
            accessibilityLabel="Proceed with UPI ID"
            style={styles.toGoButton}
          >
            <Icon name="forward" size={18} color={colors.action.onPrimary} />
          </Touchable>
        )}
      </View>

      {/* Quick Pay Band */}
      <View style={styles.quickPayBand}>
        <Text variant="section" color={colors.text.secondary} style={styles.sectionLabel}>
          Quick pay
        </Text>
        <View style={styles.quickPayDiscs}>
          {/* Scan QR */}
          <Touchable
            onPress={() => router.push('/pay/scan')}
            accessibilityRole="button"
            accessibilityLabel="Scan QR code"
            style={styles.quickAction}
          >
            <View style={[styles.quickDisc, styles.quickDiscScan]}>
              <Icon name="scan" size={24} color={colors.action.onPrimary} />
            </View>
            <Text variant="captionMedium" color={colors.text.primary}>
              Scan QR
            </Text>
          </Touchable>

          {/* UPI ID */}
          <Touchable
            onPress={() => inputRef.current?.focus()}
            accessibilityRole="button"
            accessibilityLabel="Enter UPI ID"
            style={styles.quickAction}
          >
            <View style={[styles.quickDisc, styles.quickDiscUpi]}>
              <Icon name="atSign" size={24} color={colors.white} />
            </View>
            <Text variant="captionMedium" color={colors.text.primary}>
              UPI ID
            </Text>
          </Touchable>

          {/* Upload QR */}
          <Touchable
            onPress={handleUploadQr}
            accessibilityRole="button"
            accessibilityLabel="Upload QR code from photos"
            style={styles.quickAction}
          >
            <View style={[styles.quickDisc, styles.quickDiscUpload]}>
              <Icon name="qr" size={24} color={colors.white} />
            </View>
            <Text variant="captionMedium" color={colors.text.primary}>
              Upload QR
            </Text>
          </Touchable>
        </View>
      </View>

      {/* Recent Grid */}
      <View style={styles.recentSection}>
        <Text variant="section" color={colors.text.secondary} style={styles.sectionLabel}>
          Recent
        </Text>
        {recentPayees.length === 0 ? (
          <View style={styles.emptyRecent}>
            <Text variant="body" color={colors.text.muted} align="center">
              No recent payees yet.
            </Text>
          </View>
        ) : (
          <View style={styles.recentGrid}>
            {recentPayees.map((payee) => {
              const tint = colors.avatarTints[payee.tintIndex ?? 0];
              return (
                <Touchable
                  key={payee.id}
                  onPress={() => handleSelectRecent(payee)}
                  accessibilityRole="button"
                  accessibilityLabel={`Pay ${payee.name}`}
                  style={styles.recentItem}
                >
                  {(() => {
                    // Same mark as Activity and Confirm: brand logo / bank badge from the UPI ID, else tinted initials.
                    const visual = resolvePartyVisual(payee.upiId, payee.name);
                    return visual.kind === 'brand' || visual.kind === 'badge' ? (
                      <Avatar size={56} initials={payee.initials} visual={visual} />
                    ) : (
                      <View style={[styles.recentAvatar, { backgroundColor: tint.bg }]}>
                        <Text variant="section" color={tint.fg}>
                          {payee.initials}
                        </Text>
                      </View>
                    );
                  })()}
                  <Text
                    variant="caption"
                    color={colors.text.primary}
                    numberOfLines={1}
                    align="center"
                    style={styles.recentName}
                  >
                    {payee.name}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        )}
      </View>

      {/* Pay with sheet */}
      <BottomSheet
        visible={payWithSheetOpen}
        onClose={() => setPayWithSheetOpen(false)}
        title="Pay with"
      >
        <View style={styles.sheetContent}>
          <Touchable
            onPress={() => {
              setSelectedToken('USDC');
              setPayWithSheetOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={`USD Coin, ${floorTokenAmount(usdc, 2)} USDC`}
            style={[styles.tokenOption, selectedToken === 'USDC' && styles.tokenOptionSelected]}
          >
            <Image source={tokenLogos.usdc} style={styles.sheetTokenLogo} />
            <View style={styles.tokenMeta}>
              <Text variant="bodySemibold" color={colors.text.primary}>USD Coin</Text>
              <Text variant="caption" color={colors.text.secondary}>{`${floorTokenAmount(usdc, 2)} USDC`}</Text>
            </View>
            {selectedToken === 'USDC' && <Icon name="check" size={20} color={colors.selected.fg} />}
          </Touchable>

          <Touchable
            onPress={() => {
              setSelectedToken('SOL');
              setPayWithSheetOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Solana, ${floorTokenAmount(sol, 4)} SOL`}
            style={[styles.tokenOption, selectedToken === 'SOL' && styles.tokenOptionSelected]}
          >
            <Image source={tokenLogos.sol} style={styles.sheetTokenLogo} />
            <View style={styles.tokenMeta}>
              <Text variant="bodySemibold" color={colors.text.primary}>Solana</Text>
              <Text variant="caption" color={colors.text.secondary}>{`${floorTokenAmount(sol, 4)} SOL`}</Text>
            </View>
            {selectedToken === 'SOL' && <Icon name="check" size={20} color={colors.selected.fg} />}
          </Touchable>
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingHorizontal: space.lg,
    paddingTop: space.xs,
    paddingBottom: space.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: layout.headerHeight,
  },
  backButton: {
    width: layout.touch,
    height: layout.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: fonts.semibold,
  },
  fromRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.md,
    marginTop: space.xs,
  },
  fromLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  tokenPillLogo: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  toField: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    marginTop: space.xs,
  },
  toPrefix: {
    marginRight: space.xs,
  },
  toInput: {
    flex: 1,
    minWidth: 0,
    ...type.body,
    fontFamily: fonts.regular,
    color: colors.text.primary,
    paddingVertical: space.xs,
    ...inputReset,
  },
  toClearInputButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: space.xxs,
  },
  toGoButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.action.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickPayBand: {
    backgroundColor: colors.band,
    marginHorizontal: -space.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    marginTop: space.xl,
  },
  sectionLabel: {
    marginBottom: space.md,
  },
  quickPayDiscs: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  quickAction: {
    alignItems: 'center',
    gap: space.xs,
  },
  quickDisc: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickDiscScan: {
    backgroundColor: colors.action.primary,
  },
  // One accent: Scan is the primary way to pay, so it alone is orange; the other two are neutral.
  quickDiscUpi: {
    backgroundColor: colors.raised,
  },
  quickDiscUpload: {
    backgroundColor: colors.raised,
  },
  recentSection: {
    marginTop: space.xl,
  },
  recentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.lg,
  },
  recentItem: {
    width: '28%',
    alignItems: 'center',
    gap: space.xs,
  },
  recentAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentName: {
    width: '100%',
  },
  emptyRecent: {
    paddingVertical: space.xl,
    alignItems: 'center',
  },
  sheetContent: {
    paddingVertical: space.md,
    gap: space.md,
  },
  tokenOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.md,
    borderRadius: radius.row,
    backgroundColor: colors.card,
    gap: space.md,
  },
  tokenOptionSelected: {
    borderWidth: 1,
    borderColor: colors.selected.border,
    backgroundColor: colors.selected.bg,
  },
  tokenOptionDisabled: {
    opacity: 0.6,
  },
  sheetTokenLogo: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  tokenMeta: {
    flex: 1,
    gap: space.xxs,
  },
});
