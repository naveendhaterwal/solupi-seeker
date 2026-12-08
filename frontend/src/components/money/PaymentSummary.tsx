import { Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme';
import { Card, Divider } from '../primitives/Card';
import { DetailRow } from '../lists/DetailRow';

export type SummaryLine = {
  label: string;
  value: string;
  sub?: string;
  copyable?: boolean;
  copyValue?: string;
  accessibilityLabel?: string;
  emphasis?: boolean;
  valueLeading?: ReactNode;
  onPress?: () => void;
  /** Draw a divider above this line. */
  separated?: boolean;
};

/** Breakdown card: Amount, You pay, Pay from, Network, fee… */
export function PaymentSummary({ lines, header }: { lines: SummaryLine[]; header?: ReactNode }) {
  return (
    <Card>
      {header}
      <View style={styles.lines}>
        {lines.map((l) => (
          <Fragment key={l.label}>
            {l.separated && <View style={styles.sep}><Divider /></View>}
            <DetailRow {...l} />
          </Fragment>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  lines: { gap: space.xs },
  sep: { paddingVertical: space.xs },
});
