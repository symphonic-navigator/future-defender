// The player's ship: movement, banking, shots, lives.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { bandOf } from './collide.js';
import { T, part, build, glowMaterial, setInstance } from './gfx.js';

const W = CONFIG.corridorHalfWidth;
const MAX_Y = CONFIG.bands * CONFIG.bandHeight - 1.2;

function shipGeometry() {
  const chrome = 0xd4def0, dark = 0x2a3350, red = 0xff3a5c, blue = 0x2f6bff, engine = 0x7ff4ff;
  const cone = new THREE.ConeGeometry(0.75, 4.4, 6);
  return build([
    part(cone, chrome, 0, T(0, 0, -0.2, -Math.PI / 2, 0, 0, 1, 1, 0.55)),                 // fuselage, nose toward -Z
    part(new THREE.BoxGeometry(1.9, 0.12, 1.5), chrome, 0, T(-0.95, -0.05, 1.0, 0, 0.42, 0.05)),   // left wing
    part(new THREE.BoxGeometry(1.9, 0.12, 1.5), chrome, 0, T(0.95, -0.05, 1.0, 0, -0.42, -0.05)),  // right wing
    part(new THREE.BoxGeometry(0.5, 0.14, 1.2), red, 0.35, T(-1.25, 0.0, 1.25, 0, 0.42, 0.05)),
    part(new THREE.BoxGeometry(0.5, 0.14, 1.2), red, 0.35, T(1.25, 0.0, 1.25, 0, -0.42, -0.05)),
    part(new THREE.BoxGeometry(0.1, 0.85, 0.9), blue, 0.2, T(-0.5, 0.42, 1.55, 0.3, 0, 0.25)),     // tail fins
    part(new THREE.BoxGeometry(0.1, 0.85, 0.9), blue, 0.2, T(0.5, 0.42, 1.55, 0.3, 0, -0.25)),
    part(new THREE.BoxGeometry(0.55, 0.3, 1.1), dark, 0.15, T(0, 0.3, -0.35)),                     // canopy
    part(new THREE.BoxGeometry(0.42, 0.34, 0.5), engine, 0.7, T(-0.38, 0, 2.05)),                    // engines
    part(new THREE.BoxGeometry(0.42, 0.34, 0.5), engine, 0.7, T(0.38, 0, 2.05)),
    part(new THREE.BoxGeometry(0.16, 0.16, 0.16), 0xffffff, 1, T(-1.75, 0, 1.6)),                  // wing tip lights
    part(new THREE.BoxGeometry(0.16, 0.16, 0.16), 0xffffff, 1, T(1.75, 0, 1.6)),
  ]);
}

