# SolUPI — Project Rules

SolUPI: pay any Indian UPI QR in rupees, settled in USDC on Solana underneath.

## Who does what (since 2026-10-09)

- **Antigravity implements.** Start at **`docs/START_HERE.md`** (one page), then the one task file in `docs/tasks/` you're working on (G15–G18 are open). `docs/HANDOFF_ANTIGRAVITY.md` is history (G1–G10).
- **Claude is the decision and verification layer.** When Antigravity reports a goal done, Claude checks it against that goal's Verify list (the checks below, phone screenshots over adb, the diff) and reports pass or fail with evidence. Claude doesn't implement unless the user asks.
- New decisions go into the handoff doc and the decisions log in `docs/PROJECT_STATUS.md`.

- `frontend/` is the Expo app (SDK 57, React Native 0.86, Expo Router, TypeScript, Reanimated 4). Payments go through the backend; the wallet layer is `src/wallet/` (Privy on dev builds, DEMO burner on web/Expo Go). See `docs/wallet-provider.md`.
- `backend/` is the Express + Drizzle API and the source of truth for payment state. See `backend/README.md`.

**Read `frontend/DESIGN.md` before any UI work.** It is the design system: tokens, components, motion and patterns. Also follow `frontend/AGENTS.md`, which covers Expo specifics: check the SDK 57 docs and don't trust memory.

## Non-negotiable rules

1. **Reference images win on visuals.** These are `frontend/images/` (14 unique, 3 duplicates). Then the Figma master prompt (screens, copy, flows). Then the original brief: premium, restrained, Indian UPI first, crypto second.
2. **Apply Figma's seven UI principles on every screen:** hierarchy, progressive disclosure, consistency, contrast (WCAG AA), accessibility, proximity, alignment. Check all seven before calling a screen done.
   - **Also the 13 graphic design principles** (figma.com/resource-library/graphic-design-principles, user-mandated 2026-10-30): alignment, contrast, balance, hierarchy, color, white space, proportion, repetition, rhythm, movement, emphasis, proximity, unity. One emphasis per screen; every element sits on a shared edge; repeated parts (radii, circle sizes, row heights) are identical.
   - **Spacing follows the rad-spacing 40% rule** (`.claude/skills/rad-spacing`): each nesting level outward gets ~1.4× the spacing of the level inside it, snapped to 4/8. App scale: 4 (label↔value) · 8 (icon↔text) · 12 (items in a group) · 16 (components in a section) · 24 (screen gutter) · 32 (between sections).
3. **Tokens only.** No hex, rgba or font-family literals and no magic numbers outside `src/theme/`. Verify with:
   `grep -rnE "#[0-9A-Fa-f]{3,8}\b|rgba\(|'GeneralSans-|'Inter-" src | grep -v "^src/theme/"` (should print nothing).
4. **Reuse components** from `@/components` before making new ones. Same action means same component.
5. **Hierarchy on money screens:** ₹ amount first, USDC second, chain detail last. Solana purple is an accent only.
6. **Real data or nothing.**
   - Never show sample transactions, merchants, people, balances, prices, fees or signatures.
   - When there's no data, show an empty state.
   - History comes from the backend (`GET /api/payments?wallet=`). Balances come from chain. Send signs real transfers.
7. **No AI-style visuals.** No 3D or rendered illustrations, stock photos, glow, decorative gradients or glassmorphism. Visuals are built from system components (icon discs, real UI, the scanner frame, real QR codes). The balance-card gradient is the one brand texture.
8. **One navigation:**
   - Tabs (Slice-style, 2026-10-30): Wallet · Swap · **[Pay]** · Activity · Profile. The app opens on **Pay** (the amount keypad).
   - Pay is the raised orange disc with no glow; on the Pay screen it gets a white ring and tapping it again opens the full-screen scanner.
   - Each destination appears once per screen.
   - Profile replaced Settings and keeps only settings that work.
