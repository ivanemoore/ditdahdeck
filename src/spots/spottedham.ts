// Spotted Ham (spottedham.com): self-spots through its spotting API, and its members' spots in the spot list.
// API: POST /api/v1/spot with an "sh_" key (Authorization: Bearer), GET /api/v1/spots (no key needed).
// Its feed asks for a credit link to https://www.spottedham.com/ near the spots, and calls linked to their page.
import { httpGetJson, httpPostJson } from '../platform';
import type { Activation, SelfSpot, SpotResult } from './selfspot';
import type { Spot, SpotSource } from './spots';

export const SPOTTEDHAM_URL = 'https://www.spottedham.com/';
const API = 'https://www.spottedham.com/api/v1';

const POTA_REF = /^[A-Z0-9]{1,4}-\d{4,6}$/i;
const SOTA_REF = /^[A-Z0-9]{1,4}\/[A-Z0-9]{2}-\d{3}$/i;
/** Which program a Spotted Ham ref belongs to ('' = a grid or nothing). */
export function programOfRef(ref: string): string {
  if (POTA_REF.test(ref)) return 'POTA';
  if (SOTA_REF.test(ref)) return 'SOTA';
  return '';
}

/** The spot request for a self-spot. Its API takes one reference, so the others go in the comment (n-fers). */
export function spottedHamBody(sp: SelfSpot): Record<string, unknown> {
  const [first, ...more] = sp.activations as Activation[];
  const extra = more.length ? `Also ${more.map((a) => a.ref).join(' ')}. ` : '';
  const body: Record<string, unknown> = {
    callsign: sp.myCall, frequency: Number((sp.freqHz / 1000).toFixed(1)), mode: sp.mode,
    comment: `${extra}${sp.comment}`.replace(/\s+/g, ' ').trim().slice(0, 120),
    client: 'DitDahDeck',
  };
  if (first) body.ref = first.ref;
  return body;
}

/** Send a self-spot. "updated" and "duplicate" answers count as success (the spot is already on the board). */
export async function spotOnSpottedHam(sp: SelfSpot, key: string): Promise<SpotResult> {
  const target = 'Spotted Ham';
  try {
    const r = await httpPostJson(`${API}/spot`, spottedHamBody(sp), { Authorization: `Bearer ${key}` });
    let j: { ok?: boolean; action?: string; error?: string; fields?: Record<string, string> } = {};
    try { j = JSON.parse(r.text); } catch { /* not JSON */ }
    if (r.status === 200 || r.status === 201) {
      return { target, ok: true, message: j.action === 'duplicate' ? 'Already spotted' : j.action === 'updated' ? 'Spot updated' : /\bQRT\b/i.test(sp.comment) ? 'QRT sent' : 'Spotted' };
    }
    const why = j.error ? `${j.error}${j.fields ? ` (${Object.entries(j.fields).map(([k, v]) => `${k}: ${v}`).join(', ')})` : ''}` : r.text.slice(0, 160);
    const msg = r.status === 401 ? 'Spotted Ham key missing, wrong or revoked'
      : r.status === 403 ? `Spotted Ham key disabled: ${why}`
        : r.status === 429 ? 'Spotted Ham: too many spots, try again in a minute'
          : `HTTP ${r.status}: ${why}`;
    return { target, ok: false, message: msg };
  } catch (e) {
    return { target, ok: false, message: (e as Error).message, network: true, acts: [] };
  }
}

type Raw = Record<string, unknown>;
/** One spot from the feed in DitDahDeck's form. */
export function normalizeSpottedHam(r: Raw): Spot | null {
  const call = String(r.callsign ?? '').toUpperCase();
  const mhz = Number(r.frequency_mhz);
  if (!call || !(mhz > 0)) return null; // VoIP spots (frequency 0) can't be tuned
  const ref = String(r.ref ?? '').trim().toUpperCase();
  const prog = programOfRef(ref);
  const net = r.net_name ? `NET ${String(r.net_name)} ` : '';
  const comment = `${net}${String(r.comment ?? '')}`.trim();
  return {
    id: `sh-${String(r.id ?? `${call}-${mhz}`)}`,
    call, freqHz: Math.round(mhz * 1e6), mode: String(r.mode ?? '').toUpperCase(),
    sig: prog || 'DX', sigs: prog ? [prog] : [],
    refs: prog ? [{ id: ref, sig: prog }] : [],
    time: Date.parse(String(r.spotted_utc ?? '')) || Date.now(),
    comment: comment + (ref && !prog ? ` ${ref}` : ''),
    spotter: String(r.spotter ?? ''), source: 'Spotted Ham', skimmer: false,
    qrt: /\bQRT\b/i.test(comment),
    location: r.qth ? String(r.qth) : undefined,
  };
}

/**
 * Spots from Spotted Ham members and apps. Its POTA, SOTA and cluster spots come from the same places as
 * Spothole's, so only its own (member / api) spots are fetched.
 */
export const spottedHamSource: SpotSource = {
  name: 'Spotted Ham',
  async fetch() {
    const data = await httpGetJson(`${API}/spots?source=member,api&limit=200`) as { ok?: boolean; spots?: Raw[] };
    return (data?.spots ?? []).map(normalizeSpottedHam).filter((s): s is Spot => s !== null);
  },
};
