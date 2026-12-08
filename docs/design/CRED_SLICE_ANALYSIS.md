# CRED and Slice: what to take for SolUPI

Scope: icons, UI, motion, transitions and transaction flows, for all frontend work.
Date: 2026-12-09. Each point is marked **Verified** (read on the source page) or **Inferred** (our reading, not stated anywhere). Neither company publishes motion values (durations, easing, haptics), so none of the numbers below are copied from them. They come from our own `src/theme/motion.ts`.

## 1. What is known

### CRED

| Point | Status | Source |
|---|---|---|
| Design systems in order: Topaz (flat), Fabrik (skeuomorphic), Copper (neumorphic, 2020), NeoPOP (2022, bold, geometric, dark, monochrome base with accent colours) | Verified (secondary write-ups) | [UX Planet](https://uxplanet.org/thoughts-on-creds-ui-revamp-apr-2022-6d2b4dcfcfc6), [Bootcamp case study](https://bootcamp.uxdesign.cc/from-good-design-to-a-great-salesmanship-cred-design-case-study-70c50478e27a) |
| NeoPOP is open source (React, Apache-2.0) and claims "fluid and highly optimized animations" | Verified | [neopop-web](https://github.com/CRED-CLUB/neopop-web) |
| Button API: `variant="primary" kind="elevated" size="big" colorMode="dark"` | Verified | neopop-web README |
| `kind="elevated"` is a raised, edge-shadowed button that sinks on press (the "plunk") | Inferred from the prop name and app videos; not documented | — |
| Animations are Lottie, made in After Effects; storytelling should be "delightful" but must "not scare anyone away" | Verified | [LottieFiles case study](https://lottiefiles.com/case-studies/cred) |
| Scan-to-pay launched in 2022 with a customisable scanner ("flairs") | Verified (press) | [YourStory](https://yourstory.com/2022/09/cred-unveils-scan-pay-option-app) |
| Selected tab lights up and the rest dim; shimmer on loading surfaces | Inferred (secondary blogs, not first-party) | [Digia](https://www.digia.tech/post/cred-in-app-nudges-breakdown/), [Medium](https://medium.com/design-bootcamp/the-psychology-behind-creds-addictive-ux-a-deep-dive-into-design-enhancementsthat-convert-655e8729aced) |

### Slice

| Point | Status | Source |
|---|---|---|
| Onboarding intro: 3D isometric illustrations slide vertically with parallax | Verified | [60fps.design](https://60fps.design/apps/slice) |
| Relaunch: new type, bento grids, micro-animations including the bottom nav, minimal text | Verified (secondary) | [Bootcamp redesign](https://medium.com/design-bootcamp/from-click-to-conversion-a-ux-redesign-case-study-for-slice-com-8d5a86e4e9c0), [Slice vs Super Slice](https://medium.com/design-bootcamp/slice-vs-superrrrrrrrrrrr-slice-ft-gamification-e4fe9c54a717) |
| Quiet transaction list: name, date, plain amount; only exceptions get a colour and a word | Observed in the app; already our rule 10 in CLAUDE.md | — |
| Exact motion values, icon set, transaction and success flows | **Not published anywhere readable** | slice.bank.in/what-is-new: 404 |

Gap: neither app's payment success flow, durations or haptics are documented. The only way to get real values is to screen-record the app (Slice is on the test phone, CRED is not).

### Slice, measured on the phone (2026-12-09)

Recorded with scrcpy (realme RMX3381, 1080×2400, up to 60 fps; scrcpy sends a frame only when the screen changes) while tapping the keypad and the bottom nav. No payment was made. The recording stayed on the Mac and is not in the repo. Method: per-region frame differences to find each animation's start and end, then frame strips read by eye. Timings are ±1 frame (~17 ms).

| What | Measured | Verdict |
|---|---|---|
| **Typing a digit** | The amount changes in **one frame**. No tween, no scale, no slide | Verified |
| **Keypad key press** | **Zero pixel change** on the keys during a press: no highlight, ripple or scale. Any feedback is haptic only (video can't capture haptics) | Verified |
| **Back to ₹0** | Save and Transfer drop to disabled grey in the same frame. No fade | Verified |
| **Bottom nav switch** | It's a carousel. The row slides so the tapped tab sits in the centre, the old centre disc shrinks and the new one grows. **~50% of the distance by 70 ms, ~90% by 170 ms, settled by ~250 ms. Ease-out, no overshoot** | Verified |
| **Selected state** | Once the slide has settled (~320 ms), the centre disc snaps to a white fill with a ring in one frame. Its icon then draws in over ~80 ms (~400 ms total) | Verified |
| **Inactive tabs** | Grey discs with grey icons. Only the centre one is bright | Verified |
| **Explore tab** | Uppercase tracked labels ("PLAY & WIN"), a gradient sparkle and gradient chart art | Verified. **Against our slop rules, so not copied** |

What the numbers say: Slice moves only the navigation. Anything money-related (the amount, the buttons) changes **instantly**. Its nav slide (ease-out, ~250 ms, no overshoot) matches our `duration.fast` + `ease.smoothOut`, which `SlidingPill` already uses.

## 2. What SolUPI already does

| Pattern | Where it lives |
|---|---|
| Press scales down slightly (CSS transition) | `components/primitives/Touchable.tsx`: `motion.scale.press` |
| One success moment: disc, check drawn, success haptic | `components/payment/PaidMotion.tsx` |
| Keypad tick haptic | `components/money/NumericKeypad.tsx`: `selectionAsync` |
| Bottom nav micro-animation and haptic | `components/layout/BottomNavigation.tsx` (Medium impact) and `motion/SlidingPill.tsx` |
| Number change in place | `motion/Swap.tsx` (digit kind) |
| Mount entrance | `motion/Rise.tsx`, `motion/Stagger.tsx` |
| Error shake | `motion/useShake.ts` |
| One line icon set | Lucide via `theme/icons.ts` |
| Quiet transaction list | `app/(tabs)/activity.tsx`, now grouped by day |

## 3. What to take (ranked), and what not to

| # | Take | Why | Our change | Cost |
|---|---|---|---|---|
| 1 | **Plunk press on the one primary action only** (CRED `elevated`) | Gives the money-moving press a physical "commit" feel that no other control has: one emphasis per screen | **Done 2026-12-09:** `Button commit` (primary only). A 50 px face sits on a 4 px `action.primaryPressed` edge (`motion.distance.plunk`); on press it moves `translateY(4)` with `smoothOut` both ways, no bounce. Disabled or loading: full-height face, no edge. Used on Home Pay, Scan Pay, Confirm Pay and Approve | Small |
| 2 | **Haptic on commit** | CRED and Slice both pair the money-moving press with touch. Before this, the keypad and nav buzzed but Pay didn't | **Done 2026-12-09:** `Button commit` fires `impactAsync(Medium)` on press-in | Tiny |
| 3 | **Typed amount changes instantly; only the result moves** | Measured: Slice gives typed digits no motion at all. The live Pay keypad (`home.tsx`) already renders plain text. The overshoot pop (`ease.digit`, 500 ms) lived in `AmountInput` (dev gallery only) and on Confirm's "You pay" token total | **Done 2026-12-09:** `AmountInput` renders the figure as one `Text`; Confirm's total uses `Swap kind="text"` (4 px, 150 ms, no overshoot) | Tiny |
| 4 | **Selected tab bright, others dim** | Hierarchy in the nav without colour noise | Check that inactive tabs use `text.secondary` and the active one uses `text.primary` (no new accent) | Tiny |
| 5 | **Skeleton shimmer only where data is live** (balances, prices) | Says "loading real data" honestly. Slop rule: no pulse on things that aren't live | One `Skeleton` with a reduce-motion fallback to static | Medium |

Not taking:

- **Lottie and illustrated storytelling (CRED), 3D isometric parallax (Slice).** These break rule 7 (no rendered illustrations) and the slop list (parallax, floating). Our success moment is built from UI parts, and that stays.
- **Scanner "flairs".** Decorative; the scanner frame stays plain.
- **NeoPOP as a dependency.** It's React for the web, not React Native. The community RN port is unmaintained. We copy the idea (an edge that sinks), not the code.
- **Bouncy springs.** Both apps are known for "juicy" motion, but our motion rule is one ease-out curve from `motion.ts`. Overshoot only on the paid check, which already has it.

## 4. Rules for every new screen

1. One plunk button per screen at most, and only for an action that moves money or commits.
2. Every haptic maps to meaning: selection (keypad, picker), medium (commit, nav), success/error notification (result). Nothing else buzzes.
3. Motion is transform and opacity only, timings from `motion.ts`, and reduce-motion turns it off.
4. Icons: Lucide, one stroke, `text.secondary` by default. Orange only on the primary action.
5. Lists stay quiet: a status word and colour only for exceptions.

- **Slice's carousel nav (the selected tab moves to the centre).** Rule 8 fixes Pay as the raised centre disc. A carousel would move Pay out of the centre, breaking "each destination in one place".

## 5. Still not measured

- Slice's payment and success screens (this would need a real payment). CRED isn't installed.
- Haptics, which video can't capture. Feeling it on the phone is the only check.

To repeat the measurement: realme removes `screenrecord`, so use `scrcpy --no-window --no-control --max-fps=60 --record=<file>.mp4 --time-limit=<s>`.
