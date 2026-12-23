import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuality } from '../src/quality.js';

const feed = (q, ms, n) => { let l; for (let i = 0; i < n; i++) l = q.sample(ms); return l; };
test('stays at 0 on good frames', () => { const q = createQuality(); assert.equal(feed(q, 10, 5000), 0); });
test('90 slow frames step down exactly one tier', () => {
  const q = createQuality(); assert.equal(feed(q, 30, 89), 0); assert.equal(q.sample(30), 1); assert.equal(q.level, 1);
});
test('a single slow frame does not step down', () => {
  const q = createQuality(); feed(q, 10, 50); q.sample(200); assert.equal(feed(q, 10, 500), 0);
});
test('slow streak is reset by a good frame', () => {
  const q = createQuality(); feed(q, 30, 80); q.sample(10); assert.equal(feed(q, 30, 80), 0);
});
test('600 fast frames step back up one tier', () => {
  const q = createQuality(); feed(q, 30, 180); assert.equal(q.level, 2);
  assert.equal(feed(q, 10, 599), 2); assert.equal(q.sample(10), 1);
});
test('never goes below 0 or above 4', () => {
  const q = createQuality(); assert.equal(feed(q, 50, 5000), 4); assert.equal(feed(q, 5, 50000), 0);
});
test('a 60 Hz display earns its quality back: vsync frames are not slow frames', () => {
  const q = createQuality(); feed(q, 30, 90); assert.equal(q.level, 1);
  assert.equal(feed(q, 1000 / 60, 600), 0);
});
test('a tier that proves too heavy is retried less and less often', () => {
  const q = createQuality(); feed(q, 30, 90); feed(q, 16.7, 600); assert.equal(q.level, 0);
  feed(q, 30, 90); assert.equal(q.level, 1);
  assert.equal(feed(q, 16.7, 1199), 1); assert.equal(q.sample(16.7), 0);
});
