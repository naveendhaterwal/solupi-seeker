# SolUPI — Design System

The single reference for how SolUPI looks, reads and moves. Every screen inherits from this. If something here conflicts with code, the code in `src/theme/` is the source of truth for values; update this file when you change them.

**Product in one line:** scan any Indian UPI QR, pay in rupees, and SolUPI settles in USDC on Solana underneath.
**Core principle:** Indian payment UX first, crypto infrastructure second. The user thinks "Pay ₹500", not "I'm using a blockchain".

---

## 1. Sources of truth (in priority order)

1. **Reference images** in `docs/specs/screens/` (exported from Figma prototype) win on visuals: layouts, art, logos, spacing, hierarchy.
2. **The Figma master prompt** and `docs/tasks/G12_BUILD_FROM_FIGMA.md` set the screens, copy and flows.
3. **The original brief** applies wherever the first two are silent: restrained, premium, editorial, trusted.
4. **Figma's seven UI principles:** hierarchy, progressive disclosure, consistency, contrast, accessibility, proximity, alignment.
5. **The 13 graphic design principles:** alignment, contrast, balance, hierarchy, color, white space, proportion, repetition, rhythm, movement, emphasis, proximity, unity.
6. **Spacing follows the rad-spacing 40% rule:** 4 (label↔value) · 8 (icon↔text) · 12 (items in a group) · 16 (components in a section) · 24 (screen gutter) · 32 (between sections).

---

## 2. Brand

- **Mark (since v1.0.5):** the split-stadium "S", orange `#F4773B` on `#0B0B0B`. Vector paths live in `src/components/brand/logoPaths.ts`; app icon, adaptive icon, splash and favicon are generated from them (`scripts/assets/`, `scripts/logo/`). The old ribbon (`assets/images/brand/ribbon.png`) is retired.
- **No wordmark for now.** A generic wordmark next to the mark read as "two logos" and AI-made; one brand element per screen. A custom wordmark is future work (`docs/brand/future/`).
- **Component:** `SolUPILogo`, with `variant` set to `full` or `mark`, `tone` set to `color`, `mono-dark` or `mono-light`, and `layout` set to `horizontal` or `vertical`.
- **Use the mark** everywhere, including the launch screen: `<SolUPILogo variant="mark" size={layout.splashMark} />` (60), no tagline.
- **Solana glyph:** `SolanaGlyph`, single-colour `#9945FF`. Solana purple is an accent only: the Solana glyph, wallet identity, and network tags. It never fills buttons, cards, navigation, or backgrounds.

---

## 3. Colour (`src/theme/colors.ts`)

| Token | Hex / Value | Use |
|---|---|---|
| `bg` | `#0B0B0B` | Primary app canvas |
| `card` | `#191919` | Content cards, grouped rows, inputs |
| `raised` | `#222222` | Elevated cards, secondary action fills |
| `hairline` | `#2C2C2C` | Card and row hairline borders |
| `band` | `#161A1E` | Section strip (Quick pay, recent) |
| `chip` | `#1E2022` | Filter chips, stat chips |
| `navDisc` | `#2A2C2E` | Inactive tab navigation disc |
| `quickBlue` | `#2D8DFE` | Quick pay UPI ID disc |
| `quickGreen` | `#5BCA6B` | Quick pay Upload QR disc |
| `action.primary` | `#F4773B` (pressed `#DC6530`) | Primary action button, central Pay disc. Never encodes status |
| `action.onPrimary` | `#0A0A0A` | Ink label and icon on primary action |
| `disabled` | `#454447` | Disabled button background |
| `disabledLabel` | `#AFAEB1` | Disabled button label |
| `text.primary` | `#FFFFFF` | Content text, high-contrast headings |
| `text.secondary` | `#929292` | Labels, subtitles, captions (meets 4.5:1 AA) |
| `text.muted` | `#8A8A8A` | Placeholders and disabled only (3:1) |
| `status.success.fg` | `#82C99A` | Success text and icons |
| `status.warning.fg` | `#F5C451` | Warning text and icons |
| `status.error.fg` | `#E87979` | Error text and icons |
| `ivory` / `ivoryTint` | `#F3EBDD` / `#282621` | Warm Ivory, the third brand colour (~10%): selected states only, never body text |
| `solana` | `#9945FF` | Accent only: Solana glyph, network tags |

**Avatar Tints (bg / fg):**
- `#3E1A06` / `#FF8A3A`
- `#0C203E` / `#6EA8FF`
- `#0B2A16` / `#5BCA6B`
- `#3E090C` / `#DC5359`
- `#3A2A00` / `#F5C451`
- `#2A0B3E` / `#B47CFF`

