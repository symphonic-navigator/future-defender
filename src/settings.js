// Pure: guarded audio settings. `storage` is injected (localStorage or a stand-in).
const KEY = 'future-defender.audio';
export const MAX_VOLUME = 10;
const defaults = () => ({ volume: MAX_VOLUME, muted: false });

export function loadAudioSettings(storage) {
  try {
    const s = JSON.parse(storage.getItem(KEY));
    if (!Number.isInteger(s.volume) || s.volume < 0 || s.volume > MAX_VOLUME) return defaults();
    return { volume: s.volume, muted: s.muted === true };
  } catch {
    return defaults();
  }
}

export function saveAudioSettings(storage, { volume, muted }) {
  try {
    storage.setItem(KEY, JSON.stringify({ volume, muted }));
    return true;
  } catch {
    return false;
  }
}

export const changeVolume = (volume, by) => Math.max(0, Math.min(MAX_VOLUME, volume + by));
