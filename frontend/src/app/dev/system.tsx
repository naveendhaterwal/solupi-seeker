import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/buttons/Button';
import { Screen } from '@/components/primitives/Screen';
import { Text } from '@/components/primitives/Text';
import { Icon } from '@/components/primitives/Icon';
import { SolUPILogo } from '@/components/brand/SolUPILogo';
import { SolanaGlyph } from '@/components/brand/SolanaGlyph';
import { colors, fonts, icons, logos, palette, radius, shadows, space, type, type IconName, type TypeVariant } from '@/theme';

/** Internal reference sheet: every token rendered once. Reached by long-pressing the Home logo. */
export default function DesignSystemScreen() {
  return (
    <Screen>
      <View style={styles.intro}>
        <SolUPILogo variant="mark" size={28} />
        <Text variant="title">Design system</Text>
        <Text tone="secondary">Every screen is built from these tokens and nothing else.</Text>
        <Button label="Component gallery" kind="secondary" trailingIcon="forward" onPress={() => router.push('/dev/components')} />
      </View>

      <Block title="Logo">
        <View style={[styles.card, styles.center]}>
          <SolUPILogo layout="vertical" size={72} showTrademark />
        </View>
        <View style={[styles.card, styles.row, styles.logoSizes]}>
          {[16, 24, 32, 48, 96].map((s) => (
            <View key={s} style={styles.sizeCell}>
              <SolUPILogo variant="mark" size={s} />
              <Text variant="micro" tone="secondary">{s}</Text>
            </View>
          ))}
        </View>
        <View style={[styles.card, styles.center]}>
          <SolUPILogo size={32} />
        </View>
        <View style={styles.row}>
          <View style={[styles.card, styles.center, styles.half]}>
            <SolUPILogo tone="mono-dark" size={24} />
          </View>
          <View style={[styles.card, styles.center, styles.half, styles.dark]}>
            <SolUPILogo tone="mono-light" size={24} />
          </View>
        </View>
        <View style={styles.row}>
          {(['color', 'mono-light'] as const).map((tone) => (
            <View key={tone} style={[styles.appIcon, tone === 'mono-light' && styles.dark]}>
              <SolUPILogo variant="mark" tone={tone} size={36} />
            </View>
          ))}
          <View style={[styles.appIcon, styles.center]}>
            <SolanaGlyph size={28} />
          </View>
        </View>
      </Block>

      <Block title="Imagery">
        <View style={[styles.card, styles.imageGrid]}>
          {Object.entries(logos).map(([k, src]) => (
            <View key={k} style={styles.sizeCell}>
              <Image source={src} style={styles.logoImg} resizeMode="contain" />
              <Text variant="micro" tone="secondary">{k}</Text>
            </View>
          ))}
        </View>
      </Block>

      <Block title="Colour">
        <View style={styles.swatches}>
          {(Object.keys(palette) as (keyof typeof palette)[]).map((k) => (
            <View key={k} style={styles.swatch}>
              <View style={[styles.chip, { backgroundColor: palette[k] }]} />
              <Text variant="captionMedium" numberOfLines={1}>{k}</Text>
              <Text variant="micro" tone="secondary">{palette[k]}</Text>
            </View>
          ))}
        </View>
      </Block>

      <Block title="Type">
        <View style={[styles.card, styles.typeStack]}>
          {(
            [
              ['display', 'Pay any UPI QR from USDC.'],
              ['serifTitle', 'Paid ₹100'],
              ['amountXL', '₹1,000'],
              ['amountL', '₹12,480'],
              ['title', 'Activity'],
              ['section', 'Recent activity'],
              ['bodyL', 'Your payment is ready to complete.'],
              ['body', 'Scan any UPI QR to pay in rupees.'],
              ['caption', 'Today, 2:34 PM'],
              ['micro', '11.18 USDC'],
              ['button', 'Pay ₹100'],
            ] as [TypeVariant, string][]
          ).map(([v, sample]) => (
            <View key={v} style={styles.typeRow}>
              <Text variant="micro" tone="secondary">
                {v} · {type[v].fontSize}/{type[v].lineHeight}
              </Text>
              <Text variant={v}>{sample}</Text>
            </View>
          ))}
        </View>
      </Block>

      <Block title="Tabular numerals proof">
        <View style={styles.card}>
          <Text variant="captionMedium" tone="secondary">
            {"General Sans is the single brand typeface across all screens, amounts, and UI elements."}
          </Text>
          <View style={{ height: space.xs }} />
          <Text variant="captionMedium" tone="secondary">{"General Sans Medium (Amounts)"}</Text>
          <Text style={{ fontFamily: fonts.medium, fontSize: 24, lineHeight: 30 }}>
            ₹111.11
          </Text>
          <Text style={{ fontFamily: fonts.medium, fontSize: 24, lineHeight: 30 }}>
            ₹888.88
          </Text>
        </View>
      </Block>

      <Block title="Icons">
        <View style={[styles.card, styles.iconGrid]}>
          {(Object.keys(icons) as IconName[]).map((n) => (
            <View key={n} style={styles.iconCell}>
              <Icon name={n} size="lg" />
              <Text variant="micro" tone="secondary" numberOfLines={1}>{n}</Text>
            </View>
          ))}
        </View>
      </Block>

      <Block title="Radius and depth">
        <View style={[styles.row, styles.wrap]}>
          {(Object.keys(radius) as (keyof typeof radius)[]).filter((r) => r !== 'pill').map((r) => (
            <View key={r} style={[styles.radiusBox, { borderRadius: radius[r] }]}>
              <Text variant="micro" tone="secondary">{r} {radius[r]}</Text>
            </View>
          ))}
        </View>
        <View style={styles.row}>
          <View style={[styles.card, styles.half, styles.center, shadows.default]}>
            <Text variant="caption" tone="secondary">default</Text>
          </View>
          <View style={[styles.card, styles.half, styles.center, shadows.default]}>
            <Text variant="caption" tone="secondary">card</Text>
          </View>
        </View>
      </Block>
    </Screen>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.block}>
      <Text variant="section">{title}</Text>
      <View style={styles.blockBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.xs, paddingTop: space.xl },
  block: { marginTop: space.xxl, gap: space.sm },
  blockBody: { gap: space.sm },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: space.lg,
  },
  dark: { backgroundColor: colors.dark.surface, borderColor: colors.dark.surface },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  half: { flex: 1 },
  logoSizes: { justifyContent: 'space-between', alignItems: 'flex-end' },
  sizeCell: { alignItems: 'center', gap: space.xs },
  appIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, justifyContent: 'center' },
  logoImg: { width: 44, height: 44 },
  illo: { width: 140, height: 110 },
  bgThumb: { flex: 1, height: 120, borderRadius: radius.md },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatch: { width: '30%', flexGrow: 1, gap: space.xxs },
  chip: { height: 48, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.hairline },
  typeStack: { gap: space.md },
  typeRow: { gap: space.xxs },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md },
  iconCell: { width: '25%', alignItems: 'center', gap: space.xs },
  radiusBox: {
    width: 88,
    height: 64,
    backgroundColor: colors.cardMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
