const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const INDEX = new Map([...ALPHABET].map((c, i) => [c, i]));

/** Decoded byte length of a base58 string, or null if it isn't base58. */
export function base58Length(s: string): number | null {
  const bytes: number[] = [];
  for (const ch of s) {
    let carry = INDEX.get(ch);
    if (carry === undefined) return null;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i]! * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  let zeros = 0;
  while (s[zeros] === '1') zeros++;
  return bytes.length + zeros;
}

/** Solana public key: 32 bytes. */
export const isPublicKey = (s: string) => base58Length(s) === 32;
/** Solana transaction signature: 64 bytes. */
export const isSignature = (s: string) => base58Length(s) === 64;
