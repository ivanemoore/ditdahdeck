// Clock check: is this device's clock right? FT8, FT4, JS8 and WSPR need it within about a second.
// The time comes from the Date header of an HTTPS reply from DitDahDeck's own website (whole seconds only). Each reply
// pins the clock error to a window: the server stamped its second S somewhere between sending (t0) and receiving
// (t1), so the error is between S - t1 and S + 1 s - t0. A few replies a quarter-second apart narrow the window.

export interface ClockSample { t0: number; t1: number; date: string }
export interface ClockResult { offsetMs: number; lo: number; hi: number; at: number }

/** The clock error (server − device, ms) from the samples: the window they all agree on, and its middle. */
export function clockFromSamples(samples: ClockSample[]): ClockResult | null {
  let lo = -Infinity, hi = Infinity;
  for (const s of samples) {
    const S = Date.parse(s.date);
    if (!Number.isFinite(S) || s.t1 < s.t0 || s.t1 - s.t0 > 5000) continue;
    lo = Math.max(lo, S - s.t1); hi = Math.min(hi, S + 1000 - s.t0);
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  if (lo > hi) { const m = (lo + hi) / 2; lo = hi = m; } // replies disagree slightly (a slow server): take the middle
  return { offsetMs: Math.round((lo + hi) / 2), lo: Math.round(lo), hi: Math.round(hi), at: Date.now() };
}

/** Off by more than this for sure (the whole window beyond it) → warn. */
export const CLOCK_LIMIT_MS = 1000;
export const clockIsOff = (r: ClockResult) => r.lo > CLOCK_LIMIT_MS || r.hi < -CLOCK_LIMIT_MS;

/** How to set the clock right on this system. */
export function clockFixHint(os: 'mac' | 'windows' | 'linux' | 'android' | 'other'): string {
  switch (os) {
    case 'mac': return 'On the Mac, open System Settings, General, Date & Time and turn on "Set time and date automatically".';
    case 'windows': return 'In Windows Settings, open Time & language, Date & time, turn on "Set time automatically" and press "Sync now". For FT8, a time program such as Meinberg NTP or BktTimeSync keeps it closer.';
    case 'linux': return 'Turn on network time (timedatectl set-ntp true, or chrony / systemd-timesyncd).';
    case 'android': return 'In the phone\'s Settings, open System, Date & time and turn on "Set time automatically".';
    default: return 'Turn on automatic (network) time in your system settings.';
  }
}

export const describeOffset = (r: ClockResult) => `${Math.abs(r.offsetMs / 1000).toFixed(1)} s ${r.offsetMs > 0 ? 'behind' : 'ahead'}`;

/** Take the samples: GET the site a few times, a quarter-second apart. `get` returns the reply's Date header. */
export async function measureClock(get: () => Promise<string | null>, n = 4, gapMs = 260, now = () => Date.now()): Promise<ClockResult | null> {
  const samples: ClockSample[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = now();
    let date: string | null = null;
    try { date = await get(); } catch { date = null; }
    const t1 = now();
    if (date) samples.push({ t0, t1, date });
    if (i < n - 1) await new Promise((r) => setTimeout(r, gapMs));
  }
  return clockFromSamples(samples);
}
