// Pure: merge keyboard, gamepad and touch controls into one input state.
const DEAD = 0.18;
const TRIGGER = 0.3;

function axis(v) {
  if (!Number.isFinite(v)) return 0;
  const a = Math.abs(v);
  if (a < DEAD) return 0;
  return Math.sign(v) * Math.min(1, (a - DEAD) / (1 - DEAD));
}
const pressed = (b) => !!(b && b.pressed);
const value = (b) => (b && Number.isFinite(b.value) ? b.value : 0);
const clamp1 = (v) => Math.max(-1, Math.min(1, v));

/**
 * @param {Set<string>} keys KeyboardEvent.code values currently held
 * @param {{axes:number[],buttons:{pressed:boolean,value:number}[]}|null} pad standard-mapping gamepad
 * @param {{x:number,y:number,fire:boolean,boost:boolean,brake:boolean}|null} touch the on-screen controls, y positive is up
 * @returns {{x:number,y:number,fire:boolean,boost:boolean,brake:boolean,pause:boolean,mute:boolean}} y positive is up
 */
export function mergeInput(keys, pad, touch = null) {
  let x = 0, y = 0, fire = false, pause = false, boost = false, brake = false;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  fire = keys.has('Space');
  pause = keys.has('Escape') || keys.has('KeyP');
  const mute = keys.has('KeyM');
  boost = keys.has('Tab');   // Wing Commander's afterburner key
  brake = keys.has('ShiftLeft');

  if (pad) {
    const axes = Array.isArray(pad.axes) || ArrayBuffer.isView(pad.axes) ? pad.axes : [];
    const b = pad.buttons && typeof pad.buttons.length === 'number' ? pad.buttons : [];
    x += axis(axes[0]);
    y -= axis(axes[1]);
    if (pressed(b[15])) x += 1;
    if (pressed(b[14])) x -= 1;
    if (pressed(b[12])) y += 1;
    if (pressed(b[13])) y -= 1;
    fire = fire || pressed(b[0]) || value(b[7]) > TRIGGER;
    pause = pause || pressed(b[9]);
    boost = boost || pressed(b[1]) || pressed(b[2]);   // B or X; A stays fire
    brake = brake || value(b[6]) > TRIGGER || pressed(b[6]);   // L2
  }

  if (touch) {
    x += touch.x; y += touch.y;
    fire = fire || touch.fire; boost = boost || touch.boost; brake = brake || touch.brake;
  }

  x = clamp1(x); y = clamp1(y);
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y, fire, boost, brake, pause, mute };
}
