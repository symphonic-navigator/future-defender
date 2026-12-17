import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { makeRng } from '../src/trackgen.js';
import { createInterlude } from '../src/interlude.js';

const C = CONFIG.interlude;
const make = () => { const spawned = []; const il = createInterlude({ rng: makeRng(3), spawn: (sp) => spawned.push(sp) }); return { il, spawned }; };
const run = (il, seconds, dt = 0.05) => { const ev = []; for (let t = 0; t < seconds; t += dt) { const e = il.tick(dt, 0); if (e) ev.push(e); } return ev; };

test('off until started; waves spawn on a timer', () => {
  const { il, spawned } = make();
  assert.equal(il.phase, 'off'); assert.deepEqual(run(il, 5), []); assert.equal(spawned.length, 0);
  il.start(9); run(il, C.waveEvery * 3);
  assert.equal(il.phase, 'waves'); assert.ok(spawned.length >= 3 * 4, 'several formations');
  assert.ok(spawned.every((s) => s.band >= 1 && s.band <= 3 && Math.abs(s.x) <= CONFIG.corridorHalfWidth));
});
test('enough kills in time call the boss', () => {
  const { il } = make(); il.start(9);
  for (let i = 0; i < C.killGoals[0]; i++) assert.equal(il.onKill('drone'), null);
  assert.deepEqual(run(il, 0.1), ['boss']); assert.equal(il.phase, 'boss');
});
test('too few kills when the clock runs out: missed, with the count kept for the banner', () => {
  const { il } = make(); il.start(9);
  for (let i = 0; i < C.killGoals[0] - 6; i++) il.onKill('weaver');
  assert.deepEqual(run(il, C.waveSeconds + 0.2), ['missed']);
  assert.equal(il.phase, 'over'); assert.equal(il.kills, C.killGoals[0] - 6); assert.equal(il.goal, C.killGoals[0]);
});
test('killing the boss wins; letting it live too long lets it escape', () => {
  let { il } = make(); il.start(9);
  for (let i = 0; i < C.killGoals[0]; i++) il.onKill('drone'); run(il, 0.1);
  assert.equal(il.onKill('drone'), null, 'escorts during the boss fight do not end it');
  assert.equal(il.onKill('boss'), 'won'); assert.equal(il.phase, 'over');
  ({ il } = make()); il.start(9);
  for (let i = 0; i < C.killGoals[0]; i++) il.onKill('drone'); run(il, 0.1);
  assert.deepEqual(run(il, C.bossSeconds + 0.2), ['escaped']);
});
test('no more waves once the interlude is over, and stop() switches it off', () => {
  const { il, spawned } = make(); il.start(9); run(il, C.waveSeconds + 0.2);
  const n = spawned.length; run(il, 10); assert.equal(spawned.length, n);
  il.stop(); assert.equal(il.phase, 'off');
});

test('the kill goal climbs with each interlude: 25, 30, then 35 for good', () => {
  const { il } = make();
  const goals = [9, 19, 29, 39, 99].map((lvl) => { il.start(lvl); return il.goal; });
  assert.deepEqual(goals, [25, 30, 35, 35, 35]);
});
