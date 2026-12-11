# Onboarding: top apps vs SolUPI (12 Dec 2026)

What premium fintech and wallet apps do on the first screens a new user sees, compared with SolUPI's three slides (`docs/screens/onboarding/onboarding-1..3.png`).

## Sources and how sure we are

| App | What was seen | Source | Confidence |
|---|---|---|---|
| Phantom | Welcome, "Add a Wallet", sign-in sheet (iOS, Feb 2026) | [Lazyweb flow](https://lazyweb.com/canvas/flows/phantom/create-wallet-with-email) | Screens seen |
| Revolut | Welcome, "Create your Revolut account" (iOS, Feb 2026) | [Lazyweb flow](https://design.lazyweb.com/flow/revolut/create-account-with-phone) | Screens seen |
| Slice | Onboarding uses 3D isometric illustrations sliding vertically with parallax | [60fps.design](https://60fps.design/apps/slice) (video behind paywall) | Description only |
| CRED | Type system: Cirka (serif) for headings, Gilroy and Overpass Mono for text; NeoPOP design system | [Indiefolio](https://resources.indiefolio.com/?p=2789), [CRED design](https://cred.club/design) | Secondary write-up |

Not seen: CRED's onboarding screens (not on Lazyweb; Mobbin and 60fps need accounts). Slice is on the test phone, so it can be recorded once adb is back.

## Fonts

| App | Display | Text | Figures |
|---|---|---|---|
| CRED | Cirka (serif) | Gilroy (geometric sans) | Overpass Mono for numbers |
| Revolut | Aeonik Pro ([Fonts In Use](https://www.fontsinuse.com/uses/61484/revolut)) | Inter (per unofficial design-system write-ups) | — |
| Phantom | Custom "Phantom" by F37 Foundry, from F37 Zagma ([Phantom blog](https://phantom.com/learn/blog/introducing-phantom-s-new-brand-identity)) | Same | — |
| Slice | Not published | — | — |
| **SolUPI** | **General Sans Semibold** (one family, `src/theme/typography.ts`) | General Sans Regular / Medium | No tabular figures set |

Verdict on fonts: General Sans is in the same class as Aeonik Pro (a neo-grotesk with character), so it isn't what makes us look less premium. Size and line count are. Two gaps: (1) the docs (`CLAUDE.md` rule 3 grep, the ChatGPT brief) still say Sora/Urbanist, which is out of date; (2) **General Sans has no tabular figures**: its OpenType features have no `tnum`, and its digits are proportional (advance widths: "1" = 330, "0" = 597, "8" = 593 units). So `fontVariant: ['tabular-nums']` does nothing, amounts change width as you type, and amount columns don't line up. CRED solves this with a mono face (Overpass Mono) for figures. CRED's way to stand out is a serif display face; we deliberately use one family, and that's fine at this stage.

## What the premium screens share

1. **Short headline, mid size.** Phantom: "Welcome to Phantom", one line, about 22–24 pt, centred. Revolut: "Create your Revolut account", two lines, about 28 pt bold, left-aligned.
2. **One sentence of body, at most two lines,** in grey at about 14–15 pt.
3. **One object carries the screen.** Revolut: its own card, full-bleed, nothing else. Phantom: token marks around its logo.
4. **Headline in one colour.** Neither colours part of the headline. Accent colour sits on the button.
5. **Primary plus a quiet secondary.** "Create account" + "Log in"; "Create a new wallet" + "I already have a wallet".
6. **The buttons sit in a fixed bottom block;** the visual fills the space above, so there is no dead band between content and buttons.
7. **Legal line, small, under the buttons** ("By continuing, you agree to the Terms").

## SolUPI's three slides against that

| # | Ours (measured at 390×844) | Premium pattern | Gap |
|---|---|---|---|
| 1 | Display 46/52 pt; slide 1 headline wraps to **4 lines** | 1–2 lines, 24–34 pt | Headline shouts; it takes the top 40% of the screen |
| 2 | Body 18 pt, up to **4 lines** (slide 3) | 1 sentence, ≤2 lines, 14–15 pt | Too much reading before the user does anything |
| 3 | Headline second half in **orange** | Headline one colour; orange only on the button | Breaks our own 90/10 split; two orange things compete |
| 4 | About **250 px of empty band** between the visual and the dots on every slide | Visual grows into the space, or the block is centred | Looks unfinished / unbalanced |
| 5 | Visuals: flow card, scanner + QR, example card | One object per screen | Good, already built from real UI; keep |
| 6 | One button, caption under it wraps "No sign-<br>up." | Two-line max, no orphan hyphen | Caption wrap looks broken |
| 7 | Button says "Create wallet" on web; **"Connect wallet"** on the phone (MWA) | Primary + secondary | Fine for MWA. A secondary like "How it works" isn't needed; don't add Google or seed phrase (hackathon requires MWA) |

## Recommended changes (in order)

1. **Headline:** one colour (white), `title` scale (28/34) or a new 34/40 step, max 2 lines: "Pay any UPI QR." / "With any token." / "Know the price first."
2. **Body:** one sentence, `body` 16/24 grey, max 2 lines.
3. **Visual:** scale up and centre the one object in the space between text and buttons (removes the dead band).
4. **Orange:** only the Connect wallet button. Ivory for the active dot and selected bits (done).
5. **Caption:** "Devnet test wallet. No sign-up needed." on one line at 360 px, or drop it and say devnet once on the wallet-ready screen.
6. **Money figures:** General Sans has no `tnum`, so either pair a second face with tabular figures for amounts only (e.g. Inter, which has `tnum`, or a mono like CRED's Overpass Mono), or accept proportional digits. Decide before the demo video; it touches every money screen.
7. **Docs:** fix the Sora/Urbanist references to General Sans.
