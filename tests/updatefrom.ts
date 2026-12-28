// "A newer version is out" → Get it: a copy installed from Google Play is sent to its Play Store listing (an .apk
// can't install over it, and Play's rules don't allow pointing a Play app at other downloads); an .apk from the
// website and the desktop apps still get the download page.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLAY_APP_URL, PLAY_INSTALLER, PLAY_WEB_URL, RELEASES_URL, updateFrom } from '../src/update';

let fails = 0;
const t = (n: string, f: () => void) => { try { f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };

t('installed from Google Play → Play Store', () => assert.equal(updateFrom(true, PLAY_INSTALLER), 'play'));
t('an .apk from the website (file manager, browser or unknown installer) → download page', () => {
  for (const i of ['', 'com.google.android.packageinstaller', 'com.android.chrome', 'com.google.android.apps.nbu.files']) assert.equal(updateFrom(true, i), 'web', i);
});
t('desktop → download page', () => assert.equal(updateFrom(false, PLAY_INSTALLER), 'web'));
t('the Play links name this app', () => {
  const id = /applicationId\s+"([^"]+)"/.exec(readFileSync('android/app/build.gradle', 'utf8'))![1];
  assert.equal(PLAY_APP_URL, `market://details?id=${id}`);
  assert.equal(PLAY_WEB_URL, `https://play.google.com/store/apps/details?id=${id}`);
  assert.ok(RELEASES_URL.startsWith('https://www.ditdahdeck.com/'));
});
t('the update bar uses it, and the Android side reports the installer', () => {
  const bar = readFileSync('src/ui/updatebar.ts', 'utf8');
  assert.match(bar, /updateFrom\(isAndroid\(\), await installSource\(\)\)/);
  assert.match(bar, /openPlay\(PLAY_APP_URL, PLAY_WEB_URL\)/);
  const java = readFileSync('android/app/src/main/java/com/ditdahdeck/app/RigDevicePlugin.java', 'utf8');
  assert.match(java, /public void installSource\(PluginCall call\)/);
  assert.match(java, /getInstallSourceInfo\(pkg\)\.getInstallingPackageName\(\)/);
});

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log('All update-from checks passed');
