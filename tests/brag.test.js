import test from 'node:test';
import assert from 'node:assert/strict';
import { bragHash, readBrag, bragText } from '../src/brag.js';

const run = { score: 76577, level: 17, date: new Date(Date.UTC(2026, 11, 17, 20)) };

test('a brag link reads back to the same run', () => {
  const h = bragHash(run);
  assert.match(h, /^brag-[0-9a-z-]+$/, 'only characters an artifact hash keeps');
  const r = readBrag('#' + h);
  assert.equal(r.score, 76577); assert.equal(r.level, 17);
  assert.equal(r.date.toISOString().slice(0, 10), '2026-12-17');
});
test('changing any part breaks the seal', () => {
  const h = bragHash(run);
  const parts = h.split('-');
  const tampered = [...parts]; tampered[1] = (parseInt(parts[1], 36) + 1000).toString(36);
  assert.equal(readBrag(tampered.join('-')), null);
  assert.equal(readBrag(h.slice(0, -1) + (h.endsWith('a') ? 'b' : 'a')), null);
  assert.equal(readBrag('#nonsense'), null); assert.equal(readBrag(''), null);
});
test('inside a portal the brag is a text with the page address, not a link to the inner frame', () => {
  const run = { score: 76577, level: 17, date: new Date(Date.UTC(2026, 11, 17)) };
  assert.equal(bragText(run, 'https://example.itch.io/future-defender'),
    'FUTURE DEFENDER · 0076577 points · level 18 · 2026-12-17\nhttps://example.itch.io/future-defender');
  assert.equal(bragText(run, ''), 'FUTURE DEFENDER · 0076577 points · level 18 · 2026-12-17');
});
