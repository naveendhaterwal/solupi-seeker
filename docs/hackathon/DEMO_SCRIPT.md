# Demo video script (≤ 3:00)

For the owner to record. Every tap below exists in v1.0.5; nothing here needs a feature the app doesn't have.

## Before you record

- Phone: SolUPI v1.0.5 and Fake Wallet installed, wallet connected, **Get test funds** already tapped (SOL, BONK, JUP, SKR visible on Wallet).
- One completed payment already in **Activity**, so the history isn't empty.
- `docs/judge-qr.png` printed or on a second screen, or a real shop QR you have permission to film.
- Screen recording: `adb shell screenrecord /sdcard/demo.mp4` (stops at 3 min), or the phone's own recorder.
- Do Not Disturb on.

## Shot list

| Time | Shot | Taps and what to point at |
|---|---|---|
| 0:00–0:10 | **Hook** | Phone held up to the QR. Say: "I have crypto. The chai stall takes UPI. Watch." |
| 0:10–0:30 | **Problem** | Talking head or text card: hundreds of millions of Indians pay by UPI QR every day, and crypto can't reach them without an exchange and a bank transfer. |
| 0:30–1:50 | **Live, one take** | Pay tab → tap the orange **Scan** disc → scan the QR → the amount (₹50) and "Test Chai Stall" fill in → **Confirm** → tap **From** → pick **BONK (test)** → point at the **₹ quote**, the **Price locked · 1:59** countdown and **"Price data by CoinGecko"** → point at **Spend Guard · Safe to spend**, tap it to show the CoinGecko facts (liquidity, top-10 holders, score) → close → **Pay** → approve in Fake Wallet → processing confirms on Solana → **Simulate merchant payout (DEMO)** → receipt: **Paid with BONK**, rate with "Price data by CoinGecko", Solscan link (open it). |
| 1:50–2:20 | **How it works** | Back on Confirm, pick **JUP (test)** to show an amber verdict ("Check before paying") and tap it for the reason. Then show `docs/REAL_VS_SIMULATED.md` on screen for 10 s and name the CoinGecko endpoints from the README table. Say plainly: devnet, the rupee payout is simulated in judge mode. |
| 2:20–2:45 | **Seeker perks** | Confirm with **SKR (test)** selected: the "Seeker perk: 0% fee with SKR" line and the lower total. On a Seeker with a Genesis Token: the **Seeker** badge and the `.skr` name on Profile, and 0% fee on **any** token on Confirm (it falls back to 0.5% if the check doesn't answer in 2.5 s). |
| 2:45–3:00 | **What's next** | Who's building it; next steps: a licensed payout partner for real rupee settlement, mainnet, and the dApp Store listing. |

## Say on camera

- "This runs on Solana devnet. The rupee payout here is simulated; no real rupees move."
- If you film the operator-settled flow to your own Slice account, say it's an operator-settled demo to your own account.

## Not in v1.0.5 (don't show or promise)

- A red Spend Guard verdict live: none of the test tokens is risky. If you want one on screen, show `backend/test/guardRules.test.ts` or say what turns a token red (thin liquidity, a honeypot flag, a very low score).
- An Android app shortcut: dropped for time.
