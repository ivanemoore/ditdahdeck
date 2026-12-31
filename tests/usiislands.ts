// US Islands on Nearby (src/refs/usiislands.ts): USI's Google Earth map (a KMZ) read, kept, and its islands listed
// around a place, closest first, with whether each is qualified. Network mocked; a small KMZ made here.
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { kmzToKml, parseUsiKml, resetUsi, USI_KMZ_URL } from '../src/refs/usiislands';

const g = globalThis as any;
const store = new Map<string, string>();
g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
const pm = (name: string, desc: string, lat: number, lon: number) => `<Placemark><name>${name}</name><description>${desc}</description><Point><coordinates>${lon},${lat},0</coordinates></Point></Placemark>`;
// Near Lake Pleasant, AZ (made-up islands), and one in Maine.
const kml = `<?xml version="1.0"?><kml><Document>${pm('AZ001L', 'Pleasant &amp; Isle', 33.85, -112.27)}${pm('AZ002', 'Unqualified Rock', 33.86, -112.25)}${pm('ME015S', 'Butter', 44.2, -68.9)}${pm('XX', 'bad', 1, 1)}</Document></kml>`;
const list = parseUsiKml(kml);
assert.deepEqual(list.map((x) => `${x.ref}/${x.kind}/${x.name}`), ['AZ001/L/Pleasant & Isle', 'AZ002//Unqualified Rock', 'ME015/S/Butter'], 'islands read: number, kind, name');

/** A one-file zip (as a KMZ is). */
function zip(name: string, text: string): Uint8Array {
  const data = deflateRawSync(Buffer.from(text)), nm = Buffer.from(name);
  const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(text.length, 22); h.writeUInt16LE(nm.length, 26);
  return new Uint8Array(Buffer.concat([h, nm, data]));
}
const kmz = zip('doc.kml', kml);
assert.equal(await kmzToKml(kmz), kml, 'the KML comes out of the KMZ');

let kmzAsked = 0;
g.fetch = async (url: string) => {
  if (url === USI_KMZ_URL) { kmzAsked++; return { ok: true, status: 200, arrayBuffer: async () => kmz.buffer.slice(kmz.byteOffset, kmz.byteOffset + kmz.byteLength) }; }
  return { ok: true, status: 200, json: async () => [], text: async () => '[]' }; // Spothole: nothing with a position for USI
};
// Make it worth a download: more than 100 islands (the list is checked for that).
const many = kml.replace('</Document>', Array.from({ length: 120 }, (_, i) => pm(`TX${String(100 + i)}`, 'Filler', 29 + i / 100, -95)).join('') + '</Document>');
const big = zip('doc.kml', many);
g.fetch = async (url: string) => {
  if (url === USI_KMZ_URL) { kmzAsked++; return { ok: true, status: 200, arrayBuffer: async () => big.buffer.slice(big.byteOffset, big.byteOffset + big.byteLength) }; }
  return { ok: true, status: 200, json: async () => [], text: async () => '[]' };
};
resetUsi();
const { nearbyRefs } = await import('../src/spots/refs');
const near = await nearbyRefs(33.851, -112.268, ['POTA', 'USI']);
const usi = near.filter((r) => r.sig === 'USI');
assert.deepEqual(usi.map((r) => r.ref), ['AZ001', 'AZ002'], `the two Arizona islands, closest first (${usi.map((r) => `${r.ref} ${Math.round(r.distM)} m`).join(', ')})`);
assert.ok(usi[0].likely && /Lake island/.test(usi[0].note) && /Not qualified yet/.test(usi[1].note), 'the nearest is likely here; the unqualified one says so');
assert.ok(store.has('ditdahdeck.usiIslands.v1') && kmzAsked === 1, 'downloaded once and kept on the device');
resetUsi();
await nearbyRefs(33.851, -112.268, ['USI']);
assert.equal(kmzAsked, 1, 'the next time it comes from the device (no download for a month)');
console.log('PASS  USI on Nearby: the island map read and kept, islands around you closest first, qualified or not');
