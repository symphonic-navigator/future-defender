// Pure: frame-time governor. Tier 0 is full quality, tier 4 the cheapest.
import { CONFIG } from './config.js';

// Below renderScale 1 the picture is brought back to full resolution by FSR (fsr.js). The scales are FSR 1's own steps:
// ultra quality, quality, balanced, performance. Bloom is part of the look, so it is the last thing to go.
export const QUALITY_TIERS = [
  { renderScale: 1.0, bloom: true, bloomScale: 1.0, particles: 1.0 },
  { renderScale: 0.77, bloom: true, bloomScale: 1.0, particles: 1.0 },
  { renderScale: 0.67, bloom: true, bloomScale: 0.5, particles: 1.0 },
  { renderScale: 0.59, bloom: true, bloomScale: 0.5, particles: 0.5 },
  { renderScale: 0.5, bloom: false, bloomScale: 0.5, particles: 0.5 },
];

/**
 * Factors for the five blur levels of three.js's UnrealBloomPass, so that the glow is as wide on the screen as at full
 * resolution. Its blurs have a fixed width in pixels: with half the pixels they would reach twice as far and wash out
 * the whole picture. Every level counts as the level of the same width at full resolution; the ones wider than the
 * widest original fade out, and the narrowest takes over half of what the missing narrow ones contributed (all of it looks too fat).
 * @param {number} scale size of the bloom picture relative to the full one, 0..1
 * @param {number} radius the pass's radius (not 0.5), which mixes each factor f with 1.2 - f
 */
export function bloomFactors(scale, radius) {
  const LEVELS = 5, shift = Math.log2(1 / scale);
  const weight = (level) => { const f = 1 - 0.2 * level; return f * (1 - radius) + (1.2 - f) * radius; };
  return Array.from({ length: LEVELS }, (_, i) => {
    const level = i + shift, share = Math.max(0, Math.min(1, LEVELS - level)) + (i === 0 ? shift / 2 : 0);
    return (weight(Math.min(level, LEVELS - 1)) * share - 1.2 * radius) / (1 - 2 * radius);
  });
}

const LAST = QUALITY_TIERS.length - 1;

/** @param {{start?: number, best?: number}} options tier to begin with, and the best tier the governor may choose */
export function createQuality({ start = 0, best = 0 } = {}) {
  let slow = 0, fast = 0, slowMs = 0;
  let wait = CONFIG.fastFramesToStepUp;   // good frames needed before trying a better tier
  let retried = false;                    // the current tier was reached by stepping up
  let descent = null;                     // {level, ms} where the current way down began
  let capped = false;                     // the frame rate is limited by something else than the picture
  const q = {
    level: Math.max(best, start),
    sample(frameMs) {
      if (frameMs > CONFIG.slowFrameMs) { slow++; slowMs += frameMs; } else { slow = 0; slowMs = 0; }
      if (frameMs < CONFIG.fastFrameMs) fast++; else fast = 0;
      if (fast >= CONFIG.slowFramesToStepDown) { descent = null; capped = false; }
      if (slow >= CONFIG.slowFramesToStepDown) {
        const ms = slowMs / slow;
        slow = 0; slowMs = 0; fast = 0;
        if (capped) return q.level;
        if (retried) { wait = Math.min(wait * 2, CONFIG.fastFramesToStepUpMax); retried = false; }   // too heavy after all: be more patient next time
        descent ??= { level: q.level, ms };
        if (q.level < LAST) q.level++;
        else if (descent.level < LAST && ms > descent.ms * CONFIG.cappedFrameShare) {
          // The cheapest picture is no faster than the one we started from: a battery saver holds the display at 30 Hz,
          // or the script is the limit. Then the player may as well have the good picture.
          q.level = descent.level; capped = true;
        }
      }
      else if (fast >= wait) { slow = 0; fast = 0; if (q.level > best) { q.level--; retried = true; } }
      return q.level;
    },
  };
  return q;
}
