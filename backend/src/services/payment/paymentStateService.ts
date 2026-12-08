import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { paymentEvents, payments, type Payment, type PaymentStatus } from '../../db/schema.js';
import { HttpError, notFound } from '../../utils/errors.js';
import { log } from '../../utils/logger.js';
import { canTransition, sideEffects } from './stateMachine.js';

type Columns = Partial<Omit<Payment, 'id' | 'status' | 'createdAt' | 'updatedAt'>>;

/**
 * The single place payment status changes. Locks the row, checks the move is
 * legal, applies it with its side-effect columns, and records an audit event —
 * all in one transaction, so concurrent workers can't double-advance a payment.
 * Other services return results; they never write `status` themselves.
 */
export async function transition(
  paymentId: string,
  to: PaymentStatus,
  opts: { patch?: Columns; note?: string; data?: Record<string, unknown>; event?: string } = {},
): Promise<Payment> {
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for('update');
    if (!current) throw notFound('Payment');

    if (!canTransition(current.status, to)) {
      throw new HttpError(409, 'INVALID_TRANSITION', `Payment is ${current.status}; cannot move to ${to}`, {
        from: current.status,
        to,
      });
    }

    const [updated] = await tx
      .update(payments)
      .set({ ...sideEffects(to, new Date()), ...opts.patch, status: to })
      .where(eq(payments.id, paymentId))
      .returning();

    await tx.insert(paymentEvents).values({
      paymentId,
      type: opts.event ?? to,
      fromStatus: current.status,
      toStatus: to,
      note: opts.note,
      data: opts.data,
    });

    log.info('PAYMENT', `${paymentId} ${current.status} → ${to}`, opts.note ? { note: opts.note } : undefined);
    return updated!;
  });
}

/** Lifecycle milestone that doesn't change status (wallet approval, signature received…). */
export async function recordEvent(paymentId: string, type: string, opts: { note?: string; data?: Record<string, unknown> } = {}) {
  await db.insert(paymentEvents).values({ paymentId, type, note: opts.note, data: opts.data });
}
