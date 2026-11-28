import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { bandOf, bandCenterY, shotHits, shipHitsBox, shipPassesRow } from '../src/collide.js';

const H = CONFIG.bandHeight, W = CONFIG.corridorHalfWidth;
test('bandOf maps the corridor floor to 0 and ceiling to 3, clamped', () => {
  assert.equal(bandOf(0.1), 0); assert.equal(bandOf(H * 4 - 0.1), 3);
  assert.equal(bandOf(-5), 0); assert.equal(bandOf(999), 3);
  for (let b = 0; b < 4; b++) assert.equal(bandOf(bandCenterY(b)), b);
});
test('shot a quarter band above a target still hits; a full band above misses', () => {
  const t = { x: 0, y: 10, z: 50, hw: 2, hh: 1, hd: 2 };
  assert.ok(shotHits({ x: 0, y: 10 + 1 + H / 4 - 0.01, z: 50 }, t));
  assert.ok(!shotHits({ x: 0, y: 10 + H, z: 50 }, t));
  assert.ok(!shotHits({ x: 9, y: 10, z: 50 }, t));
  assert.ok(!shotHits({ x: 0, y: 10, z: 80 }, t));
});
test('ship collision has no vertical generosity', () => {
  const s = CONFIG.shipHalfExtents;
  const box = { x: 0, y: 10, z: 0, hw: 2, hh: 1, hd: 2 };
  assert.ok(shipHitsBox({ x: 0, y: 10 + 1 + s.hh - 0.01, z: 0 }, box));
  assert.ok(!shipHitsBox({ x: 0, y: 10 + 1 + s.hh + 0.01, z: 0 }, box));
});
test('ship inside a gap passes; ship straddling the gap edge does not', () => {
  const row = { z: 0, type: 'wall', gaps: [{ band: 1, x: 5, width: 16 }], blockedBands: [0, 2, 3] };
  assert.ok(shipPassesRow({ x: 5, y: bandCenterY(1) }, row));
  assert.ok(!shipPassesRow({ x: 5 + 8, y: bandCenterY(1) }, row));
  assert.ok(!shipPassesRow({ x: 5, y: H * 2 - 0.2 }, row));
});
test('ship in the right x but wrong band does not pass', () => {
  const row = { z: 0, type: 'wall', gaps: [{ band: 1, x: 5, width: 16 }], blockedBands: [0, 2, 3] };
  assert.ok(!shipPassesRow({ x: 5, y: bandCenterY(2) }, row));
});
test('ship straddling two adjacent free bands passes', () => {
  const row = { z: 0, type: 'grid', gaps: [{ band: 2, x: 0, width: 2 * W }, { band: 3, x: 0, width: 2 * W }], blockedBands: [0, 1] };
  assert.ok(shipPassesRow({ x: -20, y: H * 3 }, row));
  assert.ok(!shipPassesRow({ x: -20, y: H * 2 }, row));
});
