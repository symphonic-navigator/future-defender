import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../src/input.js';

const press = (target, type, props) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));

test('utility keys do not count as "any key", but do count as a gesture', () => {
  const t = new EventTarget(); const input = createInput(t);
  for (const [code, key] of [['KeyM', 'm'], ['KeyC', 'c'], ['F11', 'F11'], ['Minus', '-'], ['BracketRight', '+']]) press(t, 'keydown', { code, key });
  assert.equal(input.anyCount(), 0);
  assert.equal(input.gestureCount(), 5);
});
test('an ordinary key counts as "any key"', () => {
  const t = new EventTarget(); const input = createInput(t);
  press(t, 'keydown', { code: 'KeyX', key: 'x' });
  assert.equal(input.anyCount(), 1);
});
test('only a mouse click counts as a click: touch cannot steer the ship', () => {
  const t = new EventTarget(); const input = createInput(t);
  press(t, 'pointerdown', { pointerType: 'touch' });
  assert.equal(input.clickCount(), 0);
  press(t, 'pointerdown', { pointerType: 'mouse' });
  assert.equal(input.clickCount(), 1);
});
