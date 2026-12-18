// Pure: what the player currently carries, and the drop roll.
import { CONFIG } from './config.js';

export function createPickupState() {
  const s = {
    /** Seconds left on each timed weapon. Spread and rapid stack: both can run at once. */
    timers: { spread: 0, rapid: 0 },
    /** The boss reward ('spread' | 'rapid' | null): lasts until the ship is lost or the next interlude begins. */
    kept: null,
    has(kind) { return s.kept === kind || s.timers[kind] > 0; },
    /** 0..1 for the HUD; 1 for the kept weapon. */
    weaponLevel(kind) { return s.kept === kind ? 1 : Math.max(0, s.timers[kind] / CONFIG.pickupSeconds); },
    /** Compatibility: the first active weapon, or 'none'. */
    get weapon() { return s.has('spread') ? 'spread' : s.has('rapid') ? 'rapid' : 'none'; },
    get weaponKept() { return s.kept !== null; },
    get weaponRemaining() { const k = s.weapon; return k === 'none' ? 0 : (s.kept === k ? CONFIG.pickupSeconds : s.timers[k]); },
    /** Whole shield points left (0..shieldMax). Recharges by itself after a quiet spell. */
    shieldHp: CONFIG.shieldMax,
    /** Progress towards the next point, 0..1. */
    shieldCharge: 0,
    sinceHit: Infinity,
    get shield() { return s.shieldHp > 0; },
    /** 0..1 for the HUD bar, including the point that is charging. */
    get shieldLevel() { return Math.min(1, (s.shieldHp + s.shieldCharge) / CONFIG.shieldMax); },
    /** @returns {string[]} instant effects: 'bomb' | 'life' */
    collect(kind) {
      if (kind === 'spread' || kind === 'rapid') { if (s.kept !== kind) s.timers[kind] = CONFIG.pickupSeconds; return []; }
      if (kind === 'shield') { s.shieldHp = CONFIG.shieldMax; s.shieldCharge = 0; return []; }
      if (kind === 'bomb') return ['bomb'];
      if (kind === 'life') return ['life'];
      return [];
    },
    tick(dt) {
      s.sinceHit += dt;
      if (s.shieldHp < CONFIG.shieldMax && s.sinceHit >= CONFIG.shieldRechargeDelay) {
        s.shieldCharge += Math.min(dt, s.sinceHit - CONFIG.shieldRechargeDelay) / CONFIG.shieldRechargeSeconds;
        while (s.shieldCharge >= 1 && s.shieldHp < CONFIG.shieldMax) { s.shieldHp++; s.shieldCharge -= 1; }
        if (s.shieldHp >= CONFIG.shieldMax) s.shieldCharge = 0;
      }
      for (const k of ['spread', 'rapid']) if (s.timers[k] > 0) s.timers[k] = Math.max(0, s.timers[k] - dt);
    },
    /**
     * A hit lands. Any hit stops the recharge for a while.
     * @param drain true for crashes into walls and structures: they take the whole shield
     * @returns {boolean} true if the shield took the hit
     */
    absorbHit(drain = false) {
      s.sinceHit = 0; s.shieldCharge = 0;
      if (s.shieldHp <= 0) return false;
      s.shieldHp = drain ? 0 : s.shieldHp - 1;
      return true;
    },
    /** Boss reward: `kind` until the ship is lost or dropWeapon() is called. */
    keepWeapon(kind) { s.kept = kind; s.timers[kind] = 0; },
    /** A new interlude begins: the reward from the last one is spent (timed weapons keep running). */
    dropWeapon() { s.kept = null; },
    /** New ship: weapons gone, shield full. */
    reset() { s.kept = null; s.timers.spread = 0; s.timers.rapid = 0; s.shieldHp = CONFIG.shieldMax; s.shieldCharge = 0; s.sinceHit = Infinity; },
  };
  return s;
}

const KINDS = Object.keys(CONFIG.dropWeights);
const TOTAL = KINDS.reduce((a, k) => a + CONFIG.dropWeights[k], 0);

/** Called once per kill. */
export function rollDrop(rng, secondsSinceLastDrop) {
  if (secondsSinceLastDrop < CONFIG.dropMinGap) return null;
  if (rng() >= CONFIG.dropChance) return null;
  let r = rng() * TOTAL;
  for (const k of KINDS) { r -= CONFIG.dropWeights[k]; if (r < 0) return k; }
  return KINDS[0];
}
