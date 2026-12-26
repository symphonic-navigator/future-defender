import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAudioSettings, saveAudioSettings, changeVolume, loadOptions, saveOptions, nextOption, OPTIONS } from '../src/settings.js';

const store = (init = {}) => { const m = { ...init }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; } }; };

test('volume and mute survive a reload', () => {
  const s = store();
  saveAudioSettings(s, { volume: 3, muted: true });
  assert.deepEqual(loadAudioSettings(s), { volume: 3, muted: true });
});
test('nothing stored means full volume, not muted', () => assert.deepEqual(loadAudioSettings(store()), { volume: 10, muted: false }));
test('garbage in storage falls back to the defaults', () => {
  for (const bad of ['', '{', 'null', '{"volume":"x"}', '{"volume":99}', '{"volume":-1}']) {
    assert.deepEqual(loadAudioSettings(store({ 'future-defender.audio': bad })), { volume: 10, muted: false }, bad);
  }
});
test('blocked storage never throws', () => {
  assert.deepEqual(loadAudioSettings(null), { volume: 10, muted: false });
  assert.equal(saveAudioSettings(null, { volume: 5, muted: false }), false);
});
test('volume moves in steps of one and stops at both ends', () => {
  assert.equal(changeVolume(5, 1), 6); assert.equal(changeVolume(10, 1), 10); assert.equal(changeVolume(0, -1), 0);
});

test('options survive a reload; unknown values and names fall back or vanish', () => {
  const s = store();
  saveOptions(s, { ...loadOptions(s), swap: true, size: 'L' });
  assert.equal(loadOptions(s).swap, true); assert.equal(loadOptions(s).size, 'L');
  const odd = loadOptions(store({ 'future-defender.options': '{"size":"XXL","graphics":7,"evil":1,"autofire":false}' }));
  assert.deepEqual(odd, { ...loadOptions(null), autofire: false });
});
test('autofire is on unless switched off', () => assert.equal(loadOptions(null).autofire, true));
test('blocked or broken storage gives the default options', () => {
  for (const bad of ['{', 'null', '3']) assert.deepEqual(loadOptions(store({ 'future-defender.options': bad })), loadOptions(null));
  assert.equal(saveOptions(null, {}), false);
});
test('cycling an option passes every value and comes back', () => {
  for (const [name, values] of Object.entries(OPTIONS)) {
    let v = values[0]; const seen = new Set();
    for (let i = 0; i < values.length; i++) { seen.add(v); v = nextOption(name, v); }
    assert.equal(seen.size, values.length); assert.equal(v, values[0]);
  }
});
