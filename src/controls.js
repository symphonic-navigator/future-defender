// What the player can do, on which key and button, and the options of the options menu. Kosmotron does the rest.
import { COMMON_OPTIONS } from 'kosmotron';

export const ACTIONS = {
  fire: { keys: ['Space'], pad: ['A', 'RT'] },
  boost: { keys: ['Tab'], pad: ['B', 'X'] },   // Tab: Wing Commander's afterburner key
  brake: { keys: ['ShiftLeft'], pad: ['LT'] },
  pause: { keys: ['Escape', 'KeyP'], pad: ['START'] },
  mute: { keys: ['KeyM'] },
};
export const VOLUME_KEYS = new Map([['+', 1], ['=', 1], ['-', -1]]);
/** Keys with a job of their own: they never skip the intro, resume a paused game or leave the game-over screen. */
export const UTILITY_KEYS = ['KeyM', 'KeyC', ...VOLUME_KEYS.keys()];

/** Every option with its values in the order the menu cycles through them; the first one is the default. */
export const OPTIONS = { autofire: [true, false], ...COMMON_OPTIONS };

export const TOUCH_BUTTONS = { fire: 'FIRE', boost: 'BURN', brake: 'BRAKE' };
/** The buttons on screen, best place first: with autofire nobody needs a fire button. */
export const touchButtons = (autofire) => (autofire ? ['boost', 'brake'] : ['fire', 'boost', 'brake']);
