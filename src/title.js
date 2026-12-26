// Title sequence: a bargain-bin 80s home computer boots, loads the game, the picture tears apart
// and the pixels reassemble into the chrome FUTURE DEFENDER logo.
// The CRT treatment lives here and nowhere else; it is switched off before the game starts.
import * as THREE from 'three';

const TW = 320, TH = 240;            // the Kosmotron's picture, border included
const SX = 32, SY = 24;              // top-left of the 256x192 text screen inside the border
const CW = 6, CH = 8;                // character cell
const SCREEN = '#1c1cb4', INK = '#f0ee52', BORDER = '#7ce03c';
const STRIPES = [['#e8402c', '#38d8f0'], ['#f0ee52', '#1c1cb4']];

// Classic 5x7 column font, ASCII 32..90. Bit 0 is the top row.
const FONT = [
  [0, 0, 0, 0, 0], [0, 0, 0x5f, 0, 0], [0, 7, 0, 7, 0], [0x14, 0x7f, 0x14, 0x7f, 0x14], [0x24, 0x2a, 0x7f, 0x2a, 0x12], [0x23, 0x13, 8, 0x64, 0x62],
  [0x36, 0x49, 0x55, 0x22, 0x50], [0, 5, 3, 0, 0], [0, 0x1c, 0x22, 0x41, 0], [0, 0x41, 0x22, 0x1c, 0], [0x14, 8, 0x3e, 8, 0x14], [8, 8, 0x3e, 8, 8],
  [0, 0x50, 0x30, 0, 0], [8, 8, 8, 8, 8], [0, 0x60, 0x60, 0, 0], [0x20, 0x10, 8, 4, 2],
  [0x3e, 0x51, 0x49, 0x45, 0x3e], [0, 0x42, 0x7f, 0x40, 0], [0x42, 0x61, 0x51, 0x49, 0x46], [0x21, 0x41, 0x45, 0x4b, 0x31], [0x18, 0x14, 0x12, 0x7f, 0x10],
  [0x27, 0x45, 0x45, 0x45, 0x39], [0x3c, 0x4a, 0x49, 0x49, 0x30], [1, 0x71, 9, 5, 3], [0x36, 0x49, 0x49, 0x49, 0x36], [6, 0x49, 0x49, 0x29, 0x1e],
  [0, 0x36, 0x36, 0, 0], [0, 0x56, 0x36, 0, 0], [8, 0x14, 0x22, 0x41, 0], [0x14, 0x14, 0x14, 0x14, 0x14], [0, 0x41, 0x22, 0x14, 8], [2, 1, 0x51, 9, 6],
  [0x32, 0x49, 0x79, 0x41, 0x3e],
  [0x7e, 0x11, 0x11, 0x11, 0x7e], [0x7f, 0x49, 0x49, 0x49, 0x36], [0x3e, 0x41, 0x41, 0x41, 0x22], [0x7f, 0x41, 0x41, 0x22, 0x1c], [0x7f, 0x49, 0x49, 0x49, 0x41],
  [0x7f, 9, 9, 9, 1], [0x3e, 0x41, 0x49, 0x49, 0x7a], [0x7f, 8, 8, 8, 0x7f], [0, 0x41, 0x7f, 0x41, 0], [0x20, 0x40, 0x41, 0x3f, 1],
  [0x7f, 8, 0x14, 0x22, 0x41], [0x7f, 0x40, 0x40, 0x40, 0x40], [0x7f, 2, 0x0c, 2, 0x7f], [0x7f, 4, 8, 0x10, 0x7f], [0x3e, 0x41, 0x41, 0x41, 0x3e],
  [0x7f, 9, 9, 9, 6], [0x3e, 0x41, 0x51, 0x21, 0x5e], [0x7f, 9, 0x19, 0x29, 0x46], [0x46, 0x49, 0x49, 0x49, 0x31], [1, 1, 0x7f, 1, 1],
  [0x3f, 0x40, 0x40, 0x40, 0x3f], [0x1f, 0x20, 0x40, 0x20, 0x1f], [0x3f, 0x40, 0x38, 0x40, 0x3f], [0x63, 0x14, 8, 0x14, 0x63], [7, 8, 0x70, 8, 7],
  [0x61, 0x51, 0x49, 0x45, 0x43],
];
const glyph = (ch) => FONT[ch.charCodeAt(0) - 32] || FONT[0];
const lit = (ch, col, row) => {
  if (ch === '▒') return (col + row) % 2 === 0;                 // ▒
  if (ch === '░') return col % 2 === 0 && row % 2 === 0;        // ░
  if (ch === '█') return true;                                  // █ cursor
  return col < 5 && row < 7 && ((glyph(ch)[col] >> row) & 1) === 1;
};

