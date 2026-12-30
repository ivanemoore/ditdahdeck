// Operating events: a set of special-event callsigns over a date range, with a goal (e.g. work 12 of them).
import type { Qso } from './log/qso';

export interface EventDef {
  id: string;
  name: string;
  emoji: string;
  start: string;   // YYYY-MM-DD (UTC)
  end: string;     // YYYY-MM-DD (UTC), inclusive
  calls: string[]; // exact calls or patterns with * (e.g. K2*, W1AW/*). A call listed twice needs two contacts.
  bonus?: string[]; // bonus stations: count toward "plus" awards, not the main goal
  goal: number;    // stations needed for the certificate (0 = all)
  enabled: boolean;
  alert: boolean;  // alert when one of its stations is spotted
  note: string;
}

const y = new Date().getUTCFullYear();
const id = () => Math.random().toString(36).slice(2, 9);

/** Starting points. The station lists change every year, so check the event's own page and edit them. */
export const EVENT_TEMPLATES: Omit<EventDef, 'id'>[] = [
  { name: '12 Days of Christmas', emoji: '🎄', start: `${y}-12-14`, end: `${y}-12-25`, goal: 12, enabled: true, alert: true,
    calls: ['W2P', 'W2T', 'W2F', 'W2C', 'W2R', 'W2G', 'W2S', 'W2M', 'W2L', 'K2L', 'K2P', 'W2D'], bonus: ['VA2XMS', 'GB12XMAS'],
    note: 'Partridge (W2P) to 12 Drummers (W2D). 1 for a certificate, all 12 for a Clean Sweep, 12 + a bonus for Clean Sweep Plus. Organiser K2RYD on QRZ; certificates after Jan 31.' },
  { name: 'Bigfoot (Sasquatch Awareness)', emoji: '👣', start: `${y}-10-13`, end: `${y}-10-21`, goal: 7, enabled: true, alert: true,
    calls: ['W7B', 'W7I', 'W7G', 'W7F', 'W7O', 'W7O', 'W7T'], bonus: ['W4S'],
    note: 'Spell BIGFOOT: W7O counts twice (two contacts on a different band, mode or day). W4S is the bonus "Skunk Ape". Radio Club of Tacoma (W7DK); check the dates each year.' },
  { name: '13 Colonies', emoji: '🇺🇸', start: `${y}-07-01`, end: `${y}-07-06`, goal: 13, enabled: true, alert: true,
    calls: ['K2A', 'K2B', 'K2C', 'K2D', 'K2E', 'K2F', 'K2G', 'K2H', 'K2I', 'K2J', 'K2K', 'K2L', 'K2M'], bonus: ['WM3PEN', 'GB13COL', 'TM13COL'],
    note: 'Thirteen colony stations plus bonus stations.' },
  { name: 'W7P Pluto', emoji: '🪐', start: `${y}-02-13`, end: `${y}-02-21`, goal: 1, enabled: true, alert: true,
    calls: ['W7P'], bonus: ['W7P/0'],
    note: 'Pluto discovery countdown from Lowell Observatory, Flagstaff (NADXA), 9 days each February through 2030. Work W7P once a year for the 10-year Clean Sweep; W7P/0 (N3PDT) can fill a missed year. Try 7.290, 14.090, 14.290, 21.290 MHz.' },
  { name: 'Route 66 On The Air', emoji: '🛣️', start: `${y}-09-11`, end: `${y}-09-19`, goal: 22, enabled: true, alert: true,
    calls: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c) => `W6${c}`),
    note: 'Citrus Belt ARC (w6jbt.org): about 22 stations with 1×1 W6 calls along Route 66, Santa Monica to Chicago. The list covers W6A–W6Z since the exact calls change each year. Certificate and decals: apply on w6jbt.org after working at least one.' },
  { name: 'W1AW portable (all states)', emoji: '📻', start: `${y}-01-01`, end: `${y}-12-31`, calls: ['W1AW/*'], goal: 50, enabled: false, alert: false, note: '' },
  { name: 'Custom event', emoji: '⭐', start: `${y}-01-01`, end: `${y}-12-31`, calls: [], goal: 0, enabled: true, alert: true, note: '' },
];
export const newEvent = (t: Omit<EventDef, 'id'>): EventDef => ({ ...t, id: id(), calls: [...t.calls], bonus: [...(t.bonus ?? [])] });

