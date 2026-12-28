// Update notices: compare this version with the one published with the web build (version.json on the Pages site).
// The repository is private, so the app can't ask GitHub for releases itself; CI writes version.json next to the app.

export const VERSION_URL = 'https://www.ditdahdeck.com/version.json';
/** Where "Get it" goes: the website's download page (it finds the newest release, beta or not). */
export const RELEASES_URL = 'https://www.ditdahdeck.com/download.html';
/** What changed in each version (the changelog on the website). */
export const CHANGES_URL = 'https://www.ditdahdeck.com/changes.html';
/** What's new, at that version's heading (the site makes "1.0.0-beta.3" into #100-beta3). */
export const changesUrl = (version: string) => `${CHANGES_URL}#${version.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`;

/** DitDahDeck's Google Play listing: the Play Store app first, the web page if there's no Play Store. */
export const PLAY_ID = 'com.ditdahdeck.app';
export const PLAY_APP_URL = `market://details?id=${PLAY_ID}`;
export const PLAY_WEB_URL = `https://play.google.com/store/apps/details?id=${PLAY_ID}`;
/** The installer Google Play reports itself as. */
export const PLAY_INSTALLER = 'com.android.vending';
/**
 * Where "Get it" should go. A copy installed from Google Play updates only through Play (an .apk is signed with a
 * different key and won't install over it, and Play's rules don't allow a Play app to point at other downloads);
 * an .apk from the website, and the desktop apps, get the download page.
 */
export const updateFrom = (android: boolean, installer: string): 'play' | 'web' => (android && installer === PLAY_INSTALLER ? 'play' : 'web');

export interface VersionInfo { version: string; date?: string; notes?: string; url?: string }

/** -1, 0 or 1, comparing versions the semver way: numbers numerically ("0.50.10" > "0.50.9"), and a beta comes
 *  before its release and after the one before it (1.0.0-beta.1 < 1.0.0-beta.2 < 1.0.0). */
export function compareVersions(a: string, b: string): number {
  const split = (v: string) => { const [main, pre = ''] = v.replace(/^v/i, '').split(/-(.*)/s); return { n: main.split('.').map((x) => Number.parseInt(x, 10) || 0), pre }; };
  const x = split(a), y = split(b);
  for (let i = 0; i < Math.max(x.n.length, y.n.length); i++) {
    const d = (x.n[i] ?? 0) - (y.n[i] ?? 0);
    if (d) return Math.sign(d);
  }
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  const xp = x.pre.split('.'), yp = y.pre.split('.');
  for (let i = 0; i < Math.max(xp.length, yp.length); i++) {
    if (xp[i] === undefined) return -1;
    if (yp[i] === undefined) return 1;
    const xn = /^\d+$/.test(xp[i]), yn = /^\d+$/.test(yp[i]);
    if (xn && yn) { const d = Number(xp[i]) - Number(yp[i]); if (d) return Math.sign(d); continue; }
    if (xn !== yn) return xn ? -1 : 1;
    if (xp[i] !== yp[i]) return xp[i] < yp[i] ? -1 : 1;
  }
  return 0;
}

/** The newer version, or null when this one is current, the check failed, or that version was dismissed. */
export async function checkForUpdate(current: string, dismissed = '', fetcher: typeof fetch = fetch): Promise<VersionInfo | null> {
  try {
    const r = await fetcher(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const v = (await r.json()) as VersionInfo;
    if (!v?.version || compareVersions(v.version, current) <= 0 || v.version === dismissed) return null;
    return v;
  } catch { return null; }
}

/** The newest version published, null if there's no version file, or 'error' if it couldn't be reached. */
export async function latestVersion(fetcher: typeof fetch = fetch): Promise<VersionInfo | null | 'error'> {
  try {
    const r = await fetcher(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return 'error';
    const v = (await r.json()) as VersionInfo;
    return v?.version ? v : null;
  } catch { return 'error'; }
}