const BOOT_LINES = [' ** KOSMOTRON 16 HOME COMPUTER **', '', ' 16K RAM OK', '', ' READY', ' > LOAD "FUTURE DEFENDER"'];
const HINT_ROW = 20;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = `
uniform sampler2D tMap;
uniform float uCrt, uTear, uTime, uAspect, uAlpha;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  c *= 1.0 + uCrt * 0.11 * dot(c, c);                       // tube curvature
  float ta = 4.0 / 3.0;
  vec2 t = uAspect >= ta ? vec2(c.x * uAspect / ta, c.y) : vec2(c.x, c.y * ta / uAspect);
  t *= mix(1.0, 1.06, uCrt);
  vec2 uv = t * 0.5 + 0.5;
  float row = floor(uv.y * 240.0);
  uv.x += (hash(vec2(row, floor(uTime * 30.0))) - 0.5) * uTear * 0.5 * step(0.45, hash(vec2(row * 3.1, floor(uTime * 14.0))));
  uv.y += uTear * 0.04 * sin(uTime * 40.0);
  float ca = uCrt * 0.0022 + uTear * 0.012;                   // colour fringing
  vec4 mid = texture2D(tMap, uv);
  vec4 col = vec4(texture2D(tMap, uv + vec2(ca, 0.0)).r, mid.g, texture2D(tMap, uv - vec2(ca, 0.0)).b, mid.a);
  float scan = 0.8 + 0.2 * sin(uv.y * 240.0 * 6.28318);
  float flicker = 0.965 + 0.035 * sin(uTime * 110.0);
  col.rgb *= mix(1.0, scan * flicker, uCrt);
  col.rgb *= mix(1.0, smoothstep(1.5, 0.55, length(t)), uCrt);
  col.rgb += uCrt * 0.03 * hash(uv * 400.0 + uTime);
  float inside = step(abs(t.x), 1.0) * step(abs(t.y), 1.0);
  col = mix(vec4(0.0, 0.0, 0.0, uCrt), col, inside);
  col.a *= uAlpha;
  gl_FragColor = col;
  #include <colorspace_fragment>
}`;

