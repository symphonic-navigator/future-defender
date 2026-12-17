// Pure: endless track generator. All z values are relative to the section start.
import { CONFIG } from './config.js';
import { speedForLevel } from './rules.js';

const W = CONFIG.corridorHalfWidth;
const H = CONFIG.bandHeight;
const BIOMES = ['urban', 'desert', 'sea'];
const FULL = 2 * W;

/** Deterministic PRNG (mulberry32), returns 0..1. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const range = (rng, lo, hi) => lo + rng() * (hi - lo);
const pick = (rng, arr) => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

function weighted(rng, table) {
  let total = 0;
  for (const [, w] of table) total += w;
  let r = rng() * total;
  for (const [k, w] of table) { r -= w; if (r < 0) return k; }
  return table[0][0];
}

function blockedOf(gaps) {
  const free = new Set(gaps.map((g) => g.band));
  return [0, 1, 2, 3].filter((b) => !free.has(b));
}

function makeWall(rng, z, level, prev, forbidBand, dt) {
  const bands = [0, 1, 2, 3].filter((b) => b !== forbidBand && (!prev || Math.abs(b - prev.band) * H <= 0.6 * CONFIG.strafeSpeedY * dt));
  const band = pick(rng, bands);
  const width = lerp(22, 13, Math.min(level / 20, 1));
  const lim = W - width / 2;
  let x = range(rng, -lim, lim);
  if (prev && prev.width < FULL) x = clamp(x, prev.x - 0.6 * CONFIG.strafeSpeedX * dt, prev.x + 0.6 * CONFIG.strafeSpeedX * dt);
  x = clamp(x, -lim, lim);
  const gaps = [{ band, x, width }];
  if (rng() < 0.35) {
    const b2 = pick(rng, [0, 1, 2, 3].filter((b) => b !== band));
    const side = x >= 0 ? -1 : 1;
    gaps.push({ band: b2, x: side * range(rng, 4, lim), width });
    // now and then the upper of the two gaps is a bonus gate (never the deck band, that one has its own reward)
    if (rng() < CONFIG.bonusGateChance) { const hi = gaps[0].band > gaps[1].band ? gaps[0] : gaps[1]; if (hi.band >= 1) hi.bonus = true; }
  }
  return { z, type: 'wall', gaps, blockedBands: blockedOf(gaps) };
}

/** A barrier blocks bands from the ground up, a grid hangs in the air. Free bands are full-width gaps. */
function randomBlocked(rng, type) {
  if (type === 'barrier') { const top = Math.floor(rng() * 3); return [0, 1, 2].filter((b) => b <= top); }
  const a = 1 + Math.floor(rng() * 3);
  const b = a + Math.floor(rng() * (4 - a));
  return [1, 2, 3].filter((v) => v >= a && v <= b);
}

function makeBand(rng, z, type, forbidBand, forceBlocked) {
  for (let tries = 0; ; tries++) {
    const blocked = forceBlocked ?? randomBlocked(rng, type);
    const free = [0, 1, 2, 3].filter((b) => !blocked.includes(b));
    let choices = free.filter((b) => b !== forbidBand);
    if (choices.length === 0) {
      if (!forceBlocked && tries < 10) continue;
      choices = free; // rowsValid() rejects the section if this breaks the no-three rule
    }
    const primary = pick(rng, choices);
    const gaps = [primary, ...free.filter((b) => b !== primary)].map((band) => ({ band, x: 0, width: FULL }));
    return { z, type, gaps, blockedBands: blocked.slice() };
  }
}

