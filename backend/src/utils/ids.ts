import { randomInt } from 'node:crypto';

// No 0/O/1/I so IDs survive being read aloud or retyped.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** SP-7K3QX9MD — short, human-readable payment ID. */
export function newPaymentId() {
  let s = '';
  for (let i = 0; i < 8; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `SP-${s}`;
}
