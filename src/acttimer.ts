// The activation timer: time on site, the goal for the programs you're activating, and when to nudge a re-spot
// (quiet, your spot gone stale, or the rate dropped). And the "leave by" reminder.
import { ACT_GOALS } from './actfiles';

/** The QSOs that make the activation count: the strictest of the programs you're activating (POTA 10, SOTA 4…). */
export const actGoal = (sigs: string[]) => Math.max(1, ...sigs.map((s) => ACT_GOALS[s] ?? 10));

export interface NudgeIn {
  now: number;
  qsoTimes: number[];          // this activation's QSOs (ms), oldest first
  lastSelfSpot: number;        // ms, 0 = none this session
  myLatestSpot: number | null; // the newest spot of you in the spot list (ms), null = none there
  spotted: boolean;            // spotted this activation at all
}
/** Why to re-spot now, or null. Quiet for 10 min; your newest spot 30 min old or gone; the rate fell to a third. */
export function respotReason(o: NudgeIn): string | null {
  const last = o.qsoTimes[o.qsoTimes.length - 1] ?? 0;
  if (!o.spotted) return 'not spotted yet';
  if (o.now - o.lastSelfSpot < 10 * 60_000) return null; // just spotted
  if (o.now - Math.max(last, o.lastSelfSpot) > 10 * 60_000) return 'quiet for 10 minutes';
  if (o.myLatestSpot === null || o.now - o.myLatestSpot > 30 * 60_000) return o.myLatestSpot === null ? "your spot isn't on the list any more" : 'your spot is over 30 minutes old';
  // The rate: QSOs in the last 10 minutes against the 10-minute average before that (with at least 8 QSOs before).
  const recent = o.qsoTimes.filter((t) => o.now - t <= 10 * 60_000).length;
  const before = o.qsoTimes.filter((t) => o.now - t > 10 * 60_000);
  if (before.length >= 8) {
    const span = Math.max(10 * 60_000, (o.now - 10 * 60_000) - before[0]);
    const avg = before.length / (span / (10 * 60_000));
    if (recent <= avg / 3) return `the rate dropped (${recent} in the last 10 minutes, about ${Math.round(avg)} before)`;
  }
  return null;
}

/** Elapsed as h:mm. */
export const hmm = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

/** The "leave by" time (HH:MM local) as ms today (tomorrow if it's already past by more than 12 hours). */
export function leaveByMs(hhmm: string, now = Date.now()): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const d = new Date(now); d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (d.getTime() < now - 12 * 3_600_000) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/** What the leave-by reminder should say now: 15 minutes before, and at the time (each once). */
export function leaveByStage(at: number, now: number): 'soon' | 'now' | null {
  if (now >= at) return 'now';
  if (at - now <= 15 * 60_000) return 'soon';
  return null;
}
