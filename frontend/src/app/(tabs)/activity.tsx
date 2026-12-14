import { Fragment, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import {
  BottomSheet,
  Button,
  ChipGroup,
  EmptyState,
  Icon,
  Screen,
  Text,
  Touchable,
  SectionHeader,
  TransactionRow,
} from '@/components';
import { partyFor } from '@/lib/history';
import { explorerTxUrl, openExplorer } from '@/lib/explorer';
import { formatTime, groupLabel } from '@/lib/dates';
import { useAppState } from '@/state/AppState';
import { colors, fonts, layout, radius, space } from '@/theme';

type Range = 'all' | '7' | '30';
type Sort = 'newest' | 'oldest';
type Filters = { range: Range; sort: Sort };

const RANGES: { value: Range; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: '30', label: 'Last 30 days' },
  { value: '7', label: 'Last 7 days' },
];
const SORTS: { value: Sort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];
const DEFAULT_FILTERS: Filters = { range: 'all', sort: 'newest' };

const DAY = 86_400_000;

export default function ActivityScreen() {
  const { transactions, refreshHistory } = useAppState();
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [now] = useState(Date.now);
  const [sheet, setSheet] = useState(false);

  const isSearching = q.trim().length > 0;

  const filteredTransactions = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/[₹,]/g, '');
    return transactions
      .filter((t) => filters.range === 'all' || now - new Date(t.at).getTime() <= Number(filters.range) * DAY)
      .filter((t) => {
        if (!term) return true;
        const p = partyFor(t);
        return (
          (p.name?.toLowerCase() || '').includes(term) ||
          (p.upiId || '').toLowerCase().includes(term) ||
          String(t.amountInr).includes(term)
        );
      })
      .sort((a, b) => (filters.sort === 'newest' ? 1 : -1) * (new Date(b.at).getTime() - new Date(a.at).getTime()));
  }, [transactions, q, filters, now]);

  const empty = transactions.length === 0;
  const resultCount = filteredTransactions.length;

  return (
    <Screen edges={['top']} scroll contentStyle={styles.screenContent} padded={false} onRefresh={refreshHistory}>
      {/* Header matching screens 16 and 47 */}
      <View style={styles.header}>
        <Text variant="title" color={colors.text.primary} style={styles.headerTitle}>
          Activity
        </Text>
        {!isSearching && (
          <Touchable
            onPress={() => setSheet(true)}
            accessibilityRole="button"
            accessibilityLabel="Filter payments"
            style={styles.filterDisc}
          >
            <Icon name="chevronDown" size={20} color={colors.text.primary} />
          </Touchable>
        )}
      </View>

      {/* Search Field */}
      <View style={styles.searchSection}>
        <View style={styles.searchContainer}>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search payments"
            placeholderTextColor={colors.text.muted}
            accessibilityLabel="Search payments"
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {isSearching && (
            <Touchable
              onPress={() => setQ('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              style={styles.clearButton}
            >
              <Icon name="close" size={18} color={colors.text.muted} />
            </Touchable>
          )}
        </View>

        {isSearching && (
          <Text variant="caption" color={colors.text.secondary} style={styles.searchCount}>
            {`${resultCount} ${resultCount === 1 ? 'payment' : 'payments'} matching “${q.trim()}”`}
          </Text>
        )}
      </View>

      {/* Main List */}
      {empty ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            title="No payments yet"
            body="Your completed payments will appear here."
            icon="receipt"
            primary={{ label: 'Scan & pay', icon: 'scan', onPress: () => router.push('/pay/scan') }}
          />
        </View>
      ) : filteredTransactions.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            title="No matching payments"
            body={`Nothing matches “${q.trim()}”. Try a name, UPI ID or amount.`}
            icon="search"
            primary={{
              label: 'Clear search',
              onPress: () => {
                setQ('');
                setFilters(DEFAULT_FILTERS);
              },
            }}
          />
        </View>
      ) : (
        <View style={styles.listContainer}>
          {filteredTransactions.map((t, i) => {
            const p = partyFor(t);
            // A day header (Today, Yesterday, 30 Sep 2026) starts each run of payments from the same day.
            const day = groupLabel(t.at);
            const newDay = i === 0 || groupLabel(filteredTransactions[i - 1].at) !== day;
            return (
              <Fragment key={t.id}>
              {newDay ? (
                <View style={[styles.dayHeader, i > 0 && styles.dayHeaderGap]}>
                  <SectionHeader title={day} variant="group" />
                </View>
              ) : null}
              <TransactionRow
                title={p.name}
                subtitle={formatTime(t.at)}
                at={t.at}
                amountInr={t.amountInr}
                direction={t.direction}
                status={t.status}
                partyUpi={p.upiId}
                icon={t.kind === 'swap' ? 'swap' : undefined}
                onPress={() =>
                  t.kind === 'swap'
                    ? openExplorer(explorerTxUrl(t.signature)) // a swap has no UPI receipt; its record is the transaction
                    : router.push({ pathname: '/activity/[id]', params: { id: t.id } })
                }
              />
              </Fragment>
            );
          })}
        </View>
      )}

      {/* Filter BottomSheet */}
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Filter payments">
        <FilterSheet
          value={filters}
          onApply={(f) => {
            setFilters(f);
            setSheet(false);
          }}
        />
      </BottomSheet>
    </Screen>
  );
}

function FilterSheet({ value, onApply }: { value: Filters; onApply: (f: Filters) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <View style={styles.sheet}>
      <View style={styles.sheetGroup}>
        <Text variant="bodyMedium" color={colors.text.secondary}>Date</Text>
        <ChipGroup options={RANGES} value={draft.range} onChange={(range) => setDraft((d) => ({ ...d, range }))} />
      </View>
      <View style={styles.sheetGroup}>
        <Text variant="bodyMedium" color={colors.text.secondary}>Sort</Text>
        <ChipGroup options={SORTS} value={draft.sort} onChange={(sort) => setDraft((d) => ({ ...d, sort }))} />
      </View>
      <View style={styles.sheetActions}>
        <Button label="Show results" onPress={() => onApply(draft)} />
        <Button label="Reset" kind="ghost" onPress={() => onApply(DEFAULT_FILTERS)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingTop: space.xs,
    paddingBottom: space.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    minHeight: layout.headerHeight,
  },
  headerTitle: {
    fontFamily: fonts.semibold,
  },
  filterDisc: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchSection: {
    paddingHorizontal: space.xl,
    paddingTop: space.xs,
    paddingBottom: space.sm,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.raised,
    borderRadius: radius.input,
    height: 48,
    paddingHorizontal: space.md,
  },
  searchInput: {
    flex: 1,
    height: 48,
    color: colors.text.primary,
    fontFamily: fonts.regular,
    fontSize: 16,
    padding: 0,
  },
  clearButton: {
    padding: space.xs,
  },
  searchCount: {
    marginTop: space.sm,
  },
  listContainer: {
    width: '100%',
  },
  dayHeader: {
    paddingHorizontal: space.xl,
  },
  dayHeaderGap: {
    marginTop: space.lg,
  },
  emptyWrap: {
    paddingHorizontal: space.xl,
  },
  sheet: {
    gap: space.lg,
    paddingBottom: space.md,
  },
  sheetGroup: {
    gap: space.sm,
  },
  sheetActions: {
    gap: space.xs,
    marginTop: space.xs,
  },
});