/** Fill in station lists for events added from an older template that had none (0.17.0 → 0.17.2). */
export function upgradeEvents(list: EventDef[]): boolean {
  let changed = false;
  for (const e of list) {
    if (e.calls.length) continue;
    const t = /12 days/i.test(e.name) ? EVENT_TEMPLATES[0] : /bigfoot|sasquatch/i.test(e.name) ? EVENT_TEMPLATES[1] : null;
    if (!t) continue;
    const year = e.start.slice(0, 4);
    Object.assign(e, { calls: [...t.calls], bonus: [...(t.bonus ?? [])], goal: t.goal, note: t.note,
      start: `${year}${t.start.slice(4)}`, end: `${year}${t.end.slice(4)}` });
    changed = true;
  }
  return changed;
}

export const eventMatch = (pat: string, call: string) => glob(pat, call);
const glob = (pat: string, call: string) => {
  const p = pat.trim().toUpperCase();
  if (!p) return false;
  if (p.includes('*')) return new RegExp(`^${p.replace(/[.+?^${}()|[\]\\/]/g, '\\$&').replace(/\*/g, '.*')}$`).test(call);
  return call === p || call.split('/').includes(p);
};

export const isActive = (e: EventDef, now = new Date()) => {
  const d = now.toISOString().slice(0, 10);
  return e.enabled && d >= e.start && d <= e.end;
};

/** Events (active ones) this callsign belongs to (main or bonus station). */
export function eventsFor(call: string, events: EventDef[], now = new Date()): EventDef[] {
  const c = call.toUpperCase();
  return events.filter((e) => isActive(e, now) && [...e.calls, ...(e.bonus ?? [])].some((p) => glob(p, c)));
}

export interface EventProgress {
  event: EventDef;
  worked: Map<string, Qso>;     // main stations worked (first contact)
  bonus: Map<string, Qso>;      // bonus stations worked
  needed: number; total: number; count: number; done: boolean;
  contexts: Map<string, Set<string>>;
}

/** Progress inside the event's dates. A call listed n times needs n contacts on different bands, modes or days. */
export function progress(e: EventDef, qsos: Qso[]): EventProgress {
  const worked = new Map<string, Qso>(), bonus = new Map<string, Qso>();
  const contexts = new Map<string, Set<string>>();
  const need = new Map<string, number>();
  for (const p of e.calls) need.set(p.toUpperCase(), (need.get(p.toUpperCase()) ?? 0) + 1);
  for (const q of qsos) {
    const d = q.timeOn.slice(0, 10);
    if (d < e.start || d > e.end) continue;
    const c = q.call.toUpperCase();
    if (e.calls.some((p) => glob(p, c))) {
      if (!worked.has(c)) worked.set(c, q);
      const ctx = contexts.get(c) ?? contexts.set(c, new Set()).get(c)!;
      ctx.add(`${Math.round(q.freqHz / 1e6)}|${q.mode}|${d}`);
    } else if ((e.bonus ?? []).some((p) => glob(p, c)) && !bonus.has(c)) bonus.set(c, q);
  }
  let count = 0;
  for (const [c, ctx] of contexts) count += Math.min(ctx.size, need.get(c) ?? 1); // wildcard matches count once each
  const exact = e.calls.filter((p) => !p.includes('*')).length;
  const total = e.goal || exact || count;
  return { event: e, worked, bonus, contexts, needed: Math.max(0, total - count), total, count, done: total > 0 && count >= total };
}

/** Would working this call (again) still help? Unworked, or a call the event lists twice (W7O) and you have it once. */
export function stillNeeds(pr: EventProgress, call: string): boolean {
  const c = call.toUpperCase();
  if ((pr.event.bonus ?? []).some((p) => glob(p, c))) return !pr.bonus.has(c);
  const times = pr.event.calls.filter((p) => p.toUpperCase() === c).length || 1;
  return (pr.contexts.get(c)?.size ?? 0) < times;
}
/** "3/12 +1" */
export const progressLabel = (pr: EventProgress) => `${pr.count}/${pr.total || '?'}${pr.bonus.size ? ` +${pr.bonus.size}` : ''}`;

/** Your QSOs with an event's stations (main or bonus) inside its dates. */
export function eventQsos(e: EventDef, qsos: Qso[]): Qso[] {
  const pats = [...e.calls, ...(e.bonus ?? [])];
  return qsos.filter((q) => { const d = q.timeOn.slice(0, 10); return d >= e.start && d <= e.end && pats.some((p) => glob(p, q.call.toUpperCase())); });
}
/** Time until an event ends (UTC end of its last day), or until it starts; 0 when it's over. */
export function eventClock(e: EventDef, now = Date.now()): { phase: 'before' | 'on' | 'over'; ms: number } {
  const s = Date.parse(`${e.start}T00:00:00Z`), en = Date.parse(`${e.end}T00:00:00Z`) + 86_400_000;
  return now < s ? { phase: 'before', ms: s - now } : now < en ? { phase: 'on', ms: en - now } : { phase: 'over', ms: 0 };
}