function buildRows(rng, kind, level, length, v) {
  const minGap = CONFIG.minReactionSeconds * v;
  const n = kind === 'fortress' ? clamp(4 + Math.floor(level / 3), 4, 7) : 2;
  const zStart = minGap;
  const zEnd = length - 0.25 * minGap;
  const spacing = (zEnd - zStart) / n;
  const rows = [];
  let split = null;
  if (kind === 'open') {
    const top = Math.floor(rng() * 3);            // barrier blocks 0..top, grid blocks the rest
    const low = [0, 1, 2].filter((b) => b <= top);
    const high = [1, 2, 3].filter((b) => b > top);
    split = rng() < 0.5 ? [['barrier', low], ['grid', high]] : [['grid', high], ['barrier', low]];
  }
  for (let i = 0; i < n; i++) {
    const z = zStart + i * spacing + rng() * (spacing - minGap) * 0.9;
    const prev = rows.length ? rows[rows.length - 1] : null;
    const prevGap = prev ? prev.gaps[0] : null;
    const dt = prev ? (z - prev.z) / v : 99;
    const forbid = rows.length >= 2 && rows[rows.length - 1].gaps[0].band === rows[rows.length - 2].gaps[0].band ? rows[rows.length - 1].gaps[0].band : -1;
    if (split) rows.push(makeBand(rng, z, split[i][0], forbid, split[i][1]));
    else {
      const type = weighted(rng, [['wall', 65], ['grid', 20], ['barrier', 15]]);
      rows.push(type === 'wall' ? makeWall(rng, z, level, prevGap, forbid, dt) : makeBand(rng, z, type, forbid, null));
    }
  }
  return rows;
}

function rowsValid(rows, kind) {
  const blocked = new Set(rows.flatMap((r) => r.blockedBands));
  if (blocked.size < 4) return false;
  for (let i = 2; i < rows.length; i++) {
    if (rows[i].gaps[0].band === rows[i - 1].gaps[0].band && rows[i - 1].gaps[0].band === rows[i - 2].gaps[0].band) return false;
  }
  if (kind === 'fortress' && rows.filter((r) => r.type === 'wall').length < 2) return false;
  return true;
}

const STRUCTURE_KINDS = {
  urban: [['tower', 5], ['block', 4]],
  desert: [['needle', 5], ['bunker', 4]],
  sea: [['platform', 4], ['ship', 3], ['mast', 3]],
};

function structureDims(rng, kind) {
  switch (kind) {
    case 'tower': return { w: range(rng, 7, 11), d: range(rng, 7, 11), h: range(rng, 12, 25) };
    case 'block': return { w: range(rng, 8, 14), d: range(rng, 8, 14), h: range(rng, 4, 8) };
    case 'needle': return { w: range(rng, 4, 5.5), d: range(rng, 4, 5.5), h: range(rng, 10, 22) };
    case 'bunker': return { w: range(rng, 9, 13), d: range(rng, 8, 10), h: range(rng, 4, 6) };
    case 'platform': return { w: 13, d: 13, h: 9 };
    case 'ship': return { w: 8, d: 40, h: 6 };
    default: return { w: 2.5, d: 2.5, h: range(rng, 13, 18) }; // mast
  }
}

const SHIP = CONFIG.shipHalfExtents;
const ESCAPE_MARGIN = 1;
const SX = 0.6 * CONFIG.strafeSpeedX;   // same 60 % reach rule the walls use, it covers the acceleration lag
const SY = 0.6 * CONFIG.strafeSpeedY;
const X_MAX = W - SHIP.hw;
const Y_MAX = CONFIG.bands * H - SHIP.hh;

/**
 * Seconds a ship needs to get from a row gap to a point where it clears structure `s`
 * (over the top, or past its left or right side). Infinity if there is no such point.
 */
export function escapeSeconds(s, gap) {
  const yHi = (gap.band + 1) * H - SHIP.hh;
  const halfFree = gap.width / 2 - SHIP.hw;
  const xLo = Math.max(-X_MAX, gap.x - halfFree);
  const xHi = Math.min(X_MAX, gap.x + halfFree);
  const over = s.h + SHIP.hh + ESCAPE_MARGIN;
  const left = s.x - s.w / 2 - SHIP.hw - ESCAPE_MARGIN;
  const right = s.x + s.w / 2 + SHIP.hw + ESCAPE_MARGIN;
  let best = Infinity;
  if (over <= Y_MAX) best = Math.min(best, Math.max(0, over - yHi) / SY);
  if (left >= -X_MAX) best = Math.min(best, Math.max(0, xLo - left) / SX);
  if (right <= X_MAX) best = Math.min(best, Math.max(0, right - xHi) / SX);
  return best;
}

