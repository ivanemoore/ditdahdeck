// Callsign lookups: QRZ.com (XML), HamQTH (API v2), HamDB and Callook (free, US), Spothole (free, basic).
import { httpRequest } from '../platform';

export type Provider = 'spothole' | 'hamdb' | 'callook' | 'hamqth' | 'qrz' | 'none';
export const PROVIDERS: { id: Provider; label: string; note: string }[] = [
  { id: 'qrz', label: 'QRZ.com', note: 'QRZ account; full details need a QRZ XML Logbook Data subscription' },
  { id: 'hamqth', label: 'HamQTH', note: 'Free HamQTH account (or an hqk_ API key)' },
  { id: 'hamdb', label: 'HamDB', note: 'Free, no account — USA & Canada' },
  { id: 'callook', label: 'Callook', note: 'Free, no account — USA only' },
  { id: 'spothole', label: 'Spothole', note: 'Free, no account — worldwide basics (name, QTH, grid where known)' },
  { id: 'none', label: 'Off', note: '' },
];

export interface CallInfo {
  call: string; name?: string; qth?: string; state?: string; county?: string; country?: string;
  grid?: string; lat?: number; lon?: number; source: string;
  /** Extra details for the callsign page (QRZ gives most of them). */
  licClass?: string; image?: string; address?: string[]; aliases?: string; nickname?: string;
  qslVia?: string; lotw?: boolean; eqsl?: boolean; mail?: boolean;
  gmtOffset?: number; cqZone?: string; ituZone?: string; dxcc?: number; email?: string; url?: string; born?: string;
  /** Looked up with all the details (not an older, short cache entry). */
  full?: boolean;
}
export interface Creds { qrzUser: string; qrzPass: string; hamqthUser: string; hamqthPass: string; hamqthKey: string }
export type LookupResult = { ok: true; info: CallInfo } | { ok: false; notFound?: boolean; error: string };

const AGENT = 'DitDahDeck';
const num = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : undefined; };
const clean = (v: unknown) => { const s = String(v ?? '').trim(); return s && s !== 'NOT_FOUND' ? s : undefined; };
const title = (s?: string) => s && s === s.toUpperCase() ? s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Ii|Iii|Iv)\b/g, (m) => m.toUpperCase()) : s;
/** Tag text from flat XML (QRZ / HamQTH v1 answers are flat). */
export const xmlTag = (xml: string, tag: string) => {
  const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim() : undefined;
};
const join = (...p: (string | undefined)[]) => p.filter(Boolean).join(', ') || undefined;

// ---------- QRZ.com ----------
let qrzKey = '';
async function qrz(call: string, c: Creds, retry = true): Promise<LookupResult> {
  if (!c.qrzUser || !c.qrzPass) return { ok: false, error: 'Set your QRZ.com username and password in Settings' };
  if (!qrzKey) {
    const r = await httpRequest('GET', `https://xmldata.qrz.com/xml/current/?username=${encodeURIComponent(c.qrzUser)};password=${encodeURIComponent(c.qrzPass)};agent=${AGENT}`);
    const key = xmlTag(r.text, 'Key');
    if (!key) return { ok: false, error: `QRZ login failed: ${xmlTag(r.text, 'Error') ?? `HTTP ${r.status}`}` };
    qrzKey = key;
  }
  const r = await httpRequest('GET', `https://xmldata.qrz.com/xml/current/?s=${qrzKey};callsign=${encodeURIComponent(call)}`);
  const err = xmlTag(r.text, 'Error');
  if (!xmlTag(r.text, 'Key')) { qrzKey = ''; if (retry) return qrz(call, c, false); }
  if (!/<Callsign>/i.test(r.text)) {
    return /not found/i.test(err ?? '') ? { ok: false, notFound: true, error: 'Not found on QRZ' } : { ok: false, error: `QRZ: ${err ?? `HTTP ${r.status}`}` };
  }
  const cs = r.text.slice(r.text.search(/<Callsign>/i), r.text.search(/<\/Callsign>/i));
  const fname = xmlTag(cs, 'fname'), lname = xmlTag(cs, 'name');
  const nameFmt = xmlTag(cs, 'name_fmt') ?? xmlTag(cs, 'nickname');
  const state = xmlTag(cs, 'state');
  return { ok: true, info: {
    call: xmlTag(cs, 'call')?.toUpperCase() ?? call, name: nameFmt ?? join(fname, lname)?.replace(', ', ' '),
    qth: join(title(xmlTag(cs, 'addr2')), state), state, county: xmlTag(cs, 'county'), country: xmlTag(cs, 'country') ?? xmlTag(cs, 'land'),
    grid: xmlTag(cs, 'grid'), lat: num(xmlTag(cs, 'lat')), lon: num(xmlTag(cs, 'lon')), source: 'QRZ.com',
    ...qrzExtras(cs),
  } };
}

