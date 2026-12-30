// Event and contest wrap-up: the first time DitDahDeck opens after an event or contest you made QSOs in has ended, a
// window with how it went (QSOs, bands, modes, places, goal, best hour, compared with last time), a picture to share,
// and the log it needs: Cabrillo for contests, ADIF for events, with where and by when to send it. Shown once per run
// (only with QSOs in it), kept afterwards (Calendar → the run → Wrap-up…), with a reminder while the log isn't sent.
import { contestQsos, entriesBetween, qsosDuring, runsOf, type CalEntry } from '../calendar';
import { eventQsos, progress, progressLabel, type EventDef } from '../events';
import type { Qso } from '../log/qso';
import { wrapLines, wrapStats } from '../wrapup';

export interface WrapupDeps {
  qsos: () => Qso[];
  events: () => EventDef[];
  /** Off in Settings → Spots & alerts → Events (all events and contests). */
  enabled: () => boolean;
  countryOf: (call: string) => number | null;
  cabrillo: (list: Qso[], e: CalEntry) => void;
  saveAdif: (list: Qso[], name: string) => void;
  flash: (msg: string, warn?: boolean) => void;
}
const KEY = 'ditdahdeck.wrapups.v1';
interface Seen { shown?: number; hide?: boolean; sent?: boolean; reminded?: number }
const load = (): Record<string, Seen> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
const store = (m: Record<string, Seen>) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* full */ } };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const DAY = 86_400_000;

/** The QSOs that count for a run: an Event's stations, a contest's modes, or everything during it. */
export function runQsos(e: CalEntry, all: Qso[]): Qso[] {
  if (e.event) return eventQsos(e.event, all);
  if (e.def?.calls?.length) return qsosDuring(e, all).filter((q) => e.def!.calls!.some((c) => q.call.toUpperCase() === c || q.call.toUpperCase().split('/').includes(c)));
  if (e.def?.cabrillo) return contestQsos(e, all);
  return [];
}

/** Runs that ended in the last two weeks, that you made QSOs in, not shown yet (and not turned off). */
export function dueWrapups(all: Qso[], events: EventDef[], seen: Record<string, Seen>, now = Date.now()): CalEntry[] {
  return entriesBetween(new Date(now - 14 * DAY), new Date(now), events)
    .filter((e) => e.end.getTime() <= now && e.kind !== 'sprint' && !seen[e.key]?.shown && !seen[e.key]?.hide && !(e.def && seen[`def:${e.def.id}`]?.hide))
    .filter((e) => runQsos(e, all).length > 0);
}

