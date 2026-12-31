// Android status and navigation bar icons follow the theme (Android review, Dec 2026): light icons on a dark theme,
// dark icons on a light one. The phone's own light/dark mode used to decide, so a phone in light mode drew dark
// icons on the dark app (unreadable).
import assert from 'node:assert/strict';
const { isLightColor } = await import('../src/android');
assert.equal(isLightColor('#0f1419'), false, 'the dark theme');
assert.equal(isLightColor(' #f4f6f8'), true, 'the light theme (with a space, as getComputedStyle gives it)');
assert.equal(isLightColor('#fff'), true);
assert.equal(isLightColor('rgb(20, 24, 30)'), false);
assert.equal(isLightColor('rgba(250, 250, 245, 1)'), true);
assert.equal(isLightColor('nonsense'), false, 'anything unreadable counts as dark (the app starts dark)');
console.log('PASS  bar icons: dark theme → light icons, light theme → dark icons');
