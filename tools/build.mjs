// Release build: dist/web and dist/future-defender-<version>.zip for itch.io. Kosmotron does the work.
//   node tools/build.mjs [--tag v1.2.3]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRelease } from 'kosmotron/build';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version, homepage } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const tagAt = process.argv.indexOf('--tag');

await buildRelease({
  root, name: 'future-defender', version, pageUrl: homepage,
  tag: tagAt >= 0 ? process.argv[tagAt + 1] || '(none)' : undefined,
  fonts: [
    { family: 'Orbitron', package: 'orbitron', weight: 700 },
    { family: 'Orbitron', package: 'orbitron', weight: 900 },
    { family: 'Press Start 2P', package: 'press-start-2p', weight: 400 },
  ],
});
