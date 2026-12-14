import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { listPayments, type Payment } from '@/api/payments';
import { SCANNED_MERCHANT, parties, type Party, type PartyId, type Transaction } from '@/data/mock';
import { getSwapHistory, getTokenPrices } from '@/api/swap';
import { paymentToTransaction, paidWith, swapToTransaction } from '@/lib/history';
import { DEVNET_USDC_MINT } from '@/wallet/tokens';
import { inrToUsdc } from '@/lib/format';
import { useWallet, type WalletService } from '@/wallet';
import { useBalancesSource, type BalanceState } from '@/wallet/useBalances';

/**
 * The payment being built across Scan → Merchant → Confirm → … → Success.
 * `payment` is the backend's record once created; from then on its numbers win.
 */
export type Draft = { partyId: PartyId; party?: Party; amountInr: number; note: string; payment: Payment | null };

export type Prefs = {
  hideBalance: boolean;
};

type State = {
  onboarded: boolean;
  prefs: Prefs;
  /** Dev gallery only: preview the empty-wallet states without draining a real wallet. */
  previewEmptyWallet: boolean;
  /** Dev gallery only: preview the empty-activity states. */
  previewEmptyHistory: boolean;
  /** The wallet's real payments from the backend (never demo data). */
  transactions: Transaction[];
  draft: Draft | null;
  lastTxId: string | null;
};

type Action =
  | { type: 'onboarded' }
  | { type: 'resetOnboarding' }
  /** Profile → Reset app: everything back to first launch (the wallet key is deleted separately). */
  | { type: 'resetApp' }
  | { type: 'emptyWallet' }
  | { type: 'restoreWallet' }
  | { type: 'startDraft'; partyId?: PartyId; party?: Party; amountInr?: number; note?: string }
  | { type: 'setAmount'; amountInr: number }
  | { type: 'setNote'; note: string }
  | { type: 'clearPayee' }
  | { type: 'clearDraft' }
  | { type: 'setPayment'; payment: Payment }
  | { type: 'complete'; tx: Transaction }
  | { type: 'setHistory'; txs: Transaction[] }
  | { type: 'setPref'; patch: Partial<Prefs> }
  | { type: 'clearHistory' }
  | { type: 'restoreHistory' };

const initial: State = {
  onboarded: false,
  prefs: { hideBalance: false },
  previewEmptyWallet: false,
  previewEmptyHistory: false,
  transactions: [],
  draft: null,
  lastTxId: null,
};

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'onboarded':
      return { ...s, onboarded: true };
    case 'resetOnboarding':
      return { ...s, onboarded: false };
    case 'resetApp':
      return initial;
    case 'emptyWallet':
      return { ...s, previewEmptyWallet: true };
    case 'restoreWallet':
      return { ...s, previewEmptyWallet: false };
    case 'startDraft': {
      const party = a.party ?? (a.partyId ? parties[a.partyId] : undefined);
      const partyId = party ? party.id : (a.partyId ?? '');
      return { ...s, draft: { partyId, party, amountInr: a.amountInr ?? 0, note: a.note ?? '', payment: null } };
    }
    case 'setAmount':
      // A new amount invalidates any server quote.
      return s.draft ? { ...s, draft: { ...s.draft, amountInr: a.amountInr, payment: null } } : s;
    case 'setNote':
      return s.draft ? { ...s, draft: { ...s.draft, note: a.note } } : s;
    case 'clearPayee':
      return s.draft ? { ...s, draft: { ...s.draft, partyId: '', party: undefined, payment: null } } : s;
    case 'clearDraft':
      return { ...s, draft: null };
    case 'setPayment':
      return s.draft ? { ...s, draft: { ...s.draft, payment: a.payment } } : s;
    case 'complete':
      return { ...s, transactions: [a.tx, ...s.transactions.filter((t) => t.id !== a.tx.id)], lastTxId: a.tx.id };
    case 'setHistory': {
      // Keep a just-completed payment the server list may not include yet.
      const ids = new Set(a.txs.map((t) => t.id));
      return { ...s, transactions: [...a.txs, ...s.transactions.filter((t) => !ids.has(t.id) && t.id === s.lastTxId)] };
    }
    case 'setPref':
      return { ...s, prefs: { ...s.prefs, ...a.patch } };
    case 'clearHistory':
      return { ...s, previewEmptyHistory: true };
    case 'restoreHistory':
      return { ...s, previewEmptyHistory: false };
  }
}

