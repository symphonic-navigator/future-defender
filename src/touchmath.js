// Pure: where the touch controls sit, and what a thumb on them means. All lengths are CSS pixels.
import { CONFIG } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * The stick rests in one lower corner, the buttons sit under the other thumb.
 * @param {number} w @param {number} h window size
 * @param {{size?: 'S'|'M'|'L', swap?: boolean, autofire?: boolean, insets?: {left:number,right:number,bottom:number}}} options
 * @returns {{stick: {x,y,r}, buttons: Record<string, {x,y,r}>, stickLeft: boolean}} without autofire there is a fire button too
 */
export function touchLayout(w, h, { size = 'M', swap = false, autofire = true, insets = {} } = {}) {
  const T = CONFIG.touch;
  const { left = 0, right = 0, bottom = 0 } = insets;
  const r = clamp(Math.min(w, h) * T.radius, T.minRadius, T.maxRadius) * (T.sizes[size] ?? 1);
  // distances from the thumb's own corner; the best place is the corner, the next one beside it, the last one above it
  const near = T.margin + r * 1.15, floor = h - bottom - T.margin;
  const places = [
    { d: near, y: floor - r * 1.15, r: r * 1.15 },
    { d: near + r * 2.4, y: floor - r, r },
    { d: near, y: floor - r * 3.6, r },
  ];
  const stickLeft = !swap;
  const buttonX = (d) => (stickLeft ? w - right - d : left + d);
  const buttons = {};
  (autofire ? ['boost', 'brake'] : ['fire', 'boost', 'brake']).forEach((name, i) => {
    buttons[name] = { x: buttonX(places[i].d), y: places[i].y, r: places[i].r };
  });
  const R = r * 1.45, d = T.margin + R;
  return { stick: { x: stickLeft ? left + d : w - right - d, y: floor - R, r: R }, buttons, stickLeft };
}

/** Which button a finger is on: the closest one within reach, or null. */
export function buttonAt(layout, x, y) {
  let best = null, bestD = CONFIG.touch.slop;
  for (const [name, b] of Object.entries(layout.buttons)) {
    const d = Math.hypot(x - b.x, y - b.y) / b.r;
    if (d <= bestD) { best = name; bestD = d; }
  }
  return best;
}

/** Is this the stick thumb's half of the screen? */
export const onStickSide = (layout, w, x) => (x < w / 2) === layout.stickLeft;

/**
 * A thumb at (x, y) on a stick whose base is at `base`. Past the rim the base follows, so turning round works at once.
 * @returns {{x:number, y:number, base:{x:number,y:number}}} x, y in -1..1 with y positive up, and the new base
 */
export function stickVector(base, x, y, travel) {
  let dx = x - base.x, dy = y - base.y;
  const len = Math.hypot(dx, dy);
  let moved = base;
  if (len > travel) {
    const k = travel / len;
    dx *= k; dy *= k;
    moved = { x: x - dx, y: y - dy };
  }
  const n = Math.min(1, len / travel), dead = CONFIG.touch.deadZone;
  if (n <= dead) return { x: 0, y: 0, base: moved };
  const out = (n - dead) / (1 - dead) / (n * travel);
  return { x: dx * out, y: dy === 0 ? 0 : -dy * out, base: moved };
}
