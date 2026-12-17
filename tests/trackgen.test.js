import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { speedForLevel } from '../src/rules.js';
import { makeRng, generateSection, escapeSeconds, rowStructureSeconds, neededSeconds, tailOf } from '../src/trackgen.js';

const SEEDS = [1, 42, 20261128];
const all = (fn) => { for (const seed of SEEDS) { const rng = makeRng(seed); let tail = []; for (let i = 0; i < 60; i++) { const s = generateSection(i, rng, tail); fn(s, seed, tail); tail = tailOf(s); } } };
const GROUND = ['target', 'turret', 'flak', 'prize'];

test('kinds alternate and biomes rotate every 3 sections', () => {
  const rng = makeRng(1);
  const s = Array.from({ length: 9 }, (_, i) => generateSection(i, rng));
  assert.deepEqual(s.map((x) => x.kind), ['open', 'fortress', 'open', 'fortress', 'open', 'fortress', 'open', 'fortress', 'open']);
  assert.deepEqual(s.map((x) => x.biome), ['urban', 'urban', 'urban', 'desert', 'desert', 'desert', 'sea', 'sea', 'sea']);
  assert.deepEqual(s.map((x) => x.gate), [false, false, false, true, false, false, true, false, false]);
  assert.deepEqual(s.map((x) => x.level), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});
test('section length is sectionSeconds at section speed (interlude: interlude.seconds)', () => all((s) => {
  const secs = s.kind === 'space' ? CONFIG.interlude.seconds : CONFIG.sectionSeconds;
  assert.ok(Math.abs(s.length - secs * speedForLevel(s.level)) < 1e-6);
}));
test('every round is three sectors of three sections, then one empty deep-space interlude', () => {
  const rng = makeRng(1); let tail = [];
  const s = Array.from({ length: 21 }, (_, i) => { const x = generateSection(i, rng, tail); tail = tailOf(x); return x; });
  assert.deepEqual(s.map((x) => x.biome).slice(0, 11), ['urban', 'urban', 'urban', 'desert', 'desert', 'desert', 'sea', 'sea', 'sea', 'space', 'urban']);
  for (const x of s.filter((y) => y.kind === 'space')) {
    assert.equal(x.gate, true); assert.equal(x.rows.length + x.structures.length + x.spawns.length, 0);
  }
  assert.deepEqual(s.filter((x) => x.kind === 'space').map((x) => x.index), [9, 19]);
  assert.equal(s[10].gate, true, 'leaving space is a gate too');
});
test('every row has at least one gap, inside the corridor', () => all((s) => {
  for (const r of s.rows) {
    assert.ok(r.gaps.length >= 1);
    for (const g of r.gaps) {
      assert.ok(g.band >= 0 && g.band <= 3);
      assert.ok(g.width >= 2 * CONFIG.shipHalfExtents.hw + 4, 'gap wide enough');
      assert.ok(g.x - g.width / 2 >= -CONFIG.corridorHalfWidth - 1e-6 && g.x + g.width / 2 <= CONFIG.corridorHalfWidth + 1e-6);
    }
  }
}));
test('each gap is reachable from the previous gap at section speed', () => all((s) => {
  const v = speedForLevel(s.level);
  for (let i = 1; i < s.rows.length; i++) {
    const t = (s.rows[i].z - s.rows[i - 1].z) / v;
    const a = s.rows[i - 1].gaps[0], b = s.rows[i].gaps[0];
    const dx = Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2 + 2 * CONFIG.shipHalfExtents.hw);
    assert.ok(dx <= CONFIG.strafeSpeedX * t, `x reach row ${i}`);
    assert.ok(Math.abs(a.band - b.band) * CONFIG.bandHeight <= CONFIG.strafeSpeedY * t, `y reach row ${i}`);
  }
}));
test('every band is blocked at least once per section', () => all((s) => {
  if (s.kind === 'space') return;
  const blocked = new Set(s.rows.flatMap((r) => r.blockedBands));
  assert.deepEqual([...blocked].sort(), [0, 1, 2, 3]);
}));
test('blockedBands are exactly the bands without a gap', () => all((s) => {
  for (const r of s.rows) {
    const free = new Set(r.gaps.map((g) => g.band));
    assert.deepEqual([...r.blockedBands].sort(), [0, 1, 2, 3].filter((b) => !free.has(b)));
  }
}));
test('no more than two consecutive primary gaps in the same band', () => all((s) => {
  for (let i = 2; i < s.rows.length; i++) {
    const [a, b, c] = [s.rows[i - 2], s.rows[i - 1], s.rows[i]].map((r) => r.gaps[0].band);
    assert.ok(!(a === b && b === c));
  }
}));
test('rows are spaced at least minReactionSeconds apart at section speed', () => all((s) => {
  const min = CONFIG.minReactionSeconds * speedForLevel(s.level);
  assert.ok(s.rows.length === 0 || s.rows[0].z >= min - 1e-6);
  for (let i = 1; i < s.rows.length; i++) assert.ok(s.rows[i].z - s.rows[i - 1].z >= min - 1e-6);
  for (const r of s.rows) assert.ok(r.z <= s.length);
}));
test('ground spawns sit in band 0; gunships only from gunshipFromLevel; types are known', () => all((s) => {
  for (const sp of s.spawns) {
    assert.ok(sp.type in CONFIG.baseScore, sp.type);
    if (GROUND.includes(sp.type)) assert.equal(sp.band, 0);
    if (sp.type === 'gunship') assert.ok(s.level >= CONFIG.gunshipFromLevel);
    assert.ok(Math.abs(sp.x) <= CONFIG.corridorHalfWidth);
    assert.ok(sp.z >= 0 && sp.z <= s.length);
  }
}));
test('at most one prize per 6 sections, in band 0 right behind a wall', () => {
  for (const seed of SEEDS) {
    const rng = makeRng(seed);
    let prizes = 0;
    for (let i = 0; i < 60; i++) {
      const s = generateSection(i, rng);
      const ps = s.spawns.filter((x) => x.type === 'prize');
      if (i % 6 === 0) prizes = 0;
      prizes += ps.length;
      assert.ok(prizes <= 1);
      for (const p of ps) {
        assert.equal(p.band, 0);
        const v = speedForLevel(s.level);
        assert.ok(s.rows.some((r) => r.type === 'wall' && p.z - r.z > 0 && p.z - r.z <= v * 1.2));
      }
    }
    assert.ok(prizes >= 0);
  }
});
test('prizes do appear', () => {
  const rng = makeRng(7); let n = 0;
  for (let i = 0; i < 60; i++) n += generateSection(i, rng).spawns.filter((x) => x.type === 'prize').length;
  assert.ok(n >= 5);
});
test('spawn count grows with level', () => {
  const count = (idx) => { const rng = makeRng(3); let s; for (let i = 0; i <= idx; i++) s = generateSection(i, rng); return s.spawns.length; };
  assert.ok(count(20) > count(0));
  assert.ok(count(21) > count(1));
});
test('structures stay in the corridor and away from rows', () => all((s) => {
  const v = speedForLevel(s.level);
  for (const st of s.structures) {
    assert.ok(Math.abs(st.x) + st.w / 2 <= CONFIG.corridorHalfWidth + 1e-6);
    assert.ok(st.h <= CONFIG.bands * CONFIG.bandHeight);
    for (const r of s.rows) assert.ok(Math.abs(r.z - st.z) - st.d / 2 >= 0.3 * CONFIG.minReactionSeconds * v - 1e-6);
  }
}));
test('same seed gives identical sections', () => {
  const a = makeRng(99), b = makeRng(99);
  for (let i = 0; i < 12; i++) assert.deepEqual(generateSection(i, a), generateSection(i, b));
});

