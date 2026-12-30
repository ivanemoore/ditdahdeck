// IARU regions: the region from the grid, and in each region every digital frequency DitDahDeck tunes to is inside
// that region's band, and the narrow-band modes stay out of the HF phone segments (on 6 m digital is above 50.1).
import assert from 'node:assert/strict';
import { allocation, applyRegion, regionFor, regionOfGrid, type Region } from '../src/region';
import { BANDS, bandOf, CW_SEGMENTS, FT4_FREQS, FT8_FREQS, inPhoneSegment, OTHER_FREQS } from '../src/bands';
import { WSPR_DIALS } from '../src/digi/wspr';

const R: [string, Region][] = [
  ['DM43cf', 2], ['FN31', 2], ['BP51', 2], ['GG66', 2], ['FF46', 2], ['BL11', 2], // Arizona, Connecticut, Alaska, Brazil, Chile, Hawaii
  ['IO91', 1], ['JO62', 1], ['KP20', 1], ['JN45', 1], ['KG33', 1], ['KO85', 1], ['LL56', 1], ['MN83', 1], ['KM72', 1], // UK, Berlin, Helsinki, Italy, Johannesburg, Moscow, Qatar, Almaty, Israel
  ['PM95', 3], ['QF56', 3], ['OL72', 3], ['MK82', 3], ['RF73', 3], ['LM55', 3], ['ON80', 3], // Tokyo, Sydney, Hong Kong, India, NZ, Tehran, Beijing
];
for (const [g, r] of R) assert.equal(regionOfGrid(g), r, `${g} is Region ${r}`);
assert.equal(regionOfGrid(''), null);
assert.equal(regionFor({ myGrid: 'IO91' }), 1);
assert.equal(regionFor({ myGrid: 'IO91', region: 2 }), 2, 'Settings overrides the grid');
assert.equal(regionFor({ myGrid: '' }), 2, 'no grid: Region 2');

// Checked for Regions 1 and 3, whose band plans keep these modes out of the phone parts. JS8, like FT8, sits on the same frequencies worldwide (7.078 is in Region 1's all-mode part of 40 m, as JS8Call has it).
const PHONEISH = ['PSK', 'RTTY', 'OLIVIA', 'HELL'];
for (const r of [1, 2, 3] as Region[]) {
  applyRegion(r);
  const inBand = (hz: number, what: string, top = 3000) => { const b = bandOf(hz), a = b && allocation(b.name); assert.ok(a && hz >= a.lo && hz + top <= a.hi, `Region ${r}: ${what} ${hz} inside a band`); };
  for (const [b, hz] of Object.entries(FT8_FREQS)) inBand(hz, `FT8 ${b} m`);
  for (const [b, hz] of Object.entries(FT4_FREQS)) inBand(hz, `FT4 ${b} m`);
  for (const [b, hz] of Object.entries(WSPR_DIALS)) inBand(hz + 1400, `WSPR ${b} m`, 200);
  for (const [m, t] of Object.entries(OTHER_FREQS)) for (const [b, hz] of Object.entries(t.dials)) {
    inBand(hz, `${m} ${b} m`);
    if (r !== 2 && PHONEISH.includes(m) && b !== '60' && b !== '6') assert.ok(!inPhoneSegment(hz + t.audioHz), `Region ${r}: ${m} ${b} m (${hz}) is below the phone segment`);
  }
  for (const b of BANDS) { const a = allocation(b.name); if (a) assert.ok(b.start >= a.lo && b.start <= a.hi, `Region ${r}: ${b.name} m starts inside the band`); }
  for (const [b, c] of Object.entries(CW_SEGMENTS)) { const band = allocation(b)!; assert.ok(c.lo >= band.lo && c.hi <= band.hi && c.start >= c.lo && c.start <= c.hi, `Region ${r}: CW ${b} m inside the band`); }
}
// Spot checks.
applyRegion(1);
assert.equal(OTHER_FREQS.RTTY.dials['40'], 7_043_000); assert.equal(OTHER_FREQS.PSK.dials['40'], 7_040_000);
assert.equal(allocation('40')!.hi, 7_200_000); assert.equal(allocation('1.25'), null);
// A US spot on 7.250 still has a band in Europe (only where you may transmit changes).
assert.equal(bandOf(7_250_000)?.name, '40');
applyRegion(3); assert.equal(FT4_FREQS['80'], 3_568_000);
applyRegion(2);
assert.equal(OTHER_FREQS.RTTY.dials['40'], 7_080_000); assert.equal(FT4_FREQS['80'], 3_575_000);
assert.equal(allocation('40')!.hi, 7_300_000); assert.equal(WSPR_DIALS['60'], 5_364_700);
console.log('PASS  IARU regions: from the grid, and every digital frequency inside the region\'s band and below phone');
