import { Buffer } from 'buffer';

// @solana/web3.js serialises transactions with Node's Buffer.
const g = globalThis as { Buffer?: typeof Buffer };
g.Buffer ??= Buffer;