test('nothing on the ground blocks the way behind or in front of a row gap, across section seams too', () => all((s, seed, tail) => {
  const v = speedForLevel(s.level);
  const rows = [...tail, ...s.rows];
  const bodies = [
    ...s.structures.map((st) => ({ ...st, what: st.kind })),
    ...s.spawns.filter((sp) => sp.band === 0 && sp.type !== 'prize').map((sp) => {
      const c = CONFIG.enemy[sp.type];
      return { x: sp.x, z: sp.z, w: 2 * c.hw, d: 2 * c.hd, h: 2 * c.hh, what: sp.type };
    }),
  ];
  for (const b of bodies) for (const r of rows) {
    const dt = rowStructureSeconds(r, b, v);
    if (dt > CONFIG.fairnessWindow) continue;
    assert.ok(dt > 0, `${b.what} overlaps a row (seed ${seed}, section ${s.index})`);
    for (const g of r.gaps) assert.ok(neededSeconds(b, r, g) <= dt, `${b.what} at z=${b.z.toFixed(0)} unescapable from gap band ${g.band} (seed ${seed}, section ${s.index})`);
  }
}));
test('escapeSeconds: a tower straight behind a narrow low gap needs time, a short block is cleared from above', () => {
  const H = CONFIG.bandHeight;
  const tower = { x: 0, z: 0, w: 10, d: 10, h: 25 };
  const gap = { band: 0, x: 0, width: 13 };
  assert.ok(escapeSeconds(tower, gap) > 0.1, "a 10-wide tower dead behind a 13-wide gap takes a real sidestep");
  const block = { x: 0, z: 0, w: 10, d: 10, h: 4 };
  assert.equal(escapeSeconds(block, { band: 1, x: 0, width: 13 }), 0, 'band 1 already flies over a 4-high block');
  assert.ok(escapeSeconds(tower, { band: 3, x: 0, width: 13 }) < escapeSeconds(tower, gap));
  assert.ok(H > 0);
});

test('bonus gates: only on two-gap walls, never in the deck band, never both gaps, and rare', () => {
  let walls = 0, bonus = 0;
  all((s) => {
    for (const r of s.rows) {
      if (r.type === 'wall') walls++;
      const b = r.gaps.filter((g) => g.bonus);
      if (!b.length) continue;
      bonus++;
      assert.equal(r.type, 'wall'); assert.equal(r.gaps.length, 2); assert.equal(b.length, 1);
      assert.ok(b[0].band >= 1); assert.ok(b[0].band >= r.gaps.find((g) => !g.bonus).band, 'the upper of the two');
    }
  });
  assert.ok(bonus > 0, 'they do appear'); assert.ok(bonus / walls < 0.15, `rare: ${bonus}/${walls}`);
});
test('air formations carry a group id and size; singles and ground spawns do not', () => all((s) => {
  for (const sp of s.spawns) {
    if (sp.band === 0 || sp.type === 'gunship') assert.ok(!sp.group);
    else { assert.ok(sp.group > 0); assert.equal(s.spawns.filter((o) => o.group === sp.group).length, sp.groupSize); }
  }
}));
