import { waitUntil } from '@vercel/functions';
import { log } from './logger.js';

/**
 * Runs work that must keep going after the HTTP response is sent (e.g. waiting
 * for a Solana confirmation). On Vercel, a serverless function is frozen once it
 * responds; `waitUntil` keeps it alive until the promise settles, within the
 * function's own time limit (300 s on Hobby). Outside Vercel there is no request
 * context, so the promise simply runs, as `void promise` did before.
 */
export function background(task: Promise<unknown>, label: string): void {
  waitUntil(task.catch((err: Error) => log.error('PAYMENT', `${label} failed`, { message: err.message })));
}
