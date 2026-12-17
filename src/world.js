// The world: sky, ground, endless recycled track sections, and collision against them.
// Logical z grows forward; everything is drawn at world z = -(z - origin), origin = ship z.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { generateSection, makeRng, tailOf } from './trackgen.js';
import { shipHitsBox, shipPassesRow, bandOf } from './collide.js';
import { setInstance, hazardMaterial, HAZARD_ORDER } from './gfx.js';

const W = CONFIG.corridorHalfWidth;
const H = CONFIG.bandHeight;
const FULL = 2 * W;
const XV = 80;                 // how far rows extend visually beyond the corridor
const SLOTS = 3;
const BOX_CAP = 360, CONE_CAP = 140, FRAME_CAP = 170;
const BIOME_ID = { urban: 0, desert: 1, sea: 2, space: 3 };
const STYLE = { plain: 0, windows: 1, trim: 2, wall: 3, grid: 4, barrier: 5, rock: 6 };

const timeUniform = { value: 0 };

function structureMaterial() {
  const m = new THREE.MeshLambertMaterial({ flatShading: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSignal = { value: new THREE.Color(CONFIG.signalColor) };
    s.uniforms.uTime = timeUniform;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 istyle;
varying vec3 vLocal; varying vec3 vObjN; varying vec3 vScl; varying vec2 vStyle;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
vScl = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#else
vScl = vec3(1.0);
#endif
vLocal = position * vScl; vObjN = normal; vStyle = istyle;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSignal; uniform float uTime;
varying vec3 vLocal; varying vec3 vObjN; varying vec3 vScl; varying vec2 vStyle;
float fdHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 an = abs(vObjN);
  vec2 uv = an.y > 0.5 ? vLocal.xz : (an.x > 0.5 ? vec2(vLocal.z, vLocal.y) : vLocal.xy);
  float st = vStyle.x; float seed = vStyle.y;
  if (st > 0.5 && st < 1.5) {
    if (an.y < 0.5) {
      vec2 g = uv / vec2(1.7, 2.1); vec2 cell = floor(g); vec2 f = fract(g);
      float lit = step(0.5, fdHash(cell + seed)) * step(0.22, f.x) * step(f.x, 0.78) * step(0.3, f.y) * step(f.y, 0.72);
      vec3 wc = mix(vec3(1.0, 0.72, 0.25), vec3(0.25, 0.9, 1.0), step(0.6, fdHash(cell.yx + seed + 7.0)));
      totalEmissiveRadiance += wc * lit * 0.85;
    } else {
      totalEmissiveRadiance += vec3(1.0, 0.25, 0.6) * step(max(abs(vLocal.x) / vScl.x, abs(vLocal.z) / vScl.z), 0.5) * step(0.44, max(abs(vLocal.x) / vScl.x, abs(vLocal.z) / vScl.z)) * 0.9;
    }
  } else if (st > 1.5 && st < 2.5) {
    float side = step(an.y, 0.5);
    totalEmissiveRadiance += vec3(1.0, 0.6, 0.15) * step(vScl.y - 0.8, vLocal.y) * side * 1.4;
    float stripe = step(0.5, fract((uv.x + uv.y) * 0.25)) * step(vLocal.y, 1.3) * side;
    diffuseColor.rgb *= mix(1.0, 0.4, stripe);
  } else if (st > 2.5 && st < 3.5) {
    vec2 g = fract(uv / 3.5);
    float seam = clamp(step(g.x, 0.06) + step(g.y, 0.06), 0.0, 1.0);
    diffuseColor.rgb = uSignal * 0.45;
    totalEmissiveRadiance += uSignal * mix(0.4, 0.05, seam);
  } else if (st > 3.5 && st < 4.5) {
    vec2 g = abs(fract(uv / 2.4 + vec2(0.0, uTime * 0.25)) - 0.5);
    if (max(g.x, g.y) < 0.4) discard;
    diffuseColor.rgb = uSignal;
    totalEmissiveRadiance += uSignal * (1.7 + 0.5 * sin(uTime * 9.0 + uv.y));
  } else if (st > 4.5 && st < 5.5) {
    float s = step(0.5, fract((uv.x + uv.y) * 0.16));
    diffuseColor.rgb = mix(uSignal * 0.5, vec3(0.03), s);
    totalEmissiveRadiance += uSignal * (1.0 - s) * 0.5;
  } else if (st > 5.5) {
    diffuseColor.rgb *= mix(0.55, 1.15, clamp(vLocal.y / max(vScl.y, 0.001), 0.0, 1.0));
  }
}`);
  };
  m.customProgramCacheKey = () => 'fd-structure';
  const inner = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    inner(sh, r);
    // walls (3), energy grids (4) and barriers (5) ignore fog: weather must never hide a wall
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', 'if (vStyle.x < 2.5 || vStyle.x > 5.5) {\n#include <fog_fragment>\n}');
  };
  return m;
}

const GROUND_FRAG = `
uniform float uOrigin, uTime, uBlend, uA, uB;
uniform vec3 uFog, uLineA, uLineB, uSun, uCam;
uniform float uFogNear, uFogFar;
varying vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gridLine(vec2 p, float cell, float width) {
  vec2 d = (0.5 - abs(fract(p / cell) - 0.5)) * cell;
  vec2 w = fwidth(p) * 1.2 + width;
  return max(1.0 - smoothstep(0.0, w.x, d.x), 1.0 - smoothstep(0.0, w.y, d.y));
}
vec3 biome(float id, vec2 p, vec3 lineCol) {
  if (id < 0.5) {
    vec3 c = vec3(0.016, 0.02, 0.05);
    c += lineCol * gridLine(p, 20.0, 0.22) * 1.25;
    c += lineCol * gridLine(p, 5.0, 0.05) * 0.16;
    c += vec3(1.0, 0.8, 0.3) * step(0.993, hash(floor(p / 5.0))) * 0.22;
    return c;
  } else if (id < 1.5) {
    float r = sin(p.y * 0.09 + sin(p.x * 0.045) * 2.5 + sin(p.x * 0.013) * 4.0);
    vec3 c = mix(vec3(0.36, 0.13, 0.06), vec3(0.78, 0.38, 0.14), r * 0.5 + 0.5);
    c *= 0.85 + 0.3 * hash(floor(p / 2.5));
    c += lineCol * gridLine(p, 40.0, 0.12) * 0.22;
    return c;
  }
  if (id > 2.5) {
    // deep space: no ground, a far star field drifting below the ship
    vec2 cell = floor(p / 3.0);
    float h = hash(cell);
    vec3 c = vec3(0.004, 0.003, 0.014);
    c += vec3(0.8, 0.75, 1.0) * step(0.985, h) * (0.4 + 0.6 * hash(cell.yx));
    c += lineCol * 0.05 * (0.5 + 0.5 * sin(p.y * 0.004 + p.x * 0.002));
    return c;
  }
  float wv = sin(p.x * 0.11 + uTime * 1.3 + sin(p.y * 0.05) * 2.0) * sin(p.y * 0.07 - uTime * 0.9 + sin(p.x * 0.02) * 1.5);
  vec3 c = mix(vec3(0.008, 0.06, 0.16), vec3(0.03, 0.26, 0.42), wv * 0.5 + 0.5);
  c += vec3(0.6, 1.0, 1.0) * smoothstep(0.82, 1.0, wv) * 0.9;
  float streak = exp(-abs(vW.x) * 0.035) * (0.5 + 0.5 * sin(p.y * 0.35 - uTime * 3.0));
  c += uSun * streak * 0.35;
  return c;
}
void main() {
  vec2 p = vec2(vW.x, uOrigin - vW.z);
  vec3 col = mix(biome(uA, p, uLineA), biome(uB, p, uLineB), uBlend);
  float d = length(vW - uCam);
  col = mix(col, uFog, smoothstep(uFogNear, uFogFar, d));
  gl_FragColor = vec4(col, 1.0);
}`;

const SKY_FRAG = `
uniform float uHorizon, uAspect, uSunX, uTime, uMurk;
uniform vec3 uFogCol;
uniform vec3 uTop, uMid, uHor, uSun;
varying vec2 vNdc;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float y = vNdc.y - uHorizon;
  float t = clamp(y / (1.0 - uHorizon), 0.0, 1.0);
  vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.34, t));
  col = mix(col, uTop, smoothstep(0.28, 1.0, t));
  col *= 0.62;
  vec2 sp = floor(vec2(vNdc.x * uAspect, vNdc.y) * 110.0);
  col += step(0.9972, hash(sp)) * smoothstep(0.3, 0.8, t) * (0.6 + 0.4 * sin(uTime * 2.0 + hash(sp.yx) * 30.0));
  vec2 d = vec2((vNdc.x - uSunX) * uAspect, y - 0.2);
  float r = length(d); float R = 0.36;
  float sy = (d.y + R) / (2.0 * R);
  float cut = step(sy, 0.56) * step(fract(sy * 10.0 - uTime * 0.06), 0.1 + 0.5 * (1.0 - sy / 0.56));
  float disc = smoothstep(R, R - 0.006, r) * (1.0 - cut);
  vec3 sunCol = mix(vec3(1.0, 0.16, 0.5), uSun, smoothstep(0.1, 0.85, sy));
  col = mix(col, sunCol * 0.95, disc);
  col += uSun * exp(-r * 3.4) * 0.22 * (1.0 - disc);
  col += uHor * exp(-max(y, 0.0) * 9.0) * 0.4;
  if (y < 0.0) col = uHor * 0.5;
  col = mix(col, uFogCol, uMurk);
  gl_FragColor = vec4(col, 1.0);
}`;

export function createWorld(scene) {
  let rng = makeRng(1);
  let decoRng = makeRng(7);
  const options = { empty: false, noSpawns: false, noStructures: false };
  const color = new THREE.Color();
  const pal = (name) => CONFIG.biomes[name];

  // ---------------------------------------------------------------- environment
  const hemi = new THREE.HemisphereLight(0xbfd0ff, 0x302040, 1.5);
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(0.35, 1, 0.9);
  const rim = new THREE.DirectionalLight(0xff7ab0, 1.2); rim.position.set(0, 0.35, -1);
  scene.add(hemi, key, rim);
  scene.fog = new THREE.Fog(pal('urban').fog, 170, 440);

  const skyU = {
    uHorizon: { value: 0.3 }, uAspect: { value: 1.6 }, uSunX: { value: 0 }, uTime: timeUniform,
    uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
    uMurk: { value: 0 }, uFogCol: { value: new THREE.Color() },
  };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: skyU, depthTest: false, depthWrite: false, fog: false,
    vertexShader: 'varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: SKY_FRAG,
  }));
  sky.frustumCulled = false; sky.renderOrder = -100;
  scene.add(sky);

  const groundU = {
    uOrigin: { value: 0 }, uTime: timeUniform, uBlend: { value: 0 }, uA: { value: 0 }, uB: { value: 0 },
    uFog: { value: new THREE.Color() }, uLineA: { value: new THREE.Color() }, uLineB: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() }, uCam: { value: new THREE.Vector3() },
    uFogNear: { value: 150 }, uFogFar: { value: 440 },
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1100).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: groundU, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: GROUND_FRAG,
  }));
  ground.position.set(0, 0, -480);
  ground.frustumCulled = false; ground.renderOrder = -50;
  scene.add(ground);

  const env = { from: 'urban', to: 'urban', blend: 1 };
  const weather = { amount: 0, color: 0x000000 };
  const mixed = { skyTop: new THREE.Color(), skyMid: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), fog: new THREE.Color() };
  const cA = new THREE.Color(), cB = new THREE.Color();
  function applyEnv() {
    const a = pal(env.from), b = pal(env.to), t = env.blend;
    for (const k of Object.keys(mixed)) mixed[k].copy(cA.set(a[k])).lerp(cB.set(b[k]), t);
    skyU.uTop.value.copy(mixed.skyTop); skyU.uMid.value.copy(mixed.skyMid); skyU.uHor.value.copy(mixed.horizon); skyU.uSun.value.copy(mixed.sun);
    const w = weather.amount;
    if (w > 0) mixed.fog.lerp(cB.set(weather.color), w);
    scene.fog.color.copy(mixed.fog);
    scene.fog.near = 170 + (CONFIG.weather.near - 170) * w; scene.fog.far = 440 + (CONFIG.weather.far - 440) * w;
    groundU.uFogNear.value = 150 + (CONFIG.weather.near - 150) * w; groundU.uFogFar.value = scene.fog.far;
    skyU.uMurk.value = 0.92 * w; skyU.uFogCol.value.copy(mixed.fog);
    groundU.uFog.value.copy(mixed.fog); groundU.uSun.value.copy(mixed.sun);
    groundU.uA.value = BIOME_ID[env.from]; groundU.uB.value = BIOME_ID[env.to]; groundU.uBlend.value = t;
    groundU.uLineA.value.set(a.groundLine); groundU.uLineB.value.set(b.groundLine);
    rim.color.copy(mixed.horizon);
    hemi.color.copy(mixed.skyMid).lerp(cA.set(0xffffff), 0.6);
  }

  // ---------------------------------------------------------------- section slots
  const boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0);
  const frameGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const structMat = structureMaterial();
  const frameMat = hazardMaterial(0xffffff, 1.0);
  const bonusMat = hazardMaterial(0xffffff, 1.0);   // colour pulses in render(): bonus gates blink
  const BONUS = 0xffffff;   // white: no band uses it, so a bonus gate never reads as a height colour

  function makeInstanced(geo, mat, cap, withStyle) {
    const g = geo.clone();
    let style = null;
    if (withStyle) { style = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); g.setAttribute('istyle', style); }
    const mesh = new THREE.InstancedMesh(g, mat, cap);
    mesh.setColorAt(0, color.set(0xffffff));
    mesh.frustumCulled = false;
    mesh.count = 0;
    return { mesh, style, n: 0, cap };
  }

  const slots = [];
  for (let i = 0; i < SLOTS; i++) {
    const group = new THREE.Group();
    const boxes = makeInstanced(boxGeo, structMat, BOX_CAP, true);
    const cones = makeInstanced(coneGeo, structMat, CONE_CAP, true);
    const frames = makeInstanced(frameGeo, frameMat, FRAME_CAP, false);
    frames.mesh.renderOrder = HAZARD_ORDER;
    const bonus = makeInstanced(frameGeo, bonusMat, 24, false);
    bonus.mesh.renderOrder = HAZARD_ORDER;
    group.add(boxes.mesh, cones.mesh, frames.mesh, bonus.mesh);
    group.visible = false;
    scene.add(group);
    slots.push({ group, boxes, cones, frames, bonus, section: null, z0: 0, cursor: 0, used: false, structBoxes: [] });
  }

  function add(inst, x, y0, zRel, w, h, d, hex, style = 0, seed = 0, boost = 1) {
    if (inst.n >= inst.cap) return;
    const i = inst.n++;
    setInstance(inst.mesh, i, x, y0, -zRel, w, h, d);
    inst.mesh.setColorAt(i, color.set(hex).multiplyScalar(boost));
    if (inst.style) { inst.style.array[i * 2] = style; inst.style.array[i * 2 + 1] = seed; }
  }
  function commit(inst) {
    inst.mesh.count = inst.n;
    inst.mesh.instanceMatrix.needsUpdate = true;
    if (inst.mesh.instanceColor) inst.mesh.instanceColor.needsUpdate = true;
    if (inst.style) inst.style.needsUpdate = true;
  }

  function fillRows(slot, rows) {
    const { boxes, frames } = slot;
    for (const r of rows) {
      if (r.type === 'wall') {
        let run = -1;
        for (let b = 0; b <= 4; b++) {
          const gaps = b < 4 ? r.gaps.filter((g) => g.band === b).sort((p, q) => p.x - q.x) : null;
          if (b < 4 && gaps.length === 0) { if (run < 0) run = b; continue; }
          if (run >= 0) { add(boxes, 0, run * H, r.z, 2 * XV, (b - run) * H, 3, 0xffffff, STYLE.wall); run = -1; }
          if (b === 4) break;
          let left = -XV;
          for (const g of gaps) {
            const gl = g.x - g.width / 2, gr = g.x + g.width / 2;
            if (gl > left) add(boxes, (left + gl) / 2, b * H, r.z, gl - left, H, 3, 0xffffff, STYLE.wall);
            left = gr;
            const c = g.bonus ? BONUS : CONFIG.bandColors[b];
            const f = g.bonus ? slot.bonus : frames, t = g.bonus ? 0.9 : 0.5;
            add(f, gl, b * H, r.z, t, H, 3.6, c, 0, 0, 1.3);
            add(f, gr, b * H, r.z, t, H, 3.6, c, 0, 0, 1.3);
            add(f, g.x, b * H - 0.25, r.z, g.width + t, t, 3.6, c, 0, 0, 1.3);
            add(f, g.x, (b + 1) * H - 0.25, r.z, g.width + t, t, 3.6, c, 0, 0, 1.3);
          }
          if (left < XV) add(boxes, (left + XV) / 2, b * H, r.z, XV - left, H, 3, 0xffffff, STYLE.wall);
        }
      } else {
        const lo = Math.min(...r.blockedBands), hi = Math.max(...r.blockedBands);
        const barrier = r.type === 'barrier';
        add(boxes, 0, lo * H, r.z, 2 * XV, (hi - lo + 1) * H, barrier ? 3 : 0.5, 0xffffff, barrier ? STYLE.barrier : STYLE.grid);
        if (hi < 3) add(frames, 0, (hi + 1) * H - 0.2, r.z, 2 * XV, 0.4, barrier ? 3.4 : 0.9, CONFIG.bandColors[hi + 1], 0, 0, 1.3);
        if (lo > 0) add(frames, 0, lo * H - 0.2, r.z, 2 * XV, 0.4, 0.9, CONFIG.bandColors[lo - 1], 0, 0, 1.3);
      }
    }
  }

  function fillStructures(slot, list) {
    const { boxes, cones, frames } = slot;
    for (const s of list) {
      const seed = decoRng() * 50;
      switch (s.kind) {
        case 'tower': add(boxes, s.x, 0, s.z, s.w, s.h, s.d, 0x232a4a, STYLE.windows, seed); break;
        case 'block': add(boxes, s.x, 0, s.z, s.w, s.h, s.d, 0x2c2440, STYLE.windows, seed); break;
        case 'needle': add(cones, s.x, 0, s.z, s.w * 1.5, s.h * 1.06, s.d * 1.5, 0xb85a2e, STYLE.rock); break;
        case 'bunker': add(boxes, s.x, 0, s.z, s.w, s.h, s.d, 0x9a7a52, STYLE.trim); break;
        case 'platform':
          add(boxes, s.x, s.h - 2.6, s.z, s.w, 2.6, s.d, 0x6a7686, STYLE.trim);
          add(boxes, s.x - s.w * 0.33, 0, s.z, 2.2, s.h - 2.6, s.d * 0.8, 0x3a4250, STYLE.plain);
          add(boxes, s.x + s.w * 0.33, 0, s.z, 2.2, s.h - 2.6, s.d * 0.8, 0x3a4250, STYLE.plain);
          break;
        case 'ship': add(boxes, s.x, 0, s.z, s.w, s.h, s.d, 0x5a6672, STYLE.trim); break;
        case 'bridge': add(boxes, s.x, 0, s.z, s.w, s.h, s.d, 0xb8c4d0, STYLE.windows, seed); break;
        default:
          add(cones, s.x, 0, s.z, s.w * 1.3, s.h, s.d * 1.3, 0x8a96a6, STYLE.plain);
          add(frames, s.x, s.h - 0.4, s.z, 0.9, 0.9, 0.9, 0xff5a3c, 0, 0, 2.0);
      }
    }
  }

  function fillDecor(slot, sec) {
    const { boxes, cones } = slot;
    const r = decoRng;
    const side = () => (r() < 0.5 ? -1 : 1);
    if (sec.biome === 'urban') {
      const n = Math.min(105, Math.floor(sec.length / 20));
      for (let i = 0; i < n; i++) {
        const far = r();
        const w = 10 + r() * 14, d = 10 + r() * 14;
        add(boxes, side() * (W + 10 + w / 2 + far * 120), 0, r() * sec.length, w, 10 + r() * 22 + far * 50, d, r() < 0.5 ? 0x1c2242 : 0x2a1c44, STYLE.windows, r() * 50);
      }
    } else if (sec.biome === 'desert') {
      const n = Math.min(60, Math.floor(sec.length / 36));
      for (let i = 0; i < n; i++) {
        const w = 34 + r() * 50;
        add(cones, side() * (W + 14 + w / 2 + r() * 130), 0, r() * sec.length, w, 6 + r() * 16, w * (0.7 + r() * 0.6), 0xc8702e, STYLE.rock);
      }
      const m = Math.min(40, Math.floor(sec.length / 55));
      for (let i = 0; i < m; i++) add(cones, side() * (W + 8 + r() * 100), 0, r() * sec.length, 6 + r() * 5, 14 + r() * 34, 6 + r() * 5, 0xa04a26, STYLE.rock);
    } else if (sec.biome === 'sea') {
      const n = Math.min(26, Math.floor(sec.length / 85));
      for (let i = 0; i < n; i++) {
        const x = side() * (W + 22 + r() * 140), z = r() * sec.length;
        if (r() < 0.5) {
          add(boxes, x, 0, z, 9 + r() * 5, 5 + r() * 3, 44 + r() * 30, 0x56626e, STYLE.trim);
          add(boxes, x, 0, z - 8, 6, 12 + r() * 6, 12, 0xb8c4d0, STYLE.windows, r() * 50);
        } else {
          add(boxes, x, 9, z, 18, 3, 18, 0x6a7686, STYLE.trim);
          add(boxes, x, 0, z, 4, 9, 4, 0x3a4250, STYLE.plain);
          add(cones, x, 12, z, 3, 18 + r() * 14, 3, 0x8a96a6, STYLE.plain);
        }
      }
    }
  }

  function fillGate(slot) {
    const c = 0xb48cff;
    add(slot.frames, -44, 0, 2, 3, 46, 3, c, 0, 0, 1.8);
    add(slot.frames, 44, 0, 2, 3, 46, 3, c, 0, 0, 1.8);
    add(slot.frames, 0, 44, 2, 91, 3, 3, c, 0, 0, 1.8);
  }

  let nextIndex = 0, nextZ = 0, tail = [];
  function loadSection(slot) {
    const sec = generateSection(nextIndex++, rng, tail);
    tail = tailOf(sec);
    if (options.empty) { sec.rows = []; sec.structures = []; sec.spawns = []; }
    if (options.noSpawns) sec.spawns = [];
    if (options.noStructures) sec.structures = [];
    slot.section = sec; slot.z0 = nextZ; slot.cursor = 0; slot.used = true;
    nextZ += sec.length;
    slot.boxes.n = slot.cones.n = slot.frames.n = slot.bonus.n = 0;
    slot.structBoxes.length = 0;
    for (const s of sec.structures) slot.structBoxes.push({ x: s.x, y: s.h / 2, z: slot.z0 + s.z, hw: s.w / 2, hh: s.h / 2, hd: s.d / 2 });
    fillRows(slot, sec.rows);
    fillStructures(slot, sec.structures);
    fillDecor(slot, sec);
    if (sec.gate) fillGate(slot);
    commit(slot.boxes); commit(slot.cones); commit(slot.frames); commit(slot.bonus);
    slot.group.visible = true;
  }

  const pending = [];
  const pendingPool = [];
  let current = null;
  let blendSpeed = 0;

  const world = {
    level: 0,
    biome: 'urban',
    options,
    /** Called with the section when the ship flies through a biome gate. */
    onGate: null,
    /** Called with the new level number when a section is completed. */
    onLevel: null,

    reset(seed = 1, startIndex = 0, opts = {}) {
      rng = makeRng(seed); decoRng = makeRng(seed * 31 + 7);
      options.empty = !!opts.empty; options.noSpawns = !!opts.noSpawns; options.noStructures = !!opts.noStructures;
      tail = [];
      for (let i = 0; i < startIndex; i++) tail = tailOf(generateSection(i, rng, tail));
      nextIndex = startIndex; nextZ = 0; current = null;
      for (const s of slots) { s.used = false; s.section = null; s.group.visible = false; }
      world.level = startIndex;
      world.update(0, 0, true);
      env.from = env.to = world.biome; env.blend = 1; blendSpeed = 0;
      applyEnv();
    },

    update(dt, pz, silent = false) {
      for (const s of slots) if (s.used && s.z0 + s.section.length < pz - 60) { s.used = false; s.group.visible = false; }
      for (let guard = 0; guard < SLOTS && nextZ < pz + CONFIG.viewDistance + 80; guard++) {
        const free = slots.find((s) => !s.used);
        if (!free) break;
        loadSection(free);
      }
      let now = null;
      for (const s of slots) if (s.used && pz >= s.z0 && pz < s.z0 + s.section.length) now = s;
      if (now && now !== current) {
        const first = current === null;
        current = now;
        const sec = now.section;
        if (sec.level !== world.level || first) {
          world.level = sec.level;
          if (!first && !silent && world.onLevel) world.onLevel(sec.level);
        }
        if (sec.biome !== env.to) {
          env.from = env.to; env.to = sec.biome; env.blend = 0; blendSpeed = 1 / 1.4;
          if (!silent && world.onGate) world.onGate(sec);
        }
        world.biome = sec.biome;
      }
      if (env.blend < 1) { env.blend = Math.min(1, env.blend + blendSpeed * dt); applyEnv(); }
    },

    /** Spawns that have come into range since the last call. Entries are reused; do not keep them. */
    pendingSpawns(pz) {
      pending.length = 0;
      for (const s of slots) {
        if (!s.used) continue;
        const list = s.section.spawns;
        while (s.cursor < list.length && s.z0 + list[s.cursor].z < pz + CONFIG.spawnAhead) {
          const sp = list[s.cursor++];
          if (s.z0 + sp.z < pz + 30) continue;
          const e = pendingPool[pending.length] || (pendingPool[pending.length] = { type: '', band: 0, x: 0, z: 0, pattern: '', phase: 0 });
          e.type = sp.type; e.band = sp.band; e.x = sp.x; e.z = s.z0 + sp.z; e.pattern = sp.pattern; e.phase = sp.phase;
          pending.push(e);
        }
      }
      return pending;
    },

    /** 0 = clear, 1 = hit a row, 2 = hit a structure. */
    collisionKind(player) {
      const p = player.position;
      const reach = CONFIG.rowHalfDepth + CONFIG.shipHalfExtents.hd;
      for (const s of slots) {
        if (!s.used) continue;
        for (const r of s.section.rows) {
          if (Math.abs(s.z0 + r.z - p.z) < reach && !shipPassesRow(p, r)) return 1;
        }
        for (const b of s.structBoxes) if (shipHitsBox(p, b)) return 2;
      }
      return 0;
    },
    /** Weather: 0 = clear, 1 = full fog / sandstorm / typhoon in `color`. Walls stay visible. */
    setWeather(amount, color) {
      if (Math.abs(amount - weather.amount) < 1e-4 && color === weather.color) return;
      weather.amount = amount; weather.color = color; applyEnv();
    },
    get weatherAmount() { return weather.amount; },
    /** Tests only: put a row (absolute z) into the section the ship is in. */
    debugInsertRow(row) {
      const s = slots.find((x) => x.used && row.z >= x.z0 && row.z < x.z0 + x.section.length);
      if (!s) return false;
      s.section.rows.push({ ...row, z: row.z - s.z0 });
      return true;
    },
    /** True once per bonus gate when the whole ship flies through it. */
    bonusGate(player) {
      const p = player.position, sh = CONFIG.shipHalfExtents;
      const reach = CONFIG.rowHalfDepth + sh.hd;
      for (const s of slots) {
        if (!s.used) continue;
        for (const r of s.section.rows) {
          if (Math.abs(s.z0 + r.z - p.z) >= reach) continue;
          for (const g of r.gaps) {
            if (!g.bonus || g.taken) continue;
            if (bandOf(p.y - sh.hh) === g.band && bandOf(p.y + sh.hh - 1e-6) === g.band && Math.abs(p.x - g.x) <= g.width / 2 - sh.hw) { g.taken = true; return true; }
          }
        }
      }
      return false;
    },
    collidesWith(player) { return world.collisionKind(player) !== 0; },

    /** Deactivate shots that hit rows or structures. Calls onBlock(x, y, z) for each. */
    blockShots(shots, onBlock) {
      for (let i = 0; i < shots.length; i++) {
        const sh = shots[i];
        if (!sh.active) continue;
        let blocked = false;
        for (let k = 0; k < slots.length && !blocked; k++) {
          const s = slots[k];
          if (!s.used) continue;
          const rows = s.section.rows;
          for (let j = 0; j < rows.length && !blocked; j++) {
            const r = rows[j];
            if (Math.abs(s.z0 + r.z - sh.z) > CONFIG.rowHalfDepth + sh.hd) continue;
            const band = bandOf(sh.y);
            let open = false;
            for (const g of r.gaps) if (g.band === band && Math.abs(sh.x - g.x) <= g.width / 2) { open = true; break; }
            blocked = !open;
          }
          for (let j = 0; j < s.structBoxes.length && !blocked; j++) {
            const b = s.structBoxes[j];
            blocked = Math.abs(sh.x - b.x) < b.hw && Math.abs(sh.y - b.y) < b.hh && Math.abs(sh.z - b.z) < b.hd + sh.hd;
          }
        }
        if (blocked) { sh.active = false; if (onBlock) onBlock(sh.x, sh.y, sh.z); }
      }
    },

    /** Rows ahead of and around the ship, with absolute z. For tests and the wall warning. */
    activeRows() {
      const out = [];
      for (const s of slots) if (s.used) for (const r of s.section.rows) out.push({ ...r, z: s.z0 + r.z });
      return out.sort((a, b) => a.z - b.z);
    },
    /** Distance to the next wall row ahead, or Infinity. */
    /** Distance to the next row of any kind (wall, grid, barrier) ahead of pz. */
    nextRowDistance(pz) {
      let best = Infinity;
      for (const s of slots) if (s.used) for (const r of s.section.rows) { const d = s.z0 + r.z - pz; if (d > -CONFIG.rowHalfDepth && d < best) best = d; }
      return best;
    },
    nextWallDistance(pz) {
      let best = Infinity;
      for (const s of slots) if (s.used) for (const r of s.section.rows) { const d = s.z0 + r.z - pz; if (r.type === 'wall' && d > 0 && d < best) best = d; }
      return best;
    },

    render(time, origin, camera) {
      bonusMat.color.set(BONUS).multiplyScalar(0.35 + 1.9 * (0.5 + 0.5 * Math.sin(time * 10)));
      timeUniform.value = time;
      for (const s of slots) if (s.used) s.group.position.z = origin - s.z0;
      groundU.uOrigin.value = origin;
      groundU.uCam.value.copy(camera.position);
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      skyU.uHorizon.value = Math.tan(-camera.rotation.x) / half;
      skyU.uAspect.value = camera.aspect;
      skyU.uSunX.value = -camera.position.x * 0.004;
    },
  };

  world.reset(1);
  return world;
}
