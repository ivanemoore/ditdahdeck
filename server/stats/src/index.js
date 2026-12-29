// DitDahDeck anonymous usage statistics: a Cloudflare Worker with a D1 database.
//   POST /v1/ping     one report a day from each app that has reporting turned on
//   GET  /v1/summary  totals only, for www.ditdahdeck.com/stats.html
// Nothing here can tell who anyone is: the app sends a random install id (hashed again here with a secret salt),
// no callsign, grid or log contents, and IP addresses are never stored. Countries come from Cloudflare and are only
// shown when at least MIN_GROUP installs share one.
// Setup: server/stats/README.md

export const MIN_GROUP = 5;
const KEEP_DAYS = 90;
const NAME = /^[a-z0-9][a-z0-9.+-]{0,31}$/;
const PLATFORMS = ['mac', 'windows', 'linux', 'android', 'web'];
const FORMS = ['desktop', 'phone', 'tablet'];
const QSOS = ['0', '1-9', '10-49', '50+'];

const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const daysAgo = (n, t = Date.now()) => day(t - n * 86_400_000);
/** QSOs by mode: known-looking mode names only, whole numbers, at most 30 modes and 10,000 QSOs each. */
const modeCounts = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})
  .filter(([k, n]) => NAME.test(k) && Number.isInteger(n) && n > 0).slice(0, 30).map(([k, n]) => [k, Math.min(n, 10_000)]));
const names = (a, max = 60) => (Array.isArray(a) ? [...new Set(a.filter((x) => typeof x === 'string' && NAME.test(x)))].slice(0, max).sort() : []);

/** Check and tidy a report. Returns null for anything that doesn't look like one. */
export function clean(b) {
  if (!b || typeof b !== 'object' || b.v !== 1) return null;
  if (typeof b.id !== 'string' || !/^[0-9a-f-]{32,36}$/i.test(b.id)) return null;
  return {
    id: b.id.toLowerCase(),
    platform: PLATFORMS.includes(b.platform) ? b.platform : 'web',
    form: FORMS.includes(b.form) ? b.form : 'desktop',
    app: typeof b.app === 'string' && /^\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/.test(b.app) ? b.app : 'unknown',
    rig: typeof b.rig === 'string' && NAME.test(b.rig) ? b.rig : 'none',
    data: { features: names(b.features), modes: names(b.modes, 30), setup: names(b.setup, 30), qsos: QSOS.includes(b.qsos) ? b.qsos : '0', qsoModes: modeCounts(b.qsoModes) },
  };
}

