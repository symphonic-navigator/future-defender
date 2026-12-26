// DOM side of input: listeners and gamepad polling. The merging itself is in inputmerge.js.
import { mergeInput } from './inputmerge.js';

const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape', 'KeyP', 'KeyM', 'Enter', 'Tab', 'ShiftLeft', 'F2']);

// Keys with a job of their own: they never skip the intro, resume a paused game or leave the game-over screen.
const isUtility = (e) => e.code === 'KeyM' || e.code === 'KeyC' || /^F\d+$/.test(e.code) || VOLUME_KEYS.has(e.key);
export const VOLUME_KEYS = new Map([['+', 1], ['=', 1], ['-', -1]]);

const isUi = (e) => !!(e.target && e.target.closest && e.target.closest('[data-ui]'));   // on-screen buttons do their own job

export function createInput(target = window) {
  const keys = new Set();
  const latched = new Set();   // keys pressed since the last poll, so a tap shorter than a frame still counts
  const merged = new Set();
  const gestureHandlers = [];
  const tapHandlers = [], deviceHandlers = [];
  let anyCount = 0, gestures = 0, clicks = 0, taps = 0;
  let touchSource = null;
  const tapping = new Set();   // fingers that came down outside every control
  let padAny = false;
  const lostPads = new Set();   // indices unplugged since their last connect: their last state must never stick
  const padLostHandlers = [];

  const run = (handlers, arg) => { for (const h of handlers) { try { h(arg); } catch { /* a refused unlock must not break input */ } } };
  const gesture = (utility = false) => { gestures++; if (!utility) anyCount++; run(gestureHandlers); };
  const onKeyDown = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (GAME_KEYS.has(e.code)) run(deviceHandlers, 'keys');
    if (!e.repeat) { keys.add(e.code); latched.add(e.code); gesture(isUtility(e)); }
  };
  const onKeyUp = (e) => { keys.delete(e.code); };
  const clear = () => { keys.clear(); latched.clear(); };
  const onVisibility = () => { if (target.document && target.document.hidden) clear(); };
  const onPointer = (e) => {
    if (e.pointerType === 'touch') {   // counts as a tap when the finger lifts: only then may a browser start audio or fullscreen
      run(deviceHandlers, 'touch');
      if (!isUi(e) && !(e.target.closest && e.target.closest('[data-controls]'))) tapping.add(e.pointerId);
      return;
    }
    if (isUi(e)) { run(gestureHandlers); return; }
    if (e.pointerType === 'mouse') clicks++;
    gesture();
  };
  const onPointerUp = (e) => {
    if (e.pointerType !== 'touch') return;
    run(gestureHandlers);
    if (tapping.delete(e.pointerId)) { taps++; run(tapHandlers); }
  };
  const onPointerCancel = (e) => { tapping.delete(e.pointerId); };
  const onPadGone = (e) => {
    const i = e && e.gamepad ? e.gamepad.index : -1;
    if (i >= 0) lostPads.add(i);
    padAny = false;
    for (const h of padLostHandlers) { try { h(); } catch { /* a handler must not break input */ } }
  };
  const onPadBack = (e) => { if (e && e.gamepad) lostPads.delete(e.gamepad.index); };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', clear);
  target.addEventListener('pointerdown', onPointer);
  target.addEventListener('pointerup', onPointerUp);
  target.addEventListener('pointercancel', onPointerCancel);
  if (target.document) target.document.addEventListener('visibilitychange', onVisibility);
  target.addEventListener('gamepaddisconnected', onPadGone);
  target.addEventListener('gamepadconnected', onPadBack);

  /**
   * Pick the controller. Some keyboard and mouse receivers (a Keychron Link, for example) also list
   * themselves as gamepads, often ahead of the real pad. Prefer the standard mapping, then anything
   * with two sticks' worth of axes, and only then whatever has buttons.
   */
  function readPad() {
    try {
      const nav = target.navigator;
      if (!nav || typeof nav.getGamepads !== 'function') return null;
      const pads = nav.getGamepads();
      if (!pads) return null;
      let best = null, bestScore = 0;
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        if (!p || p.connected === false || lostPads.has(p.index) || !p.buttons || !p.buttons.length) continue;
        const axes = p.axes ? p.axes.length : 0;
        const score = (p.mapping === 'standard' ? 4 : 0) + (axes >= 4 ? 2 : axes >= 2 ? 1 : 0) + (p.buttons.length >= 12 ? 1 : 0);
        if (score > bestScore) { best = p; bestScore = score; }
      }
      return best;
    } catch { /* blocked by the frame's permissions policy: keyboard only */ }
    return null;
  }

  return {
    /** @returns {{x:number,y:number,fire:boolean,pause:boolean,mute:boolean}} */
    poll() {
      const pad = readPad();
      let now = false;
      if (pad) { for (let i = 0; i < pad.buttons.length; i++) { const b = pad.buttons[i]; if (b && b.pressed) { now = true; break; } } }
      if (now && !padAny) { anyCount++; gestures++; run(deviceHandlers, 'pad'); }
      padAny = now;
      merged.clear();
      for (const k of keys) merged.add(k);
      for (const k of latched) merged.add(k);
      latched.clear();
      return mergeInput(merged, pad, touchSource ? touchSource() : null);
    },
    /** Counts key presses, mouse clicks and pad button presses; compare between frames to detect "any key". */
    anyCount: () => anyCount,
    /** Like anyCount, but includes the utility keys (mute, volume, copy, function keys). */
    gestureCount: () => gestures,
    /** Mouse clicks outside the on-screen buttons. */
    clickCount: () => clicks,
    /** Finger taps outside the on-screen buttons and controls. They do not count as "any key". */
    tapCount: () => taps,
    /** Run `fn` inside the event of such a tap (needed to go fullscreen). */
    onTap(fn) { tapHandlers.push(fn); },
    /** Run `fn('touch' | 'keys' | 'pad')` whenever that device is used. */
    onDevice(fn) { deviceHandlers.push(fn); },
    /** `fn()` returns what the on-screen controls hold, see mergeInput. */
    setTouch(fn) { touchSource = fn; },
    /** Run `fn` inside real user-gesture handlers (needed to unlock audio). */
    onGesture(fn) { gestureHandlers.push(fn); },
    /** Run `fn` when a gamepad is unplugged (the game pauses, the stale pad is ignored). */
    onPadLost(fn) { padLostHandlers.push(fn); },
    dispose() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', clear);
      target.removeEventListener('pointerdown', onPointer);
      target.removeEventListener('pointerup', onPointerUp);
      target.removeEventListener('pointercancel', onPointerCancel);
      if (target.document) target.document.removeEventListener('visibilitychange', onVisibility);
      target.removeEventListener('gamepaddisconnected', onPadGone);
      target.removeEventListener('gamepadconnected', onPadBack);
    },
  };
}
