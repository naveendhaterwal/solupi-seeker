# G22: release APK + judge dry run (P0), done together with G24 as the final step

_Order change (8 Dec): everything runs today. Do G22 and then G24 in **one session**, with **one** release build: version `1.0.0`; G24 Part B.1 reuses this build unless a fix forces a rebuild._

_Antigravity · Gemini 4 Hydrogen (Medium). Read `docs/hackathon/ANTIGRAVITY.md` first._

**Why:** judges install the APK and run connect + sign themselves. A dev build proves nothing about that. **Done means:** a signed release APK installs on a phone that never had SolUPI, and the full judge path works using only the README.

---

## Part A: release signing (keys never in git, never printed)
_Decision (8 Dec, owner approved): the release APK is built by **GitHub Actions**, not by a local Gradle build. The Mac only installs it over adb._

1. Create the keystore **outside the repo** with a generated password that is never echoed:
   ```bash
   mkdir -p ~/.config/solupi && chmod 700 ~/.config/solupi
   openssl rand -base64 24 | tr -d '\n' > ~/.config/solupi/release-pass && chmod 600 ~/.config/solupi/release-pass
   P=$(cat ~/.config/solupi/release-pass)
   keytool -genkeypair -keystore ~/.config/solupi/solupi-seeker-release.jks -alias solupi-seeker -keyalg RSA -keysize 2048 -validity 10000 \
     -storepass "$P" -keypass "$P" -dname "CN=SolUPI Seeker, O=SolUPI, C=IN"
   ```
2. Put it in GitHub secrets by piping, **never by typing the value in a command line or a log**:
   ```bash
   base64 -i ~/.config/solupi/solupi-seeker-release.jks | gh secret set ANDROID_KEYSTORE_BASE64
   gh secret set ANDROID_KEYSTORE_PASSWORD < ~/.config/solupi/release-pass
   gh secret set ANDROID_KEY_PASSWORD < ~/.config/solupi/release-pass
   printf solupi-seeker | gh secret set ANDROID_KEY_ALIAS
   gh secret list   # names only
   ```
3. **Config plugin** `frontend/plugins/withReleaseSigning.js`, added to `app.json` plugins. It edits `android/app/build.gradle` so `signingConfigs.release` reads **environment variables** `SOLUPI_KEYSTORE_FILE`, `SOLUPI_KEYSTORE_PASSWORD`, `SOLUPI_KEY_ALIAS`, `SOLUPI_KEY_PASSWORD`, and `buildTypes.release` uses it **only when `SOLUPI_KEYSTORE_FILE` is set** (otherwise it falls back to debug signing, so local builds still work). `prebuild --clean` must keep it. **STOP rule:** if the plugin fails twice, report it. Don't hand-edit `android/`.
4. `app.json`: set `android.versionCode` to `1` (version stays `1.0.0`). `git check-ignore` must cover `*.jks`. Confirm in the report.

## Part B: build in GitHub Actions
1. Write `.github/workflows/android-release.yml`:
   - Triggers: `workflow_dispatch` and `push` of tags `v*`.
   - `ubuntu-latest`, `timeout-minutes: 45`, `permissions: contents: write`.
   - Steps: checkout → `actions/setup-node` (Node 22, npm cache on `frontend/package-lock.json`) → `actions/setup-java` (temurin 17) → `gradle/actions/setup-gradle` → `cd frontend && npm ci` → `npx expo prebuild --platform android --clean --no-install` → decode `ANDROID_KEYSTORE_BASE64` to `$RUNNER_TEMP/release.jks` → `cd frontend/android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a` with the four `SOLUPI_*` env vars mapped from secrets.
   - Rename to `solupi-seeker-v1.0.0.apk` (use the tag name when present), write `sha256sum` to a `.sha256` file, upload both with `actions/upload-artifact`.
   - On a tag push only: attach both files to the GitHub release (`softprops/action-gh-release@v2` or `gh release upload`).
   - No `EXPO_PUBLIC_*` secrets: the app defaults to `https://solupi-seeker-api.vercel.app`. **No Coingecko key in CI.**
2. Run it with `gh workflow run android-release.yml`, watch it with `gh run watch`, and **fix until green** (max 3 tries, then STOP and paste the failing step's log). Record the build time.
3. `gh run download <id> -D ~/Desktop/solupi-seeker-builds/` (outside the repo). Check the APK is signed with the release key: `apksigner verify --print-certs` shows `CN=SolUPI Seeker`.
4. The release build must call `https://solupi-seeker-api.vercel.app/api` and show **devnet** clearly on first run.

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
- [ ] `git ls-files | grep -iE "jks|keystore|release-pass"` shows no secret file; `gh secret list` shows the 4 names.
- [ ] The Actions run is green and the APK's certificate is `CN=SolUPI Seeker` (not the debug key).
- [ ] Claude installs the APK on the phone and completes the judge path, connect through payout.
- [ ] Report has the timings and the stumble list.
