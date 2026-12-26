// Pure: guarded settings for audio, touch controls and graphics. `storage` is injected (localStorage or a stand-in).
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

// ---------------------------------------------------------------- options menu
const OPTIONS_KEY = 'future-defender.options';
/** Every option with its values in the order the menu cycles through them; the first one is the default. */
export const OPTIONS = {
  autofire: [true, false],
  size: ['M', 'L', 'S'],
  sensitivity: ['MEDIUM', 'HIGH', 'LOW'],
  swap: [false, true],                         // stick on the right, buttons on the left
  graphics: ['AUTO', 'HIGH', 'MEDIUM', 'LOW'],
  fullscreen: [true, false],                   // go fullscreen when a run is started by touch
  fps: [false, true],
};

export function loadOptions(storage) {
  let stored = null;
  try { stored = JSON.parse(storage.getItem(OPTIONS_KEY)); } catch { /* blocked or broken: defaults */ }
  const out = {};
  for (const [name, values] of Object.entries(OPTIONS)) out[name] = values.includes(stored?.[name]) ? stored[name] : values[0];
  return out;
}

export function saveOptions(storage, options) {
  try { storage.setItem(OPTIONS_KEY, JSON.stringify(options)); return true; } catch { return false; }
}

/** The value after `value`, wrapping round. */
export const nextOption = (name, value) => OPTIONS[name][(OPTIONS[name].indexOf(value) + 1) % OPTIONS[name].length];

export const changeVolume = (volume, by) => Math.max(0, Math.min(MAX_VOLUME, volume + by));
