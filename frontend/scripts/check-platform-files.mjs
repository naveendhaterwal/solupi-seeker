// Metro resolves `./x` by trying each source extension in order (ts, tsx, …) and, for each, the
// platform variants (x.android.ts, x.native.ts, x.ts) before the next extension. So `x.ts` beats
// `x.native.tsx` on Android: the native file is silently never bundled. That shipped MWA-less APKs.
// This check fails when a `.native.<ext>` file has a plain sibling with an earlier extension.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ORDER = ['ts', 'tsx', 'mjs', 'js', 'jsx'];
const problems = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'node_modules') walk(p); continue; }
    const m = name.match(/^(.*)\.(native|android|ios)\.(ts|tsx|mjs|js|jsx)$/);
    if (!m) continue;
    const [, base, , ext] = m;
    for (const earlier of ORDER.slice(0, ORDER.indexOf(ext))) {
      try { statSync(join(dir, `${base}.${earlier}`)); problems.push(`${join(dir, `${base}.${earlier}`)} shadows ${p}`); } catch {}
    }
  }
}
walk(new URL('../src', import.meta.url).pathname);
if (problems.length) { console.error('Platform file shadowed (rename the plain file to the same extension):\n' + problems.join('\n')); process.exit(1); }
console.log('platform files OK');
