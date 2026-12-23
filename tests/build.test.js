import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { releasePage, checkTag } from '../tools/release.mjs';

const source = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the release page needs nothing from other servers', () => {
  const page = releasePage(source, { version: '1.2.3' });
  assert.ok(!/https?:\/\//.test(page), page.match(/https?:\/\/\S+/)?.[0]);
  assert.match(page, /src="game\.js"/);
  assert.match(page, /href="fonts\.css"/);
});
test('the release page is marked as such and shows its version', () => {
  const page = releasePage(source, { version: '1.2.3' });
  assert.match(page, /<html lang="en" data-release>/);
  assert.match(page, /<span id="version"> &middot; V1\.2\.3<\/span>/);
});
test('the project page address ends up in the page, escaped', () => {
  assert.match(releasePage(source, { version: '1.0.0', pageUrl: 'https://x.itch.io/a?b="c' }), /name="fd-page" content="https:\/\/x\.itch\.io\/a\?b=&quot;c"/);
});
test('a changed index.html that the build no longer understands is an error, not a broken release', () => {
  assert.throws(() => releasePage('<html></html>', { version: '1.0.0' }), /index\.html/);
});
test('a tag must match the version in package.json', () => {
  assert.doesNotThrow(() => checkTag('v1.2.3', '1.2.3'));
  assert.throws(() => checkTag('v1.2.4', '1.2.3'), /npm version/);
});
