// Effects: GPU particle pool, shockwave rings, screen shake and flash, bloom and quality tiers.
// Particles are written once at spawn; the vertex shader computes their whole flight.
// No effect here ever uses CONFIG.signalColor: that colour is reserved for things that kill you.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG } from './config.js';
import { FsrPass } from './fsr.js';
import { QUALITY_TIERS, bloomFactors } from './quality.js';
import { PARTICLE_ORDER } from './gfx.js';

const N = CONFIG.maxParticles;
// palette indices
const WHITE = 0, YELLOW = 1, ORANGE = 2, EMBER = 3, CYAN = 4, BLUE = 5, GREEN = 6, VIOLET = 7, GOLD = 8, SMOKE = 9;
const PALETTE = [0xffffff, 0xfff27a, 0xff9a2e, 0xff5a1e, 0x6ff2ff, 0x3a7cff, 0x5cff8a, 0xb48cff, 0xffd36e, 0x5a5468];

const VERT = `
uniform float uTime, uOrigin, uScale;
uniform vec3 uPal[10];
attribute vec3 aSpawn; attribute vec3 aVel; attribute vec4 aMisc;
varying vec3 vC; varying float vA;
void main() {
  float age = uTime - aMisc.x; float life = aMisc.y;
  float k = age / max(life, 0.0001);
  if (life <= 0.0 || age < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; vC = vec3(0.0); return; }
  float idx = floor(aMisc.w + 0.001); float heavy = step(0.25, aMisc.w - idx);
  float drag = mix(1.9, 0.7, heavy);
  vec3 p = aSpawn + aVel * ((1.0 - exp(-drag * age)) / drag);
  p.y -= heavy * 26.0 * age * age;
  p.y = max(p.y, 0.12);
  vec4 mv = modelViewMatrix * vec4(p.x, p.y, uOrigin - p.z, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aMisc.z * uScale * (1.0 - k * 0.55) / max(-mv.z, 0.5), 0.0, 72.0);
  vC = uPal[int(idx)];
  vA = pow(1.0 - k, 1.4) * smoothstep(2.0, 15.0, -mv.z);   // never blind the player right in front of the camera
}`;
const FRAG = `
varying vec3 vC; varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.08, d);
  gl_FragColor = vec4(vC * a * vA * 0.85, 1.0);
}`;

const rnd = Math.random;
const sym = () => rnd() * 2 - 1;

/** Antialiasing samples the scene's half-float target can have on this graphics chip, up to the wanted number. */
function sceneSamples(gl) {
  try {
    const all = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
    return Math.max(0, ...Array.from(all ?? []).filter((n) => n <= CONFIG.fsr.samples));
  } catch { return 0; }
}