async function sha256(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Store one report: one row per install per day; a second report that day adds to the first. */
export async function record(db, r, country, salt, t = Date.now()) {
  const uid = await sha256(`${r.id}|${salt}`);
  const d = day(t);
  const cc = typeof country === 'string' && /^[A-Z]{2}$/.test(country) && country !== 'T1' ? country : 'XX';
  const old = await db.prepare('SELECT data FROM pings WHERE day = ? AND uid = ?').bind(d, uid).first();
  let data = r.data;
  if (old) {
    const o = JSON.parse(old.data);
    const rank = (q) => QSOS.indexOf(q);
    data = {
      features: names([...o.features, ...data.features]), modes: names([...o.modes, ...data.modes], 30), setup: data.setup,
      qsos: rank(data.qsos) > rank(o.qsos) ? data.qsos : o.qsos,
      // Each report counts the QSOs since the one before, so a second report the same day adds to the first.
      qsoModes: Object.fromEntries([...new Set([...Object.keys(o.qsoModes ?? {}), ...Object.keys(data.qsoModes ?? {})])]
        .map((k) => [k, (o.qsoModes?.[k] ?? 0) + (data.qsoModes?.[k] ?? 0)])),
    };
  }
  await db.prepare(`INSERT INTO pings (day, uid, platform, form, app, rig, country, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (day, uid) DO UPDATE SET platform = excluded.platform, form = excluded.form, app = excluded.app, rig = excluded.rig,
    country = excluded.country, data = excluded.data`).bind(d, uid, r.platform, r.form, r.app, r.rig, cc, JSON.stringify(data)).run();
  await db.prepare('INSERT OR IGNORE INTO installs (uid, first_day, platform) VALUES (?, ?, ?)').bind(uid, d, r.platform).run();
}

const countBy = async (db, col, since) => Object.fromEntries((await db.prepare(
  `SELECT ${col} AS k, COUNT(DISTINCT uid) AS n FROM pings WHERE day >= ? GROUP BY ${col} ORDER BY n DESC`).bind(since).all()).results.map((x) => [x.k, x.n]));
const countJson = async (db, field, since) => Object.fromEntries((await db.prepare(
  `SELECT j.value AS k, COUNT(DISTINCT p.uid) AS n FROM pings p, json_each(p.data, '$.${field}') j WHERE p.day >= ? GROUP BY j.value ORDER BY n DESC`).bind(since).all()).results.map((x) => [x.k, x.n]));

/** Hide groups smaller than MIN_GROUP: they are added to "other" so no small group stands out. */
export function grouped(counts, min = MIN_GROUP) {
  const out = {}; let other = 0;
  for (const [k, n] of Object.entries(counts)) if (n >= min && k !== 'XX') out[k] = n; else other += n;
  if (other) out.other = other;
  return out;
}

/** Totals for the website. Nothing per install. */
export async function summary(db, t = Date.now()) {
  const today = day(t), d7 = daysAgo(6, t), d30 = daysAgo(29, t);
  const one = async (since) => (await db.prepare('SELECT COUNT(DISTINCT uid) AS n FROM pings WHERE day >= ?').bind(since).first()).n;
  const daily = (await db.prepare('SELECT day, platform, n FROM daily WHERE day >= ? ORDER BY day').bind(daysAgo(365, t)).all()).results;
  const live = (await db.prepare('SELECT day, platform, COUNT(*) AS n FROM pings WHERE day > COALESCE((SELECT MAX(day) FROM daily), \'\') GROUP BY day, platform').all()).results;
  const series = {};
  for (const x of [...daily, ...live]) (series[x.day] ??= {})[x.platform] = x.n;
  const month = await one(d30);
  return {
    generated: new Date(t).toISOString(),
    minGroup: MIN_GROUP,
    active: { day: await one(today), week: await one(d7), month },
    allTime: (await db.prepare('SELECT COUNT(*) AS n FROM installs').first()).n,
    daily: Object.entries(series).sort(([a], [b]) => a.localeCompare(b)).map(([d, p]) => ({ day: d, ...p })),
    // The rest: installs seen in the last 30 days.
    platforms: await countBy(db, 'platform', d30),
    forms: await countBy(db, 'form', d30),
    versions: grouped(await countBy(db, 'app', d30), 1),
    rigs: grouped(await countBy(db, 'rig', d30), 1),
    countries: grouped(await countBy(db, 'country', d30)),
    features: grouped(await countJson(db, 'features', d30), 1),
    modes: grouped(await countJson(db, 'modes', d30), 1),
    setup: grouped(await countJson(db, 'setup', d30), 1),
    qsos: await countBy(db, "json_extract(data, '$.qsos')", d30),
    // QSOs logged in each mode in the last 30 days, all installs together (from beta.8 on).
    qsoModes: Object.fromEntries((await db.prepare(
      `SELECT j.key AS k, SUM(j.value) AS n FROM pings p, json_each(p.data, '$.qsoModes') j WHERE p.day >= ? GROUP BY j.key ORDER BY n DESC`).bind(d30).all()).results.map((x) => [x.k, x.n])),
  };
}

/** Daily job: keep yesterday's counts, delete old pings. */
export async function rollup(db, t = Date.now()) {
  await db.prepare('INSERT OR REPLACE INTO daily (day, platform, n) SELECT day, platform, COUNT(*) FROM pings WHERE day < ? AND day >= ? GROUP BY day, platform')
    .bind(day(t), daysAgo(KEEP_DAYS, t)).run();
  await db.prepare('DELETE FROM pings WHERE day < ?').bind(daysAgo(KEEP_DAYS, t)).run();
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...CORS, ...extra } });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === '/v1/ping' && req.method === 'POST') {
      const text = await req.text();
      if (text.length > 4000) return json({ error: 'too big' }, 413);
      let body; try { body = JSON.parse(text); } catch { return json({ error: 'not JSON' }, 400); }
      const r = clean(body);
      if (!r) return json({ error: 'not a report' }, 400);
      await record(env.DB, r, req.cf?.country, env.SALT ?? '');
      return json({ ok: true });
    }
    if (url.pathname === '/v1/summary' && req.method === 'GET') {
      const cache = caches.default, key = new Request(url.origin + '/v1/summary');
      const hit = await cache.match(key);
      if (hit) return hit;
      const res = json(await summary(env.DB), 200, { 'Cache-Control': 'public, max-age=900' });
      ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    }
    return json({ error: 'not found' }, 404);
  },
  async scheduled(_ev, env) { await rollup(env.DB); },
};