9. **Motion:**
   - Every timing comes from `src/theme/motion.ts` (transitions.dev tokens).
   - Presses go through `Touchable` (CSS transitions). Mount entrances use `Rise`/`Stagger` (CSS animations). In-place swaps use `Swap`.
   - Don't use nested `entering` layout animations (they break layout on web) or per-item shared values in lists.
   - Pushed screens don't animate their content (the native push is the motion).
   - Always respect reduce-motion.
10. **Accessibility:** 44pt touch targets, labels and roles on every pressable, small text at least 4.5:1 (use `status.*.fg`, never `.accent`, for text).
    - **Transaction history is quiet by default (Slice pattern, 2026-10-30):** a normal *Paid* row shows only name, date and a white amount (no minus sign, no `.00` on whole rupees, no label). Only exceptions get an icon plus a word: *Pending* (yellow), *Failed* (red), *Refunded* / *Received* (green amount + word). Every row's `accessibilityLabel` still states the status, e.g. "Amazon, paid ₹1,299, 30 October".
11. **Responsive:** check 360, 390 and 412 widths. No horizontal overflow. Text inputs in flex rows need `minWidth: 0`.
12. **Payments:** no back navigation mid-payment (`useBlockBack` plus `gestureEnabled: false`). Destructive actions always go through `ConfirmationSheet`.

## Workflow

- **Work phase by phase**, and stop for the user's review after each phase.
- Before saying "done", run:

```bash
cd frontend
npx tsc --noEmit      # typecheck
npx expo lint         # lint (React Compiler rules: write shared values with .set())
npx expo-doctor       # dependency health
```

- **Visual check:**
  - **Phone first:** the Android dev build on the user's phone over adb. Screenshot with `adb exec-out screencap -p`, and screenshot before every tap, because a cold start can show a system prompt.
  - **Then web:** `npx expo start`, press `w`, and screenshot at 360, 390 and 412. Headless Chrome via puppeteer-core works if the Chrome extension isn't connected.
- **Devnet funds:** use the permanent test wallet. Run `cd backend && npm run wallet:devnet -- send <addr> sol|usdc <amount>`. The key is at `~/.config/solupi/`; never print or commit it.
- **Installs:** use `npx expo install <pkg>`, never plain `npm i`, for runtime deps.
- **Builds:**
  - The real wallet (Privy) and native modules (`expo-camera`, `expo-image-picker`) need a development build.
  - This Mac has 8 GB RAM. Before a local Gradle build, stop Metro, the backend and the website servers.
  - Restore the `android/gradle.properties` caps after any `expo prebuild`: `workers.max=2`, `-Xmx2048m`, `parallel=false`, arm64 only.
  - Steps are in the handoff doc §5. Web and Expo Go must keep working with the DEMO wallet, so import native-only SDKs only from `*.native.tsx` files and load them lazily.
- **Formatting:** don't run Prettier with default settings. The codebase uses single quotes and long lines, and Prettier reflows JSX differently from the rest of the code.
- **Commits:** don't commit unless asked.

## Useful entry points

| What | Where |
|---|---|
| Design tokens | `frontend/src/theme/` (colors, typography, spacing, radius, shadows, icons, images, motion) |
| Components | `frontend/src/components/` (barrel: `index.ts`) |
| Routes | `frontend/src/app/` |
| Constants and state | `frontend/src/data/mock.ts` (constants plus the one labelled onboarding example, **no user data**), `frontend/src/state/AppState.tsx` |
| Work order / audit / tests | `docs/HANDOFF_ANTIGRAVITY.md`, `docs/DESIGN_QA.md`, `docs/TEST_PLAN.md` |
| Status and decisions | `docs/PROJECT_STATUS.md` |
| Website | `website/` (see `website/README.md`) |
| Galleries | `/dev/system`, `/dev/components`, `/dev/states` (long-press the Home logo) |
| Logo and asset regeneration | `frontend/scripts/logo/`, `frontend/scripts/assets/` |
