// WSPRnet: report the WSPR stations we decode, the way WSJT-X does (form POST to wsprnet.org/post/, one spot per
// request; a "wsprstat" report when a cycle decoded nothing, so the receiver still shows as active).
import type { WsprSpot } from '../digi/wsprdec';

export const WSPRNET_URL = 'https://wsprnet.org/post/'; // https: the desktop app only makes https requests

export interface WsprnetMe { call: string; grid: string; version: string }

const mhz = (hz: number) => (hz / 1e6).toFixed(6);
const form = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

/** The request bodies for one two-minute cycle: one per spot, or a single status report when nothing was heard. */
export function wsprnetBodies(me: WsprnetMe, dialHz: number, cycleStartMs: number, spots: WsprSpot[], tx?: { pct: number; dbm: number }): string[] {
  const d = new Date(cycleStartMs);
  const date = d.toISOString().slice(2, 10).replace(/-/g, '');
  const time = d.toISOString().slice(11, 16).replace(':', '');
  const mine = { rcall: me.call.toUpperCase(), rgrid: me.grid.slice(0, 6).toUpperCase(), rqrg: mhz(dialHz), version: me.version, mode: '2' };
  if (!spots.length) {
    return [form({ function: 'wsprstat', rcall: mine.rcall, rgrid: mine.rgrid, rqrg: mine.rqrg, tpct: String(tx?.pct ?? 0), tqrg: mhz(dialHz + 1500), dbm: String(tx?.dbm ?? 0), version: me.version, mode: '2' })];
  }
  const known = spots.filter((s) => s.call); // a Type 3 whose call we haven't heard yet can't be reported
  if (!known.length) return [form({ function: 'wsprstat', rcall: mine.rcall, rgrid: mine.rgrid, rqrg: mine.rqrg, tpct: String(tx?.pct ?? 0), tqrg: mhz(dialHz + 1500), dbm: String(tx?.dbm ?? 0), version: me.version, mode: '2' })];
  return known.map((s) => form({
    function: 'wspr', date, time, sig: String(Math.round(s.snr)), dt: s.dt.toFixed(1), drift: String(Math.round(s.drift)),
    tqrg: mhz(s.freqHz), tcall: s.call, tgrid: s.grid, dbm: String(s.dbm), ...mine,
  }));
}
