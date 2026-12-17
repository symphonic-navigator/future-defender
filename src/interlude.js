// Pure: the deep-space interlude after every round of the three sectors.
// Waves first, against the clock. Enough kills in time call the boss; beating the boss earns a
// weapon that lasts until the ship is lost or the next interlude begins. Too few kills: no boss,
// and the player is told how close it was.
import { CONFIG } from './config.js';
import { ROUND } from './trackgen.js';

const WAVE_TYPES = (level) => [['drone', 5], ['weaver', 3], ['diver', level >= 9 ? 2 : 1], ['gunship', level >= 19 ? 1 : 0]];

function weighted(rng, table) {
  let total = 0;
  for (const [, w] of table) total += w;
  let r = rng() * total;
  for (const [k, w] of table) { r -= w; if (r < 0) return k; }
  return table[0][0];
}

/**
 * @param {{rng:()=>number, spawn:(sp:{type:string,band:number,x:number,z:number,pattern:string,phase:number})=>unknown}} deps
 */
export function createInterlude({ rng, spawn }) {
  const C = CONFIG.interlude;
  const W = CONFIG.corridorHalfWidth;
  const s = { phase: 'off', t: 0, kills: 0, waveT: 0, level: 0, gid: 0, goal: C.killGoals[0] };

  function spawnWave(pz) {
    const type = weighted(rng, WAVE_TYPES(s.level));
    const size = type === 'gunship' ? 1 : 4 + Math.floor(rng() * 3);
    const band = 1 + Math.floor(rng() * 3);
    const pattern = type === 'gunship' ? 'single' : ['line', 'column', 'vee'][Math.floor(rng() * 3)];
    const cx = (rng() * 2 - 1) * (W - 10);
    const z = pz + CONFIG.spawnAhead * 0.85;
    const group = size > 1 ? -(++s.gid) : 0;   // negative ids never clash with the sectors' formations
    for (let k = 0; k < size; k++) {
      let x = cx, zz = z;
      if (pattern === 'line') x = cx + (k - (size - 1) / 2) * 6;
      else if (pattern === 'column') zz = z + k * 9;
      else if (pattern === 'vee') { const o = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2); x = cx + o * 5; zz = z + Math.abs(o) * 6; }
      spawn({ type, band, x: Math.max(-(W - 2), Math.min(W - 2, x)), z: zz, pattern, phase: k, group, groupSize: size });
    }
  }

  return {
    /** 'off' | 'waves' | 'boss' | 'over' */
    get phase() { return s.phase; },
    get kills() { return s.kills; },
    get goal() { return s.goal; },
    /** Seconds left in the current phase. */
    get timeLeft() { return Math.max(0, (s.phase === 'waves' ? C.waveSeconds : s.phase === 'boss' ? C.bossSeconds : 0) - s.t); },

    /** @param level the space section's level: 9 is the first interlude, 19 the second, ... */
    start(level) {
      const round = Math.floor(level / ROUND);
      s.goal = C.killGoals[Math.min(round, C.killGoals.length - 1)];
      s.phase = 'waves'; s.t = 0; s.kills = 0; s.waveT = 0.8; s.level = level;
    },
    /** Debug: count enough kills to call the boss on the next tick. */
    debugCallBoss() { if (s.phase === 'waves') s.kills = s.goal; },
    stop() { s.phase = 'off'; s.t = 0; },

    /** @returns {null|'boss'|'missed'|'escaped'} what just happened */
    tick(dt, pz) {
      if (s.phase === 'waves') {
        s.t += dt; s.waveT -= dt;
        if (s.kills >= s.goal) { s.phase = 'boss'; s.t = 0; return 'boss'; }
        if (s.t >= C.waveSeconds) { s.phase = 'over'; return 'missed'; }
        if (s.waveT <= 0) { s.waveT = C.waveEvery; spawnWave(pz); }
      } else if (s.phase === 'boss') {
        s.t += dt;
        if (s.t >= C.bossSeconds) { s.phase = 'over'; return 'escaped'; }
      }
      return null;
    },

    /** Count a kill. The switch to the boss happens in the next tick. @returns {null|'won'} */
    onKill(type) {
      if (s.phase === 'waves' && type !== 'boss') s.kills++;
      else if (s.phase === 'boss' && type === 'boss') { s.phase = 'over'; return 'won'; }
      return null;
    },
  };
}
