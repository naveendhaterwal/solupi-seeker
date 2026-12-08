import { useEffect, useRef, useState } from 'react';
import type { StepState } from '@/components/payment/ProgressTimeline';

/**
 * Deterministic mock of backend progress: advances one step every `interval`
 * ms, then calls `onDone`. Returns the per-step states for ProgressTimeline.
 * `startAt` lets a screen begin with some steps already complete.
 */
export function useStepper(count: number, interval: number, onDone: () => void, startAt = 0) {
  const [current, setCurrent] = useState(startAt);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (current >= count) {
      const t = setTimeout(() => done.current(), 450);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setCurrent((c) => c + 1), interval);
    return () => clearTimeout(t);
  }, [current, count, interval]);

  const states: StepState[] = Array.from({ length: count }, (_, i) => (i < current ? 'done' : i === current ? 'active' : 'pending'));
  return { states, progress: Math.min(1, current / count), current };
}
