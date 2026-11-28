// Pure collision helpers. Heights are measured from the ground (y = 0).
import { CONFIG } from './config.js';

const H = CONFIG.bandHeight;
const TOP = CONFIG.bands - 1;

export function bandOf(y) {
  return Math.max(0, Math.min(TOP, Math.floor(y / H)));
}

export function bandCenterY(band) {
  return (band + 0.5) * H;
}

/** Player shot against a target box. Generous by a quarter band above and below. */
export function shotHits(shot, t) {
  return (
    Math.abs(shot.x - t.x) <= t.hw + CONFIG.shotHalfWidth &&
    Math.abs(shot.y - t.y) <= t.hh + H / 4 &&
    Math.abs(shot.z - t.z) <= t.hd + (shot.hd ?? CONFIG.shotHalfDepth)
  );
}

/** Exact ship-vs-box test, no generosity. */
export function shipHitsBox(ship, box) {
  const s = CONFIG.shipHalfExtents;
  return (
    Math.abs(ship.x - box.x) < box.hw + s.hw &&
    Math.abs(ship.y - box.y) < box.hh + s.hh &&
    Math.abs(ship.z - box.z) < box.hd + s.hd
  );
}

/** True when the whole ship cross-section is covered by the row's gaps. */
export function shipPassesRow(ship, row) {
  const s = CONFIG.shipHalfExtents;
  const lo = bandOf(ship.y - s.hh);
  const hi = bandOf(ship.y + s.hh - 1e-6);
  for (let b = lo; b <= hi; b++) {
    let ok = false;
    for (const g of row.gaps) {
      if (g.band === b && Math.abs(ship.x - g.x) <= g.width / 2 - s.hw) { ok = true; break; }
    }
    if (!ok) return false;
  }
  return true;
}
