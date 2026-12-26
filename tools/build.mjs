// Release build: bundles three.js, the game and the fonts into dist/web and packs that as a ZIP for itch.io.
//   node tools/build.mjs [--tag v1.2.3]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { checkTag, releasePage } from './release.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist'), WEB = path.join(DIST, 'web');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const { version, homepage } = JSON.parse(read('package.json'));
const tagAt = process.argv.indexOf('--tag');
if (tagAt >= 0) checkTag(process.argv[tagAt + 1] ?? '', version);

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(WEB, 'fonts'), { recursive: true });

await build({
  entryPoints: [path.join(ROOT, 'src/main.js')], outfile: path.join(WEB, 'game.js'),
  bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'eof',
});

const FONTS = [['Orbitron', 'orbitron', 700], ['Orbitron', 'orbitron', 900], ['Press Start 2P', 'press-start-2p', 400]];
let css = '';
for (const [family, pkg, weight] of FONTS) {
  const file = `${pkg}-latin-${weight}-normal.woff2`;
  fs.copyFileSync(path.join(ROOT, 'node_modules/@fontsource', pkg, 'files', file), path.join(WEB, 'fonts', file));
  css += `@font-face { font-family: "${family}"; font-weight: ${weight}; font-display: swap; src: url("fonts/${file}") format("woff2"); }\n`;
}
fs.writeFileSync(path.join(WEB, 'fonts.css'), css);
fs.writeFileSync(path.join(WEB, 'index.html'), releasePage(read('index.html'), { version, pageUrl: homepage }));
fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(WEB, 'LICENSE.txt'));
fs.writeFileSync(path.join(WEB, 'THIRD-PARTY-LICENSES.txt'), [
  ['three.js', 'node_modules/three/LICENSE'],
  ['AMD FidelityFX Super Resolution 1.0 (src/fsr.js)', 'licenses/FSR1-LICENSE.txt'],
  ['Orbitron (font)', 'node_modules/@fontsource/orbitron/LICENSE'],
  ['Press Start 2P (font)', 'node_modules/@fontsource/press-start-2p/LICENSE'],
].map(([name, file]) => `${name}\n${'='.repeat(name.length)}\n\n${read(file).trim()}\n`).join('\n\n'));

const files = {};
for (const entry of fs.readdirSync(WEB, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const full = path.join(entry.parentPath, entry.name);
  files[path.relative(WEB, full).split(path.sep).join('/')] = fs.readFileSync(full);
}
const zip = path.join(DIST, `future-defender-${version}.zip`);
fs.writeFileSync(zip, zipSync(files, { level: 9, mtime: new Date(Date.UTC(1986, 0, 2)) }));   // fixed time: same source, same ZIP
console.log(`${path.relative(ROOT, zip)}: ${Object.keys(files).length} files, ${Math.round(fs.statSync(zip).size / 1024)} KB`);
