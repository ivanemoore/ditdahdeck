// Self-spotting. POTA and HOTA are sent directly; other programs go through Spothole,
// which needs an API key from the spothole.app owner (its public form uses a CAPTCHA).
import { clusterTelnet } from '../platform';
import { httpPostJson } from '../platform';
import { spotOnSpottedHam } from './spottedham';
import { tilesSelfSpot } from '../net/tiles';
import { parcKey, parcSelfSpot } from '../net/parc';

export interface Activation { sig: string; ref: string }
export interface SelfSpot { myCall: string; freqHz: number; mode: string; comment: string; activations: Activation[] }
export interface SpotKeys { hotaKey: string; spotholeKey: string; gmaPassword: string; tilesPin: string; clusterOn?: boolean; clusterHost?: string; clusterPort?: number;
  /** Also spot on Spotted Ham (spottedham.com) with this "sh_" API key. */
  spottedHamKey?: string; spottedHamOn?: boolean;
  /** PARC Community API key (empty: the app's own key, if this build has one). */
  parcKey?: string }
export interface SpotResult { target: string; ok: boolean; message: string; network?: boolean; acts?: Activation[] }

/** Where each program's spot is sent, and what it needs. */
export function routeFor(sig: string, k: SpotKeys): { via: string; ready: boolean; need?: string } {
  if (sig === 'POTA') return { via: 'pota.app', ready: true };
  if (sig === 'HOTA') return k.hotaKey ? { via: 'cqhota.app', ready: true } : { via: 'cqhota.app', ready: false, need: 'HOTA integration key (cqhota.app → My account)' };
  if (sig === 'PARC' && parcKey(k.parcKey)) return { via: 'parc-community.com', ready: true };
  if (sig === 'Tiles') return k.tilesPin ? { via: 'tilesontheair.com', ready: true } : { via: 'tilesontheair.com', ready: false, need: 'Tiles Offline Spot Gateway PIN (tilesontheair.com → Profile)' };
  if (!k.spotholeKey) return k.clusterOn && k.clusterHost
    ? { via: `DX cluster ${k.clusterHost}`, ready: true }
    : { via: 'Spothole', ready: false, need: 'a Spothole API key, or turn on DX cluster spotting' };
  if (sig === 'GMA' && !k.gmaPassword) return { via: 'Spothole → GMA', ready: false, need: 'GMA password' };
  const up = UPSTREAM[sig];
  return { via: up ? `Spothole → ${up}` : 'Spothole (and its users) only', ready: true };
}

const UPSTREAM: Record<string, string> = { SOTA: 'SOTA', WWFF: 'WWFF', WWBOTA: 'WWBOTA', GMA: 'GMA' };

/** POTA's spot modes. */
const potaMode = (m: string) => (['CW', 'SSB', 'FT8', 'FT4', 'AM', 'FM', 'RTTY'].includes(m) ? m : 'DATA');

const short = (t: string) => t.replace(/\s+/g, ' ').slice(0, 160);

