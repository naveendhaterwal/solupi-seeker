import assert from 'node:assert';
import { formatINR, formatInrPrice, formatRate, formatTokenDisplay, tokenDisplayDigits } from '../format';

// Money on receipts and pay screens reads as people say it: whole rupees without ".00",
// big token amounts with 2 decimals, small ones with enough digits to mean something.
assert.strictEqual(formatINR(50), '₹50');
assert.strictEqual(formatINR(1), '₹1');
assert.strictEqual(formatINR(1.5), '₹1.50');
assert.strictEqual(formatINR(114900), '₹1,14,900');

assert.strictEqual(tokenDisplayDigits(296210.526316), 2);
assert.strictEqual(tokenDisplayDigits(12.5), 4);
assert.strictEqual(tokenDisplayDigits(0.004213), 6);

assert.strictEqual(formatTokenDisplay(296210.526316), '2,96,210.53');
assert.strictEqual(formatTokenDisplay(0.56), '0.56');
assert.strictEqual(formatTokenDisplay(0.001257), '0.001257');
assert.strictEqual(formatTokenDisplay(0), '0');
assert.strictEqual(formatTokenDisplay(NaN), '0');

assert.strictEqual(formatInrPrice(5618.396), '₹5,618.40');
assert.strictEqual(formatInrPrice(0.000176842), '₹0.0001768');
assert.strictEqual(formatInrPrice(0), '—');

// One rate format for Confirm and Approve; no price means no made-up rate.
assert.strictEqual(formatRate('SOL', 5618.396), '1 SOL = ₹5,618.40');
assert.strictEqual(formatRate('USDC', 88.5), '1 USDC = ₹88.50');
assert.strictEqual(formatRate('BONK', 0.000176842), '1 BONK = ₹0.0001768');
assert.strictEqual(formatRate('SOL', 0), '—');
assert.strictEqual(formatRate('SOL', Infinity), '—');

console.log('format tests passed');