**Rule:** no hex or rgba literals outside `src/theme/`.

---

## 4. Typography (`src/theme/typography.ts`)

- **General Sans for all UI text.** Loaded from `frontend/assets/fonts/GeneralSans-{Regular,Medium,Semibold}.otf`.
- **Inter for money only** (`fonts.figures` / `fonts.figuresSemibold`, from `@expo-google-fonts/inter`), always with `fontVariant: ['tabular-nums']`. General Sans has no `tnum` feature, so its digits are proportional and amounts shifted width while typing. Every `amount*` type token already applies this; don't set amount fonts by hand.
- **Onboarding headline:** `type.headline`, General Sans Semibold 32/38, white, two lines max. Orange stays on the one primary button (90/10 rule).

| Style | Weight and metrics | Use |
|---|---|---|
| display | Semibold 46/52 (tracking −2%) | Large hero moments |
| title | Semibold 28/34 (tracking −2%) | Screen and modal titles |
| section | Semibold 18/24 (tracking −2%) | Section headings |
| amounts (hero keypad) | Medium 68/76 | Home screen amount keypad |
| amounts (balance) | Medium 32/38 (tracking −3.5%) | Wallet balance display |
| amounts (card) | Medium 28/34 | Payment cards |
| amounts (row) | Medium 16/22 | List row amounts |
| amounts (small) | Medium 14/20 | Compact amounts |
| bodyL | Regular 18/24 | Subtitles, intro text |
| body | Regular 16/24 | Standard copy |
| bodyS | Regular 15/22 | Secondary notes, footnotes |
| label | Medium 15/20 | Form labels, chip text |
| button | Semibold 16/20 | Primary and secondary buttons |
| caption | Regular 13/18 | Helper text, hints |
| captionStrong | Semibold 13/18 | Emphasised tags and badges |
| nav | Medium 10.5/14 | Compact metadata |

**Hierarchy on payment screens:** ₹ amount first → USDC second → chain detail last. Solana purple is an accent only.

---

## 5. Space, radius, elevation

- **Spacing scale:** `xxs 4`, `xs 8`, `sm 12`, `md 16`, `lg 20`, `xl 24`, `xxl 32`, `x3 40`, `x4 48`, `x5 64`. Screen gutter is 24.
- **Radius tokens:** input 10, row/tile 14, card 20–24, sheet top 28, pill 999.
- **Surfaces:** canvas (`#0B0B0B`) → card (`#191919`) → raised (`#222222`). Surfaces are delineated by `#2C2C2C` hairline borders.

---

## 6. Icons & Imagery

- **Lucide icons:** stroke 1.8, round joins, semantic names in `src/theme/icons.ts`.
- **Token logos:** real PNG logos in `frontend/assets/images/tokens/` (`usdc`, `sol`, `usdt`, `jup`, `bonk`). SKR has no logo yet and falls back to letters.
- **No AI-style visuals:** no 3D illustrations, stock photos, glow, or glassmorphism.

---

## 7. Navigation & Screens

- **Tabs (Slice style):** Wallet · Swap · **[Pay]** · Activity · Profile.
  - The app opens on **Pay** (`home` route, keypad).
  - Floating circular discs with NO text labels.
  - Inactive side tabs: 46pt discs in `navDisc` (`#2A2C2E`) with light icons (`#FFFFFF`).
  - Active side tab: 46pt white disc (`#FFFFFF`) with ink icon (`#0A0A0A`).
  - Pay tab: 64pt orange disc (`#F4773B`) with ink scan icon (`#0A0A0A`).
    - On the Pay screen, it features a 3pt white ring, and tapping it pushes `/pay/scan`.
- **Home (Pay Keypad):**
  - Top bar: "Pay with USDC ⌄", help disc, user initials avatar disc.
  - Chips: "Add crypto" → `/wallet/receive`, "1 USDC = ₹{rate}".
  - Centred 68pt amount "₹{amount}" with sub-line ("≈ {x} USDC, including the 0.5% fee" or "Enter an amount to pay" at 0).
  - Full-width keypad (1-9, ., 0, delete).
  - Bottom action pills: "Receive" (secondary) and "Pay" (primary orange, disabled grey at 0).
- **Pay To (`pay/to`):**
  - Header: Back arrow + "Pay ₹{amount}".
  - "From:" row (token + balance) → Pay-with sheet.
  - "To:" field with live UPI ID validation.
  - "Quick pay" band with 3 discs: Scan QR (orange), UPI ID (blue), Upload QR (green).
  - "Recent" grid of up to 6 merchants from real history.

