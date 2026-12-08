const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING_BLOCK = `        release {
            if (System.getenv('SOLUPI_KEYSTORE_FILE')) {
                storeFile file(System.getenv('SOLUPI_KEYSTORE_FILE'))
                storePassword System.getenv('SOLUPI_KEYSTORE_PASSWORD')
                keyAlias System.getenv('SOLUPI_KEY_ALIAS')
                keyPassword System.getenv('SOLUPI_KEY_PASSWORD')
            }
        }`;

/**
 * Expo config plugin: configures Android release signing via SOLUPI_* env vars
 * when SOLUPI_KEYSTORE_FILE is set, falling back to debug signing locally.
 */
module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;

    if (!contents.includes("System.getenv('SOLUPI_KEYSTORE_FILE')")) {
      contents = contents.replace(
        /(signingConfigs\s*\{\s*\n\s*debug\s*\{[\s\S]*?\n\s*\})/,
        `$1\n${RELEASE_SIGNING_BLOCK}`,
      );

      contents = contents.replace(
        /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
        `$1signingConfig System.getenv('SOLUPI_KEYSTORE_FILE') ? signingConfigs.release : signingConfigs.debug`,
      );
    }

    mod.modResults.contents = contents;
    return mod;
  });
};
