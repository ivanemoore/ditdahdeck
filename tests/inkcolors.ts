// Activate highlight: text on a colour: black or white, whichever has more contrast.
import assert from 'node:assert/strict';
import { inkFor, luminance } from '../src/colors';
assert.equal(inkFor('#77dce9'), '#0d1217', 'light blue: black text');
assert.equal(inkFor('#ffd400'), '#0d1217');
assert.equal(inkFor('#1a3c8a'), '#ffffff', 'dark blue: white text');
assert.equal(inkFor('#c26a00'), '#0d1217');
assert.ok(luminance('#ffffff') > 0.99 && luminance('#000000') === 0 && luminance('bad') === 0);
console.log('PASS  text on a highlight colour is black or white, whichever reads');
