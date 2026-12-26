import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { buttonAt, onStickSide, stickVector, touchLayout } from '../src/touchmath.js';

const SCREENS = [[568, 320], [667, 331], [844, 390], [932, 430], [1024, 768], [1366, 1024]];
const all = (l) => [l.stick, ...Object.values(l.buttons)];

test('every control is on the screen, clear of the notch and of the others, at every size', () => {
  const insets = { left: 47, right: 47, bottom: 21 };
  for (const [w, h] of SCREENS) for (const size of ['S', 'M', 'L']) for (const swap of [false, true]) for (const autofire of [false, true]) {
    const l = touchLayout(w, h, { size, swap, autofire, insets }), c = all(l), at = `${w}x${h} ${size} ${swap} ${autofire}`;
    for (const { x, y, r } of c) assert.ok(x - r >= insets.left && x + r <= w - insets.right && y - r >= 0 && y + r <= h - insets.bottom, at);
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) assert.ok(Math.hypot(c[i].x - c[j].x, c[i].y - c[j].y) > c[i].r + c[j].r, `overlap ${at}`);
    for (const b of Object.values(l.buttons)) { assert.ok(b.r * 2 >= 44, 'big enough for a thumb'); assert.ok(!onStickSide(l, w, b.x), at); }
    assert.ok(onStickSide(l, w, l.stick.x), at);
  }
});
test('there is a fire button only without autofire', () => {
  assert.deepEqual(Object.keys(touchLayout(844, 390).buttons), ['boost', 'brake']);
  assert.deepEqual(Object.keys(touchLayout(844, 390, { autofire: false }).buttons), ['fire', 'boost', 'brake']);
});
test('swapping mirrors the controls', () => {
  const a = touchLayout(844, 390), b = touchLayout(844, 390, { swap: true });
  assert.ok(Math.abs(a.stick.x + b.stick.x - 844) < 1e-9); assert.ok(Math.abs(a.buttons.boost.x + b.buttons.boost.x - 844) < 1e-9);
});
test('a thumb hits the nearest button within reach, and nothing far away', () => {
  const l = touchLayout(844, 390), { boost, brake } = l.buttons;
  assert.equal(buttonAt(l, boost.x + 5, boost.y - 5), 'boost'); assert.equal(buttonAt(l, brake.x, brake.y), 'brake');
  assert.equal(buttonAt(l, brake.x - brake.r * 1.3, brake.y), 'brake', 'a little beside it still counts');
  assert.equal(buttonAt(l, 500, 60), null);
});
test('stick: up is positive, dead zone in the middle, full at the rim', () => {
  const base = { x: 100, y: 100 };
  assert.deepEqual([stickVector(base, 100, 100, 50).x, stickVector(base, 103, 100, 50).x], [0, 0]);
  assert.ok(Math.abs(stickVector(base, 100, 50, 50).y - 1) < 1e-9);
  assert.ok(Math.abs(stickVector(base, 150, 100, 50).x - 1) < 1e-9);
  const half = stickVector(base, 100 + 50 * (CONFIG.touch.deadZone + (1 - CONFIG.touch.deadZone) / 2), 100, 50);
  assert.ok(Math.abs(half.x - 0.5) < 1e-9 && half.y === 0);
});
test('stick: past the rim the base follows, so turning round works at once', () => {
  const far = stickVector({ x: 100, y: 100 }, 260, 100, 50);
  assert.ok(Math.abs(far.x - 1) < 1e-9); assert.ok(Math.abs(far.base.x - 210) < 1e-9);
  assert.ok(stickVector(far.base, 200, 100, 50).x < 0);
});
