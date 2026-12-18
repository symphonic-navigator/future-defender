import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { speedForLevel, scoreForKill, lifeThresholds, livesEarned } from '../src/rules.js';

test('speed rises 6% per level and caps at 2.25x', () => {
  assert.equal(speedForLevel(0), CONFIG.baseSpeed);
  assert.ok(Math.abs(speedForLevel(1) - CONFIG.baseSpeed * (1 + CONFIG.speedPerLevel)) < 1e-9);
  assert.equal(speedForLevel(500), CONFIG.baseSpeed * 2.25);
});
test('score multiplier is +10% per level, integer result', () => {
  assert.equal(scoreForKill('drone', 0), CONFIG.baseScore.drone);
  assert.equal(scoreForKill('drone', 10), Math.round(CONFIG.baseScore.drone * 2));
  assert.ok(Number.isInteger(scoreForKill('weaver', 3)));
});
test('ground targets outscore air targets', () => {
  assert.ok(CONFIG.baseScore.target > CONFIG.baseScore.drone);
  assert.ok(CONFIG.baseScore.turret > CONFIG.baseScore.weaver);
});
test('life thresholds: 20000, then gaps x1.6', () => {
  assert.deepEqual(lifeThresholds(3), [20000, 52000, 103200]);
});
test('livesEarned counts thresholds crossed', () => {
  assert.equal(livesEarned(19999, 20000), 1);
  assert.equal(livesEarned(0, 60000), 2);
  assert.equal(livesEarned(20000, 20001), 0);
});
test('config is frozen and has the spec values', () => {
  assert.ok(Object.isFrozen(CONFIG));
  assert.equal(CONFIG.bands, 4);
  assert.equal(CONFIG.startLives, 3);
  assert.equal(CONFIG.maxLives, 5);
  assert.equal(CONFIG.dropChance, 0.08);
  assert.equal(CONFIG.dropMinGap, 12);
  assert.equal(CONFIG.invulnSeconds, 2);
});
