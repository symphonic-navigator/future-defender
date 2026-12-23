import test from 'node:test';
import assert from 'node:assert/strict';
import { splitFrame } from '../src/timestep.js';

const MAX = 1 / 120;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

for (const hz of [30, 60, 75, 120, 144, 165, 240]) {
  test(`at ${hz} Hz every frame advances by exactly its own duration`, () => {
    const { n, h } = splitFrame(1 / hz, MAX);
    assert.ok(n >= 1, 'no frame may stand still');
    near(n * h, 1 / hz);
    assert.ok(h <= MAX + 1e-9, 'no step may be longer than the simulation allows');
  });
}
test('60 Hz still means two full steps', () => assert.equal(splitFrame(1 / 60, MAX).n, 2));
test('an empty frame takes no step', () => assert.equal(splitFrame(0, MAX).n, 0));