export function createPlayer(scene) {
  const material = glowMaterial();
  const mesh = new THREE.Mesh(shipGeometry(), material);
  mesh.scale.setScalar(1.35);
  scene.add(mesh);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 6.0).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, fog: false }),
  );
  shadow.position.y = 0.08;
  shadow.renderOrder = 2;
  scene.add(shadow);

  const shieldMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(3.0, 1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(CONFIG.bandColors[1]).multiplyScalar(1.4), wireframe: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  shieldMesh.visible = false;
  scene.add(shieldMesh);

  // --- afterburner: a hot flame out of each engine and a row of shock diamonds behind it ---
  const additive = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const flameMat = additive(new THREE.Color(0x9ff8ff).multiplyScalar(2.2), 0.9);
  const coreMat = additive(new THREE.Color(0xffffff).multiplyScalar(2.5), 1);
  const diamondMat = additive(new THREE.Color(0xffb36a).multiplyScalar(2.4), 0.9);
  const flameGeo = new THREE.ConeGeometry(0.2, 1, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);   // base at z 0, tip at +z (behind)
  const diamondGeo = new THREE.OctahedronGeometry(0.15, 0).scale(1, 1, 2.2);
  const burner = new THREE.Group();
  const flames = [], cores = [], diamonds = [];
  for (const ex of [-0.38, 0.38]) {
    const f = new THREE.Mesh(flameGeo, flameMat); f.position.set(ex, 0, 2.3); burner.add(f); flames.push(f);
    const c = new THREE.Mesh(flameGeo, coreMat); c.position.set(ex, 0, 2.3); burner.add(c); cores.push(c);
    for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(diamondGeo, diamondMat); d.position.set(ex, 0, 2.75 + i * 0.5); burner.add(d); diamonds.push(d); }
  }
  burner.visible = false;
  mesh.add(burner);   // children follow the ship's roll, pitch and scale

  // --- shots (fixed pool, instanced) ---
  const shots = [];
  for (let i = 0; i < CONFIG.maxShots; i++) shots.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, dist: 0, hd: CONFIG.shotHalfDepth });
  const shotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(CONFIG.shotColor).multiplyScalar(1.5), fog: false });
  shotMat.toneMapped = false;
  const shotMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.28, 1), shotMat, CONFIG.maxShots);
  shotMesh.frustumCulled = false;
  shotMesh.count = 0;
  scene.add(shotMesh);

  let vx = 0, vy = 0, cooldown = 0, invuln = 0, gunSide = 1;
  const pos = { x: 0, y: CONFIG.bandHeight * 2.5, z: 0 };

  const p = {
    position: pos,
    speed: CONFIG.baseSpeed,
    lives: CONFIG.startLives,
    roll: 0,
    pitch: 0,
    fireRate: CONFIG.fireRate,
    shotPattern: 'single',
    shotsFired: 0,
    visible: true,
    get band() { return bandOf(pos.y); },
    get invulnerable() { return invuln > 0; },
    get velocityX() { return vx; },

    /** @param onShot optional callback(x, y, z) per shot fired */
    update(dt, input, onShot) {
      const k = Math.min(1, CONFIG.strafeAccel * dt);
      vx += (input.x * CONFIG.strafeSpeedX - vx) * k;
      vy += (input.y * CONFIG.strafeSpeedY - vy) * k;
      pos.x += vx * dt;
      pos.y += vy * dt;
      if (pos.x > W) { pos.x = W; if (vx > 0) vx = 0; } else if (pos.x < -W) { pos.x = -W; if (vx < 0) vx = 0; }
      if (pos.y > MAX_Y) { pos.y = MAX_Y; if (vy > 0) vy = 0; } else if (pos.y < CONFIG.shipMinY) { pos.y = CONFIG.shipMinY; if (vy < 0) vy = 0; }
      pos.z += p.speed * dt;

      const e = Math.min(1, CONFIG.tiltEase * dt);
      p.roll += (-input.x * CONFIG.maxRoll - p.roll) * e;
      p.pitch += (input.y * CONFIG.maxPitch - p.pitch) * e;

      if (invuln > 0) invuln = Math.max(0, invuln - dt);

      cooldown -= dt;
      if (input.fire && cooldown <= 0) {
        cooldown = 1 / p.fireRate;
        if (p.shotPattern === 'spread') {
          for (let i = 0; i < CONFIG.spreadAngles.length; i++) fireOne(CONFIG.spreadAngles[i], CONFIG.spreadBandOffsets[i] * 0.07, 0);
        } else {
          gunSide = -gunSide;
          fireOne(0, 0, gunSide * 0.9);
        }
        if (onShot) onShot(pos.x, pos.y, pos.z);
      }
      if (!input.fire && cooldown < 0) cooldown = 0;

      const step = (CONFIG.shotSpeed + p.speed) * dt;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (!s.active) continue;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += step; s.dist += CONFIG.shotSpeed * dt;
        if (s.dist > CONFIG.shotRange || s.y < 0.2 || s.y > MAX_Y + 4) s.active = false;
      }
    },

    shots: () => shots,

    /** Lose a life. @returns true if a life was lost (false while invulnerable). */
    hit() {
      if (invuln > 0) return false;
      p.lives = Math.max(0, p.lives - 1);
      invuln = CONFIG.invulnSeconds;
      return true;
    },
    grantInvulnerability(seconds) { invuln = Math.max(invuln, seconds); },

    teleport(x, y) { pos.x = x; pos.y = y; vx = 0; vy = 0; },

    reset() {
      pos.x = 0; pos.y = CONFIG.bandHeight * 2.5; pos.z = 0;
      vx = vy = 0; cooldown = 0; invuln = 0;
      p.roll = p.pitch = 0;
      p.speed = CONFIG.baseSpeed;
      p.lives = CONFIG.startLives;
      p.fireRate = CONFIG.fireRate;
      p.shotPattern = 'single';
      p.shotsFired = 0;
      p.visible = true;
      for (const s of shots) s.active = false;
    },

    /** Position the meshes. Everything is drawn relative to the ship's z (floating origin). */
    render(time, shield, burn = 0) {
      const blink = invuln > 0 && Math.floor(time * 14) % 2 === 0;
      burner.visible = burn > 0.02;
      if (burner.visible) {
        const flick = 0.85 + 0.15 * Math.sin(time * 61) + 0.08 * Math.sin(time * 97);
        for (const f of flames) f.scale.set(1 + burn * 0.6, 1 + burn * 0.6, burn * 3.2 * flick);
        for (const c of cores) c.scale.set(0.45, 0.45, burn * 1.6 * flick);
        diamonds.forEach((d, i) => {
          const k = Math.max(0, burn * 1.3 - i * 0.12);   // the far diamonds come in last and fade first
          d.scale.setScalar(k * (0.85 + 0.2 * Math.sin(time * 40 + i * 1.7)));
        });
        flameMat.opacity = 0.6 + 0.4 * burn; diamondMat.opacity = 0.5 + 0.5 * burn;
      }
      mesh.visible = p.visible && !blink;
      mesh.position.set(pos.x, pos.y, 0);
      mesh.rotation.set(p.pitch, 0, p.roll);
      shadow.visible = p.visible;
      const s = 1 + pos.y * 0.035;
      shadow.position.set(pos.x, 0.08, 0.4);
      shadow.scale.set(s, 1, s);
      shadow.material.opacity = Math.max(0.16, 0.6 - pos.y * 0.016);
      shieldMesh.visible = p.visible && shield;
      if (shieldMesh.visible) { shieldMesh.position.set(pos.x, pos.y, 0); shieldMesh.rotation.set(time * 0.9, time * 1.3, 0); }

      let n = 0;
      for (let i = 0; i < shots.length; i++) {
        const sh = shots[i];
        if (!sh.active) continue;
        setInstance(shotMesh, n++, sh.x, sh.y, -(sh.z - pos.z), 1, 1, 5.5, Math.atan2(sh.vy, CONFIG.shotSpeed), -Math.atan2(sh.vx, CONFIG.shotSpeed), 0);
      }
      shotMesh.count = n;
      shotMesh.instanceMatrix.needsUpdate = true;
    },
  };

  function fireOne(angle, vertical, offsetX) {
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      if (s.active) continue;
      s.active = true;
      s.x = pos.x + offsetX; s.y = pos.y; s.z = pos.z + 2.5;
      s.vx = Math.sin(angle) * CONFIG.shotSpeed;
      s.vy = vertical * CONFIG.shotSpeed;
      s.dist = 0;
      p.shotsFired++;
      return;
    }
  }

  return p;
}
