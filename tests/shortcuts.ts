// Keyboard shortcuts you can change (src/desktop.ts): key presses written the same way as the list, taken and reserved
// keys refused, your changes used.
import assert from 'node:assert/strict';
import { effectiveShortcuts, keysOf, keysProblem, SHORTCUTS } from '../src/desktop';
const ev = (key: string, o: { shift?: boolean; meta?: boolean; alt?: boolean } = {}) => ({ key, shiftKey: !!o.shift, metaKey: o.meta ?? true, ctrlKey: false, altKey: !!o.alt });
assert.equal(keysOf(ev('j')), 'J');
assert.equal(keysOf(ev('J', { shift: true })), 'Shift+J');
assert.equal(keysOf(ev('ArrowDown')), '↓');
assert.equal(keysOf(ev('j', { meta: false })), null, 'needs ⌘ or Ctrl');
assert.equal(keysOf(ev('j', { alt: true })), null, 'not with Alt/Option');
assert.equal(keysOf(ev('>', { shift: true })), null, 'Shift only with letters');
assert.match(keysProblem('K', 'log', {})!, /Connect/, 'taken by another action');
assert.match(keysProblem('C', 'log', {})!, /system|editing/, 'Copy is reserved');
assert.equal(keysProblem('J', 'log', {}), null, 'a free key is fine');
assert.equal(keysProblem('L', 'focus-call', {}), null, 'its own key back is fine');
const eff = effectiveShortcuts({ log: 'J', settings: 'Y' });
assert.equal(eff.find((x) => x[1] === 'log')![0], 'J', 'a changed shortcut is used');
assert.equal(eff.find((x) => x[1] === 'settings')![0], ',', 'only the changeable ones change');
assert.equal(eff.length, SHORTCUTS.length);
assert.match(keysProblem('L', 'log', { 'focus-call': 'J' }) ?? '', /^$/, 'a key freed by a change can be used');
console.log('PASS  keyboard shortcuts: key names, taken and reserved keys, changes used');
