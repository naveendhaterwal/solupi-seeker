# G22 Report: Release APK Signing & GitHub Actions Build (Parts A + B)

## Done
- ✅ **Part A — Release signing** (`c8f59a7`)
  - Generated release keystore at `~/.config/solupi/solupi-seeker-release.jks` with generated password in `~/.config/solupi/release-pass` (outside repo, `chmod 600`/`700`, never printed).
  - Piped secrets into GitHub Actions (`gh secret list` names only):
    - `ANDROID_KEYSTORE_BASE64`
    - `ANDROID_KEYSTORE_PASSWORD`
    - `ANDROID_KEY_PASSWORD`
    - `ANDROID_KEY_ALIAS`
  - Confirmed `frontend/.gitignore` ignores `*.jks` via `git check-ignore -v test.jks`.
  - Created config plugin [frontend/plugins/withReleaseSigning.js](file:///Users/n2/Desktop/solupi-seeker/frontend/plugins/withReleaseSigning.js), added it to `frontend/app.json` plugins, and set `android.versionCode` to `1`.
  - Verified `npx expo prebuild --platform android --clean --no-install` writes `signingConfigs.release` and `buildTypes.release` env-var signing into `android/app/build.gradle`.
- ✅ **Part B — GitHub Actions release build** (`4ad57c0`)
  - Created [.github/workflows/android-release.yml](file:///Users/n2/Desktop/solupi-seeker/.github/workflows/android-release.yml) (`workflow_dispatch` + `v*` tags, `ubuntu-latest`, Node 22, Temurin Java 17, `gradle/actions/setup-gradle@v4`, `assembleRelease -PreactNativeArchitectures=arm64-v8a`, artifact upload + `.sha256`, tag-only release attach).
  - Triggered run: `https://github.com/naveendhaterwal/solupi-seeker/actions/runs/48040486163`
  - Build result: **success** in **28m15s**.
  - Downloaded to `~/Desktop/solupi-seeker-builds/solupi-seeker-v1.0.0.apk/`.

## Proof
- **APK size:** `55M` (`57671680` / `55M` reported by `ls -lh`)
- **SHA-256 (`.sha256`):**
  ```
  de19a22c1918d2c53aafef6f1e2eb2e4ec38deaa0091489924242f73915f4cf2  solupi-seeker-v1.0.0.apk
  ```
- **`apksigner verify --print-certs`:**
  ```
  Signer #1 certificate DN: CN=SolUPI Seeker, O=SolUPI, C=IN
  Signer #1 certificate SHA-256 digest: ff9bc46ad83b365089804bb6411a7acba06d85dcb67cef20256e78780776f73d
  ```
- **GitHub secrets (`gh secret list`):** `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

## Not done / blocked
- Parts C and D skipped as instructed (scheduled for next step).

## Questions for Claude
- None.
