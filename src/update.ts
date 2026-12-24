// Update notices: compare this version with the one published with the web build (version.json on the Pages site).
// The repository is private, so the app can't ask GitHub for releases itself; CI writes version.json next to the app.

export const VERSION_URL = 'https://ivanemoore.github.io/ditdahdeck/version.json';
export const RELEASES_URL = 'https://github.com/ivanemoore/ditdahdeck/releases/latest';

export interface VersionInfo { version: string; date?: string; notes?: string; url?: string }

/** -1, 0 or 1, comparing dotted versions numerically ("0.50.10" > "0.50.9"); anything after a "-" is ignored. */
export function compareVersions(a: string, b: string): number {
  const p = (v: string) => v.replace(/^v/i, '').split('-')[0].split('.').map((x) => Number.parseInt(x, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return Math.sign(d);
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
