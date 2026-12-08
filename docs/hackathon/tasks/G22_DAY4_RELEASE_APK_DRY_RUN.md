# G22: release APK + judge dry run (P0), done together with G24 as the final step

_Order change (8 Dec): everything runs today. Do G22 and then G24 in **one session**, with **one** release build: version `1.0.0`; G24 Part B.1 reuses this build unless a fix forces a rebuild._

_Antigravity · Gemini 4 Hydrogen (Medium). Read `docs/hackathon/ANTIGRAVITY.md` first._

**Why:** judges install the APK and run connect + sign themselves. A dev build proves nothing about that. **Done means:** a signed release APK installs on a phone that never had SolUPI, and the full judge path works using only the README.

---

## Part A: release signing (keys never in git)
1. Create a release keystore **outside the repo**:
   ```bash
   mkdir -p ~/.config/solupi && keytool -genkeypair -v -keystore ~/.config/solupi/solupi-seeker-release.jks -alias solupi-seeker -keyalg RSA -keysize 2048 -validity 10000
   ```
   Use a generated password and store it **only** in `~/.gradle/gradle.properties` as `SOLUPI_UPLOAD_STORE_FILE`, `SOLUPI_UPLOAD_KEY_ALIAS`, `SOLUPI_UPLOAD_STORE_PASSWORD`, `SOLUPI_UPLOAD_KEY_PASSWORD`. Never print it.
2. Wire `android/app/build.gradle` `signingConfigs.release` to those properties, through an Expo **config plugin** in `frontend/plugins/` so `expo prebuild --clean` keeps it. **STOP rule:** if the plugin approach fails twice, report it. Don't hand-edit `android/` only.
3. `git check-ignore` must cover `*.jks`. Confirm in the report.

## Part B: build
1. Stop Metro, the backend and any other servers. Then:
   ```bash
   cd frontend && npx expo prebuild --platform android --clean
   ```
   Restore the caps in `android/gradle.properties` (see ANTIGRAVITY.md).
2. `cd android && ./gradlew assembleRelease`, then copy the APK to `~/Desktop/solupi-seeker-builds/solupi-seeker-v1.0.0.apk` (outside the repo). Record its size and build time.
3. The release build must call `https://solupi-seeker-api.vercel.app/api` by default and show **devnet** clearly somewhere on first run.

## Part C: README judge quick start (draft)
Write the top of `README.md` (keep the existing "What existed before" section):
```
## Try it in 3 minutes (judges)
1. Install the APK: <link added on Day 6>. Also install Fake Wallet (link) or use Phantom on devnet.
2. Open SolUPI → Connect wallet → approve in the wallet.
3. Wallet tab → Get test funds.
4. Pay tab → Scan → point at the QR below (or upload it) → pick a token → Pay.
5. Approve in the wallet → watch it confirm → Simulate merchant payout (DEMO).
```
Put a **sample UPI QR image** in `docs/judge-qr.png` (generate one for `upi://pay?pa=test@ybl&pn=Test%20Chai%20Stall&am=50`). Use a fake test VPA, never a real person's.

## Part D: judge dry run on the phone
If `adb devices` shows the phone:
1. Uninstall any SolUPI build (`adb uninstall app.solupi.seeker`). Install the APK (`adb install`).
2. Follow the README steps **literally** and time each one. Screenshot every screen into `docs/proof/G22/`.
3. In the report, list every stumble: anything confusing, slow (> 5 s), or needing knowledge the README doesn't give. Fix only blockers (the path can't be completed) right away, and list the rest for Claude.

## Verify (Claude)
- [ ] `git ls-files | grep -iE "jks|keystore|gradle.properties"` shows no secret file.
- [ ] Claude installs the APK on the phone and completes the judge path, connect through payout.
- [ ] Report has the timings and the stumble list.
