# G24: Day 6: submission package (README, final APK, release, secret scan) (P0)

_Antigravity · Gemini 4 Hydrogen (Medium). Read `docs/hackathon/ANTIGRAVITY.md` first._

**Done means:** a stranger can clone the repo, read the README, install the APK from the GitHub release, and pay, with no secret anywhere in git history. **Don't make the repo public.** The owner does that after Claude's review.

---

## Part A: README (final)
In this order:
1. One-line pitch + a 3–4 frame GIF of scan → pay → receipt (`adb shell screenrecord`, then `ffmpeg` to GIF, ≤ 4 MB).
2. **Install the APK** (link to the GitHub release) + **Try it in 3 minutes** (from G22, with the fixes).
3. **What was built from 1 December 2026:** a bulleted list with commit links, starting from tag `pre-hackathon`. Also say plainly what existed before.
4. **How Coingecko API is used:** a table of endpoint → what it powers → file path (`backend/src/services/market/...`). Include the attribution note.
5. **How Solana is used:** MWA connect/sign, the atomic desk transaction (3 legs + memo), devnet, the Seeker perks (SGT, SKR).
6. **Real vs Simulated** (link to `docs/REAL_VS_SIMULATED.md`).
7. **Run it yourself:** backend + app setup, `.env.example` files (no real values), `npm test`.
8. 2–4 screenshots.

## Part B: final APK + GitHub release
1. Reuse the G22 CI build. If code changed since then, re-run `gh workflow run android-release.yml` and use that artifact.
2. Install it on the phone and run the judge path once more (screenshots in `docs/proof/G24/`).
3. Write `docs/hackathon/RELEASE_NOTES.md`, then `gh release create v1.0.0 --title "SolUPI for Seeker v1.0.0" --notes-file docs/hackathon/RELEASE_NOTES.md` (this pushes the tag). The workflow attaches the APK and its `.sha256`; confirm with `gh release view v1.0.0`. Add a CI badge to the README.

## Part C: secret scan (history included)
1. `brew install gitleaks` if missing, then `gitleaks git --redact -v .` from the repo root. **Any finding → STOP and report.** Don't rewrite history yourself; Claude decides.
2. Also run: `git log -p | grep -E "CG-[A-Za-z0-9]{10,}|BEGIN .*PRIVATE|[0-9]{8,10}:AA[A-Za-z0-9_-]{30,}"` (must print nothing).
3. Check the APK itself: `unzip -p <apk> assets/index.android.bundle | grep -c "CG-"` must be `0`.

## Part D: demo video support (the owner records)
Write `docs/hackathon/DEMO_SCRIPT.md`: the ≤ 3:00 shot list from `MASTER_PLAN.md` §6, with the exact taps, the QR to use and the on-screen text to point at. Also prepare the phone: test funds loaded, one completed payment in Activity.

## Verify (Claude)
- [ ] README has every section, and all links work.
- [ ] Release `v1.0.0` exists with the APK and a matching SHA-256.
- [ ] gitleaks clean, history grep clean, APK bundle grep `0`.
- [ ] Claude installs the release APK fresh and completes the judge path.
