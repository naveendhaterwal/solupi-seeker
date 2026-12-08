# Logo generation

One-off scripts that produced `src/components/brand/logoPaths.ts` and `assets/brand/*`.
The output is committed; these only need re-running if the mark changes.

- `norm.js` — traced mark geometry (two blades + triangle), normalised to the origin.
- `wordmark.js` — outlines "SolUPI" in Sora Bold (tracking −30, plain-stem `l`) to SVG paths.
- `export.js` — writes the canonical SVGs and the app icon / splash / favicon PNGs.

Extra tooling needed to run them: `npm i -D @resvg/resvg-js @expo-google-fonts/sora`.
