// Pure: what the player currently carries, and the drop roll.
import { CONFIG } from './config.js';

export function createPickupState() {
  const s = {
    weapon: 'none',
    weaponRemaining: 0,
    shield: false,
    /** @returns {string[]} instant effects: 'bomb' | 'life' */
    collect(kind) {
      if (kind === 'spread' || kind === 'rapid') { s.weapon = kind; s.weaponRemaining = CONFIG.pickupSeconds; return []; }
      if (kind === 'shield') { s.shield = true; return []; }
      if (kind === 'bomb') return ['bomb'];
      if (kind === 'life') return ['life'];
      return [];
    },
    tick(dt) {
      if (s.weapon === 'none') return;
      s.weaponRemaining -= dt;
      if (s.weaponRemaining <= 0) { s.weapon = 'none'; s.weaponRemaining = 0; }
    },
    /** @returns {boolean} true if the shield took the hit */
    absorbHit() {
      if (!s.shield) return false;
      s.shield = false;
      return true;
    },
    reset() { s.weapon = 'none'; s.weaponRemaining = 0; s.shield = false; },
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
