import test from 'node:test';
import assert from 'node:assert/strict';
import { createActionMap, createOptions, createStore, createVolume, createHighScore, touchLayout } from 'kosmotron';
import { ACTIONS, OPTIONS, TOUCH_BUTTONS, touchButtons } from '../src/controls.js';

const { merge } = createActionMap(ACTIONS);
const pad = (pressed = {}, values = {}) => ({
  axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!pressed[i], value: values[i] ?? (pressed[i] ? 1 : 0) })),
});
const on = (s) => Object.keys(ACTIONS).filter((a) => s[a]);

test('every key does what the README says', () => {
  for (const [key, action] of Object.entries({ Space: 'fire', Tab: 'boost', ShiftLeft: 'brake', Escape: 'pause', KeyP: 'pause', KeyM: 'mute' })) {
    assert.deepEqual(on(merge(new Set([key]))), [action], key);
  }
});
test('and so does every gamepad button: A stays fire, B and X burn', () => {
  for (const [button, action] of Object.entries({ 0: 'fire', 7: 'fire', 1: 'boost', 2: 'boost', 6: 'brake', 9: 'pause' })) {
    assert.deepEqual(on(merge(new Set(), pad({ [button]: true }))), [action], button);
  }
  assert.deepEqual(on(merge(new Set(), pad({}, { 7: 0.2 }))), [], 'a finger resting on the trigger');
});
test('there is a fire button only without autofire, and every button has a label', () => {
  assert.deepEqual(Object.keys(touchLayout(844, 390, { buttons: touchButtons(true) }).buttons), ['boost', 'brake']);
  assert.deepEqual(Object.keys(touchLayout(844, 390, { buttons: touchButtons(false) }).buttons), ['fire', 'boost', 'brake']);
  assert.ok(touchButtons(false).every((b) => TOUCH_BUTTONS[b] && ACTIONS[b]));
});
test('what version 1.1.0 stored is still understood', () => {
  const data = {
    'future-defender.highscore': '12345', 'future-defender.audio': '{"volume":3,"muted":true}',
    'future-defender.options': '{"autofire":false,"size":"L","sensitivity":"HIGH","swap":true,"graphics":"LOW","fullscreen":false,"fps":true}',
  };
  const store = createStore('future-defender', { getItem: (k) => data[k] ?? null, setItem() {} });
  assert.equal(createHighScore(store).best, 12345);
  assert.deepEqual(createOptions(store, OPTIONS).values, JSON.parse(data['future-defender.options']));
  const v = createVolume(store, () => {}); assert.deepEqual([v.volume, v.muted], [3, true]);
});
test('autofire is on unless switched off', () => assert.equal(createOptions(createStore('x', null), OPTIONS).values.autofire, true));