export async function sendSelfSpots(sp: SelfSpot, k: SpotKeys): Promise<SpotResult[]> {
  const results: SpotResult[] = [];
  const khz = sp.freqHz / 1000;
  const bySig = (sig: string) => sp.activations.filter((a) => a.sig === sig);

  // POTA: one spot per park (n-fers get one each, like the POTA site does).
  for (const a of bySig('POTA')) {
    try {
      const r = await httpPostJson('https://api.pota.app/spot', {
        activator: sp.myCall, spotter: sp.myCall, frequency: khz.toFixed(1), reference: a.ref,
        mode: potaMode(sp.mode), source: 'DitDahDeck', comments: sp.comment,
      });
      results.push({ target: `POTA ${a.ref}`, ok: r.status >= 200 && r.status < 300, message: r.status < 300 ? (/\bQRT\b/i.test(sp.comment) ? 'QRT sent' : 'Spotted') : `HTTP ${r.status}: ${short(r.text)}` });
    } catch (e) { results.push({ target: `POTA ${a.ref}`, ok: false, message: (e as Error).message, network: true, acts: [a] }); }
  }

  // HOTA: one request for all HOTA references (n-FER), with the user's integration key.
  const hota = bySig('HOTA');
  if (hota.length) {
    if (!k.hotaKey) results.push({ target: 'HOTA', ok: false, message: 'No HOTA integration key set' });
    else {
      try {
        const r = await httpPostJson('https://cqhota.app/api/v1/spots', {
          activators: [sp.myCall], references: hota.map((a) => a.ref), freq_khz: Number(khz.toFixed(1)),
          mode: sp.mode, comment: sp.comment.slice(0, 120),
        }, { 'X-Integration-Key': k.hotaKey });
        // cqhota answers 200 with how many spots it created; 0 means it didn't take this one.
        // cqhota: 200 {created, ignored} (all or nothing) or 422 {error, refused, ignored}.
        let nCreated: number | undefined, err = '';
        try {
          const j = JSON.parse(r.text) as { created?: unknown; error?: string };
          nCreated = Array.isArray(j.created) ? j.created.length : typeof j.created === 'number' ? j.created : undefined;
          err = j.error ?? '';
        } catch { /* not JSON */ }
        const good = (r.status === 200 || r.status === 201) && nCreated !== 0;
        results.push({ target: `HOTA ${hota.map((a) => a.ref).join(', ')}`, ok: good,
          message: good ? (/\bQRT\b/i.test(sp.comment) ? 'QRT sent' : 'Spotted') : err ? `HOTA refused: ${short(err)}` : r.status < 300 ? `HOTA didn't add the spot: ${short(r.text)}` : `HTTP ${r.status}: ${short(r.text)}` });
      } catch (e) { results.push({ target: 'HOTA', ok: false, message: (e as Error).message, network: true, acts: hota }); }
    }
  }

  // Tiles: straight to tilesontheair.com with the Offline Spot Gateway PIN, one spot per tile.
  for (const a of bySig('Tiles')) {
    if (!k.tilesPin) { results.push({ target: `Tiles ${a.ref}`, ok: false, message: 'No Tiles spot PIN set' }); continue; }
    const r = await tilesSelfSpot(sp.myCall, k.tilesPin, a.ref, sp.freqHz, sp.mode, sp.comment);
    results.push({ target: `Tiles ${a.ref}`, ok: r.ok, message: r.message, network: r.network, acts: r.network ? [a] : undefined });
  }

  // PARC: straight to parc-community.com when there's a PARC key, one spot per park (otherwise via Spothole/cluster).
  const parcDirect = !!parcKey(k.parcKey);
  if (parcDirect) {
    const parks = bySig('PARC');
    // QRT ends the whole activation at PARC, so it's sent once.
    for (const a of /\bQRT\b/i.test(sp.comment) ? parks.slice(0, 1) : parks) {
      const r = await parcSelfSpot(parcKey(k.parcKey), sp.myCall, a.ref, sp.freqHz, sp.mode, sp.comment);
      results.push({ target: `PARC ${a.ref}`, ok: r.ok, message: r.message, network: r.network, acts: r.network ? [a] : undefined });
    }
  }

  // Everything else: one Spothole submission carrying all the other references.
  const rest = sp.activations.filter((a) => a.sig !== 'POTA' && a.sig !== 'HOTA' && a.sig !== 'Tiles' && !(parcDirect && a.sig === 'PARC'));
  if (rest.length) {
    const label = `${[...new Set(rest.map((a) => a.sig))].join('/')} ${rest.map((a) => a.ref).join(', ')}`;
    if (!k.spotholeKey && k.clusterOn && k.clusterHost) {
      // No Spothole key: post a DX cluster spot carrying the references (clusters feed Spothole, HamAlert and others).
      const refs = rest.map((a) => `${a.sig} ${a.ref}`).join(' ');
      const cmd = `DX ${(sp.freqHz / 1000).toFixed(1)} ${sp.myCall} ${refs} ${sp.mode} ${sp.comment}`.replace(/\s+/g, ' ').trim().slice(0, 80);
      try {
        const text = await clusterTelnet(k.clusterHost, k.clusterPort || 23, sp.myCall, [cmd]);
        const after = text.slice(text.lastIndexOf(cmd.slice(0, 12)) >= 0 ? text.lastIndexOf(cmd.slice(0, 12)) : 0);
        const bad = /not allowed|invalid|error|sorry|denied|unknown command|not permitted/i.exec(after);
        results.push({ target: label, ok: !bad, message: bad ? `Cluster refused: ${short(after.split(/\r?\n/).find((l) => bad[0] && l.toLowerCase().includes(bad[0].toLowerCase())) ?? bad[0])}` : `Spotted on DX cluster ${k.clusterHost}` });
      } catch (e) { results.push({ target: label, ok: false, message: (e as Error).message, network: true, acts: rest }); }
    } else if (!k.spotholeKey) results.push({ target: label, ok: false, message: 'Needs a Spothole API key, or DX cluster spotting turned on' });
    else {
      const sigs = [...new Set(rest.map((a) => a.sig))];
      const upstream = sigs.map((x) => UPSTREAM[x]).filter((x): x is string => !!x)
        .filter((x) => !(x === 'GMA' && !k.gmaPassword));
      const creds: Record<string, Record<string, string>> = {};
      if (upstream.includes('GMA')) creds.GMA = { password: k.gmaPassword };
      try {
        const r = await httpPostJson('https://spothole.app/api/v3/spot', {
          spot: {
            dx_call: sp.myCall, de_call: sp.myCall, freq: Math.round(sp.freqHz), mode: sp.mode,
            time: Math.floor(Date.now() / 1000), comment: sp.comment, activities: sigs,
            activity_refs: rest.map((a) => ({ activity: a.sig, id: a.ref })),
          },
          handling: { upstream_providers: upstream, upstream_credentials: creds },
        }, { 'X-API-Key': k.spotholeKey });
        results.push({ target: label, ok: r.status === 201 || r.status === 200, message: r.status < 300 ? `Spotted via Spothole${upstream.length ? ` → ${upstream.join(', ')}` : ''}` : `HTTP ${r.status}: ${short(r.text)}` });
      } catch (e) { results.push({ target: label, ok: false, message: (e as Error).message, network: true, acts: rest }); }
    }
  }
  // Spotted Ham: one more board, on top of the program's own spot (not when re-sending queued spots: acts empty).
  if (k.spottedHamOn && k.spottedHamKey) results.push(await spotOnSpottedHam(sp, k.spottedHamKey));
  return results;
}

