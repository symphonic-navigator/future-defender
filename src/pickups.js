// Pickups as world objects: they drop from kills, drift toward the ship's lane and are collected by flying through.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { T, part, build, glowMaterial } from './gfx.js';

const KINDS = ['spread', 'rapid', 'shield', 'bomb', 'life'];
export const PICKUP_COLORS = { spread: 0x2ee6ff, rapid: 0xffe14a, shield: 0x3cff7a, bomb: 0xff8a2e, life: 0xffffff };

function geometries() {
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cone = new THREE.ConeGeometry(0.45, 1.9, 5);
  return {
    spread: build([-0.6, 0, 0.6].map((a) => part(cone, PICKUP_COLORS.spread, 1, T(Math.sin(a) * 0.9, 0.1, 0, 0, 0, -a)))),
    rapid: build([-0.75, 0, 0.75].flatMap((y) => [
      part(box(1.2, 0.3, 0.4), PICKUP_COLORS.rapid, 1, T(-0.48, y, 0, 0, 0, 0.5)),
      part(box(1.2, 0.3, 0.4), PICKUP_COLORS.rapid, 1, T(0.48, y, 0, 0, 0, -0.5)),
    ])),
    shield: build([
      part(new THREE.TorusGeometry(1.15, 0.2, 5, 14), PICKUP_COLORS.shield, 1),
      part(new THREE.IcosahedronGeometry(0.55, 0), 0xffffff, 1),
    ]),
    bomb: build([
      part(new THREE.OctahedronGeometry(1.0), PICKUP_COLORS.bomb, 1),
      part(box(2.9, 0.22, 0.22), 0xffffff, 1), part(box(0.22, 2.9, 0.22), 0xffffff, 1), part(box(0.22, 0.22, 2.9), 0xffffff, 1),
    ]),
    life: build([
      part(new THREE.ConeGeometry(0.5, 2.6, 6), 0xffffff, 1, T(0, 0.2, 0)),
      part(box(2.6, 0.5, 0.18), CONFIG.bandColors[1], 1, T(0, -0.6, 0)),
      part(box(0.5, 0.5, 0.5), 0xff3a5c, 1, T(0, -1.2, 0)),
    ]),
  };
}

export function createPickups(scene) {
  const geo = geometries();
  const mat = glowMaterial();
  const haloGeo = new THREE.TorusGeometry(2.3, 0.1, 4, 28);
  const slots = [];
  for (let i = 0; i < CONFIG.maxPickups; i++) {
    const group = new THREE.Group();
    const meshes = {};
    for (const k of KINDS) { const m = new THREE.Mesh(geo[k], mat); m.visible = false; group.add(m); meshes[k] = m; }
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    halo.material.toneMapped = false;
    group.add(halo);
    group.visible = false;
    scene.add(group);
    slots.push({ active: false, kind: 'spread', x: 0, y: 0, z: 0, t: 0, group, meshes, halo });
  }
  const collected = [];

  return {
    /** Drop a pickup at a logical position. */
    drop(kind, x, y, z) {
      for (const s of slots) {
        if (s.active) continue;
        s.active = true; s.kind = kind; s.x = x; s.y = Math.max(2, y); s.z = z; s.t = 0;
        for (const k of KINDS) s.meshes[k].visible = k === kind;
        s.halo.material.color.set(PICKUP_COLORS[kind]).multiplyScalar(1.8);
        return true;
      }
      return false;
    },

    /** @returns {string[]} kinds collected this step (reused array). */
    update(dt, player) {
      collected.length = 0;
      const p = player.position;
      for (const s of slots) {
        if (!s.active) continue;
        s.t += dt;
        s.z += player.speed * 0.45 * dt;                      // falls back toward the ship at about half speed
        const k = Math.min(1, 1.1 * dt);
        s.x += (p.x - s.x) * k; s.y += (p.y - s.y) * k;       // drifts into the ship's lane
        const dz = s.z - p.z;
        if (Math.abs(dz) < 3.5 && Math.hypot(s.x - p.x, s.y - p.y) < CONFIG.pickupRadius) { s.active = false; collected.push(s.kind); }
        else if (dz < -15) s.active = false;
      }
      return collected;
    },

    activeCount() { let n = 0; for (const s of slots) if (s.active) n++; return n; },
    reset() { for (const s of slots) { s.active = false; s.group.visible = false; } },

    render(time, origin) {
      for (const s of slots) {
        s.group.visible = s.active;
        if (!s.active) continue;
        s.group.position.set(s.x, s.y + Math.sin(s.t * 5) * 0.35, origin - s.z);
        s.meshes[s.kind].rotation.set(0, time * 3.2, 0);
        s.halo.rotation.set(time * 2.1, time * 1.3, 0);
        const pulse = 1.15 + Math.sin(time * 9) * 0.18;
        s.group.scale.setScalar(pulse);
      }
    },
  };
}
