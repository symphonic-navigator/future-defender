// The head-up display around the ship: half arcs for brake (left) and shield (right), stacked arcs for the
// weapons (top), the chain (bottom) and the altimeter as a bar beside the brake. Pure DOM + SVG, no three.js.
import { CONFIG } from './config.js';

const NS = 'http://www.w3.org/2000/svg';
const R = 118;          // radius of the inner arcs in SVG units; the SVG is 320 units wide
const STACK = 13;       // spacing of stacked arcs

/** Point on a circle; angle in degrees, 0 = right, positive = clockwise (SVG y points down). */
const at = (r, deg) => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];
/** Arc path from a0 to a1 (degrees, a1 > a0, clockwise). */
function arc(r, a0, a1) {
  const [x0, y0] = at(r, a0), [x1, y1] = at(r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
const make = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
};

/** A track plus a fill that grows from the a0 end, or from the a1 end with fromEnd. */
function gauge(parent, cls, r, a0, a1, fromEnd = false) {
  const g = make('g', { class: `gauge ${cls}` }, parent);
  make('path', { d: arc(r, a0, a1), class: 'track', pathLength: 1 }, g);
  const fill = make('path', { d: arc(r, a0, a1), class: 'fill', pathLength: 1 }, g);
  let last = -1;
  return {
    g,
    set(v) {
      const k = Math.round(Math.max(0, Math.min(1, v)) * 400) / 400;
      if (k === last) return;
      last = k;
      // pathLength 1: draw the first k of the arc, or the last k when it fills from the a1 end
      fill.setAttribute('stroke-dasharray', fromEnd ? `0 ${(1 - k).toFixed(4)} ${k.toFixed(4)} 0` : `${k.toFixed(4)} 1`);
    },
  };
}

export function createReticle(container) {
  const svg = make('svg', { id: 'reticle', viewBox: '-160 -160 320 320', 'aria-hidden': 'true' });
  container.appendChild(svg);
  const defs = make('defs', {}, svg);
  const glow = make('filter', { id: 'rt-glow', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
  make('feGaussianBlur', { stdDeviation: 2.2, result: 'b' }, glow);
  const merge = make('feMerge', {}, glow);
  make('feMergeNode', { in: 'b' }, merge); make('feMergeNode', { in: 'SourceGraphic' }, merge);

  // left: brake (145° is its lower end), right: shield (35° is its lower end); both fill from the bottom up
  const brake = gauge(svg, 'brake', R, 145, 215);
  const shield = gauge(svg, 'shield', R, -35, 35, true);
  // the shield's three points as notches
  for (const f of [1 / 3, 2 / 3]) { const a = 35 - 70 * f; const [x0, y0] = at(R - 6, a), [x1, y1] = at(R + 6, a); make('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'notch' }, shield.g); }
  // top: weapons, stacked outward
  const weapons = { spread: gauge(svg, 'weapon spread', R + 2, -125, -55), rapid: gauge(svg, 'weapon rapid', R + 2 + STACK, -125, -55) };
  // bottom: chain, three segments
  const chainSegs = [0, 1, 2].map((i) => make('path', { d: arc(R, 58 + i * 22, 58 + i * 22 + 18), class: 'chainseg' }, svg)).reverse();   // fills left to right
  // labels
  const label = (text, x, y, cls, anchor = 'middle') => { const t = make('text', { x, y, class: `lbl ${cls}`, 'text-anchor': anchor }, svg); t.textContent = text; return t; };
  label('BRAKE', -R - 4, 96, 'brake', 'middle');
  label('SHIELD', R + 4, 96, 'shield', 'middle');
  const wLabels = { spread: label('SPREAD', -78, -R + 12, 'weapon spread', 'end'), rapid: label('RAPID', 78, -R + 12, 'weapon rapid', 'start') };
  const chainText = label('', 0, R + 28, 'chain');
  // altimeter: four band cells beside the brake arc, a marker for the ship's height
  const alt = make('g', { class: 'alt' }, svg);
  const AX = -R - 30, AH = 112, cellH = AH / CONFIG.bands;
  const cells = Array.from({ length: CONFIG.bands }, (_, b) =>
    make('rect', { x: AX - 5, y: AH / 2 - (b + 1) * cellH + 2, width: 10, height: cellH - 4, class: `cell b${b}` }, alt));
  const marker = make('path', { d: 'M0 0 L9 -5 L9 5 Z', class: 'marker' }, alt);
  const maxY = CONFIG.bands * CONFIG.bandHeight;

  const last = { band: -1, shieldWarn: null, brakeWarn: null, kept: '', chain: -1, braking: null, wOn: '' };
  return {
    el: svg,
    /** Centre the ring on the ship's screen position (px). */
    place(x, y) { svg.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; },
    /** @param s {{shieldLevel:number, cap:number, braking:boolean, spread:number, rapid:number, kept:string|null, chain:number, band:number, y:number}} */
    update(s) {
      shield.set(s.shieldLevel);
      const sw = s.shieldLevel <= 0.25;
      if (sw !== last.shieldWarn) { shield.g.classList.toggle('warn', sw); last.shieldWarn = sw; }
      brake.set(s.cap);
      const bw = s.cap < CONFIG.brake.minCharge;
      if (bw !== last.brakeWarn) { brake.g.classList.toggle('warn', bw); last.brakeWarn = bw; }
      if (s.braking !== last.braking) { brake.g.classList.toggle('active', !!s.braking); last.braking = s.braking; }
      for (const k of ['spread', 'rapid']) weapons[k].set(s[k]);
      const on = `${s.spread > 0 ? 's' : ''}${s.rapid > 0 ? 'r' : ''}|${s.kept ?? ''}`;
      if (on !== last.wOn) {
        for (const k of ['spread', 'rapid']) {
          const active = s[k] > 0, kept = s.kept === k;
          weapons[k].g.classList.toggle('on', active); weapons[k].g.classList.toggle('kept', kept);
          wLabels[k].classList.toggle('on', active); wLabels[k].classList.toggle('kept', kept);
        }
        last.wOn = on;
      }
      if (s.chain !== last.chain) {
        const n = s.chain % CONFIG.chainLength;
        chainSegs.forEach((seg, i) => seg.classList.toggle('on', i < n));
        chainText.textContent = s.chain > 0 ? `CHAIN \u00D7${s.chain}` : '';
        last.chain = s.chain;
      }
      if (s.band !== last.band) { cells.forEach((c, i) => c.classList.toggle('on', i === s.band)); last.band = s.band; }
      const my = AH / 2 - Math.max(0, Math.min(1, s.y / maxY)) * AH;
      marker.setAttribute('transform', `translate(${AX + 8} ${my.toFixed(1)})`);
    },
    /** Level-up pop on the gauge that changed. */
    pop(kind) {
      const g = kind === 'shield' ? shield.g : weapons[kind]?.g;
      if (!g) return;
      g.classList.remove('pop'); void g.getBoundingClientRect(); g.classList.add('pop');
    },
  };
}
