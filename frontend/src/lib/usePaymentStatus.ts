import { useCallback, useEffect, useRef, useState } from 'react';
import { useCommitEffect } from './useCommitEffect';
import { getPaymentStatus, TERMINAL, type Payment, type PaymentStatus } from '@/api/payments';

/** Backoff between polls: quick while things move, then easing off. Capped at 2 s so a status change shows within 2 s (it was 6 s). */
const DELAYS = [1000, 1500, 2000];

/**
 * Polls GET /api/payments/:id. The backend is the source of truth: screens
 * render whatever status comes back and never advance it themselves.
 * Stops on terminal states, or when `until(status)` is true.
 */
export function usePaymentStatus(id: string | null | undefined, opts: { enabled?: boolean; until?: (s: PaymentStatus) => boolean; initial?: Payment | null } = {}) {
  const { enabled = true, until, initial = null } = opts;
  const [payment, setPayment] = useState<Payment | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const untilRef = useRef(until);
  useEffect(() => {
    untilRef.current = until;
  });
  const [nonce, setNonce] = useState(0);

  useCommitEffect(() => {
    if (!id || !enabled) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let step = 0;
    let last: PaymentStatus | null = null;

    const tick = async () => {
      try {
        const p = await getPaymentStatus(id);
        if (cancelled) return;
        setPayment(p);
        setError(null);
        if (p.status !== last) step = 0; // something moved: poll quickly again
        last = p.status;
        if (TERMINAL.has(p.status) || untilRef.current?.(p.status)) return;
      } catch {
        if (cancelled) return;
        setError('Connection interrupted. Retrying…');
      }
      timer = setTimeout(tick, DELAYS[Math.min(step++, DELAYS.length - 1)]);
    };
    tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, enabled, nonce]);

  /** Restart polling (after a retry, for example). */
  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  return { payment, error, refresh, setPayment };
}