export function initWrapup(d: WrapupDeps) {
  /** The same contest or event the time before (a year earlier, or the previous running). */
  function lastTime(e: CalEntry, all: Qso[]): number | null {
    if (!e.def) return null;
    const prev = runsOf(e.def, new Date(e.start.getTime() - 400 * DAY), new Date(e.start.getTime() - DAY)).filter((r) => r.end <= e.start).at(-1);
    if (!prev) return null;
    const n = runQsos(prev, all).length;
    return n || null;
  }

  function picture(e: CalEntry, lines: string[]) {
    const c = document.createElement('canvas');
    c.width = 1000; c.height = 140 + lines.length * 46;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0d1217'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#77dce9'; g.font = 'bold 40px system-ui, sans-serif'; g.fillText(e.name, 40, 70);
    g.fillStyle = '#e6edf3'; g.font = '28px system-ui, sans-serif';
    lines.forEach((l, i) => g.fillText(l, 40, 130 + i * 46));
    g.fillStyle = '#8b9bab'; g.font = '20px system-ui, sans-serif'; g.fillText('DitDahDeck', c.width - 160, c.height - 20);
    c.toBlob(async (blob) => {
      if (!blob) return;
      const name = `${e.name.replace(/[^\w\- ]+/g, '').trim()} ${e.start.getUTCFullYear()}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: e.name }); return; } catch { /* cancelled: save instead */ } }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      d.flash(`Saved ${name}`);
    }, 'image/png');
  }

  function open(e: CalEntry) {
    const all = d.qsos();
    const list = runQsos(e, all);
    const s = wrapStats(list, d.countryOf);
    const lines = wrapLines(s);
    const prev = lastTime(e, all);
    if (prev) lines.push(`Last time: ${prev} QSO${prev === 1 ? '' : 's'}${s.qsos > prev ? ` (${s.qsos - prev} more this time)` : ''}`);
    let goal = '';
    if (e.event) { const pr = progress(e.event, all); goal = `${progressLabel(pr)} stations${pr.done ? ' ✓ goal reached' : pr.total ? `, ${pr.needed} short of the goal` : ''}`; }
    if (goal) lines.splice(1, 0, `Goal: ${goal}`);
    const seen = load();
    const st = seen[e.key] ?? {};
    const c = e.def;
    const contest = !!c?.cabrillo;
    const dlg = document.createElement('dialog');
    dlg.className = 'deskdlg wrapdlg';
    dlg.innerHTML = `<form method="dialog">
      <h2>${esc(e.name)} <span class="hint">is over</span></h2>
      <div class="wraplines">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
      <div class="row"><button type="button" class="sm" data-k="pic">Save a picture to share</button></div>
      <h3>The log</h3>
      ${c?.submit ? `<p>${esc(c.submit)}</p>` : e.event?.note ? `<p class="hint">${esc(e.event.note)}</p>` : '<p class="hint">Check the event\'s page for whether it wants logs, and where.</p>'}
      <div class="row">
        ${contest ? `<button type="button" class="sm primary" data-k="cab">Cabrillo log… (${list.length} QSO${list.length === 1 ? '' : 's'})</button>` : ''}
        <button type="button" class="sm${contest ? '' : ' primary'}" data-k="adif">ADIF file (${list.length} QSO${list.length === 1 ? '' : 's'})</button>
        ${c?.url ? `<a class="btn sm" href="${esc(c.url)}" target="_blank" rel="noopener">Where to send it</a>` : ''}
      </div>
      <label class="ck"><input type="checkbox" data-k="sent" ${st.sent ? 'checked' : ''} /> I've sent the log (no more reminders)</label>
      <label class="ck"><input type="checkbox" data-k="hide" ${c && seen[`def:${c.id}`]?.hide ? 'checked' : ''} /> Don't show a wrap-up for ${esc(c ? c.name : 'this one')} again</label>
      <p class="hint">All wrap-ups can be turned off in Settings → Spots & alerts → Events. Open this again from the Calendar.</p>
      <div class="row" style="justify-content:flex-end"><button value="ok" class="primary">Done</button></div></form>`;
    document.body.append(dlg);
    dlg.addEventListener('click', (ev) => {
      const k = (ev.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k;
      if (k === 'pic') picture(e, lines);
      else if (k === 'cab') d.cabrillo(list, e);
      else if (k === 'adif') d.saveAdif(list, `${e.name.replace(/[^\w\- ]+/g, '').trim()} ${e.start.getUTCFullYear()}.adi`);
    });
    dlg.addEventListener('change', (ev) => {
      const t = ev.target as HTMLInputElement, k = t.dataset.k;
      const m = load();
      if (k === 'sent') m[e.key] = { ...m[e.key], sent: t.checked };
      if (k === 'hide') { if (c) m[`def:${c.id}`] = { ...m[`def:${c.id}`], hide: t.checked }; else m[e.key] = { ...m[e.key], hide: t.checked }; }
      store(m);
    });
    dlg.addEventListener('close', () => dlg.remove(), { once: true });
    seen[e.key] = { ...st, shown: Date.now() };
    store(seen);
    dlg.showModal();
  }

  /** At start-up: a wrap-up that's due, or (once a week) a reminder that a contest log hasn't been sent. */
  function check() {
    if (!d.enabled()) return;
    const all = d.qsos(), seen = load();
    const due = dueWrapups(all, d.events(), seen);
    if (due.length) { open(due[0]); return; }
    const now = Date.now();
    const pending = entriesBetween(new Date(now - 30 * DAY), new Date(now), d.events())
      .find((e) => e.def?.cabrillo && e.end.getTime() <= now && seen[e.key]?.shown && !seen[e.key]?.sent && !seen[e.key]?.hide && now - (seen[e.key]?.reminded ?? seen[e.key]?.shown ?? 0) > 7 * DAY);
    if (pending) {
      seen[pending.key] = { ...seen[pending.key], reminded: now }; store(seen);
      d.flash(`Reminder: the ${pending.name} log isn't sent yet (Calendar → ${pending.name} → Wrap-up…). ${pending.def?.submit ?? ''}`.trim());
    }
  }
  return { open, check };
}
