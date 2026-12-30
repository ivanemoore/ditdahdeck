// Activate → Nearby: links to each program's page, your history at each reference, and the list's buttons.
import assert from 'node:assert/strict';
import { nearbyHtml, osmUrl, refHistory, refPageUrl } from '../src/ui/actnearby';
import type { Qso } from '../src/log/qso';

assert.equal(refPageUrl('POTA', 'us-4432'), 'https://pota.app/#/park/US-4432');
assert.equal(refPageUrl('SOTA', 'W7A/MN-001'), 'https://www.sotadata.org.uk/en/summit/W7A%2FMN-001');
assert.equal(refPageUrl('WWFF', 'KFF-1234'), 'https://wwff.co/directory/?showRef=KFF-1234');
assert.equal(refPageUrl('HOTA', 'X'), null);
assert.match(osmUrl(33.46, -111.48), /openstreetmap\.org\/\?mlat=33\.46000&mlon=-111\.48000/);

const q = (day: string, acts: { sig: string; ref: string }[] | null, myRef?: string): Qso => ({ timeOn: `${day}T12:00:00Z`, myActs: acts ?? undefined, mySig: myRef ? 'POTA' : undefined, myRef } as unknown as Qso);
const h = refHistory([
  q('2026-12-01', [{ sig: 'POTA', ref: 'US-4432' }]), q('2026-12-01', [{ sig: 'POTA', ref: 'US-4432' }, { sig: 'SOTA', ref: 'W7A/MN-001' }]),
  q('2026-12-20', null, 'US-4432'), q('2026-12-20', [{ sig: 'HOTA', ref: '' }]),
], { 'US-0001': 3, 'US-4432': 1 });
assert.deepEqual(h.get('POTA|US-4432'), { activations: 2, qsos: 3, last: '2026-12-20' }, 'two days, three QSOs');
assert.deepEqual(h.get('SOTA|W7A/MN-001'), { activations: 1, qsos: 1, last: '2026-12-01' });
assert.deepEqual(h.get('POTA|US-0001'), { activations: 3, qsos: 0, last: '' }, 'imported POTA history counts');
assert.equal(h.has('HOTA|'), false);

const list = [
  { sig: 'POTA', ref: 'US-4432', name: 'Lost Dutchman State Park', distM: 2900, likely: false, note: 'Park', lat: 33.46, lon: -111.48 },
  { sig: 'HOTA', ref: 'HOTA-9', name: 'A hut', distM: 400, likely: true, note: '', lat: 33.4, lon: -111.4 },
];
const html = nearbyHtml(list, h, new Set(['POTA|US-4432']), (m) => `${(m / 1000).toFixed(1)} km`, {});
assert.match(html, /Activated 2×, 3 QSOs, last 2026-12-20/);
assert.match(html, /✓ Activating/);
assert.match(html, /data-nact="remove"/, 'an active one can be removed');
assert.match(html, /Not activated by you yet/);
assert.match(html, /pota\.app ↗/);
assert.match(html, /map ↗/, 'no program page: a map link');
assert.match(html, /data-nact="add"/, 'something active: + Add offered');
assert.match(html, /Only this/);
assert.doesNotMatch(nearbyHtml(list, h, new Set(), String, {}), /data-nact="add"/, 'nothing active: no Add');
assert.match(nearbyHtml([], h, new Set(), String, {}), /No references found/);
import { nearbyCurrentHtml } from '../src/ui/actnearby';
const cur = nearbyCurrentHtml([{ sig: 'POTA', ref: 'US-4432' }, { sig: 'SOTA', ref: 'W7A/MN-001' }], (s2, r) => (r === 'US-4432' ? 'Lost Dutchman' : ''), {});
assert.match(cur, /US-4432.*Lost Dutchman.*data-nrm="0".*W7A\/MN-001.*data-nrm="1".*data-ngolog/s);
assert.match(nearbyCurrentHtml([], () => '', {}), /nothing yet/);
console.log('PASS  Activate → Nearby: program links, your history, Activate / Add / Plan');
