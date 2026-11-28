// DOM side of input: listeners and gamepad polling. The merging itself is in inputmerge.js.
import { mergeInput } from './inputmerge.js';

const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape', 'KeyP', 'KeyM', 'Enter']);

export function createInput(target = window) {
  const keys = new Set();
  const latched = new Set();   // keys pressed since the last poll, so a tap shorter than a frame still counts
  const merged = new Set();
  const gestureHandlers = [];
  let anyCount = 0;
  let padAny = false;

  const gesture = () => { anyCount++; for (const h of gestureHandlers) { try { h(); } catch { /* a refused unlock must not break input */ } } };
  const onKeyDown = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) { keys.add(e.code); latched.add(e.code); gesture(); }
  };
  const onKeyUp = (e) => { keys.delete(e.code); };
  const clear = () => { keys.clear(); latched.clear(); };
  const onVisibility = () => { if (target.document && target.document.hidden) clear(); };
  const onPointer = () => { gesture(); };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', clear);
  target.addEventListener('pointerdown', onPointer);
  if (target.document) target.document.addEventListener('visibilitychange', onVisibility);

  function readPad() {
    try {
      const nav = target.navigator;
      if (!nav || typeof nav.getGamepads !== 'function') return null;
      const pads = nav.getGamepads();
      if (!pads) return null;
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        if (p && p.connected !== false && p.buttons && p.buttons.length) return p;
      }
    } catch { /* blocked by the frame's permissions policy: keyboard only */ }
    return null;
  }

  return {
    /** @returns {{x:number,y:number,fire:boolean,pause:boolean,mute:boolean}} */
    poll() {
      const pad = readPad();
      let now = false;
      if (pad) { for (let i = 0; i < pad.buttons.length; i++) { const b = pad.buttons[i]; if (b && b.pressed) { now = true; break; } } }
      if (now && !padAny) anyCount++;
      padAny = now;
      merged.clear();
      for (const k of keys) merged.add(k);
      for (const k of latched) merged.add(k);
      latched.clear();
      return mergeInput(merged, pad);
    },
    /** Counts key presses, clicks and pad button presses; compare between frames to detect "any key". */
    anyCount: () => anyCount,
    /** Run `fn` inside real user-gesture handlers (needed to unlock audio). */
    onGesture(fn) { gestureHandlers.push(fn); },
    dispose() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', clear);
      target.removeEventListener('pointerdown', onPointer);
      if (target.document) target.document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
