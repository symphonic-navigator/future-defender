import test from 'node:test';
import assert from 'node:assert/strict';
import { loadHighScore, saveHighScore, HIGHSCORE_KEY } from '../src/highscore.js';

const mem = (init = {}) => { const m = { ...init }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
test('key name', () => assert.equal(HIGHSCORE_KEY, 'future-defender.highscore'));
test('missing key gives 0', () => assert.equal(loadHighScore(mem()), 0));
test('non-numeric, negative, NaN and Infinity values give 0', () => {
  for (const v of ['abc', '-5', 'NaN', 'Infinity', '', '{}', '1e999']) assert.equal(loadHighScore(mem({ [HIGHSCORE_KEY]: v })), 0, v);
});
test('storage whose getItem throws gives 0', () => {
  assert.equal(loadHighScore({ getItem() { throw new Error('denied'); } }), 0);
});
test('storage that is null or undefined gives 0', () => {
  assert.equal(loadHighScore(null), 0); assert.equal(loadHighScore(undefined), 0);
});
test('saveHighScore returns false and does not throw when setItem throws', () => {
  assert.equal(saveHighScore({ setItem() { throw new Error('quota'); } }, 10), false);
  assert.equal(saveHighScore(null, 10), false);
});
test('round trip stores and loads an integer', () => {
  const s = mem(); assert.equal(saveHighScore(s, 12345.7), true); assert.equal(loadHighScore(s), 12345);
});
