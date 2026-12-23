// Pure: split one display frame into simulation steps.

/**
 * The steps cover the frame exactly, so motion is even at every refresh rate: 60 Hz gets two steps of
 * 1/120 s, 144 Hz one slightly shorter step instead of a frame that stands still now and then.
 * @param {number} dt seconds this frame lasted
 * @param {number} maxStep longest step the simulation may take
 * @returns {{n:number, h:number}} number of steps and the length of each
 */
export function splitFrame(dt, maxStep) {
  if (!(dt > 0)) return { n: 0, h: 0 };
  const n = Math.max(1, Math.ceil(dt / maxStep - 1e-6));
  return { n, h: dt / n };
}
