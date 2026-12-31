// Google Play filters devices by the hardware a permission implies (Android review, Dec 2026): RECORD_AUDIO implies a
// microphone, the location permissions a location sensor, the Bluetooth ones Bluetooth. Each such feature must be
// declared required="false", or Play hides DitDahDeck from tablets and Chromebooks that lack it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const m = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
const IMPLIES: Record<string, string[]> = {
  RECORD_AUDIO: ['android.hardware.microphone'],
  ACCESS_FINE_LOCATION: ['android.hardware.location', 'android.hardware.location.gps'],
  ACCESS_COARSE_LOCATION: ['android.hardware.location'],
  BLUETOOTH_CONNECT: ['android.hardware.bluetooth'],
};
for (const [perm, feats] of Object.entries(IMPLIES)) {
  if (!m.includes(`android.permission.${perm}"`)) continue;
  for (const f of feats) assert.match(m, new RegExp(`<uses-feature android:name="${f.replace(/\./g, '\\.')}" android:required="false"`), `${perm} needs ${f} marked not required`);
}
assert.ok(!/android:required="true"/.test(m), 'no hardware is required');
// Restricted on Play: turning battery optimization off is left to the user (Settings → Display → Phone opens the list).
assert.ok(!/<uses-permission android:name="android\.permission\.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"/.test(m), 'no REQUEST_IGNORE_BATTERY_OPTIMIZATIONS');
console.log('PASS  Android manifest: no permission makes hardware required (Play shows the app on every device)');
