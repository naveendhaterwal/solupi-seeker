Attach: `docs/screens/for-review-1.png` … `for-review-4.png` (every screen, labelled by number)

---

These 4 images show every screen of SolUPI, numbered 00 to 26. SolUPI is an Android app (Expo / React Native) for crypto holders in India: scan any UPI QR and pay it in rupees from a Solana wallet, priced live by CoinGecko. Screens 23 and 24 (Fake Wallet) are left out because they aren't our UI. One known bug is already fixed and needs no comment: the UPI reference overflowing its row on 11 and 26.

Review every screen. I will pick which screens to redesign after reading your review, so don't redesign anything yet.

Judge each screen strictly against these rules:

A. Figma's 7 UI design principles:
1. Hierarchy: the most important thing is seen first, through size, weight, contrast and spacing.
2. Progressive disclosure: show only what this step needs; details go one tap deeper.
3. Consistency: the same action looks and behaves the same on every screen (buttons, rows, radii, icons).
4. Contrast: strong contrast only for critical information and actions; secondary actions stay quiet.
5. Accessibility: WCAG 2.2 AA contrast (4.5:1 for small text), 44pt touch targets, labels on every control.
6. Proximity: related things sit together; destructive actions sit apart.
7. Alignment: one grid and shared edges; consistent padding and gaps.

B. Figma's 13 graphic design principles: alignment, contrast, balance, hierarchy, colour (60-30-10), white space, proportion, repetition, rhythm, movement, emphasis (one per screen), proximity, unity. Spacing follows a 4/8 grid: 4 label↔value, 8 icon↔text, 12 items in a group, 16 components in a section, 24 screen gutter, 32 between sections.

C. No AI slop, premium fintech (the level of CRED, Revolut, Slice, Mercury):
- No glow, neon, purple gradients, glassmorphism, 3D blobs, sparkles, emoji or decorative multi-colour elements.
- No uppercase tracked labels, no exclamation marks, no hype words.
- One number format for money: ₹ with Indian grouping, no ".00" on whole rupees, and a sensible number of token decimals.
- Copy is short and specific, and buttons start with a verb.

D. The brand stays (don't replace it):
- Background #0B0B0B, cards #191919, text #FFFFFF / #929292.
- Orange #F4773B as the one accent for the primary action.
- Warm Ivory #F3EBDD for selected states, at most about 10% of a screen.
- On money screens the ₹ amount comes first, the token second and chain details last.

E. Real third-party tools: suggest one line icon set (Phosphor, Lucide, Hugeicons or Tabler) with exact icon names where you'd change icons. In-app motion is React Native, so use Reanimated 4 or Moti; Framer Motion and GSAP are only for the website or prototypes. Say where expo-haptics helps. Search the web for current fintech references and name the ones you used.

Reply in this format:

1. A table with one row per screen (00 to 26, without 23 and 24) and these columns: screen | score out of 10 | the principles it breaks (by name) | the top 3 concrete problems | the fix for each, with exact values (px, colour hex from the palette, font size and weight, icon name).
2. Problems that repeat across screens (for example number formats, icon colours, button styles), each listed once with every screen it affects.
3. The 5 screens that would gain most from a redesign, ranked, with one line each on why.

Be specific and critical. "Improve spacing" is not an answer; "16px between the rate chip and the amount, not 32" is.
