import test from 'node:test';
import assert from 'node:assert/strict';
import { bloomFactors, createQuality } from '../src/quality.js';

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
  const q = createQuality(); assert.equal(feed(q, 50, 90 * 4), 4); assert.equal(feed(q, 40, 5000), 4); assert.equal(feed(q, 5, 50000), 0);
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
test('a phone starts lower and never climbs to full resolution', () => {
  const q = createQuality({ start: 2, best: 1 });
  assert.equal(q.level, 2); assert.equal(feed(q, 10, 50000), 1);
});
test('a display held at 30 Hz gets its good picture back: a cheaper one was no faster', () => {
  const q = createQuality({ start: 2, best: 1 });
  assert.equal(feed(q, 33.3, 180), 4);
  assert.equal(feed(q, 33.3, 90), 2);
  assert.equal(feed(q, 33.3, 5000), 2, 'and it stays there');
});
test('once the 30 Hz limit is gone, the governor works again', () => {
  const q = createQuality({ start: 2, best: 1 });
  feed(q, 33.3, 270); feed(q, 16.7, 100);
  assert.equal(feed(q, 30, 90), 3);
});

const near = (a, b) => Math.abs(a - b) < 1e-9;
const weights = (scale, r = 0.45) => bloomFactors(scale, r).map((f) => f * (1 - r) + (1.2 - f) * r);   // as the shader mixes them
test('bloom at full resolution keeps the factors of three.js', () => {
  bloomFactors(1, 0.45).forEach((f, i) => assert.ok(near(f, [1, 0.8, 0.6, 0.4, 0.2][i])));
});
test('smaller bloom pictures drop their widest blurs and never get brighter', () => {
  const sum = (a) => a.reduce((x, y) => x + y, 0), full = sum(weights(1));
  assert.ok(near(weights(0.5)[4], 0), 'at half size the widest blur is twice as wide as any before');
  for (const s of [0.77, 0.5, 0.335, 0.295]) { const w = weights(s); assert.ok(w.every((x) => x > -1e-9)); assert.ok(sum(w) <= full && sum(w) > full * 0.75, `${s}: ${sum(w) / full}`); }
});
