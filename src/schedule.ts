// Scheduling an activation with its program. Where it can, DitDahDeck posts it itself, through Spothole's alert API
// with your Spothole API key: Spothole lists it at once (and so do the apps that read Spothole), and it passes it on to
// the program's own site for the programs Spothole forwards alerts to (none yet, so this is checked each time). Every
// program's own site is also a click away with the details ready to copy, because pota.app, SOTAwatch and the rest only
// take a scheduled activation from you, signed in there.
import { httpGetJson, httpPostJson } from './platform';

export interface ScheduleSite { label: string; url: string; how: string }
/** Each program's own site for scheduled activations (you sign in there and add it). */
export const SCHEDULE_SITES: Record<string, ScheduleSite> = {
  POTA: { label: 'pota.app', url: 'https://pota.app/', how: 'Sign in at pota.app and add it to your scheduled activations' },
  SOTA: { label: 'SOTAwatch', url: 'https://sotawatch.sota.org.uk/en/', how: 'Sign in at SOTAwatch, then Alerts → Add Alert' },
  WWFF: { label: 'WWFF', url: 'https://wwff.co/', how: 'Post it on WWFF Spotline\'s agenda (sign in first)' },
  LLOTA: { label: 'llota.app', url: 'https://llota.app/', how: 'Sign in at llota.app and add it there' },
  HOTA: { label: 'cqhota.app', url: 'https://cqhota.app/', how: 'Sign in at cqhota.app and add it there' },
  WWBOTA: { label: 'WWBOTA', url: 'https://wwbota.org/', how: 'Post it where WWBOTA takes alerts (sign in first)' },
  GMA: { label: 'cqgma.org', url: 'https://www.cqgma.org/', how: 'Sign in at cqgma.org and add an alert' },
  USI: { label: 'USI calendar', url: 'https://usislands.org/request-to-add-an-operation-to-the-usi-calendar/', how: 'Add the operation to the US Islands calendar (a form on usislands.org)' },
  HEMA: { label: 'HEMA', url: 'http://hema.org.uk/', how: 'Post it where HEMA takes alerts' },
  ZLOTA: { label: 'ontheair.nz', url: 'https://ontheair.nz/', how: 'Sign in at ontheair.nz and add an alert' },
  ParksnPeaks: { label: 'ParksnPeaks', url: 'https://parksnpeaks.org/alerts.php', how: 'Sign in at ParksnPeaks and add an alert' },
};
/** VK and ZL activators post SOTA and WWFF alerts on ParksnPeaks too. */
export function sitesFor(sig: string, ref: string): ScheduleSite[] {
  const out = SCHEDULE_SITES[sig] ? [SCHEDULE_SITES[sig]] : [];
  if ((sig === 'SOTA' || sig === 'WWFF') && /^(VK|ZL)/i.test(ref)) out.push(SCHEDULE_SITES.ParksnPeaks);
  return out;
}

export interface SchedRef { sig: string; ref: string }
export interface ScheduleItem {
  call: string; refs: SchedRef[]; start: Date; end: Date;
  /** Frequencies as typed (MHz or kHz), e.g. "14.285 7.185". */
  freqs: string; modes: string[]; comment: string;
  grid?: string; lat?: number; lon?: number;
}

/** Frequencies typed in MHz or kHz ("14.285", "14285", "7.032, 10.110") as MHz, in the order typed. */
export function parseFreqs(text: string): number[] {
  return (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0).map((n) => (n >= 1000 ? n / 1000 : n))
    .filter((mhz) => mhz >= 0.1 && mhz <= 3000);
}
const mhzText = (m: number) => String(Number(m.toFixed(4)));
/** Spothole's "freqs_modes" text, e.g. "14.285 7.185 SSB CW". */
export function freqsModes(freqs: string, modes: string[]): string {
  return [...parseFreqs(freqs).map(mhzText), ...modes].join(' ').trim();
}
/** The details to paste into a program's own form, one line. */
export function scheduleLine(it: ScheduleItem): string {
  const z = (d: Date) => d.toISOString().slice(0, 16).replace('T', ' ');
  const f = parseFreqs(it.freqs).map(mhzText).join(', ');
  return [it.call || 'MYCALL', it.refs.map((r) => `${r.sig} ${r.ref}`).join(' + '), `${z(it.start)} to ${z(it.end)} UTC`, f && `${f} MHz`, it.modes.join('/'), it.comment]
    .filter(Boolean).join(' · ');
}

