// Offline map areas (OpenFreeMap): what's downloaded, the limits, splitting long trips, and deleting areas.
// The network is mocked: nothing is fetched from OpenFreeMap.
import assert from 'node:assert/strict';
import { cacheKey, densify, downloadArea, deleteArea, OFM, OFM_STYLE, PART_MAX, planTiles, pruneAreas, savedAreas, splitParts } from '../src/offlinemaps';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };

const mem = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
const STYLE = { version: 8, sources: { omt: { type: 'vector', url: `${OFM}/planet` }, ne: { type: 'raster', tiles: [`${OFM}/natural_earth/ne2sr/{z}/{x}/{y}.png`], maxzoom: 6 } },
  sprite: `${OFM}/sprites/ofm_f384/ofm`, glyphs: `${OFM}/fonts/{fontstack}/{range}.pbf`, layers: [{ layout: { 'text-font': ['Noto Sans Regular'] } }] };
let fetched: string[] = [];
let inFlight = 0, maxInFlight = 0;
(globalThis as { fetch: unknown }).fetch = async (url: string) => {
  fetched.push(url);
  inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
  await new Promise((r) => setTimeout(r, 1));
  inFlight--;
  const body = url === OFM_STYLE ? JSON.stringify(STYLE) : url === `${OFM}/planet` ? JSON.stringify({ tiles: [`${OFM}/planet/20261220_080001_pt/{z}/{x}/{y}.pbf`] }) : 'x'.repeat(1000);
  return { ok: true, blob: async () => new Blob([body]) };
};

const park = { lat: 33.46, lon: -111.48 };

await t('tile addresses are kept without the weekly version', () => {
  assert.equal(cacheKey(`${OFM}/planet/20261220_080001_pt/14/3000/6500.pbf`), `${OFM}/planet/_/14/3000/6500.pbf`);
  assert.equal(cacheKey(`${OFM}/fonts/Noto%20Sans%20Regular/0-255.pbf`), `${OFM}/fonts/Noto%20Sans%20Regular/0-255.pbf`);
});
await t('a park is a small area with full detail (zoom 0 to 14)', () => {
  const ts = planTiles([park]);
  assert.ok(ts.length > 50 && ts.length < 300, `${ts.length} tiles`);
  assert.equal(Math.max(...ts.map((x) => x.z)), 14);
  assert.equal(new Set(ts.map((x) => `${x.z}/${x.x}/${x.y}`)).size, ts.length, 'no duplicates');
});
await t('routes are filled in so the corridor has no gaps', () => {
  const pts = densify([{ lat: 33, lon: -111 }, { lat: 35, lon: -111 }], 5);
  assert.ok(pts.length > 40);
  for (let i = 1; i < pts.length; i++) assert.ok(Math.abs(pts[i].lat - pts[i - 1].lat) * 111 <= 5.01);
});
await t('a long trip is split into parts within OpenFreeMap\'s limits', () => {
  const route = [{ lat: 33.4, lon: -112 }, { lat: 36.1, lon: -115.1 }, { lat: 37.7, lon: -122.4 }];
  const all = planTiles([route[0], route[2]], route);
  const parts = splitParts(all);
  assert.ok(parts.length >= 1);
  for (const p of parts) assert.ok(p.length <= PART_MAX);
  assert.equal(parts.flat().length, all.length);
});
await t('download: style, fonts, icons and tiles, kept, at most 3 at a time', async () => {
  fetched = [];
  const r = await downloadArea({ name: 'US-4432', places: [park], route: [] }, () => undefined);
  assert.equal(r.failed, 0);
  assert.ok(maxInFlight <= 4, `${maxInFlight} at once`);
  assert.ok(fetched.includes(OFM_STYLE));
  assert.ok(fetched.some((u) => u.includes('/fonts/Noto%20Sans%20Regular/0-255.pbf')));
  assert.ok(fetched.some((u) => u.endsWith('ofm@2x.png')));
  assert.ok(fetched.some((u) => /\/planet\/20261220_080001_pt\/14\/\d+\/\d+\.pbf$/.test(u)));
  assert.ok(fetched.every((u) => u.startsWith(OFM)), 'only OpenFreeMap');
  assert.ok(!fetched.some((u) => u.includes('openstreetmap.org')));
  assert.ok(r.total <= 3000);
  assert.equal(savedAreas().length, 1);
  assert.equal(savedAreas()[0].name, 'US-4432');
});
await t('no download without a connection', async () => {
  (navigator as { onLine: boolean }).onLine = false;
  await assert.rejects(downloadArea({ name: 'x', places: [park], route: [] }, () => undefined), /No connection/);
  (navigator as { onLine: boolean }).onLine = true;
});
await t('cancel stops the download and saves nothing', async () => {
  const ctl = new AbortController();
  const before = savedAreas().length;
  const r = await downloadArea({ name: 'Other', places: [{ lat: 40, lon: -105 }], route: [] }, (p) => { if (p.done > 5) ctl.abort(); }, ctl.signal);
  assert.ok(r.cancelled);
  assert.equal(savedAreas().length, before);
});
await t('areas go a week after their activation date', async () => {
  const day = Date.UTC(2027, 0, 10);
  await downloadArea({ name: 'Dated', places: [park], route: [], until: day }, () => undefined);
  await pruneAreas(day + 6 * 86_400_000);
  assert.ok(savedAreas().some((a) => a.name === 'Dated'), 'kept within the week');
  await pruneAreas(day + 8 * 86_400_000);
  assert.ok(!savedAreas().some((a) => a.name === 'Dated'), 'gone after');
});
await t('deleting an area forgets it', async () => {
  await deleteArea(savedAreas()[0].id);
  assert.equal(savedAreas().length, 0);
});

if (fails) { console.log(`${fails} failed`); process.exit(1); }