/** Seconds between a row and the near face of structure `s`, either way round. */
export function rowStructureSeconds(row, s, v) {
  const gap = row.z < s.z ? (s.z - s.d / 2) - (row.z + CONFIG.rowHalfDepth) : (row.z - CONFIG.rowHalfDepth) - (s.z + s.d / 2);
  return (gap - SHIP.hd) / v;
}

/**
 * Seconds needed to get past `s` from gap `g` of row `r`. A wall in front hides the obstacle
 * until the ship is at the gap, so a real dodge behind a wall gets reaction time on top.
 */
export function neededSeconds(s, r, g) {
  const e = escapeSeconds(s, g);
  return e > 0 && r.type === 'wall' && r.z < s.z ? e + CONFIG.wallReactionSeconds : e;
}

/** True when every gap of every nearby row leaves time to get past `s` (and back into the next gap). */
export function structureFair(s, rows, v) {
  for (const r of rows) {
    const dt = rowStructureSeconds(r, s, v);
    if (dt > CONFIG.fairnessWindow) continue;
    if (dt <= 0) return false;
    for (const g of r.gaps) if (neededSeconds(s, r, g) > dt) return false;
  }
  return true;
}

/** The previous section's rows, shifted so they sit in front of the next section (negative z). */
export function tailOf(section) {
  return section.rows.map((r) => ({ ...r, z: r.z - section.length }));
}

function buildStructures(rng, biome, kind, rows, length, v, near) {
  const out = [];
  const want = kind === 'open' ? 9 : 6;
  const rowClear = 0.35 * CONFIG.minReactionSeconds * v;
  const spacing = 0.6 * v;
  for (let tries = 0; tries < 60 && out.length < want; tries++) {
    const k = weighted(rng, STRUCTURE_KINDS[biome]);
    const dim = structureDims(rng, k);
    const x = range(rng, -(W - dim.w / 2), W - dim.w / 2);
    const z = range(rng, 12 + dim.d / 2, length - 12 - dim.d / 2);
    if (rows.some((r) => Math.abs(r.z - z) - dim.d / 2 < rowClear)) continue;
    if (out.some((o) => Math.abs(o.z - z) - (o.d + dim.d) / 2 < spacing)) continue;
    const parts = [{ kind: k, x, z, ...dim }];
    if (k === 'ship') parts.push({ kind: 'bridge', x, z: z - 8, w: 6, d: 10, h: 13 });
    if (!parts.every((p) => structureFair(p, near, v))) continue;   // never park a block behind a gap with no way round it
    out.push(...parts);
  }
  return out;
}