/** The body for Spothole's POST /alert. */
export function alertBody(it: ScheduleItem, upstream: string[] = []) {
  const alert: Record<string, unknown> = {
    dx_calls: [it.call.toUpperCase()],
    start_time: Math.floor(it.start.getTime() / 1000),
    end_time: Math.floor(it.end.getTime() / 1000),
    activities: [...new Set(it.refs.map((r) => r.sig))],
    activity_refs: it.refs.map((r) => ({ activity: r.sig, id: r.ref })),
  };
  const fm = freqsModes(it.freqs, it.modes);
  if (fm) alert.freqs_modes = fm;
  if (it.comment) alert.comment = it.comment.slice(0, 200);
  if (it.grid) alert.dx_grid = it.grid;
  if (it.lat != null && it.lon != null) { alert.dx_latitude = Number(it.lat.toFixed(5)); alert.dx_longitude = Number(it.lon.toFixed(5)); }
  return { alert, handling: { upstream_providers: upstream } };
}

/** The program sites Spothole passes alerts on to, by program (from its /options; empty until it starts doing so). */
let optCache: { at: number; providers: Record<string, string[]> } | null = null;
export async function alertForwarding(): Promise<Record<string, string[]>> {
  if (optCache && Date.now() - optCache.at < 3600_000) return optCache.providers;
  try {
    const o = (await httpGetJson('https://spothole.app/api/v3/options')) as { alert_submit_providers?: Record<string, string[]> };
    optCache = { at: Date.now(), providers: o?.alert_submit_providers ?? {} };
  } catch { optCache = { at: Date.now() - 3000_000, providers: {} }; }
  return optCache.providers;
}
/** What's known of Spothole's forwarding without asking again (empty until alertForwarding() has answered). */
export const knownForwarding = (): Record<string, string[]> => optCache?.providers ?? {};
/** Of what Spothole can forward to, the program's own site (not a DX cluster). */
export function upstreamFor(providers: Record<string, string[]>, sigs: string[]): string[] {
  return [...new Set(sigs.flatMap((s) => (providers[s] ?? []).filter((p) => p !== 'Cluster')))];
}

export interface PostResult { ok: boolean; message: string; upstream: string[]; network?: boolean }
/** Post a scheduled activation to Spothole (and on to the program's site, where Spothole does that). */
export async function postAlert(it: ScheduleItem, spotholeKey: string): Promise<PostResult> {
  if (!it.call) return { ok: false, message: 'Set your callsign in Settings first', upstream: [] };
  if (!spotholeKey) return { ok: false, message: 'Needs a Spothole API key (Settings → Accounts → Spotting services)', upstream: [] };
  if (it.end.getTime() < Date.now()) return { ok: false, message: 'That activation is already over', upstream: [] };
  const upstream = upstreamFor(await alertForwarding(), it.refs.map((r) => r.sig));
  try {
    const r = await httpPostJson('https://spothole.app/api/v3/alert', alertBody(it, upstream), { 'X-API-Key': spotholeKey });
    const short = r.text.replace(/\s+/g, ' ').replace(/^"|"$/g, '').slice(0, 160);
    if (r.status === 201 || r.status === 200) return { ok: true, message: `Posted on Spothole${upstream.length ? ` and sent to ${upstream.join(', ')}` : ''}`, upstream };
    if (r.status === 401) return { ok: false, message: 'Spothole didn\'t accept the API key', upstream };
    if (r.status === 422) return { ok: false, message: `Spothole refused it: check the references and times (${short})`, upstream };
    return { ok: false, message: `Spothole answered HTTP ${r.status}: ${short}`, upstream };
  } catch (e) { return { ok: false, message: (e as Error).message, upstream, network: true }; }
}
