import { Children, Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, shadows, space } from '@/theme';
import { Divider } from '../primitives/Card';
import { SectionHeader } from '../layout/SectionHeader';

type Props = {
  title?: string;
  action?: { label: string; onPress?: () => void };
  children: ReactNode;
};

/**
 * A titled white card of rows with inset dividers. Every list of settings,
 * accounts or wallet actions uses this, so grouping looks identical app-wide.
 */
export function RowGroup({ title, action, children }: Props) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.wrap}>
      {title ? <SectionHeader title={title} variant="group" action={action} /> : null}
      <View style={styles.card}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <Divider inset={space.x5 - space.xs} />}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xxs },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
    ...shadows.default,
  },
});
