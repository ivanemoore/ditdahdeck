import { isAndroid, notify as androidNotify } from './android';
// Watch list + alerts for spots: wanted calls, references, programs, new DXCC entities, parks you haven't hunted.
import type { Spot } from './spots/spots';
import type { SoundId } from './sounds';

export interface AlertSettings {
  calls: string[];       // exact or prefix* (e.g. "VK9*")
  refs: string[];        // US-1061, W7A/*, KFF-*
  programs: string[];    // POTA, SOTA… (any spot from these)
  newDxcc: boolean;
  newPark: boolean;
  sound: boolean;
  notify: boolean;
  /** Say the spot out loud (call, park, band, mode). */
  voice?: boolean;
  /** Read callsigns with phonetics (KILO 7 SIERRA…). */
  voicePhonetic?: boolean;
  sounds: { watch: SoundId; newOne: SoundId; event: SoundId };
  volume: number;
  /** Where alert sounds play: 'auto' (missing) = the computer's default unless that's the radio's sound card, '' = always
   *  the system default, or an output's deviceId. */
  output?: string;
}

export const defaultAlerts = (): AlertSettings => ({ calls: [], refs: [], programs: [], newDxcc: false, newPark: false, sound: true, notify: true,
  sounds: { watch: 'chime', newOne: 'rising', event: 'ding' }, volume: 0.6 });

const glob = (pat: string, s: string) => {
  const p = pat.trim().toUpperCase();
  if (!p) return false;
  return p.endsWith('*') ? s.startsWith(p.slice(0, -1)) : s === p;
};

export interface AlertCtx { newDxcc: (call: string) => boolean; newPark: (ref: string) => boolean; /** The to-chase reference a spot carries (chase.ts), or null. */ chased?: (sp: Spot) => string | null }

/** Why this spot is interesting, or '' if it isn't. */
/** Which sound group a reason belongs to. */
export const reasonKind = (why: string): 'watch' | 'newOne' => (/^New /.test(why) ? 'newOne' : 'watch');

export function alertReason(sp: Spot, a: AlertSettings, ctx: AlertCtx): string {
  if (sp.qrt) return '';
  const call = sp.call.toUpperCase();
  if (a.calls.some((p) => glob(p, call))) return `Watched call ${call}`;
  const ch = ctx.chased?.(sp);
  if (ch) return `To chase ${ch}`;
  const ref = sp.refs.find((r) => a.refs.some((p) => glob(p, r.id.toUpperCase())));
  if (ref) return `Watched ref ${ref.id}`;
  if (a.newPark && sp.sigs.includes('POTA')) { const np = sp.refs.find((r) => /^[A-Z0-9]{1,4}-\d{4,5}$/.test(r.id) && ctx.newPark(r.id)); if (np) return `New park ${np.id}`; }
  if (a.newDxcc && ctx.newDxcc(call)) return `New DXCC`;
  if (a.programs.length && sp.sigs.some((s) => a.programs.includes(s))) return `${sp.sig} spot`;
  return '';
}

/** Tracks which spots already alerted (per call+ref+band for an hour) so you aren't nagged by re-spots. */
export class Alerter {
  private seen = new Map<string, number>();
  check(spots: Spot[], a: AlertSettings, ctx: AlertCtx, band: (hz: number) => string): { sp: Spot; why: string }[] {
    const now = Date.now();
    for (const [k, t] of this.seen) if (now - t > 3600_000) this.seen.delete(k);
    const out: { sp: Spot; why: string }[] = [];
    for (const sp of spots) {
      const why = alertReason(sp, a, ctx);
      if (!why) continue;
      const k = `${sp.call}|${sp.refs[0]?.id ?? ''}|${band(sp.freqHz)}`;
      if (this.seen.has(k)) continue;
      this.seen.set(k, now);
      out.push({ sp, why });
    }
    return out;
  }
}

/** A short two-tone chime (no audio file needed). */
export function chime() {
  try {
    const ctx = new AudioContext();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18); o.stop(ctx.currentTime + i * 0.18 + 0.18);
    });
    setTimeout(() => void ctx.close(), 800);
  } catch { /* no audio */ }
  if ('vibrate' in navigator) navigator.vibrate?.([80, 60, 80]);
}

export async function notify(title: string, body: string) {
  // The Android app shows real notifications (they work with the screen off).
  if (isAndroid()) { await androidNotify(title, body); return true; }
  if (!('Notification' in window)) return false;
  try {
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') return false;
    new Notification(title, { body, silent: true });
    return true;
  } catch { return false; }
}

/** Parse a POTA hunter export (CSV from pota.app → My Stats) or any text listing park references. */
export function parseParkList(text: string): string[] {
  const refs = new Set<string>();
  for (const m of text.toUpperCase().matchAll(/\b([A-Z0-9]{1,4}-\d{4,5})\b/g)) refs.add(m[1]);
  return [...refs];
}

/** pota.app activator park list (CSV): a reference column and, if present, an Activations count. */
export function parseActivatedParks(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const split = (l: string) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()) ?? [];
  const head = split(lines[0] ?? '').map((h) => h.toLowerCase());
  const ai = head.findIndex((h) => /activations?$/.test(h) || h === 'activations');
  for (const l of lines) {
    const cells = split(l);
    const ref = cells.map((c) => c.toUpperCase()).find((c) => /^[A-Z0-9]{1,4}-\d{4,5}$/.test(c));
    if (!ref) continue;
    const n = ai >= 0 ? parseInt(cells[ai], 10) : NaN;
    out[ref] = Math.max(out[ref] ?? 0, Number.isFinite(n) && n > 0 ? n : 1);
  }
  return out;
}
