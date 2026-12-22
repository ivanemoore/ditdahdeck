// "Still to confirm": for an award (countries, states, grids), the ones you've worked but have no confirmation for,
// with the QSOs that could confirm each. Sorted so the easiest (most QSOs to chase) come first.
import { bandOf } from './bands';
import type { Qso } from './log/qso';

export type NeedAward = 'dxcc' | 'was' | 'grids';
export interface Need { entity: string; qsos: Qso[]; worked: number }

const US = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));

export function entityOf(a: NeedAward, q: Qso, dxccName: (q: Qso) => string | null): string | null {
  if (a === 'was') { const s = q.state?.toUpperCase(); return s && US.has(s) ? s : null; }
  if (a === 'grids') { const g = q.grid?.slice(0, 4).toUpperCase(); return g && /^[A-R]{2}\d\d$/.test(g) ? g : null; }
  return dxccName(q);
}

export function stillToConfirm(a: NeedAward, all: Qso[], confirmed: (q: Qso) => boolean, dxccName: (q: Qso) => string | null, f: { band?: string; mode?: string } = {}): { needs: Need[]; confirmedCount: number; workedCount: number } {
  const by = new Map<string, { qsos: Qso[]; conf: boolean }>();
  for (const q of all) {
    if (f.band && bandOf(q.freqHz)?.name !== f.band) continue;
    if (f.mode && q.mode !== f.mode) continue;
    const e = entityOf(a, q, dxccName);
    if (!e) continue;
    const x = by.get(e) ?? { qsos: [], conf: false };
    x.qsos.push(q);
    if (!x.conf && confirmed(q)) x.conf = true;
    by.set(e, x);
  }
  const needs = [...by].filter(([, x]) => !x.conf).map(([entity, x]) => ({ entity, worked: x.qsos.length, qsos: x.qsos.sort((p, q) => q.timeOn.localeCompare(p.timeOn)) }))
    .sort((p, q) => q.worked - p.worked || p.entity.localeCompare(q.entity));
  return { needs, confirmedCount: [...by.values()].filter((x) => x.conf).length, workedCount: by.size };
}