// ---- Offline queue: spots that couldn't be sent (no signal) go out when the network comes back ----
const QKEY = 'ditdahdeck.spotQueue.v1';
interface Queued { sp: SelfSpot; at: number }
const readQ = (): Queued[] => { try { return JSON.parse(localStorage.getItem(QKEY) ?? '[]'); } catch { return []; } };
const writeQ = (q: Queued[]) => { try { localStorage.setItem(QKEY, JSON.stringify(q)); } catch { /* ignore */ } };
export const queuedSpots = () => readQ().length;

/** Queue the parts of a spot that failed for lack of network. Returns how many targets were queued. */
export function queueFailed(sp: SelfSpot, results: SpotResult[], at = Date.now()): number {
  const acts = results.filter((r) => r.network && r.acts).flatMap((r) => r.acts!);
  if (!acts.length) return 0;
  writeQ([...readQ(), { sp: { ...sp, activations: acts }, at }]);
  return acts.length;
}

/** Try to send queued spots. Spots older than 20 minutes are dropped: the frequency is probably stale. */
export async function flushQueue(k: SpotKeys): Promise<SpotResult[]> {
  const q = readQ().filter((x) => Date.now() - x.at < 20 * 60_000);
  writeQ([]);
  const out: SpotResult[] = [];
  for (const item of q) {
    const r = await sendSelfSpots({ ...item.sp, comment: item.sp.comment }, k);
    out.push(...r);
    queueFailed(item.sp, r, item.at);
  }
  return out;
}
