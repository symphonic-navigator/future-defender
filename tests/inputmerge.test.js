import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeInput } from '../src/inputmerge.js';

const pad = (axes = [0, 0, 0, 0], pressed = {}, values = {}) => ({
  axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!pressed[i], value: values[i] ?? (pressed[i] ? 1 : 0) })),
});
const near = (a, b) => Math.abs(a - b) < 1e-6;
test('W+D gives a normalised up-right vector', () => {
  const s = mergeInput(new Set(['KeyW', 'KeyD']), null);
  assert.ok(near(Math.hypot(s.x, s.y), 1)); assert.ok(s.x > 0 && s.y > 0);
});
test('arrow keys work like WASD', () => {
  const s = mergeInput(new Set(['ArrowLeft', 'ArrowDown']), null);
  assert.ok(s.x < 0 && s.y < 0);
});
test('stick inside dead zone is zero; outside is rescaled', () => {
  assert.equal(mergeInput(new Set(), pad([0.1, -0.1])).x, 0);
  assert.equal(mergeInput(new Set(), pad([0.1, -0.1])).y, 0);
  const s = mergeInput(new Set(), pad([0.59, 0]));
  assert.ok(near(s.x, 0.5));
  assert.ok(near(mergeInput(new Set(), pad([1, 0])).x, 1));
});
test('stick up (axis 1 = -1) gives y = +1', () => {
  assert.ok(near(mergeInput(new Set(), pad([0, -1])).y, 1));
});
test('d-pad buttons 12-15 move', () => {
  assert.equal(mergeInput(new Set(), pad([0, 0], { 12: true })).y, 1);
  assert.equal(mergeInput(new Set(), pad([0, 0], { 15: true })).x, 1);
});
test('keyboard and pad combine and clamp to 1', () => {
  const s = mergeInput(new Set(['KeyD']), pad([1, 0]));
  assert.equal(s.x, 1);
});
test('null pad behaves as keyboard only', () => {
  const s = mergeInput(new Set(['Space', 'KeyA']), null);
  assert.equal(s.x, -1); assert.equal(s.fire, true); assert.equal(s.pause, false);
});
test('pad with missing buttons/axes does not throw', () => {
  for (const p of [{}, { axes: [], buttons: [] }, { axes: [NaN], buttons: [null] }, { axes: null, buttons: null }]) {
    const s = mergeInput(new Set(), p);
    assert.equal(s.x, 0); assert.equal(s.y, 0); assert.equal(s.fire, false);
  }
});
test('trigger value 0.2 does not fire, 0.5 fires', () => {
  assert.equal(mergeInput(new Set(), pad([0, 0], {}, { 7: 0.2 })).fire, false);
  assert.equal(mergeInput(new Set(), pad([0, 0], {}, { 7: 0.5 })).fire, true);
  assert.equal(mergeInput(new Set(), pad([0, 0], { 0: true })).fire, true);
});
test('pause and mute keys', () => {
  assert.equal(mergeInput(new Set(['Escape']), null).pause, true);
  assert.equal(mergeInput(new Set(['KeyP']), null).pause, true);
  assert.equal(mergeInput(new Set(['KeyM']), null).mute, true);
  assert.equal(mergeInput(new Set(), pad([0, 0], { 9: true })).pause, true);
});

test('afterburner: Tab on the keyboard, B or X on the pad; A stays fire', () => {
  const btn = (i) => ({ axes: [0, 0], buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: k === i, value: k === i ? 1 : 0 })) });
  assert.equal(mergeInput(new Set(['Tab']), null).boost, true);
  assert.equal(mergeInput(new Set(), btn(1)).boost, true, 'B');
  assert.equal(mergeInput(new Set(), btn(2)).boost, true, 'X');
  const a = mergeInput(new Set(), btn(0)); assert.equal(a.boost, false); assert.equal(a.fire, true);
});

test('brake: Left Shift or L2', () => {
  const l2 = { axes: [0, 0], buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: false, value: k === 6 ? 0.8 : 0 })) };
  assert.equal(mergeInput(new Set(['ShiftLeft']), null).brake, true);
  assert.equal(mergeInput(new Set(), l2).brake, true);
  assert.equal(mergeInput(new Set(), null).brake, false);
});

test('touch controls merge like another gamepad', () => {
  const idle = { x: 0, y: 0, fire: false, boost: false, brake: false };
  const s = mergeInput(new Set(), null, { ...idle, x: 0.4, y: -0.3, fire: true, brake: true });
  assert.ok(near(s.x, 0.4) && near(s.y, -0.3)); assert.equal(s.fire, true); assert.equal(s.brake, true); assert.equal(s.boost, false);
  assert.equal(mergeInput(new Set(), null, { ...idle, boost: true }).boost, true);
  assert.equal(mergeInput(new Set(['KeyD']), pad([1, 0]), { ...idle, x: 1 }).x, 1);
  assert.equal(mergeInput(new Set(['Space']), null, idle).fire, true);
});
