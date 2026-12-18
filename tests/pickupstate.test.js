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
test('spread and rapid stack; picking one again restarts only its own timer', () => {
  const p = createPickupState(); p.collect('spread'); p.tick(5); p.collect('rapid');
  assert.ok(p.has('spread') && p.has('rapid'), 'both at once');
  p.tick(CONFIG.pickupSeconds - 5 + 0.01); assert.equal(p.has('spread'), false); assert.equal(p.has('rapid'), true);
  p.collect('spread'); assert.ok(Math.abs(p.weaponLevel('spread') - 1) < 1e-9);
});

test('a new ship starts with a full shield', () => {
  const p = createPickupState();
  assert.equal(p.shieldHp, CONFIG.shieldMax); assert.equal(p.shield, true); assert.equal(p.shieldLevel, 1);
});
test('the shield absorbs shieldMax hits, then the next hit goes through', () => {
  const p = createPickupState();
  for (let i = 0; i < CONFIG.shieldMax; i++) assert.equal(p.absorbHit(), true);
  assert.equal(p.shield, false); assert.equal(p.absorbHit(), false);
});
test('a crash drains the whole shield but is survived', () => {
  const p = createPickupState();
  assert.equal(p.absorbHit(true), true); assert.equal(p.shieldHp, 0); assert.equal(p.absorbHit(true), false);
});
test('the shield recharges one point per shieldRechargeSeconds after the delay', () => {
  const p = createPickupState(); p.absorbHit(); p.absorbHit();
  p.tick(CONFIG.shieldRechargeDelay - 0.05); assert.equal(p.shieldHp, CONFIG.shieldMax - 2);
  p.tick(0.05 + CONFIG.shieldRechargeSeconds + 0.01); assert.equal(p.shieldHp, CONFIG.shieldMax - 1);
  p.tick(CONFIG.shieldRechargeSeconds); assert.equal(p.shieldHp, CONFIG.shieldMax); assert.equal(p.shieldCharge, 0);
  p.tick(100); assert.equal(p.shieldHp, CONFIG.shieldMax);
});
test('a hit restarts the recharge delay and drops partial charge', () => {
  const p = createPickupState(); p.absorbHit();
  p.tick(CONFIG.shieldRechargeDelay + CONFIG.shieldRechargeSeconds / 2); assert.ok(p.shieldCharge > 0.4);
  p.absorbHit(); assert.equal(p.shieldCharge, 0);
  p.tick(CONFIG.shieldRechargeDelay - 0.1); assert.equal(p.shieldCharge, 0);
});
test('a shield pickup refills it at once and coexists with a weapon', () => {
  const p = createPickupState(); p.collect('rapid'); p.absorbHit(true); p.collect('shield');
  assert.equal(p.weapon, 'rapid'); assert.equal(p.shieldHp, CONFIG.shieldMax);
});
test('bomb and life return an instant effect and change no timers', () => {
  const p = createPickupState(); p.collect('rapid'); p.tick(2);
  const before = p.weaponRemaining;
  assert.deepEqual(p.collect('bomb'), ['bomb']); assert.deepEqual(p.collect('life'), ['life']);
  assert.equal(p.weapon, 'rapid'); assert.equal(p.weaponRemaining, before);
  assert.deepEqual(p.collect('spread'), []);
});
test('reset clears the weapon and refills the shield', () => {
  const p = createPickupState(); p.collect('rapid'); p.absorbHit(true); p.reset();
  assert.equal(p.weapon, 'none'); assert.equal(p.shieldHp, CONFIG.shieldMax);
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

test('the boss reward lasts, stacks with the other timed weapon, and goes with the ship or the next interlude', () => {
  const p = createPickupState(); p.keepWeapon('spread');
  p.tick(CONFIG.pickupSeconds * 5); assert.equal(p.has('spread'), true); assert.equal(p.weaponLevel('spread'), 1);
  p.collect('rapid'); assert.ok(p.has('rapid') && p.has('spread'), 'a timed rapid stacks on the kept spread');
  p.collect('shield'); assert.equal(p.shieldHp, CONFIG.shieldMax, 'other pickups still work');
  p.dropWeapon(); assert.equal(p.has('spread'), false); assert.equal(p.has('rapid'), true, 'timed weapons outlive the reward');
  p.keepWeapon('rapid'); p.reset(); assert.equal(p.weapon, 'none'); assert.equal(p.weaponKept, false);
});