---

## 8. Sheets & Overlays (Figma 24–43)

All bottom sheets use `BottomSheet` (`radius.sheetTop = 28`, grabber handle, backdrop dismiss, smooth spring entry):
- **Balance Panel (Screen 24):** Total balance hero, USDC + SOL for fees breakdown, "Add USDC" action, "Hide balances" toggle (fires toast).
- **Help Sheet & FAQs (Screens 25, 38, 39, 40):**
  - "Chat on Telegram" action (`t.me/solupi`) with `sendPlane` paper plane icon.
  - 3 expandable FAQs with clean inline back navigation:
    - FAQ 1 (Screen 38): "How does SolUPI work?" (scan UPI QR, Solana settles USDC, merchant receives INR).
    - FAQ 2 (Screen 39): "What if the UPI payment fails?" (instant refund to your Solana wallet).
    - FAQ 3 (Screen 40): "Can I get a refund after paying?" (UPI payments are final; contact merchant).
- **Rate Info Sheet (Screen 26):** "Exchange rate", ₹96.77 per USDC live rate, breakdown showing price held for 10 minutes with guaranteed execution.
- **Filters Sheet (Screen 28):** Date chips (All time, Last 30 days, Last 7 days), Sort chips (Newest first, Oldest first), "Show results" primary button, "Reset" ghost button.
- **About Sheet (Screen 29):** Version v1.0.0, Solana Devnet network indicator, credits for Flaticon icons and General Sans typography by Indian Type Foundry.
- **Log Out Sheet (Screen 30):** Destructive action confirmation with warning copy, "Log out" destructive pill, "Cancel" secondary pill.
- **Remove Wallet Sheet (Screen 31):** Key warning copy, "Remove wallet" destructive pill, "Cancel" secondary pill.
- **Wallet Recovery Sheet (Screen 32):** Cloud backup / Google sign-in recovery explanation with "Back up wallet" primary action.
- **Connected Apps Sheet (Screen 33):** Empty state illustration showing "No connected apps" and explanation of Solana dApp authorization.
- **Review Transfer Sheet (Screen 34):** Send summary card (amount, recipient address, network fee estimate), "Confirm and send" button, "Cancel" secondary button.
- **Cancel Payment Sheet (Screen 35):** "Cancel this payment?" confirmation, "No USDC/SOL has left your wallet yet", "Cancel payment" destructive pill, "Keep paying" secondary pill.
- **Toasts (Screens 36, 37, 41, 42, 43):** Top-anchored floating white pill (`#FFFFFF`) with ink text (`#0A0A0A`), semantic icon (`checkCircle`, `alert`), and safe-area top inset positioning. Used for Copied (36), Share sheet (37), Balances hidden (41), Balance error (42), Network error (43).

---

## 9. Motion & Animation (`src/theme/motion.ts`)

- **Timings and Easings:** standard deceleration `Easing.bezier(0.22, 1, 0.36, 1)`, snappy springs for discs and sheets (`damping: 11, stiffness: 220, mass: 0.6`).
- **Paying Motion (Screen 04 `04_Paying-rails-merging.png`):**
  - `PayingDots`: 8 colored dots corresponding to transaction rails (SolUPI orange, quick blue, quick green, Solana purple) orbiting smoothly at varying radii.
  - On payment submission, dots collapse smoothly into the center.
- **Paid Motion (Screen 05 `05_Paid.png`):**
  - **Sequence:**
    1. 0ms: Orbiting dots collapse into the center (240ms duration).
    2. 220ms: Green checkmark disc emerges with spring overshoot, ring pulse expands and fades, success haptic triggers.
    3. 360ms: Checkmark draws itself via SVG `strokeDashoffset` interpolation.
    4. 540ms: Details block (merchant name, payment ID, proof card) and action buttons ("Done", "Share") slide up smoothly.
  - **Reduced Motion:** respects `useReducedMotion()`. If enabled, skips animations and immediately renders the resting Paid state.

---

## 10. Gutter Alignment & Quiet History Rules

- **Strict 24pt Screen Gutter (`space.xl`):** On screens with vertical alignment stacks (e.g. Activity screen 16/47), the header title, search input container, transaction list rows, and empty-state action button share the exact same 24pt left/right alignment edge.
- **Quiet History Rule:** Only real, confirmed payments appear in history. No mock or optimistic pending rows pollute the transaction list.
- **Restart Determinism:** Payments persist `pay_token` and `sol_lamports` in the database so receipts and history views correctly render the exact token and lamport count after backend restarts.