type Ctx = State & {
  wallet: WalletService;
  balance: BalanceState;
  /** Live balances of the signed-in wallet (0 until loaded). */
  usdc: number;
  sol: number;
  rate: number;
  inrBalance: number;
  balanceLoaded: boolean;
  draftParty: Party | null;
  /** Server quote once the payment exists; a local estimate before that. */
  draftUsdc: number;
  dispatch: React.Dispatch<Action>;
  /** Records a backend-COMPLETED payment in local history; returns its id. */
  completeDraft: (payment: Payment) => string | null;
  findTx: (id: string) => Transaction | undefined;
  /** Re-reads the wallet's payments (backend) and swaps (Solana). */
  refreshHistory: () => Promise<void>;
};

const AppStateContext = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const wallet = useWallet();
  const balance = useBalancesSource();

  const refreshHistory = useCallback(async () => {
    if (!wallet.address) return;
    // Payments are the backbone; swaps and the ₹ price are extras that must not hide them.
    const [payments, swaps, prices] = await Promise.all([
      listPayments(wallet.address).catch(() => null),
      getSwapHistory(wallet.address).catch(() => [] as const),
      getTokenPrices([DEVNET_USDC_MINT]).catch(() => null),
    ]);
    if (!payments) return; // History is best-effort; screens keep what they have.
    const inrPerUsdc = prices?.[DEVNET_USDC_MINT]?.inrPrice ?? null;
    dispatch({
      type: 'setHistory',
      txs: [...payments.map(paymentToTransaction), ...swaps.map((s) => swapToTransaction(s, inrPerUsdc))],
    });
  }, [wallet.address]);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  const completeDraft = useCallback(
    (p: Payment) => {
      const d = state.draft;
      if (!d || p.status !== 'COMPLETED') return null;
      dispatch({
        type: 'complete',
        tx: {
          id: p.paymentId,
          partyId: d.partyId,
          amountInr: p.inrAmount,
          feeInr: p.feeInr,
          usdc: p.usdcAmount,
          direction: 'debit',
          status: 'completed',
          at: p.completedAt ?? p.updatedAt,
          upiRef: p.upiReference ?? '',
          signature: p.solanaSignature ?? '',
          note: d.note || undefined,
          rate: p.exchangeRate,
          demoUpi: p.upiConfirmationSource === 'demo',
          upiConfirmationSource: p.upiConfirmationSource,
          upiProofAvailable: p.upiProofAvailable,
          waitingForUpiSince: p.waitingForUpiSince,
          paidWith: paidWith(p),
          merchantName: p.merchantName || d.party?.name || undefined,
          events: p.events,
        },
      });
      balance.refresh();
      refreshHistory();
      return p.paymentId;
    },
    [state.draft, balance, refreshHistory],
  );

  const value = useMemo<Ctx>(() => {
    const draftParty = state.draft ? (state.draft.party ?? parties[state.draft.partyId] ?? null) : null;
    // 0 = not loaded yet. Never a made-up rate: screens show "—" until the live one arrives.
    const rate = balance.config?.usdcInrRate ?? 0;
    const usdc = state.previewEmptyWallet ? 0 : (balance.balances?.usdc ?? 0);
    const sol = state.previewEmptyWallet ? 0 : (balance.balances?.sol ?? 0);
    const balanceLoaded = state.previewEmptyWallet ? true : balance.loaded;
    return {
      ...state,
      transactions: state.previewEmptyHistory ? [] : state.transactions,
      wallet,
      balance,
      usdc,
      sol,
      rate,
      inrBalance: Math.round(usdc * rate),
      balanceLoaded,
      draftParty,
      draftUsdc: state.draft ? (state.draft.payment?.usdcAmount ?? inrToUsdc(state.draft.amountInr, rate)) : 0,
      dispatch,
      completeDraft,
      findTx: (id) => state.transactions.find((t) => t.id === id),
      refreshHistory,
    };
  }, [state, wallet, balance, completeDraft, refreshHistory]);

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}

/** Display identity for the device wallet ("Devnet wallet"); Home greets with "there". */
export function useIdentity() {
  const { wallet } = useAppState();
  const name = wallet.user?.name || wallet.user?.email?.split('@')[0] || 'there';
  const parts = name.split(/\s+/).filter(Boolean);
  return {
    name,
    firstName: parts[0] ?? name,
    initials: ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'S',
    email: wallet.user?.email ?? null,
    demo: wallet.kind === 'demo',
    /** What Home greets with: the real first name, never the DEMO account's placeholder name. */
    greetingName: wallet.kind === 'demo' ? 'there' : (parts[0] ?? name),
  };
}

export { SCANNED_MERCHANT };
