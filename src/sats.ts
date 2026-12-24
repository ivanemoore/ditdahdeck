// FM amateur satellites: passes over you and the Doppler-shifted frequencies to dial in by hand (a handheld with
// no CAT). Orbits come from CelesTrak's amateur list (TLEs), worked out with SGP4 (satellite.js).
import * as sat from 'satellite.js';

/** FM satellites people work with a handheld. Frequencies change; check AMSAT's status page before a pass. */
export const FM_SATS: { match: RegExp; name: string; upHz: number; downHz: number; tone?: string }[] = [
  { match: /^ISS \(ZARYA\)/, name: 'ISS', upHz: 145_990_000, downHz: 437_800_000, tone: '67.0' },
  { match: /\(SO-50\)/, name: 'SO-50', upHz: 145_850_000, downHz: 436_795_000, tone: '67.0' },
  { match: /\(AO-27\)/, name: 'AO-27', upHz: 145_850_000, downHz: 436_795_000 },
  { match: /^LILACSAT-2/, name: 'LilacSat-2', upHz: 144_350_000, downHz: 437_200_000 },
];

export interface Tle { name: string; l1: string; l2: string }
export function parseTles(text: string): Tle[] {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
  const out: Tle[] = [];
  for (let i = 0; i + 2 < lines.length + 1; i++) {
    if (lines[i + 1]?.startsWith('1 ') && lines[i + 2]?.startsWith('2 ')) { out.push({ name: lines[i].trim(), l1: lines[i + 1], l2: lines[i + 2] }); i += 2; }
  }
  return out;
}

export interface Look { az: number; el: number; rangeKm: number }
const deg = (r: number) => (r * 180) / Math.PI;

/** Where a satellite is seen from (lat, lon in degrees, height km) at a time. */
export function lookAt(satrec: sat.SatRec, lat: number, lon: number, t: Date, altKm = 0.4): Look | null {
  const pv = sat.propagate(satrec, t);
  if (!pv || !pv.position || typeof pv.position === 'boolean') return null;
  const gmst = sat.gstime(t);
  const ecf = sat.eciToEcf(pv.position as sat.EciVec3<number>, gmst);
  const obs = { latitude: (lat * Math.PI) / 180, longitude: (lon * Math.PI) / 180, height: altKm };
  const la = sat.ecfToLookAngles(obs, ecf);
  return { az: (deg(la.azimuth) + 360) % 360, el: deg(la.elevation), rangeKm: la.rangeSat };
}

export interface Pass { sat: string; aos: Date; tca: Date; los: Date; maxEl: number; aosAz: number; losAz: number }

/** Passes in the next `hours` that climb above `minEl` degrees. */
export function findPasses(satrec: sat.SatRec, name: string, lat: number, lon: number, from: Date, hours = 24, minEl = 10): Pass[] {
  const out: Pass[] = [];
  const stepMs = 30_000;
  let inPass: { aos: Date; aosAz: number; maxEl: number; tca: Date } | null = null;
  let prev: Look | null = null;
  for (let t = from.getTime(); t < from.getTime() + hours * 3600_000; t += stepMs) {
    const d = new Date(t);
    const l = lookAt(satrec, lat, lon, d);
    if (!l) continue;
    if (l.el > 0 && !inPass) inPass = { aos: d, aosAz: l.az, maxEl: l.el, tca: d };
    if (inPass && l.el > inPass.maxEl) { inPass.maxEl = l.el; inPass.tca = d; }
    if (inPass && l.el <= 0 && prev && prev.el > 0) {
      if (inPass.maxEl >= minEl) out.push({ sat: name, aos: inPass.aos, tca: inPass.tca, los: d, maxEl: Math.round(inPass.maxEl), aosAz: Math.round(inPass.aosAz), losAz: Math.round(l.az) });
      inPass = null;
    }
    prev = l;
  }
  return out;
}

const C_KM_S = 299_792.458;
/** Range rate (km/s, positive = moving away) from the range a second apart. */
export function rangeRate(satrec: sat.SatRec, lat: number, lon: number, t: Date): number | null {
  const a = lookAt(satrec, lat, lon, t), b = lookAt(satrec, lat, lon, new Date(t.getTime() + 1000));
  return a && b ? b.rangeKm - a.rangeKm : null;
}
/** What to dial: the downlink heard lower as the satellite goes away; the uplink sent higher, so it arrives on frequency. */
export function doppler(upHz: number, downHz: number, rrKmS: number): { up: number; down: number } {
  return { down: downHz * (1 - rrKmS / C_KM_S), up: upHz * (1 + rrKmS / C_KM_S) };
}
export const satrecOf = (t: Tle) => sat.twoline2satrec(t.l1, t.l2);
