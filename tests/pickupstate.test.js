import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { makeRng } from '../src/trackgen.js';
import { createPickupState, rollDrop } from '../src/pickupstate.js';

test('weapon pickup lasts CONFIG.pickupSeconds then reverts to none', () => {
  const p = createPickupState(); p.collect('spread');
  assert.equal(p.weapon, 'spread'); assert.equal(p.weaponRemaining, CONFIG.pickupSeconds);
  p.tick(CONFIG.pickupSeconds - 0.1); assert.equal(p.weapon, 'spread');
  p.tick(0.2); assert.equal(p.weapon, 'none'); assert.equal(p.weaponRemaining, 0);
});
test('a new weapon pickup replaces the active one and resets the timer', () => {
  const p = createPickupState(); p.collect('spread'); p.tick(5); p.collect('rapid');
  assert.equal(p.weapon, 'rapid'); assert.equal(p.weaponRemaining, CONFIG.pickupSeconds);
});
test('shield coexists with a weapon pickup', () => {
  const p = createPickupState(); p.collect('rapid'); p.collect('shield');
  assert.equal(p.weapon, 'rapid'); assert.equal(p.shield, true);
});
test('second shield does not stack', () => {
  const p = createPickupState(); p.collect('shield'); p.collect('shield');
  assert.equal(p.absorbHit(), true); assert.equal(p.absorbHit(), false);
});
test('absorbHit consumes the shield once', () => {
  const p = createPickupState(); assert.equal(p.absorbHit(), false);
  p.collect('shield'); assert.equal(p.absorbHit(), true); assert.equal(p.shield, false);
});
test('bomb and life return an instant effect and change no timers', () => {
  const p = createPickupState(); p.collect('rapid'); p.tick(2);
  const before = p.weaponRemaining;
  assert.deepEqual(p.collect('bomb'), ['bomb']); assert.deepEqual(p.collect('life'), ['life']);
  assert.equal(p.weapon, 'rapid'); assert.equal(p.weaponRemaining, before);
  assert.deepEqual(p.collect('spread'), []);
});
test('reset clears everything', () => {
  const p = createPickupState(); p.collect('rapid'); p.collect('shield'); p.reset();
  assert.equal(p.weapon, 'none'); assert.equal(p.shield, false);
});
test('rollDrop is always null before dropMinGap', () => {
  const rng = makeRng(5);
  for (let i = 0; i < 5000; i++) assert.equal(rollDrop(rng, CONFIG.dropMinGap - 0.01), null);
});
test('rollDrop rate after the gap is about dropChance, with the planned weights', () => {
  const rng = makeRng(5); const c = { spread: 0, rapid: 0, shield: 0, bomb: 0 }; let n = 0;
  for (let i = 0; i < 40000; i++) { const k = rollDrop(rng, 99); if (k) { n++; c[k]++; } }
  assert.ok(Math.abs(n / 40000 - CONFIG.dropChance) < 0.01);
  assert.ok(c.bomb < c.shield && c.shield < c.spread && c.bomb > 0);
});
