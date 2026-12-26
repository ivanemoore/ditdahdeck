// Radio control check: change each Rig control once, ask whether the radio followed, and put it back.
// Some radios answer "OK" to a CAT command and ignore it (the G90's split and compressor), which only someone looking
// at the radio can see; this turns that into a radio report.
import type { RigControl } from './types';

export type CheckAnswer = 'yes' | 'no' | 'skip' | 'refused';
export interface CheckResult { id: string; label: string; group: string; tried: string; answer: CheckAnswer; note?: string }

/** Controls worth checking: everything but one-shot buttons (clear RIT and the like). */
export const checkable = (cs: RigControl[]) => cs.filter((c) => c.kind !== 'button');

/** A test value clearly different from the current one (the control's other state, another option, the other end). */
export function testValue(c: RigControl, cur: number | undefined): number | null {
  if (c.kind === 'toggle') return cur ? 0 : 1;
  if (c.kind === 'select') {
    const opts = c.options ?? [];
    if (opts.length < 2) return null;
    const i = opts.findIndex((o) => o.v === cur);
    return opts[i < 0 ? 1 : (i + 1) % opts.length].v;
  }
  if (c.kind === 'range' && c.min !== undefined && c.max !== undefined) {
    const span = c.max - c.min, step = c.step ?? 1;
    const mid = c.min + span / 2;
    const raw = cur === undefined || cur <= mid ? c.min + span * 0.75 : c.min + span * 0.25;
    return Math.min(c.max, Math.max(c.min, Math.round(raw / step) * step));
  }
  return null;
}

/** How a value reads on screen: "on", "Fast", "750 Hz". */
export function valueText(c: RigControl, v: number | undefined): string {
  if (v === undefined) return 'unknown';
  if (c.kind === 'toggle') return v ? 'on' : 'off';
  if (c.kind === 'select') return c.options?.find((o) => o.v === v)?.label ?? String(v);
  return `${v}${c.unit ? ` ${c.unit}` : ''}`;
}

const WORD: Record<CheckAnswer, string> = { yes: 'works', no: 'radio said OK but did not change', skip: 'not checked', refused: 'radio refused' };

/** Plain-text results for the radio report (and the clipboard). */
export function reportText(radio: string, mode: string, results: CheckResult[], version = ''): string {
  const lines = [`Rig control check: ${radio}${version ? `, DitDahDeck ${version}` : ''}, radio in ${mode}`];
  for (const r of results) lines.push(`- ${r.group} / ${r.label} (set ${r.tried}): ${WORD[r.answer]}${r.note ? ` (${r.note})` : ''}`);
  const bad = results.filter((r) => r.answer === 'no' || r.answer === 'refused').length;
  lines.push(bad ? `${bad} control${bad === 1 ? '' : 's'} didn't work.` : 'Every checked control worked.');
  return lines.join('\n');
}

/** The GitHub radio report form, filled in (issue forms take field values from the address). */
export function reportUrl(base: string, radio: string, text: string): string {
  const u = new URL(base);
  u.searchParams.set('radio', radio);
  u.searchParams.set('notes', text.slice(0, 6000));
  u.searchParams.set('title', `Radio report: ${radio}`);
  return u.toString();
}
