import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { releasePage } from '../node_modules/kosmotron/tools/page.mjs';

const source = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const page = releasePage(source, { version: '1.2.3', entry: 'src/main.js', pageUrl: 'https://x.itch.io/game' });

test('the release page needs nothing from other servers', () => {
  const rest = page.replace('content="https://x.itch.io/game"', '');
  assert.ok(!/https?:\/\/|node_modules/.test(rest), rest.match(/https?:\/\/\S+/)?.[0]);
  assert.match(page, /src="game\.js"/); assert.match(page, /href="game\.css"/);
});
test('it is marked as a release, shows its version and knows its address', () => {
  assert.match(page, /<html data-release/); assert.match(page, /data-version>V1\.2\.3</); assert.match(page, /name="game-page" content="https:\/\/x\.itch\.io\/game"/);
});