const QRZ_CLASS: Record<string, string> = { E: 'Amateur Extra', A: 'Advanced', G: 'General', T: 'Technician', N: 'Novice', P: 'Technician Plus' };
const yes = (v?: string) => (v === undefined ? undefined : v === '1' || /^y/i.test(v));
/** The detail fields of a QRZ <Callsign> record. */
export function qrzExtras(cs: string): Partial<CallInfo> {
  const cls = xmlTag(cs, 'class');
  const fname = xmlTag(cs, 'fname'), lname = xmlTag(cs, 'name');
  const line2 = [xmlTag(cs, 'addr2'), [xmlTag(cs, 'state'), xmlTag(cs, 'zip')].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const addr = [[fname, lname].filter(Boolean).join(' '), xmlTag(cs, 'attn'), xmlTag(cs, 'addr1'), line2, xmlTag(cs, 'country')].filter((x): x is string => !!x);
  return {
    licClass: cls ? QRZ_CLASS[cls.toUpperCase()] ?? cls : undefined, image: xmlTag(cs, 'image'), address: addr.length > 1 ? addr : undefined,
    aliases: xmlTag(cs, 'aliases'), nickname: xmlTag(cs, 'nickname'), qslVia: xmlTag(cs, 'qslmgr'),
    lotw: yes(xmlTag(cs, 'lotw')), eqsl: yes(xmlTag(cs, 'eqsl')), mail: yes(xmlTag(cs, 'mqsl')),
    gmtOffset: num(xmlTag(cs, 'GMTOffset')), cqZone: xmlTag(cs, 'cqzone'), ituZone: xmlTag(cs, 'ituzone'),
    dxcc: num(xmlTag(cs, 'dxcc')), email: xmlTag(cs, 'email'), url: xmlTag(cs, 'url'), born: xmlTag(cs, 'born'), full: true,
  };
}

// ---------- HamQTH (API v2) ----------
let hqToken = '';
let hqTokenExp = 0;
/** A HamQTH API v2 bearer: the API key, or a login token from the callsign and password (cached until it expires). */
export async function hamqthBearer(c: Pick<Creds, 'hamqthKey' | 'hamqthUser' | 'hamqthPass'>, fresh = false): Promise<string> {
  if (c.hamqthKey.trim()) return c.hamqthKey.trim();
  if (!c.hamqthUser || !c.hamqthPass) throw new Error('Set your HamQTH login (or API key) in Settings → Accounts → Callsign lookups');
  if (fresh) hqToken = '';
  if (!hqToken || Date.now() > hqTokenExp) {
    const r = await httpRequest('POST', 'https://www.hamqth.com/api/v2/login', { 'Content-Type': 'application/json', Accept: 'application/json' },
      JSON.stringify({ callsign: c.hamqthUser, password: c.hamqthPass }));
    if (r.status !== 200) throw new Error(r.status === 401 ? 'HamQTH: wrong callsign or password' : `HamQTH login: HTTP ${r.status}`);
    const j = JSON.parse(r.text);
    hqToken = j.token; hqTokenExp = Date.now() + (Number(j.expiresIn) || 3600) * 1000 - 60_000;
  }
  return hqToken;
}
async function hamqth(call: string, c: Creds, retry = true): Promise<LookupResult> {
  let auth = c.hamqthKey.trim();
  if (!auth) {
    if (!c.hamqthUser || !c.hamqthPass) return { ok: false, error: 'Set your HamQTH login (or API key) in Settings' };
    if (!hqToken || Date.now() > hqTokenExp) {
      const r = await httpRequest('POST', 'https://www.hamqth.com/api/v2/login', { 'Content-Type': 'application/json', Accept: 'application/json' },
        JSON.stringify({ callsign: c.hamqthUser, password: c.hamqthPass }));
      if (r.status !== 200) return { ok: false, error: r.status === 401 ? 'HamQTH: wrong callsign or password' : `HamQTH login: HTTP ${r.status}` };
      const j = JSON.parse(r.text);
      hqToken = j.token; hqTokenExp = Date.now() + (Number(j.expiresIn) || 3600) * 1000 - 60_000;
    }
    auth = hqToken;
  }
  const r = await httpRequest('GET', `https://www.hamqth.com/api/v2/callbook/${encodeURIComponent(call)}?app=${AGENT}`, { Authorization: `Bearer ${auth}`, Accept: 'application/json' });
  if (r.status === 401 && !c.hamqthKey && retry) { hqToken = ''; return hamqth(call, c, false); }
  if (r.status === 404) return { ok: false, notFound: true, error: 'Not found on HamQTH' };
  if (r.status !== 200) return { ok: false, error: `HamQTH: HTTP ${r.status}` };
  const j = JSON.parse(r.text);
  const state = clean(j.region?.usState);
  return { ok: true, info: {
    call: String(j.callsign ?? call).toUpperCase(), name: clean(j.name) ?? clean(j.address?.name) ?? clean(j.nick),
    qth: clean(j.qth) ?? join(clean(j.address?.city), state), state, county: clean(j.region?.usCounty), country: clean(j.country),
    grid: clean(j.location?.grid), lat: num(j.location?.lat), lon: num(j.location?.lon), source: 'HamQTH',
  } };
}

// ---------- HamDB (US/CA) ----------
async function hamdb(call: string): Promise<LookupResult> {
  const r = await httpRequest('GET', `https://api.hamdb.org/v1/${encodeURIComponent(call)}/json/${AGENT}`);
  const d = JSON.parse(r.text)?.hamdb;
  if (!d || d.messages?.status !== 'OK') return { ok: false, notFound: true, error: 'Not found on HamDB (USA/Canada only)' };
  const c = d.callsign;
  const name = join(clean(c.fname), clean(c.mi), clean(c.name), clean(c.suffix))?.replace(/, /g, ' ');
  return { ok: true, info: {
    call: String(c.call).toUpperCase(), name, qth: join(title(clean(c.addr2)), clean(c.state)), state: clean(c.state), country: clean(c.country),
    grid: clean(c.grid), lat: num(c.lat), lon: num(c.lon), source: 'HamDB',
    licClass: QRZ_CLASS[String(c.class ?? '').toUpperCase()] ?? clean(c.class), full: true,
  } };
}

// ---------- Callook (US) ----------
async function callook(call: string): Promise<LookupResult> {
  const r = await httpRequest('GET', `https://callook.info/${encodeURIComponent(call)}/json`);
  const d = JSON.parse(r.text);
  if (d?.status !== 'VALID') return { ok: false, notFound: true, error: 'Not found on Callook (USA only)' };
  const line2 = String(d.address?.line2 ?? '');
  const m = line2.match(/^(.*),\s*([A-Z]{2})\s+\d{5}/);
  return { ok: true, info: {
    call: String(d.current?.callsign ?? call).toUpperCase(), name: clean(d.name),
    qth: m ? `${title(m[1])}, ${m[2]}` : title(clean(line2)), state: m?.[2], country: 'United States',
    grid: clean(d.location?.gridsquare), lat: num(d.location?.latitude), lon: num(d.location?.longitude), source: 'Callook',
    licClass: clean(d.current?.operClass) ? title(String(d.current.operClass)) : undefined, full: true,
  } };
}

// ---------- Spothole (basic, worldwide) ----------
async function spothole(call: string): Promise<LookupResult> {
  const r = await httpRequest('GET', `https://spothole.app/api/v3/lookup/call?call=${encodeURIComponent(call)}`, { Accept: 'application/json' });
  if (r.status !== 200) return { ok: false, notFound: r.status === 404, error: `Spothole: HTTP ${r.status}` };
  const d = JSON.parse(r.text);
  if (!d?.call) return { ok: false, notFound: true, error: 'Not found' };
  return { ok: true, info: {
    call: String(d.call).toUpperCase(), name: clean(d.name), qth: title(clean(d.qth)), country: clean(d.country),
    grid: clean(d.grid), lat: num(d.latitude), lon: num(d.longitude), source: 'Spothole',
  } };
}

// ---------- Public API with cache ----------
const CACHE_KEY = 'ditdahdeck.callbook.v1';
const TTL = 30 * 86_400_000;
let cache: Record<string, { t: number; info: CallInfo }> = {};
try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}'); } catch { /* none */ }
const persist = () => {
  try {
    const entries = Object.entries(cache).sort((a, b) => b[1].t - a[1].t).slice(0, 800);
    cache = Object.fromEntries(entries);
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch { /* ignore */ }
};
export const clearCallbookSession = () => { qrzKey = ''; hqToken = ''; };

/** Base callsign for lookups: strips /P, /QRP, /M and country prefixes like VE3/ or /7. */
export function baseCall(call: string): string {
  const parts = call.toUpperCase().split('/').filter(Boolean);
  if (!parts.length) return ''; // no call (not set yet, or cleared): '' rather than undefined
  if (parts.length === 1) return parts[0];
  return parts.reduce((a, b) => (b.length > a.length && /\d/.test(b) && /[A-Z]/.test(b) ? b : a), parts[0]);
}

/** What the callbook said about a call, if it's been looked up lately (no network). */
export function cachedCallInfo(call: string): CallInfo | null {
  const hit = cache[baseCall(call)];
  return hit && Date.now() - hit.t < TTL ? hit.info : null;
}

export async function lookupCall(call: string, primary: Provider, fallback: Provider, creds: Creds, useCache = true): Promise<LookupResult> {
  const base = baseCall(call);
  if (!/^[A-Z0-9]{3,}$/.test(base) || !/\d/.test(base)) return { ok: false, error: 'Not a callsign' };
  const hit = cache[base];
  if (useCache && hit && Date.now() - hit.t < TTL) return { ok: true, info: hit.info };
  const run = async (p: Provider): Promise<LookupResult> => {
    try {
      switch (p) {
        case 'qrz': return await qrz(base, creds);
        case 'hamqth': return await hamqth(base, creds);
        case 'hamdb': return await hamdb(base);
        case 'callook': return await callook(base);
        case 'spothole': return await spothole(base);
        default: return { ok: false, error: 'Lookup off' };
      }
    } catch (e) { return { ok: false, error: `${p}: ${(e as Error).message}` }; }
  };
  let res = await run(primary);
  if (!res.ok && fallback !== 'none' && fallback !== primary) {
    const fb = await run(fallback);
    if (fb.ok) res = fb;
  }
  if (res.ok && res.info.grid) res.info.grid = res.info.grid.slice(0, 4).toUpperCase() + res.info.grid.slice(4).toLowerCase();
  if (res.ok) { cache[base] = { t: Date.now(), info: res.info }; persist(); }
  return res;
}