function buildSpawns(rng, index, kind, level, rows, structures, length, v, near) {
  const spawns = [];
  const minGap = CONFIG.minReactionSeconds * v;
  const open = kind === 'open';

  // --- air waves ---
  const waves = open ? Math.min(16, Math.round(4 + level * 0.7)) : Math.min(8, Math.round(1 + level * 0.35));
  for (let i = 0; i < waves; i++) {
    let z = ((i + 0.5 + (rng() - 0.5) * 0.6) / waves) * length;
    if (rows.some((r) => Math.abs(r.z - z) < 0.25 * minGap)) z += 0.3 * minGap;
    const type = weighted(rng, [['drone', 5], ['weaver', level >= 1 ? 3 : 0], ['diver', level >= 2 ? 2 : 0], ['gunship', level >= CONFIG.gunshipFromLevel ? 1 : 0]]);
    const size = type === 'gunship' ? 1 : 3 + Math.floor(rng() * (1 + Math.min(level / 6, 3)));
    const band = weighted(rng, [[1, 2], [2, 4], [3, 2]]);
    const pattern = type === 'gunship' ? 'single' : pick(rng, ['line', 'column', 'vee']);
    const cx = range(rng, -(W - 10), W - 10);
    for (let k = 0; k < size; k++) {
      let x = cx, zz = z;
      if (pattern === 'line') x = cx + (k - (size - 1) / 2) * 6;
      else if (pattern === 'column') zz = z + k * 9;
      else if (pattern === 'vee') { const s = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2); x = cx + s * 5; zz = z + Math.abs(s) * 6; }
      spawns.push({ z: clamp(zz, 0, length), type, band, x: clamp(x, -(W - 2), W - 2), pattern, phase: k, group: size > 1 ? index * 64 + i + 1 : 0, groupSize: size });
    }
  }

  // --- ground ---
  const place = (type) => {
    for (let t = 0; t < 12; t++) {
      const x = range(rng, -(W - 3), W - 3);
      const z = range(rng, 10, length - 10);
      if (rows.some((r) => Math.abs(r.z - z) < 7)) continue;
      if (structures.some((s) => Math.abs(s.x - x) < s.w / 2 + 4 && Math.abs(s.z - z) < s.d / 2 + 4)) continue;
      if (spawns.some((s) => s.band === 0 && Math.abs(s.x - x) < 6 && Math.abs(s.z - z) < 6)) continue;
      const c = CONFIG.enemy[type];
      if (!structureFair({ x, z, w: 2 * c.hw, d: 2 * c.hd, h: 2 * c.hh }, near, v)) continue;   // a ground body is an obstacle too
      spawns.push({ z, type, band: 0, x, pattern: 'ground', phase: 0 });
      return;
    }
  };
  const targets = open ? 3 : Math.min(16, Math.round(6 + level * 0.5));
  const turrets = open ? (level >= 3 ? 1 + Math.floor(level / 10) : 0) : Math.min(7, Math.round(1 + level * 0.3));
  const flaks = !open && level >= 2 ? Math.min(4, 1 + Math.floor((level - 2) / 5)) : 0;
  for (let i = 0; i < targets; i++) place('target');
  for (let i = 0; i < turrets; i++) place('turret');
  for (let i = 0; i < flaks; i++) place('flak');

  // --- prize: deep in the deck band, right behind a wall gap ---
  if (index % 6 === 5) {
    const walls = rows.filter((r) => r.type === 'wall' && r.z + v + 6 <= length);
    if (walls.length) {
      const high = walls.filter((r) => r.gaps[0].band >= 1);
      const wall = pick(rng, high.length ? high : walls);
      spawns.push({ z: wall.z + v, type: 'prize', band: 0, x: clamp(wall.gaps[0].x, -(W - 4), W - 4), pattern: 'ground', phase: 0 });
    }
  }

  spawns.sort((a, b) => a.z - b.z);
  return spawns;
}

/**
 * @param tail rows of the previous section (see tailOf), so nothing unfair straddles the seam
 * @returns {{index:number,level:number,kind:'open'|'fortress'|'space',biome:'urban'|'desert'|'sea'|'space',length:number,gate:boolean,rows:object[],structures:object[],spawns:object[]}}
 */
/** Sections per round: three per sector, then one deep-space interlude. */
export const ROUND = BIOMES.length * CONFIG.sectionsPerBiome + 1;
export const isSpace = (index) => index % ROUND === ROUND - 1;

export function generateSection(index, rng, tail = []) {
  const level = index;
  const v = speedForLevel(level);
  const c = index % ROUND;
  if (isSpace(index)) {
    // open space: nothing built, nothing scripted. The interlude in main.js runs the fight.
    return { index, level, kind: 'space', biome: 'space', length: CONFIG.interlude.seconds * v, gate: true, rows: [], structures: [], spawns: [] };
  }
  const kind = index % 2 === 0 ? 'open' : 'fortress';
  const biome = BIOMES[Math.floor(c / CONFIG.sectionsPerBiome)];
  const gate = index > 0 && c % CONFIG.sectionsPerBiome === 0;
  const length = CONFIG.sectionSeconds * v;

  let rows = buildRows(rng, kind, level, length, v);
  for (let tries = 0; tries < 50 && !rowsValid(rows, kind); tries++) rows = buildRows(rng, kind, level, length, v);

  const near = tail.length ? [...tail, ...rows] : rows;   // rows of the previous section count near the start
  const structures = buildStructures(rng, biome, kind, rows, length, v, near);
  const spawns = buildSpawns(rng, index, kind, level, rows, structures, length, v, near);
  return { index, level, kind, biome, length, gate, rows, structures, spawns };
}
