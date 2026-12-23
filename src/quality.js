// Pure: frame-time governor. Tier 0 is full quality, tier 4 the cheapest.
import { CONFIG } from './config.js';

export const QUALITY_TIERS = [
  { renderScale: 1.0, bloom: true, bloomScale: 1.0, particles: 1.0 },
  { renderScale: 0.8, bloom: true, bloomScale: 1.0, particles: 1.0 },
  { renderScale: 0.8, bloom: true, bloomScale: 0.5, particles: 1.0 },
  { renderScale: 0.8, bloom: true, bloomScale: 0.5, particles: 0.5 },
  { renderScale: 0.8, bloom: false, bloomScale: 0.5, particles: 0.5 },
];

export function createQuality() {
  let slow = 0, fast = 0;
  let wait = CONFIG.fastFramesToStepUp;   // good frames needed before trying a better tier
  let retried = false;                    // the current tier was reached by stepping up
  const q = {
    level: 0,
    sample(frameMs) {
      if (frameMs > CONFIG.slowFrameMs) slow++; else slow = 0;
      if (frameMs < CONFIG.fastFrameMs) fast++; else fast = 0;
      if (slow >= CONFIG.slowFramesToStepDown) { 
        slow = 0; fast = 0;
        if (retried) { wait = Math.min(wait * 2, CONFIG.fastFramesToStepUpMax); retried = false; }   // too heavy after all: be more patient next time
        if (q.level < QUALITY_TIERS.length - 1) q.level++;
      }
      else if (fast >= wait) { slow = 0; fast = 0; if (q.level > 0) { q.level--; retried = true; } }
      return q.level;
    },
  };
  return q;
}