/** @param {{handheld?: boolean}} options handheld: a phone or tablet, whose canvas is kept to a sensible number of pixels */
export function createFx(scene, renderer, camera, { handheld = false } = {}) {
  // ---------------------------------------------------------------- particles
  const aSpawn = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const aVel = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const aMisc = new THREE.BufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('aSpawn', aSpawn); geo.setAttribute('aVel', aVel); geo.setAttribute('aMisc', aMisc);
  const uniforms = { uTime: { value: 0 }, uOrigin: { value: 0 }, uScale: { value: 600 }, uPal: { value: PALETTE.map((c) => new THREE.Color(c)) } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: true, fog: false,
  }));
  points.frustumCulled = false; points.renderOrder = PARTICLE_ORDER;
  scene.add(points);

  let head = 0, dirtyLo = N, dirtyHi = 0, wrapped = false;
  let time = 0, budget = 1;

  function emit(x, y, z, vx, vy, vz, life, size, colorIndex, heavy) {
    const i = head;
    head = (head + 1) % N;
    if (head === 0) wrapped = true;
    aSpawn.array[i * 3] = x; aSpawn.array[i * 3 + 1] = y; aSpawn.array[i * 3 + 2] = z;
    aVel.array[i * 3] = vx; aVel.array[i * 3 + 1] = vy; aVel.array[i * 3 + 2] = vz;
    aMisc.array[i * 4] = time; aMisc.array[i * 4 + 1] = life; aMisc.array[i * 4 + 2] = size; aMisc.array[i * 4 + 3] = colorIndex + (heavy ? 0.5 : 0);
    if (i < dirtyLo) dirtyLo = i;
    if (i + 1 > dirtyHi) dirtyHi = i + 1;
  }
  function upload() {
    if (dirtyHi <= dirtyLo && !wrapped) return;
    for (const a of [aSpawn, aVel, aMisc]) {
      a.clearUpdateRanges();
      if (!wrapped) a.addUpdateRange(dirtyLo * a.itemSize, (dirtyHi - dirtyLo) * a.itemSize);
      a.needsUpdate = true;
    }
    dirtyLo = N; dirtyHi = 0; wrapped = false;
  }
  function sphere(n, x, y, z, speed, life, size, colors, heavy = false, inherit = 0) {
    const count = Math.max(1, Math.round(n * budget));
    for (let i = 0; i < count; i++) {
      const u = sym(), th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u), s = speed * (0.25 + rnd() * 0.75);
      emit(x, y, z, r * Math.cos(th) * s, u * s + (heavy ? speed * 0.35 : 0), r * Math.sin(th) * s + inherit,
        life * (0.5 + rnd() * 0.5), size * (0.6 + rnd() * 0.8), colors[(rnd() * colors.length) | 0], heavy);
    }
  }

  // ---------------------------------------------------------------- shockwave rings
  const ringGeo = new THREE.RingGeometry(0.86, 1, 48);
  const rings = [];
  for (let i = 0; i < CONFIG.maxRings; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = PARTICLE_ORDER;
    m.material.toneMapped = false;
    scene.add(m);
    rings.push({ mesh: m, t: 0, life: 0, radius: 0, x: 0, y: 0, z: 0, flat: false });
  }
  let ringHead = 0;
  function ring(x, y, z, radius, life, colorHex, flat = false) {
    const r = rings[ringHead]; ringHead = (ringHead + 1) % rings.length;
    r.t = 0; r.life = life; r.radius = radius; r.x = x; r.y = y; r.z = z; r.flat = flat;
    r.mesh.material.color.set(colorHex).multiplyScalar(1.6);
    r.mesh.visible = true;
  }

  // ---------------------------------------------------------------- shake / flash
  const flashEl = document.getElementById('flash');
  let shake = 0, flash = 0;

  // ---------------------------------------------------------------- composer
  // The scene and the bloom are drawn at the tier's render scale into `sceneTarget`; the display-encoded result goes to
  // `outTarget`, and FSR brings it to the canvas, which always keeps its full resolution. At scale 1 the last step is skipped.
  const composer = new EffectComposer(renderer);
  const sceneTarget = composer.renderTarget2, outTarget = composer.renderTarget1;
  composer.setPixelRatio(1);   // sizes are given in whole pixels: FSR addresses them one by one
  sceneTarget.resolveDepthBuffer = false;
  outTarget.texture.type = THREE.UnsignedByteType; outTarget.depthBuffer = false;
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 0.88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const fsr = new FsrPass();
  composer.addPass(fsr);
  const maxSamples = sceneSamples(renderer.getContext());
  let tier = 0, width = 1, height = 1;

  /** Pixels of the canvas per CSS pixel. */
  function canvasRatio(w, h) {
    const ratio = Math.min(window.devicePixelRatio || 1, CONFIG.maxPixelRatio);
    return handheld ? Math.min(ratio, Math.max(1, Math.sqrt(CONFIG.handheldMaxPixels / (w * h)))) : ratio;
  }

  function resize(w, h) {
    width = w; height = h;
    const t = QUALITY_TIERS[tier];
    const full = canvasRatio(w, h), ratio = full * t.renderScale;
    renderer.setPixelRatio(full);
    renderer.setSize(w, h, false);
    fsr.enabled = t.renderScale < 1;
    if (fsr.enabled) fsr.setOutput(renderer.domElement.width, renderer.domElement.height); else fsr.release();
    // FSR 1 sharpens the edges it finds, so its source has to be antialiased
    const samples = fsr.enabled ? maxSamples : 0;
    if (sceneTarget.samples !== samples) { sceneTarget.samples = samples; sceneTarget.dispose(); }
    composer.setSize(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)));
    bloom.compositeMaterial.uniforms.bloomFactors.value = bloomFactors(t.renderScale * t.bloomScale, bloom.radius);
    bloom.resolution.set(w * ratio * t.bloomScale, h * ratio * t.bloomScale);
    bloom.setSize(w * ratio * t.bloomScale, h * ratio * t.bloomScale);
    uniforms.uScale.value = (h * ratio) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }

  const fx = {
    shakeX: 0,
    shakeY: 0,

    /** kind: 'spark' | 'explosion' | 'bigExplosion' | 'pickup' | 'powerUp' | 'shieldBurst' | 'bomb' | 'gate' | 'muzzle' | 'block' */
    burst(kind, x, y, z) {
      switch (kind) {
        case 'spark':
          sphere(16, x, y, z, 34, 0.35, 5, [WHITE, YELLOW, CYAN]);
          break;
        case 'block':
          sphere(8, x, y, z, 22, 0.25, 4, [WHITE, CYAN]);
          break;
        case 'muzzle':
          sphere(3, x, y, z, 12, 0.1, 4, [WHITE, CYAN], false, 60);
          break;
        case 'explosion':
          sphere(110, x, y, z, 62, 0.85, 9, [WHITE, YELLOW, ORANGE, ORANGE, EMBER]);
          sphere(70, x, y, z, 48, 1.3, 6, [ORANGE, EMBER, YELLOW], true);
          sphere(26, x, y, z, 16, 1.5, 22, [SMOKE, EMBER]);
          ring(x, y, z, 15, 0.45, 0xffc86e);
          fx.shake(0.35); fx.flash(0.07);
          break;
        case 'bigExplosion':
          sphere(380, x, y, z, 95, 1.2, 12, [WHITE, YELLOW, ORANGE, EMBER, CYAN]);
          sphere(240, x, y, z, 70, 1.8, 8, [ORANGE, EMBER, YELLOW, WHITE], true);
          sphere(60, x, y, z, 22, 2.0, 30, [SMOKE, EMBER, VIOLET]);
          ring(x, y, z, 30, 0.6, 0xffffff); ring(x, y, z, 20, 0.9, 0xff9a2e, true);
          fx.shake(1.0); fx.flash(0.35);
          break;
        case 'pickup':
          sphere(140, x, y, z, 40, 0.7, 8, [GREEN, CYAN, WHITE, GOLD], false, 55);
          ring(x, y, z, 12, 0.4, 0x5cff8a);
          fx.flash(0.1);
          break;
        case 'powerUp':
          // level-up: a column of light rising off the ship, two rings, a gold flash
          sphere(420, x, y, z, 70, 1.1, 9, [GOLD, WHITE, YELLOW, CYAN], false, 70);
          for (let i = 0; i < 90; i++) emit(x + sym() * 3, y, z + sym() * 3, sym() * 4, 30 + rnd() * 45, sym() * 4, 0.9 + rnd() * 0.5, 5, rnd() < 0.5 ? GOLD : WHITE, false);
          ring(x, y, z, 26, 0.5, 0xffd36e); ring(x, y, z, 40, 0.8, 0xffffff, true);
          fx.flash(0.45); fx.shake(0.25);
          break;
        case 'shieldBurst':
          sphere(700, x, y, z, 120, 0.9, 9, [GREEN, CYAN, WHITE], false, 50);
          ring(x, y, z, 45, 0.55, 0x5cff8a); ring(x, y, z, 30, 0.75, 0x6ff2ff, true);
          fx.shake(0.8); fx.flash(0.3);
          break;
        case 'bomb':
          sphere(2600, x, y, z + 60, 230, 1.5, 13, [WHITE, YELLOW, GOLD, CYAN, VIOLET], false, 80);
          sphere(700, x, y, z + 40, 120, 2.0, 9, [ORANGE, EMBER, WHITE], true, 60);
          ring(x, y, z + 10, 120, 0.8, 0xffffff); ring(x, y, z + 10, 80, 1.1, 0xffd36e); ring(x, 1, z + 10, 140, 1.0, 0xb48cff, true);
          fx.shake(1.6); fx.flash(1.0);
          break;
        case 'gate':
          sphere(500, x, y, z, 110, 1.0, 10, [VIOLET, CYAN, WHITE, BLUE], false, 60);
          fx.flash(0.55); fx.shake(0.4);
          break;
        default: break;
      }
    },

    /** A short streak left behind by a shot or an engine. */
    trail(x, y, z, colorIndex = CYAN, size = 3.2, life = 0.22) {
      emit(x + sym() * 0.15, y + sym() * 0.15, z, sym() * 1.5, sym() * 1.5, 0, life, size, colorIndex, false);
    },
    /** Engine exhaust and wing-tip streaks; call once per simulation step. */
    exhaust(x, y, z, speed) {
      emit(x - 0.42, y, z - 2.6, sym() * 2, sym() * 2, speed * 0.55, 0.2, 4, rnd() < 0.5 ? CYAN : WHITE, false);
      emit(x + 0.42, y, z - 2.6, sym() * 2, sym() * 2, speed * 0.55, 0.2, 4, rnd() < 0.5 ? CYAN : BLUE, false);
    },
    /** Hyperjump: long light streaks all around the ship; call every step while jumping. */
    jumpStreaks(x, y, z, n) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, r = 14 + rnd() * 50;
        emit(x + Math.cos(a) * r, Math.max(0.5, y + Math.sin(a) * r * 0.6), z + 120 + rnd() * 260, 0, 0, 0, 0.5, 9, rnd() < 0.6 ? WHITE : (rnd() < 0.5 ? CYAN : VIOLET), false);
      }
    },
    /** Weather particles around the ship: 'urban' drifting mist, 'desert' sand blowing across, 'sea' driving rain. */
    weather(kind, x, y, z, n) {
      for (let i = 0; i < n; i++) {
        const px = x + sym() * 70, py = rnd() * 30, pz = z + 45 + rnd() * 170;
        if (kind === 'desert') emit(px, py, pz, 55 + rnd() * 30, sym() * 3, -10, 1.0, 0.9, rnd() < 0.6 ? GOLD : ORANGE, false);
        else if (kind === 'sea') emit(px, py + 18, pz, 18, -80 - rnd() * 30, 0, 0.5, 0.7, rnd() < 0.7 ? CYAN : WHITE, false);
        else emit(px, py, pz, sym() * 3, sym() * 1.5, 0, 2.4, 9, SMOKE, false);
      }
    },
    /** Dust and light streaks rushing past; `n` per call. */
    ambient(x, y, z, n, colorIndex) {
      for (let i = 0; i < n; i++) emit(x + sym() * 70, rnd() * 34, z + 240 + rnd() * 120, 0, 0, 0, 2.6, 3.2, colorIndex, false);
    },

    shake(amount) { shake = Math.min(2.2, shake + amount); },
    flash(amount) { flash = Math.min(1, Math.max(flash, amount)); },

    applyQuality(level) {
      tier = Math.max(0, Math.min(QUALITY_TIERS.length - 1, level));
      const t = QUALITY_TIERS[tier];
      bloom.enabled = t.bloom;
      budget = t.particles;
      resize(width, height);
    },
    bloomEnabled: () => bloom.enabled,
    qualityTier: () => tier,
    resize,

    /** Number of particles currently alive (scans the pool; for tests and debugging). */
    liveParticles() {
      let n = 0;
      for (let i = 0; i < N; i++) { const life = aMisc.array[i * 4 + 1]; if (life > 0 && time - aMisc.array[i * 4] < life) n++; }
      return n;
    },

    reset() {
      for (let i = 0; i < N; i++) aMisc.array[i * 4 + 1] = 0;
      wrapped = true; head = 0;
      for (const r of rings) r.mesh.visible = false;
      shake = 0; flash = 0;
    },

    /** Advance timers. `dt` is real frame time, so effects keep moving while the game is paused or over. */
    update(dt, origin) {
      time += dt;
      uniforms.uTime.value = time; uniforms.uOrigin.value = origin;
      shake = Math.max(0, shake - dt * 3.2);
      flash = Math.max(0, flash - dt * 3.0);
      const s = shake * shake * 0.5;
      fx.shakeX = sym() * s; fx.shakeY = sym() * s;
      if (flashEl) flashEl.style.opacity = flash > 0.003 ? flash.toFixed(3) : '0';
      for (const r of rings) {
        if (!r.mesh.visible) continue;
        r.t += dt;
        const k = r.t / r.life;
        if (k >= 1) { r.mesh.visible = false; continue; }
        const rad = r.radius * (1 - Math.pow(1 - k, 3));
        r.mesh.position.set(r.x, Math.max(r.y, 0.3), origin - r.z);
        r.mesh.rotation.x = r.flat ? -Math.PI / 2 : 0;
        r.mesh.scale.setScalar(Math.max(rad, 0.01));
        r.mesh.material.opacity = (1 - k) * (1 - k);
      }
    },

    /** Render the scene through the composer (bloom unless the quality tier turned it off). */
    render() {
      upload();
      composer.readBuffer = sceneTarget; composer.writeBuffer = outTarget;   // the passes swap them; every frame starts the same
      composer.render();
    },
    /** 'fsr' or 'smooth' (plain bilinear, to compare). */
    setUpscaler(kind) { fsr.kind = kind === 'smooth' ? 'smooth' : 'fsr'; },
    /** Sizes in pixels and how the picture gets onto the canvas, for the frame-rate display and the tests. */
    info: () => ({
      scene: [sceneTarget.width, sceneTarget.height], canvas: [renderer.domElement.width, renderer.domElement.height],
      upscaler: fsr.enabled ? fsr.kind : 'native', samples: sceneTarget.samples, tier,
    }),
    time: () => time,
  };

  fx.palette = { WHITE, YELLOW, ORANGE, EMBER, CYAN, BLUE, GREEN, VIOLET, GOLD, SMOKE };
  return fx;
}
