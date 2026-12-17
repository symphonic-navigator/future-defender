import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { createChain } from '../src/chain.js';

const clear = (c, g, n) => { c.add(g, n); let r = null; for (let i = 0; i < n; i++) r = c.kill(g); return r; };

test('a formation counts once its last member is down', () => {
  const c = createChain(); c.add(7, 3);
  assert.equal(c.kill(7), null); assert.equal(c.kill(7), null); assert.equal(c.kill(7), 'cleared'); assert.equal(c.count, 1);
});
test('every chainLength cleared formations in a row earn a reward', () => {
  const c = createChain(); const out = [];
  for (let g = 1; g <= 2 * CONFIG.chainLength; g++) out.push(clear(c, g, 3));
  assert.deepEqual(out.filter((r) => r === 'reward').length, 2);
  assert.equal(out[CONFIG.chainLength - 1], 'reward');
});
test('one member slipping past breaks the chain; singles and unknown groups do not count', () => {
  const c = createChain(); clear(c, 1, 3); clear(c, 2, 3);
  c.add(3, 4); c.kill(3); c.lost(3); assert.equal(c.count, 0);
  assert.equal(c.kill(3), null, 'the broken formation is forgotten');
  assert.equal(c.kill(0), null); assert.equal(c.kill(99), null);
});
test('reset forgets everything', () => {
  const c = createChain(); clear(c, 1, 3); c.add(2, 3); c.reset();
  assert.equal(c.count, 0); assert.equal(c.kill(2), null);
});
