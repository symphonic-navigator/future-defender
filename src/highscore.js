// Pure: guarded high-score storage. `storage` is injected (localStorage or a stand-in).
export const HIGHSCORE_KEY = 'future-defender.highscore';

export function loadHighScore(storage) {
  try {
    const raw = storage.getItem(HIGHSCORE_KEY);
    if (raw === null || raw === undefined || raw === '') return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(storage, score) {
  try {
    storage.setItem(HIGHSCORE_KEY, String(Math.floor(score)));
    return true;
  } catch {
    return false;
  }
}