export function createTitle(renderer, audio) {
  const canvas = document.createElement('canvas');
  canvas.width = TW; canvas.height = TH;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false; texture.colorSpace = THREE.SRGBColorSpace;

  const uniforms = { tMap: { value: texture }, uCrt: { value: 1 }, uTear: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 16 / 9 }, uAlpha: { value: 1 } };
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false }));
  quad.frustumCulled = false;
  scene.add(quad);

  // ---------------------------------------------------------------- logo bitmap
  // Each lit font pixel becomes one block of the logo; the blocks are what the scattered pixels fly into.
  const S = 5;
  const blocks = [];
  function layout(text, y0) {
    const width = text.length * 6 * S - S;
    const x0 = Math.round((TW - width) / 2) - 6;
    for (let i = 0; i < text.length; i++) for (let col = 0; col < 5; col++) for (let row = 0; row < 7; row++) {
      if (!lit(text[i], col, row)) continue;
      const shear = Math.round((6 - row) * 1.6);
      blocks.push({ tx: x0 + (i * 6 + col) * S + shear, ty: y0 + row * S, row, x: 0, y: 0, sx: 0, sy: 0, delay: 0 });
    }
  }
  layout('FUTURE', 34);
  layout('DEFENDER', 80);
  const CHROME = ['#9fdcff', '#d6f2ff', '#ffffff', '#5a2a9a', '#ff5aa8', '#ff9a5a', '#ffd36e'];

  // ---------------------------------------------------------------- state
  let phase = 'boot';          // boot -> load -> tear -> assemble -> logo
  let t = 0, clock = 0, typed = 0, lastBeep = -1;
  let lines = [];
  let debris = [];             // boot pixels falling away during the tear
  const TYPE_FAST = 0.38, TYPE_SLOW = 1 / 13;
  const cmd = BOOT_LINES[BOOT_LINES.length - 1];

  function visibleLines() {
    const out = [];
    if (phase === 'boot') {
      const steady = Math.min(BOOT_LINES.length - 1, Math.floor(t / TYPE_FAST));
      for (let i = 0; i < steady; i++) out.push(BOOT_LINES[i]);
      if (steady === BOOT_LINES.length - 1) {
        typed = Math.min(cmd.length, Math.floor((t - steady * TYPE_FAST) / TYPE_SLOW));
        out.push(cmd.slice(0, typed) + (Math.floor(clock * 2.5) % 2 === 0 ? '█' : ''));
      }
    } else {
      for (const l of BOOT_LINES) out.push(l);
      if (t > 0.35) out.push(t > 0.8 ? ' SEARCHING... FOUND' : ' SEARCHING...');
      if (t > 0.95) {
        const n = Math.max(0, Math.min(10, Math.floor(((t - 0.95) / 2.1) * 10)));
        out.push(` LOADING ${'▒'.repeat(n)}${'░'.repeat(10 - n)}`);
      }
    }
    return out;
  }

  function drawText(text, col, rowIndex, color) {
    g.fillStyle = color;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === ' ') continue;
      for (let c = 0; c < CW; c++) for (let r = 0; r < CH; r++) {
        if (lit(ch, c, r)) g.fillRect(SX + (col + i) * CW + c, SY + rowIndex * CH + r, 1, 1);
      }
    }
  }

  function drawBoot(loading) {
    if (loading && t > 0.95 && t < 3.05) {
      const pair = STRIPES[t > 1.6 && Math.floor(t * 3) % 2 ? 1 : 0];
      for (let y = 0; y < TH; ) {
        const h = 2 + Math.floor(Math.random() * (pair === STRIPES[0] ? 9 : 4));
        g.fillStyle = pair[Math.floor(Math.random() * 2)];
        g.fillRect(0, y, TW, h);
        y += h;
      }
    } else { g.fillStyle = BORDER; g.fillRect(0, 0, TW, TH); }
    g.fillStyle = SCREEN; g.fillRect(SX, SY, 256, 192);
    lines = visibleLines();
    lines.forEach((l, i) => drawText(l, 0, 1 + i, INK));
    if (phase === 'boot' && typed >= cmd.length && Math.floor(clock * 2) % 2 === 0) drawText(title.touch ? 'TAP THE SCREEN' : 'PRESS ANY KEY', 14, HINT_ROW, '#ffffff');
    drawText('KEYBOARD, GAMEPAD OR TOUCH', 8, HINT_ROW + 2, '#8c8cf0');
  }

  function shatter() {
    // every lit pixel of the boot text becomes a falling speck; some of them will be recruited by the logo
    debris = [];
    const data = g.getImageData(SX, SY, 256, 192).data;
    for (let y = 0; y < 192; y++) for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      if (data[i] > 180 && data[i + 1] > 180) debris.push({ x: SX + x, y: SY + y, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 50, on: true });
    }
    for (const b of blocks) {
      const d = debris[Math.floor(Math.random() * debris.length)] || { x: TW / 2, y: TH / 2 };
      b.sx = d.x; b.sy = d.y; b.delay = Math.random() * 0.55;
    }
  }

  function drawBlocks(k, final) {
    // dark offset copy first, then the chrome face
    for (let pass = 0; pass < 2; pass++) {
      for (const b of blocks) {
        const e = Math.max(0, Math.min(1, (k - b.delay) / (1 - 0.55)));
        const ease = 1 - Math.pow(1 - e, 3);
        const arc = Math.sin(e * Math.PI) * 26;
        const x = b.sx + (b.tx - b.sx) * ease, y = b.sy + (b.ty - b.sy) * ease + (final ? 0 : arc * (1 - ease));
        const size = 1 + (S - 1) * ease;
        if (pass === 0) { if (e > 0.6) { g.fillStyle = '#16052e'; g.fillRect(Math.round(x) - 2, Math.round(y) - 2, S + 4, S + 4); g.fillRect(Math.round(x) + 3, Math.round(y) + 3, S + 1, S + 1); } }
        else { g.fillStyle = e < 0.5 ? INK : CHROME[b.row]; g.fillRect(Math.round(x), Math.round(y), Math.ceil(size), Math.ceil(size)); }
      }
    }
  }

  function draw(dt) {
    g.clearRect(0, 0, TW, TH);
    if (phase === 'boot' || phase === 'load') { drawBoot(phase === 'load'); return; }
    if (phase === 'tear') {
      drawBoot(false);
      g.fillStyle = SCREEN; g.fillRect(SX, SY, 256, 192);
      g.fillStyle = INK;
      for (const d of debris) { d.vy += 420 * dt; d.x += d.vx * dt; d.y += d.vy * dt; g.fillRect(d.x | 0, d.y | 0, 1, 1); }
      return;
    }
    if (phase === 'assemble') {
      const k = Math.min(1, t / 1.6);
      g.globalAlpha = Math.max(0, 1 - k * 2.2);
      g.fillStyle = BORDER; g.fillRect(0, 0, TW, TH);
      g.fillStyle = SCREEN; g.fillRect(SX, SY, 256, 192);
      g.globalAlpha = 1;
      g.fillStyle = INK;
      for (const d of debris) { d.vy += 420 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.y < TH) g.fillRect(d.x | 0, d.y | 0, 1, 1); }
      drawBlocks(k, false);
      return;
    }
    // logo: steady, with a glint sweeping across the chrome
    drawBlocks(1, true);
    const sweep = ((clock * 0.45) % 1) * (TW + 120) - 60;
    g.globalCompositeOperation = 'source-atop';
    const grad = g.createLinearGradient(sweep - 22, 0, sweep + 22, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.85)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, TW, 130);
    g.globalCompositeOperation = 'source-over';
  }

  const title = {
    /** Called once when the logo is fully assembled. */
    onLogo: null,
    /** The player uses a touch screen: the prompts say so. */
    touch: false,
    get phase() { return phase; },
    /** True while the CRT shader is doing anything. */
    crtActive: () => uniforms.uCrt.value > 0.01,
    /** True while the picture is opaque and the 3D scene behind it need not be drawn. */
    opaque: () => phase === 'boot' || phase === 'load' || phase === 'tear',
    /** Text currently on the Kosmotron's screen. */
    lines: () => lines.slice(),

    start() { phase = 'boot'; t = 0; typed = 0; lastBeep = -1; uniforms.uCrt.value = 1; uniforms.uTear.value = 0; },
    /** Jump straight to the logo (used when returning from game over). */
    showLogo() { phase = 'logo'; t = 0; uniforms.uCrt.value = 0; uniforms.uTear.value = 0; for (const b of blocks) b.delay = 0; },

    /** @param anyKey true on the frame a key, click or pad button was pressed */
    update(dt, anyKey) {
      t += dt; clock += dt;
      if (anyKey && (phase === 'load' || phase === 'tear' || phase === 'assemble')) {   // seen it already
        title.showLogo(); audio.sfx('life');
        if (title.onLogo) title.onLogo();
        anyKey = false;
      }
      uniforms.uTime.value = clock;
      if (phase === 'boot') {
        if (anyKey) { phase = 'load'; t = 0; typed = cmd.length; audio.sfx('beep'); }
      } else if (phase === 'load') {
        const tick = Math.floor(t / 0.34);
        if (t > 0.95 && tick !== lastBeep) { lastBeep = tick; audio.sfx('loadNoise'); }
        if (t > 3.2) { phase = 'tear'; t = 0; shatter(); audio.sfx('bigExplosion'); }
      } else if (phase === 'tear') {
        uniforms.uTear.value = Math.min(1, t / 0.5);
        if (t > 0.7) { phase = 'assemble'; t = 0; }
      } else if (phase === 'assemble') {
        const k = Math.min(1, t / 1.6);
        uniforms.uTear.value = Math.max(0, 1 - k * 3);
        uniforms.uCrt.value = Math.max(0, 1 - k * 1.6);
        if (k >= 1) { phase = 'logo'; t = 0; uniforms.uCrt.value = 0; uniforms.uTear.value = 0; audio.sfx('life'); if (title.onLogo) title.onLogo(); }
      }
      draw(dt);
      texture.needsUpdate = true;
    },

    /** Draw the title picture over whatever is already on screen. */
    render(aspect, alpha = 1) {
      uniforms.uAspect.value = aspect; uniforms.uAlpha.value = alpha;
      renderer.render(scene, camera);
    },

    dispose() { texture.dispose(); quad.geometry.dispose(); quad.material.dispose(); },
  };
  return title;
}
