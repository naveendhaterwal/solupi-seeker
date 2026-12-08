type Tag = 'SERVER' | 'DB' | 'HTTP' | 'AUTH' | 'WALLET' | 'PAYMENT' | 'SOLANA' | 'UPI' | 'MESSAGE' | 'QUOTE';

function line(level: 'info' | 'warn' | 'error', tag: Tag, msg: string, meta?: Record<string, unknown>) {
  const ts = new Date().toISOString().slice(11, 23);
  const extra = meta && Object.keys(meta).length ? ' ' + JSON.stringify(meta) : '';
  const out = `${ts} [${tag}] ${msg}${extra}`;
  if (level === 'error') console.error(out);
  else if (level === 'warn') console.warn(out);
  else console.log(out);
}

/** Tagged logger. Never pass secrets, tokens or raw contact details in `meta`. */
export const log = {
  info: (tag: Tag, msg: string, meta?: Record<string, unknown>) => line('info', tag, msg, meta),
  warn: (tag: Tag, msg: string, meta?: Record<string, unknown>) => line('warn', tag, msg, meta),
  error: (tag: Tag, msg: string, meta?: Record<string, unknown>) => line('error', tag, msg, meta),
};

/** +919876543210 → +91******3210 */
export function maskContact(contact: string) {
  return contact.length <= 7 ? '***' : contact.slice(0, 3) + '*'.repeat(contact.length - 7) + contact.slice(-4);
}
