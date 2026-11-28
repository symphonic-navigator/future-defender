// Pure game rules: difficulty, score, extra lives.
import { CONFIG } from './config.js';

export function speedForLevel(level) {
  const factor = Math.min(CONFIG.speedCapFactor, 1 + CONFIG.speedPerLevel * Math.max(0, level));
  return CONFIG.baseSpeed * factor;
}

export function scoreForKill(type, level) {
  const base = CONFIG.baseScore[type] ?? 0;
  return Math.round(base * (1 + CONFIG.scorePerLevel * Math.max(0, level)));
}

/** Cumulative score thresholds for the first `count` extra lives. */
export function lifeThresholds(count) {
  const out = [];
  let gap = CONFIG.firstLifeAt;
  let at = 0;
  for (let i = 0; i < count; i++) {
    at += gap;
    out.push(Math.round(at));
    gap *= CONFIG.lifeGapFactor;
  }
  return out;
}

/** How many extra-life thresholds lie in (prevScore, newScore]. */
export function livesEarned(prevScore, newScore) {
  let n = 0;
  let gap = CONFIG.firstLifeAt;
  let at = gap;
  while (Math.round(at) <= newScore) {
    if (Math.round(at) > prevScore) n++;
    gap *= CONFIG.lifeGapFactor;
    at += gap;
  }
  return n;
}
