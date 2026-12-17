// Enemies, their shots and flak bursts. All positions are logical (z grows forward).
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { bandCenterY, shotHits, shipHitsBox } from './collide.js';
import { scoreForKill } from './rules.js';
import { T, part, build, glowMaterial, hazardMaterial, setInstance, HAZARD_ORDER } from './gfx.js';

const W = CONFIG.corridorHalfWidth;
const H = CONFIG.bandHeight;
const TYPES = ['drone', 'weaver', 'diver', 'gunship', 'target', 'turret', 'flak', 'prize', 'boss'];
const GROUND = { target: true, turret: true, flak: true, prize: true };
const SIG = CONFIG.signalColor;
const fract = (v) => v - Math.floor(v);

function geometries() {
  const steel = 0x5a5f7a, darkSteel = 0x2c2f44, violet = 0x6a4ad0, amber = CONFIG.bandColors[0], gold = 0xffc83c;
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  return {
    drone: build([
      part(new THREE.OctahedronGeometry(1.5), steel, 0, T(0, 0, 0, 0, 0, 0, 1, 0.6, 1.2)),
      part(box(4.2, 0.14, 1.0), violet, 0.25, T(0, 0, -0.3)),
      part(box(0.5, 0.5, 0.3), SIG, 1, T(0, 0, 1.55)),
    ]),
    weaver: build([
      part(new THREE.CylinderGeometry(1.9, 2.2, 0.5, 8), steel, 0),
      part(new THREE.SphereGeometry(1.0, 6, 4), 0x38e0c8, 0.55, T(0, 0.35, 0, 0, 0, 0, 1, 0.6, 1)),
      part(new THREE.TorusGeometry(2.1, 0.12, 4, 12), SIG, 1, T(0, 0, 0, Math.PI / 2, 0, 0)),
    ]),
    diver: build([
      part(new THREE.ConeGeometry(0.9, 4.4, 5), darkSteel, 0, T(0, 0, 0, Math.PI / 2, 0, 0, 1, 1, 0.6)),
      part(box(3.6, 0.12, 1.3), 0xd04a3a, 0.3, T(0, 0, -1.0)),
      part(box(0.12, 1.3, 1.0), 0xd04a3a, 0.3, T(0, 0.5, -1.4)),
      part(box(0.4, 0.4, 0.4), SIG, 1, T(0, 0, 1.9)),
    ]),
    gunship: build([
      part(box(4.4, 1.9, 5.2), darkSteel, 0),
      part(box(1.4, 1.2, 4.2), steel, 0, T(-3.0, -0.3, 0.2)),
      part(box(1.4, 1.2, 4.2), steel, 0, T(3.0, -0.3, 0.2)),
      part(box(6.8, 0.2, 1.6), violet, 0.25, T(0, 0.9, -1.2)),
      part(box(0.5, 0.5, 1.2), SIG, 1, T(-3.0, -0.3, 2.6)),
      part(box(0.5, 0.5, 1.2), SIG, 1, T(3.0, -0.3, 2.6)),
      part(box(2.2, 0.5, 0.3), 0x38e0c8, 0.7, T(0, 0.3, 2.65)),
    ]),
    target: build([
      part(box(4.8, 0.5, 4.8), darkSteel, 0, T(0, 0.25, 0)),
      part(new THREE.CylinderGeometry(1.7, 1.9, 2.6, 8), 0x8a90a4, 0, T(0, 1.8, 0)),
      part(new THREE.SphereGeometry(1.7, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xb4bacc, 0, T(0, 3.1, 0)),
      part(new THREE.CylinderGeometry(1.95, 1.95, 0.4, 8), amber, 1, T(0, 1.9, 0)),
    ]),
    turret: build([
      part(box(4.2, 0.6, 4.2), darkSteel, 0, T(0, 0.3, 0)),
      part(new THREE.CylinderGeometry(1.3, 1.7, 1.8, 6), steel, 0, T(0, 1.5, 0)),
      part(box(0.55, 0.55, 3.2), 0x8a90a4, 0, T(0, 2.8, 1.1, -0.6, 0, 0)),
      part(box(0.7, 0.7, 0.5), SIG, 1, T(0, 3.75, 2.45, -0.6, 0, 0)),
      part(new THREE.CylinderGeometry(1.35, 1.35, 0.3, 6), amber, 1, T(0, 0.8, 0)),
    ]),
    flak: build([
      part(box(5.0, 0.6, 5.0), darkSteel, 0, T(0, 0.3, 0)),
      part(box(3.0, 1.4, 3.0), 0x6a5a3a, 0, T(0, 1.3, 0)),
      part(box(0.45, 2.6, 0.45), 0x8a90a4, 0, T(-0.8, 3.0, 0.8)),
      part(box(0.45, 2.6, 0.45), 0x8a90a4, 0, T(0.8, 3.0, 0.8)),
      part(box(0.45, 2.6, 0.45), 0x8a90a4, 0, T(-0.8, 3.0, -0.8)),
      part(box(0.45, 2.6, 0.45), 0x8a90a4, 0, T(0.8, 3.0, -0.8)),
      part(box(3.2, 0.3, 3.2), SIG, 1, T(0, 2.1, 0)),
    ]),
    boss: build([
      part(box(14, 3.6, 10), darkSteel, 0),
      part(box(6, 2.4, 6), steel, 0, T(0, 2.6, -1)),
      part(box(4.2, 3.0, 12), steel, 0, T(-8.4, -0.4, 0.5)),
      part(box(4.2, 3.0, 12), steel, 0, T(8.4, -0.4, 0.5)),
      part(box(22, 0.4, 3.2), violet, 0.3, T(0, 1.9, -3.5)),
      part(box(1.4, 1.4, 1.6), SIG, 1, T(-8.4, -0.4, 6.6)),
      part(box(1.4, 1.4, 1.6), SIG, 1, T(8.4, -0.4, 6.6)),
      part(box(3.6, 1.2, 0.5), SIG, 1, T(0, 0, 5.2)),
      part(box(4.0, 0.8, 0.4), 0x38e0c8, 0.8, T(0, 2.9, 2.1)),
      part(new THREE.OctahedronGeometry(1.3), gold, 0.6, T(0, 4.6, -1)),
    ]),
    prize: build([
      part(box(6.4, 0.6, 6.4), darkSteel, 0, T(0, 0.3, 0)),
      part(new THREE.ConeGeometry(3.4, 3.0, 4), gold, 0.35, T(0, 2.1, 0, 0, Math.PI / 4, 0)),
      part(new THREE.OctahedronGeometry(1.1), CONFIG.bandColors[1], 1, T(0, 4.9, 0)),
      part(box(6.6, 0.25, 6.6), amber, 1, T(0, 0.75, 0)),
    ]),
  };
}

export function createEnemies(scene) {
  const geo = geometries();
  const mat = glowMaterial();
  const meshes = {};
  const white = new THREE.Color(1, 1, 1);
  const hot = new THREE.Color(4, 4, 4);
  for (const t of TYPES) {
    const m = new THREE.InstancedMesh(geo[t], mat, CONFIG.maxEnemiesPerType);
    m.setColorAt(0, white);
    m.frustumCulled = false; m.count = 0;
    scene.add(m);
    meshes[t] = m;
  }

  const pool = [];
  for (let i = 0; i < CONFIG.maxEnemiesPerType * 4; i++) pool.push({ active: false, type: 'drone', x: 0, y: 0, z: 0, baseX: 0, band: 0, hp: 1, t: 0, phase: 0, fireT: 0, flash: 0, mode: 0, targetY: 0, held: 0, box: { x: 0, y: 0, z: 0, hw: 0, hh: 0, hd: 0 } });

  // enemy shots: small bright signal-colour bolts, drawn above the particle layer
  const shots = [];
  for (let i = 0; i < CONFIG.maxEnemyShots; i++) shots.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0 });
  const shotMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), hazardMaterial(SIG, 1.8), CONFIG.maxEnemyShots);
  shotMesh.frustumCulled = false; shotMesh.count = 0; shotMesh.renderOrder = HAZARD_ORDER;
  scene.add(shotMesh);
  const haloMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(SIG).multiplyScalar(0.9), transparent: true, opacity: 0.35, depthWrite: false, fog: false });
  const haloMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 1), haloMat, CONFIG.maxEnemyShots);
  haloMesh.frustumCulled = false; haloMesh.count = 0; haloMesh.renderOrder = HAZARD_ORDER - 1;
  scene.add(haloMesh);

  // flak bursts: a shrinking warning cage, then a short-lived blast
  const bursts = [];
  for (let i = 0; i < CONFIG.maxFlakBursts; i++) bursts.push({ active: false, x: 0, y: 0, z: 0, t: 0, boomed: false });
  const cageMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(SIG).multiplyScalar(1.8), wireframe: true, transparent: true, depthWrite: false, fog: false });
  cageMat.toneMapped = false;
  const cageMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), cageMat, CONFIG.maxFlakBursts);
  cageMesh.frustumCulled = false; cageMesh.count = 0; cageMesh.renderOrder = HAZARD_ORDER;
  scene.add(cageMesh);
  const blastMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), hazardMaterial(SIG, 2.2), CONFIG.maxFlakBursts);
  blastMesh.frustumCulled = false; blastMesh.count = 0; blastMesh.renderOrder = HAZARD_ORDER;
  scene.add(blastMesh);

  const kills = [];
  let level = 0;
  let onShot = null, onBurst = null, onHit = null, rowAhead = null, onEscape = null;

  function hitBox(e) {
    const c = CONFIG.enemy[e.type];
    const b = e.box;
    b.x = e.x; b.z = e.z; b.hw = c.hw; b.hd = c.hd;
    if (GROUND[e.type]) { b.y = H / 2; b.hh = H / 2 - H / 4; }   // the whole deck band once shot generosity is added
    else { b.y = e.y; b.hh = c.hh; }
    return b;
  }
  function bodyBox(e) {
    const c = CONFIG.enemy[e.type];
    const b = e.box;
    b.x = e.x; b.z = e.z; b.hw = c.hw; b.hd = c.hd; b.hh = c.hh;
    b.y = GROUND[e.type] ? c.hh : e.y;
    return b;
  }

  function fireAt(e, fromY, player, skew = 0) {
    const p = player.position;
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      if (s.active) continue;
      const dx = p.x - e.x, dy = p.y - fromY, dz = e.z - p.z;
      const time = Math.max(0.5, Math.hypot(dx, dy, dz) / CONFIG.enemyShotSpeed);
      s.active = true; s.x = e.x; s.y = fromY; s.z = e.z; s.t = 0;
      s.vx = dx / time; s.vy = dy / time;
      s.vz = (p.z + player.speed * time - e.z) / time;   // meet the ship where it will be
      s.vx += skew * Math.abs(s.vz - player.speed);        // fans: the boss fires to both sides of the aim
      if (onShot) onShot(e.x, fromY, e.z);
      return;
    }
  }
  function burstAt(player) {
    const p = player.position;
    const c = CONFIG.enemy.flak;
    // never set a burst near a wall or energy grid: not in the gap, not behind it, and not just in front of it,
    // where dodging the blast would leave no time to line up with the gap again
    const lead = player.speed * c.fuse;
    const clear = c.radius + CONFIG.shipHalfExtents.hd + CONFIG.rowHalfDepth + player.speed * c.rowClearSeconds;
    if (rowAhead && rowAhead(p.z) < lead + clear) return false;
    for (let i = 0; i < bursts.length; i++) {
      const b = bursts[i];
      if (b.active) continue;
      b.active = true; b.t = 0; b.boomed = false;
      b.x = p.x + player.velocityX * c.fuse * 0.6;
      b.y = Math.min(p.y, 2 * H - 1.5);
      b.z = p.z + player.speed * c.fuse;
      return true;
    }
    return false;
  }

  function kill(e) {
    e.active = false;
    const k = { type: e.type, group: e.group || 0, x: e.x, y: GROUND[e.type] ? CONFIG.enemy[e.type].hh : e.y, z: e.z, score: scoreForKill(e.type, level), ground: !!GROUND[e.type] };
    kills.push(k);
    return k;
  }

  const api = {
    set onShot(fn) { onShot = fn; },
    set onBurst(fn) { onBurst = fn; },
    set onHit(fn) { onHit = fn; },
    /** fn(z) -> distance to the next wall or energy grid ahead of z; flak holds fire near rows. */
    set rowAhead(fn) { rowAhead = fn; },
    /** fn(enemy) when a flying enemy gets past the ship unharmed. */
    set onEscape(fn) { onEscape = fn; },

    /** @param sp {{type:string, band:number, x:number, z:number, pattern:string, phase:number}} with absolute z */
    spawn(sp) {
      for (let i = 0; i < pool.length; i++) {
        const e = pool[i];
        if (e.active) continue;
        const c = CONFIG.enemy[sp.type];
        if (!c) return null;
        e.active = true; e.type = sp.type; e.band = sp.band;
        e.x = e.baseX = sp.x; e.z = sp.z;
        e.y = GROUND[sp.type] ? 0 : bandCenterY(sp.band);
        e.targetY = e.y;
        e.group = sp.group || 0;
        e.hp = c.hp; e.t = 0; e.phase = sp.phase || 0; e.flash = 0; e.mode = 0; e.held = 0;
        e.fireT = 0.6 + (e.phase % 3) * 0.35;
        e.roll = fract(Math.sin(sp.z * 12.9898 + sp.x * 78.233 + e.phase * 37.719) * 43758.5453);   // stable per spawn, no Math.random
        return e;
      }
      return null;
    },

    update(dt, player, lvl) {
      level = lvl;
      const p = player.position;
      const rate = Math.max(0.55, 1 - lvl * 0.018);
      for (let i = 0; i < pool.length; i++) {
        const e = pool[i];
        if (!e.active) continue;
        const c = CONFIG.enemy[e.type];
        e.t += dt;
        if (e.flash > 0) e.flash -= dt;
        const dz = e.z - p.z;
        switch (e.type) {
          case 'drone':
            e.z -= c.speed * dt;
            // one aimed shot as it closes in; more drones shoot the higher the level
            if (e.mode === 0 && dz < c.fireDz) {
              e.mode = 1;
              if (e.roll < Math.min(c.fireChanceMax, c.fireChance + c.fireChancePerLevel * lvl)) fireAt(e, e.y, player);
            }
            break;
          case 'weaver':
            e.z -= c.speed * dt;
            e.x = Math.max(-W + 2, Math.min(W - 2, e.baseX + Math.sin(e.t * c.weaveFreq + e.phase * 0.9) * c.weaveAmp));
            if (dz > c.minRange && dz < c.maxRange) { e.fireT -= dt; if (e.fireT <= 0) { e.fireT = c.fireEvery * rate; fireAt(e, e.y, player); } }
            break;
          case 'diver':
            e.z -= c.speed * dt;
            if (e.mode === 0 && dz < c.diveAt) { e.mode = 1; e.targetY = bandCenterY(player.band); }
            if (e.mode === 1) { const d = e.targetY - e.y; e.y += Math.sign(d) * Math.min(Math.abs(d), 16 * dt); }
            break;
          case 'gunship':
            if (e.mode === 0) { e.z -= 20 * dt; if (dz <= c.holdDistance) e.mode = 1; }
            else if (e.mode === 1) {
              e.z = p.z + c.holdDistance; e.held += dt;
              const d = p.x - e.x; e.x += Math.sign(d) * Math.min(Math.abs(d), 7 * dt);
              e.fireT -= dt;
              if (e.fireT <= 0) { e.fireT = c.fireEvery * rate; fireAt(e, e.y - 0.3, player); }
              if (e.held > c.holdSeconds) e.mode = 2;
            } else e.z -= 34 * dt;
            break;
          case 'boss':
            if (e.mode === 0) { e.z -= 30 * dt; if (dz <= c.holdDistance) { e.mode = 1; e.held = 0; } }
            else if (e.mode === 1) {
              e.z = p.z + c.holdDistance; e.held += dt;
              const d = p.x - e.x; e.x += Math.sign(d) * Math.min(Math.abs(d), c.moveSpeed * dt);
              if (e.held % c.bandEvery < dt) e.targetY = bandCenterY(1 + Math.floor(fract(e.roll * 7 + e.held) * 3));
              const dy = e.targetY - e.y; e.y += Math.sign(dy) * Math.min(Math.abs(dy), 8 * dt);
              e.fireT -= dt;
              if (e.fireT <= 0) { e.fireT = c.fireEvery * rate; for (const k of [-1, 0, 1]) fireAt(e, e.y - 1, player, k * c.fanAngle); }
            } else { e.z += 70 * dt; if (dz > CONFIG.spawnAhead + 120) e.active = false; }   // escaping
            break;
          case 'turret':
            if (dz > c.minRange && dz < c.maxRange) { e.fireT -= dt; if (e.fireT <= 0) { e.fireT = c.fireEvery * rate; fireAt(e, 3.8, player); } }
            break;
          case 'flak':
            if (dz > c.minRange && dz < c.maxRange) { e.fireT -= dt; if (e.fireT <= 0) e.fireT = burstAt(player) ? c.fireEvery * rate : 0.15; }
            break;
          default: break;
        }
        if (dz < -25) { e.active = false; if (!GROUND[e.type] && e.type !== 'boss' && onEscape) onEscape(e); }
      }

      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (!s.active) continue;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.t += dt;
        if (s.t > 7 || s.z < p.z - 12 || s.y < 0) s.active = false;
      }
      const fc = CONFIG.enemy.flak;
      for (let i = 0; i < bursts.length; i++) {
        const b = bursts[i];
        if (!b.active) continue;
        b.t += dt;
        if (!b.boomed && b.t >= fc.fuse) { b.boomed = true; if (onBurst) onBurst(b.x, b.y, b.z); }
        if (b.t > fc.fuse + fc.linger) b.active = false;
      }
    },

    /** Test player shots against enemies. @returns Kill[] (reused array; read it before the next call). */
    resolveShots(playerShots) {
      kills.length = 0;
      for (let i = 0; i < pool.length; i++) {
        const e = pool[i];
        if (!e.active) continue;
        const box = hitBox(e);
        for (let j = 0; j < playerShots.length; j++) {
          const s = playerShots[j];
          if (!s.active || !shotHits(s, box)) continue;
          s.active = false;
          e.hp--; e.flash = 0.08;
          if (onHit) onHit(s.x, s.y, e.z);
          if (e.hp <= 0) { kill(e); break; }
        }
      }
      return kills;
    },

    /** True if an enemy body, enemy shot or flak blast touches the ship. */
    hitsPlayer(player) {
      const p = player.position;
      const sh = CONFIG.shipHalfExtents;
      for (let i = 0; i < pool.length; i++) { const e = pool[i]; if (e.active && shipHitsBox(p, bodyBox(e))) return true; }
      const r = CONFIG.enemyShotRadius;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (s.active && Math.abs(s.x - p.x) < sh.hw + r && Math.abs(s.y - p.y) < sh.hh + r && Math.abs(s.z - p.z) < sh.hd + r) { s.active = false; return true; }
      }
      const fc = CONFIG.enemy.flak;
      for (let i = 0; i < bursts.length; i++) {
        const b = bursts[i];
        if (b.active && b.boomed && Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < fc.radius + 1) return true;
      }
      return false;
    },

    /**
     * Destroy everything in view (bomb) or within `radius` of the ship (shield burst).
     * Also removes enemy shots and flak bursts in that range. @returns Kill[]
     */
    clearVisible(player, radius = Infinity) {
      kills.length = 0;
      const p = player.position;
      for (let i = 0; i < pool.length; i++) {
        const e = pool[i];
        if (!e.active || e.type === 'boss') continue;   // no bomb or shield burst one-shots the boss
        const dz = e.z - p.z;
        const inRange = radius === Infinity ? dz > -10 && dz < CONFIG.spawnAhead : Math.hypot(e.x - p.x, e.y - p.y, dz) < radius;
        if (inRange) kill(e);
      }
      for (const s of shots) if (s.active && (radius === Infinity || Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) < radius)) s.active = false;
      for (const b of bursts) if (b.active && (radius === Infinity || Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < radius)) b.active = false;
      return kills;
    },

    activeCount() { let n = 0; for (const e of pool) if (e.active) n++; return n; },
    /** The boss, if one is flying. */
    boss() { for (const e of pool) if (e.active && e.type === 'boss') return e; return null; },
    /** Send the boss away (the interlude clock ran out). */
    bossEscape() { const b = api.boss(); if (b) b.mode = 2; },

    reset() {
      for (const e of pool) e.active = false;
      for (const s of shots) s.active = false;
      for (const b of bursts) b.active = false;
      kills.length = 0;
    },

    render(time, origin) {
      const counts = {};
      for (const t of TYPES) counts[t] = 0;
      for (let i = 0; i < pool.length; i++) {
        const e = pool[i];
        if (!e.active) continue;
        const m = meshes[e.type];
        const n = counts[e.type];
        if (n >= CONFIG.maxEnemiesPerType) continue;
        let rx = 0, ry = 0, rz = 0;
        if (e.type === 'drone') rz = Math.sin(time * 3 + e.phase) * 0.25;
        else if (e.type === 'weaver') { ry = time * 4; rz = Math.cos(e.t * CONFIG.enemy.weaver.weaveFreq + e.phase * 0.9) * 0.35; }
        else if (e.type === 'diver') rx = (e.targetY - e.y) * -0.04;
        else if (e.type === 'prize') ry = time * 0.8;
        else if (e.type === 'boss') rz = Math.sin(time * 0.9) * 0.08;
        const sc = e.type === 'boss' ? CONFIG.enemy.boss.scale : 1;
        setInstance(m, n, e.x, e.y, origin - e.z, sc, sc, sc, rx, ry, rz);
        m.setColorAt(n, e.flash > 0 ? hot : white);
        counts[e.type] = n + 1;
      }
      for (const t of TYPES) {
        const m = meshes[t];
        m.count = counts[t];
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }

      let n = 0;
      const pulse = 1 + Math.sin(time * 22) * 0.18;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (!s.active) continue;
        setInstance(shotMesh, n, s.x, s.y, origin - s.z, 0.75 * pulse, 0.75 * pulse, 0.75 * pulse, time * 5, time * 7, 0);
        setInstance(haloMesh, n, s.x, s.y, origin - s.z, 1.7, 1.7, 1.7, 0, time * 3, 0);
        n++;
      }
      shotMesh.count = haloMesh.count = n;
      shotMesh.instanceMatrix.needsUpdate = haloMesh.instanceMatrix.needsUpdate = true;

      let nc = 0, nb = 0;
      const fc = CONFIG.enemy.flak;
      for (let i = 0; i < bursts.length; i++) {
        const b = bursts[i];
        if (!b.active) continue;
        if (!b.boomed) {
          const k = 1 - b.t / fc.fuse;
          const r = fc.radius * (1 + k * 1.6);
          setInstance(cageMesh, nc++, b.x, b.y, origin - b.z, r, r, r, time * 2, time * 3, 0);
        } else {
          const r = fc.radius * (0.7 + 0.3 * ((b.t - fc.fuse) / fc.linger));
          setInstance(blastMesh, nb++, b.x, b.y, origin - b.z, r, r, r, time, time, 0);
        }
      }
      cageMesh.count = nc; blastMesh.count = nb;
      cageMesh.instanceMatrix.needsUpdate = blastMesh.instanceMatrix.needsUpdate = true;
    },
  };
  return api;
}
