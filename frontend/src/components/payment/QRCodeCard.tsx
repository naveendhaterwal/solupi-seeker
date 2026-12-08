import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import QRCode from 'qrcode';
import { colors, radius, space } from '@/theme';
import { SolanaGlyph } from '../brand/SolanaGlyph';

type Props = { value: string; size?: number };

/**
 * QR rendered from a real matrix (scannable), with rounded finder patterns and
 * the Solana mark in a quiet zone at the centre, as in the Receive reference.
 */
export function QRCodeCard({ value, size = 220 }: Props) {
  const pad = space.md;
  const qrSize = Math.max(80, size - pad * 2);
  const logo = qrSize * 0.22;

  const { d, n, finders } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'H' });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const inFinder = (x: number, y: number) =>
      (x < 7 && y < 7) || (x >= count - 7 && y < 7) || (x < 7 && y >= count - 7);
    const c = count / 2;
    const hole = count * 0.14;
    let path = '';
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (!data[y * count + x] || inFinder(x, y)) continue;
        if (Math.abs(x + 0.5 - c) < hole && Math.abs(y + 0.5 - c) < hole) continue;
        path += `M${x + 0.08} ${y + 0.08}h0.84v0.84h-0.84z`;
      }
    }
    return { d: path, n: count, finders: [[0, 0], [count - 7, 0], [0, count - 7]] as const };
  }, [value]);

  return (
    <View style={[styles.wrap, { width: size, height: size }]} accessibilityRole="image" accessibilityLabel="Wallet QR code">
      <Svg width={qrSize} height={qrSize} viewBox={`0 0 ${n} ${n}`}>
        <Path d={d} fill={colors.qr.fg} />
        {finders.map(([x, y]) => (
          <Finder key={`${x}-${y}`} x={x} y={y} />
        ))}
      </Svg>
      <View style={[styles.logo, { width: logo, height: logo, borderRadius: logo / 2 }]}>
        <SolanaGlyph size={logo * 0.56} />
      </View>
    </View>
  );
}

function Finder({ x, y }: { x: number; y: number }) {
  return (
    <>
      <Rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.6} fill="none" stroke={colors.qr.fg} strokeWidth={1} />
      <Rect x={x + 2} y={y + 2} width={3} height={3} rx={0.8} fill={colors.qr.fg} />
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.qr.bg,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    padding: space.md,
  },
  logo: {
    position: 'absolute',
    backgroundColor: colors.qr.bg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.qr.bg,
    borderRadius: radius.pill,
  },
});
