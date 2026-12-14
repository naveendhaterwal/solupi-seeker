import { useLayoutEffect } from 'react';

/**
 * An effect that runs inside the commit, for screens that must start work the moment they mount
 * (fetch a quote, Spend Guard, start polling).
 *
 * Why not useEffect: on Android (RN 0.86, Fabric), a screen pushed by navigation rendered, but its
 * useEffect callbacks waited in React's scheduler until the next touch. On a device, the quote and
 * Spend Guard requests reached the server only when the screen was tapped, ~70 s later, while
 * timers and other requests kept running. useLayoutEffect runs synchronously in the commit, so it
 * doesn't wait for that queue. Use it only to start async work; keep heavy synchronous work out of it,
 * because it blocks the frame.
 */
export const useCommitEffect = useLayoutEffect;
