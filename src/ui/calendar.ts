// Calendar window: contests and operating events by month, week, day, the next few days, or as a list. Click one
// for what it is, its exchange, bands, modes, sign-up and logging, and a link to the official rules.
import { CAL_DEFS, contestQsos, entriesBetween, eventFromRun, inMyEvents, qsosDuring, seriesProgress, type CalEntry, type CalKind, type CalMode } from '../calendar';
import { wrapLines, wrapStats } from '../wrapup';
import { EVENT_TEMPLATES, progress, progressLabel, type EventDef } from '../events';
import type { Qso } from '../log/qso';
import { icon } from './icons';

/** What "ignore" applies to: every running of a contest or event, or one of your own Events. */
export const muteKey = (e: CalEntry) => (e.event ? `mine:${e.event.id}` : e.def?.id ?? e.key);
/** Ignored for the calendar icon (it doesn't go green for these). */
export function mutedKeys(): string[] { try { const m = JSON.parse(localStorage.getItem(KEY) ?? '{}').muted; return Array.isArray(m) ? m : []; } catch { return []; } }

export interface CalendarDeps {
  events: () => EventDef[];
  qsos: () => Qso[];
  /** Add Events (alerts on). */
  addEvents: (events: Omit<EventDef, 'id'>[]) => void;
  /** Put calls on the spot alert (watch) list; returns how many were new. */
  watchCalls: (calls: string[]) => number;
  watched: () => string[];
  openEvents: () => void;
  /** The ignore list changed (the toolbar icon updates). */
  mutedChanged: () => void;
  /** Open the Cabrillo log window for these QSOs. */
  cabrillo: (list: Qso[], e: CalEntry) => void;
  /** The wrap-up window for a finished run you took part in. */
  wrapup?: (e: CalEntry) => void;
  flash: (msg: string, warn?: boolean) => void;
}

type View = 'month' | 'week' | 'day' | 'next' | 'list';
interface CalPrefs { view: View; utc: boolean; kinds: CalKind[]; modes: string[]; muted: string[] }
const KEY = 'ditdahdeck.cal.v1';
const DAY = 86_400_000;
const NEXT_DAYS = 4;
const KIND_LABEL: Record<CalKind, string> = { contest: 'Contests', sprint: 'Weekly sprints', event: 'Events', mine: 'My events' };
const MODE_GROUPS: [string, CalMode[]][] = [['CW', ['CW']], ['Phone', ['SSB', 'FM']], ['Digital', ['RTTY', 'FT8/FT4', 'Digital']]];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function loadPrefs(): CalPrefs {
  const d: CalPrefs = { view: 'month', utc: false, kinds: ['contest', 'event', 'mine'], modes: [], muted: [] };
  // On a phone, start with the list (month cells are too small to read); once you pick a view it's remembered.
  if (window.matchMedia('(max-width: 700px)').matches) d.view = 'list';
  try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return d; }
}

export function initCalendar(d: CalendarDeps) {
  const prefs = loadPrefs();
  const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage off */ } };
  let cursor = new Date();        // the day the view is anchored on
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgCal'; dlg.className = 'caldlg';
  dlg.innerHTML = `<form method="dialog" class="calform">
    <div class="sumhead calhead"><h2>${icon('calendar')} Calendar</h2>
      <div class="calnav"><button type="button" class="sm icob" id="calPrev" aria-label="Back" title="Back">‹</button>
        <button type="button" class="sm" id="calToday">Today</button>
        <button type="button" class="sm icob" id="calNext" aria-label="Forward" title="Forward">›</button>
        <b id="calTitle"></b></div>
      <span class="spacer"></span>
      <div class="seg" id="calViews">${(['month', 'week', 'day', 'next', 'list'] as View[]).map((v) =>
        `<button type="button" class="sm" data-view="${v}">${v === 'next' ? `Next ${NEXT_DAYS} days` : v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>
      <button value="close" class="sm">Close</button></div>
    <div class="calfilt">
      ${(Object.keys(KIND_LABEL) as CalKind[]).map((k) => `<button type="button" class="chip k-${k}" data-kind="${k}">${KIND_LABEL[k]}</button>`).join('')}
      <span class="calsep"></span>
      ${MODE_GROUPS.map(([g]) => `<button type="button" class="chip" data-mode="${g}" title="Only show ${g} (none picked = all modes)">${g}</button>`).join('')}
      <span class="spacer"></span>
      <label class="calutc"><input type="checkbox" id="calUtc" /> UTC times</label>
    </div>
    <div class="calbody" id="calBody"></div>
    <p class="hint calfoot">Dates are worked out from each contest's usual weekend, and the summaries are written from the sponsors' rules. Rules and dates change: always check the official rules before you operate. For many more contests, see the
      <a href="https://www.contestcalendar.com/" target="_blank" rel="noopener">WA7BNM Contest Calendar</a>.</p>
  </form>`;
  const det = document.createElement('dialog');
  det.id = 'dlgCalDet'; det.className = 'caldet';
  document.body.append(dlg, det);
  const body = dlg.querySelector<HTMLElement>('#calBody')!;
  let shown = new Map<string, CalEntry>();

  // ---- time helpers ----
  const pad = (n: number) => String(n).padStart(2, '0');
  const dayStart = (t: Date) => (prefs.utc ? new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())) : new Date(t.getFullYear(), t.getMonth(), t.getDate()));
  const addDays = (t: Date, n: number) => (prefs.utc ? new Date(t.getTime() + n * DAY) : new Date(t.getFullYear(), t.getMonth(), t.getDate() + n));
  const ymd = (t: Date) => (prefs.utc ? t.toISOString().slice(0, 10) : `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`);
  const dow = (t: Date) => (prefs.utc ? t.getUTCDay() : t.getDay());
  const dnum = (t: Date) => (prefs.utc ? t.getUTCDate() : t.getDate());
  const mon = (t: Date) => (prefs.utc ? t.getUTCMonth() : t.getMonth());
  const fmt = (t: Date, o: Intl.DateTimeFormatOptions) => t.toLocaleString(undefined, { ...o, ...(prefs.utc ? { timeZone: 'UTC' } : {}) });
  const hm = (t: Date) => (prefs.utc ? `${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}Z` : fmt(t, { hour: 'numeric', minute: '2-digit' }));
  const utcStr = (t: Date) => `${t.toISOString().slice(11, 16).replace(':', '')}Z ${t.toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })}`;
  const localStr = (t: Date) => t.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const dur = (ms: number) => { const h = Math.round(ms / 3_600_000); return h < 1 ? `${Math.round(ms / 60_000)} min` : h < 72 ? `${h} hour${h === 1 ? '' : 's'}` : `${Math.round(h / 24)} days`; };
  const until = (ms: number) => { const m = Math.round(ms / 60_000); return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };

  /** "11:00 AM – 5:00 PM", or with the days when it runs past midnight: "Fri 3:00 PM – Sun 3:00 PM". */
  const span = (e: CalEntry) => (ymd(e.start) === ymd(new Date(e.end.getTime() - 1)) ? `${hm(e.start)} – ${hm(e.end)}`
    : `${fmt(e.start, { weekday: 'short' })} ${hm(e.start)} – ${fmt(e.end, { weekday: 'short' })} ${hm(e.end)}`);
  // ---- data ----
  const passes = (e: CalEntry) => prefs.kinds.includes(e.kind)
    && (!prefs.modes.length || e.kind === 'mine' || prefs.modes.some((g) => MODE_GROUPS.find(([n]) => n === g)![1].some((m) => e.modes.includes(m))));
  const between = (a: Date, b: Date) => {
    const list = entriesBetween(a, b, d.events()).filter(passes);
    for (const e of list) shown.set(e.key, e);
    return list;
  };
  const onDay = (list: CalEntry[], day: Date) => { const a = day.getTime(), b = addDays(day, 1).getTime(); return list.filter((e) => e.start.getTime() < b && e.end.getTime() > a); };
  const now = () => Date.now();
  const muted = (e: CalEntry) => prefs.muted.includes(muteKey(e));
  const live = (e: CalEntry) => e.start.getTime() <= now() && e.end.getTime() > now();

  const chip = (e: CalEntry, day?: Date) => {
    const cont = day && e.start.getTime() < day.getTime();
    const t = cont ? '…' : hm(e.start);
    return `<button type="button" class="calent k-${e.kind}${live(e) ? ' live' : ''}${e.end.getTime() < now() ? ' past' : ''}" data-ent="${esc(e.key)}" title="${esc(`${e.name}\n${localStr(e.start)} – ${localStr(e.end)}`)}"><span class="calt">${t}</span> ${muted(e) ? '<span class="calmute" title="Ignored for the calendar icon">🔕</span> ' : ''}${esc(e.name)}</button>`;
  };
  const row = (e: CalEntry) => `<button type="button" class="calrow k-${e.kind}${live(e) ? ' live' : ''}${e.end.getTime() < now() ? ' past' : ''}" data-ent="${esc(e.key)}">
      <span class="calrt">${span(e)}${e.end.getTime() - e.start.getTime() >= DAY ? ` <span class="dim">(${dur(e.end.getTime() - e.start.getTime())})</span>` : ''}</span>
      <b>${esc(e.name)}</b>${live(e) ? ' <span class="pill ok">On now</span>' : ''}${muted(e) ? ' <span class="calmute" title="Ignored for the calendar icon">🔕</span>' : ''}
      <span class="calrm">${esc([e.modes.join(', '), e.def?.bands].filter(Boolean).join(' · '))}</span>
      ${e.def?.exchange.length ? `<span class="calrx">Exchange: ${esc(e.def.exchange[0])}</span>` : e.event?.note ? `<span class="calrx">${esc(e.event.note)}</span>` : ''}
    </button>`;

  // ---- views ----
  function render() {
    shown = new Map();
    dlg.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === prefs.view));
    dlg.querySelectorAll<HTMLElement>('[data-kind]').forEach((b) => b.classList.toggle('on', prefs.kinds.includes(b.dataset.kind as CalKind)));
    dlg.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.classList.toggle('on', prefs.modes.includes(b.dataset.mode!)));
    (dlg.querySelector('#calUtc') as HTMLInputElement).checked = prefs.utc;
    const title = dlg.querySelector<HTMLElement>('#calTitle')!;
    const today = ymd(new Date());
    const dayHead = (day: Date) => `<div class="caldh${ymd(day) === today ? ' today' : ''}">${fmt(day, { weekday: 'short', month: 'short', day: 'numeric' })}</div>`;
    if (prefs.view === 'month') {
      const first = prefs.utc ? new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), 1)) : new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const start = addDays(first, -dow(first));
      const end = addDays(start, 42);
      title.textContent = fmt(first, { month: 'long', year: 'numeric' });
      const list = between(start, end);
      const cells: string[] = [];
      for (let i = 0; i < 42; i++) {
        const day = addDays(start, i);
        const items = onDay(list, day);
        const max = 4;
        cells.push(`<div class="calcell${mon(day) !== mon(first) ? ' other' : ''}${ymd(day) === today ? ' today' : ''}">
          <button type="button" class="caldn" data-goday="${ymd(day)}" title="Show this day">${dnum(day)}</button>
          ${items.slice(0, max).map((e) => chip(e, day)).join('')}
          ${items.length > max ? `<button type="button" class="calmore" data-goday="${ymd(day)}">+${items.length - max} more</button>` : ''}</div>`);
      }
      const names = Array.from({ length: 7 }, (_, i) => fmt(addDays(start, i), { weekday: 'short' }));
      body.innerHTML = `<div class="calmonth">${names.map((n) => `<div class="calwd">${n}</div>`).join('')}${cells.join('')}</div>`;
    } else if (prefs.view === 'week' || prefs.view === 'next') {
      const n = prefs.view === 'week' ? 7 : NEXT_DAYS;
      const start = prefs.view === 'week' ? addDays(dayStart(cursor), -dow(cursor)) : dayStart(cursor);
      const end = addDays(start, n);
      title.textContent = `${fmt(start, { month: 'short', day: 'numeric' })} – ${fmt(addDays(end, -1), { month: 'short', day: 'numeric', year: 'numeric' })}`;
      const list = between(start, end);
      body.innerHTML = `<div class="calcols" style="--cols:${n}">${Array.from({ length: n }, (_, i) => {
        const day = addDays(start, i);
        const items = onDay(list, day);
        return `<div class="calcol${ymd(day) === today ? ' today' : ''}">${dayHead(day)}${items.map((e) => chip(e, day)).join('') || '<p class="hint">Nothing listed</p>'}</div>`;
      }).join('')}</div>`;
    } else if (prefs.view === 'day') {
      const start = dayStart(cursor), end = addDays(start, 1);
      title.textContent = fmt(start, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
      const items = between(start, end);
      body.innerHTML = `<div class="callist">${items.map(row).join('') || '<p class="hint pad">Nothing listed on this day.</p>'}</div>`;
    } else {
      const start = dayStart(cursor), end = addDays(start, 60);
      title.textContent = `From ${fmt(start, { month: 'short', day: 'numeric', year: 'numeric' })}`;
      const list = between(start, end).filter((e) => e.end.getTime() > start.getTime());
      const groups = new Map<string, CalEntry[]>();
      for (const e of list) { const k = ymd(e.start.getTime() < start.getTime() ? start : e.start); groups.set(k, [...(groups.get(k) ?? []), e]); }
      body.innerHTML = `<div class="callist">${[...groups].map(([k, es]) => {
        const day = prefs.utc ? new Date(`${k}T00:00:00Z`) : new Date(`${k}T00:00:00`);
        return `${dayHead(day)}${es.map(row).join('')}`;
      }).join('') || '<p class="hint pad">Nothing in the next 60 days with these filters.</p>'}
      <p class="hint">Showing 60 days. Use › for the next 60.</p></div>`;
    }
  }

  // ---- details ----
  function openDetail(e: CalEntry) {
    const c = e.def;
    const ev = e.event;
    const nowMs = now();
    const state = live(e) ? `<span class="pill ok">On now</span> ends in ${until(e.end.getTime() - nowMs)}`
      : e.start.getTime() > nowMs ? `Starts in ${until(e.start.getTime() - nowMs)}` : 'Finished';
    const sec = (label: string, v?: string | string[]) => !v || (Array.isArray(v) && !v.length) ? ''
      : `<div class="cdsec"><h3>${label}</h3>${Array.isArray(v) ? (v.length > 1 ? `<ul>${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(v[0])}</p>`) : `<p>${esc(v)}</p>`}</div>`;
    const mine = d.qsos();
    const made = e.start.getTime() < nowMs ? qsosDuring(e, mine) : [];
    const counted = c?.cabrillo && e.start.getTime() < nowMs ? contestQsos(e, mine) : [];
    const tpl = c?.template ? EVENT_TEMPLATES.find((t) => t.name === c.template) : undefined;
    const fromRun = !tpl ? eventFromRun(e) : null;
    const addable = !!tpl || !!fromRun;
    const already = !!ev || (c ? inMyEvents(e, d.events()) : false);
    const sp = c ? seriesProgress(c, e.start.getUTCFullYear(), mine) : null;
    const spMissing = sp ? sp.runs.filter((r) => r.end.getTime() > nowMs && !inMyEvents(r, d.events())) : [];
    const spHtml = sp ? `<div class="cdsec"><h3>${esc(sp.name)} ${e.start.getUTCFullYear()}</h3>
      <p>Work ${sp.goal} of its ${sp.runs.length} events for the certificate; each station counts only during its own event. You've worked <b>${sp.worked.length} of ${sp.runs.length}</b>${sp.worked.length >= sp.goal ? ' ✓' : ''}.</p>
      <ul>${sp.runs.map((r) => `<li>${sp.worked.includes(r) ? '✓' : '○'} ${esc(r.name)}: ${utcStr(r.start).slice(6)} – ${utcStr(new Date(r.end.getTime() - 1)).slice(6)}</li>`).join('')}</ul>
      ${spMissing.length > 1 ? `<button type="button" class="sm" id="cdAddSeries">Add all ${spMissing.length} upcoming to my Events (each with its own station and dates)</button>` : ''}</div>` : '';
    const calls = c?.calls ?? (ev ? [...ev.calls, ...(ev.bonus ?? [])] : tpl ? [...tpl.calls, ...(tpl.bonus ?? [])] : []);
    const watched = new Set(d.watched().map((x) => x.toUpperCase()));
    const unwatched = [...new Set(calls)].filter((x) => !watched.has(x.toUpperCase()));
    let prog = '';
    if (ev) { const pr = progress(ev, mine); prog = `<div class="cdsec"><h3>Your progress</h3><p><b>${progressLabel(pr)}</b>${pr.done ? ' ✓ done' : ''}${ev.goal ? ` (goal ${ev.goal})` : ''}</p></div>`; }
    det.innerHTML = `<form method="dialog">
      <div class="sumhead"><h2>${esc(e.name)}</h2><span class="spacer"></span><button value="close" class="sm">Close</button></div>
      <div class="cdbody">
        <p class="cdwhen"><b>${localStr(e.start)} – ${localStr(e.end)}</b> your time<br><span class="dim">${utcStr(e.start)} – ${utcStr(e.end)} · ${dur(e.end.getTime() - e.start.getTime())}</span><br>${state}</p>
        ${c ? `<p class="cdmeta">${esc([c.sponsor, c.kind === 'sprint' ? 'Weekly / monthly' : c.kind === 'event' ? 'Operating event' : 'Contest', c.modes.join(', '), c.bands].filter(Boolean).join(' · '))}</p><p>${esc(c.about)}</p>` : ''}
        ${ev?.note && !(c && ev.note.startsWith(c.about)) ? `<p>${esc(ev.note)}</p>` : ''}
        <div class="cdacts">
          ${c ? `<a class="btn sm" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('help')} Official rules and site</a>` : ''}
          ${c?.registerUrl ? `<a class="btn sm" href="${esc(c.registerUrl)}" target="_blank" rel="noopener">Register</a>` : ''}
          ${addable && !already ? `<button type="button" class="sm" id="cdAddEv" title="Add this event to your Events with its station list: spot alerts for its stations, and your progress">${icon('megaphone')} Add to my Events (spot alerts)</button>` : ''}
          ${already && (addable || ev) ? `<span class="pill ok">In your Events</span> <button type="button" class="sm" id="cdOpenEv">Edit in Settings</button>` : ''}
          ${unwatched.length ? `<button type="button" class="sm" id="cdWatch" title="Add ${esc(unwatched.join(', '))} to the spot alert list (Settings → Spots & alerts)">Add ${unwatched.length} call${unwatched.length === 1 ? '' : 's'} to the alert list</button>` : calls.length ? '<span class="hint">All its calls are on your alert list.</span>' : ''}
        </div>
        <label class="cdmute"><input type="checkbox" id="cdMute" ${muted(e) ? 'checked' : ''} /> Ignore ${e.event ? 'this Event' : c?.kind === 'sprint' ? 'these sessions' : 'every running of this'} for the calendar icon (it won't turn green for it)</label>
        ${calls.length ? `<div class="cdsec"><h3>Special-event stations</h3><p class="mono">${esc([...new Set(calls)].join('  '))}</p></div>` : ''}
        ${prog}
        ${spHtml}
        ${c ? [sec('What you send (the exchange)', c.exchange), sec('Who to work', c.work), sec('Power', c.power), sec('Operating time', c.hours), sec('Categories', c.categories),
          sec('Scoring', c.scoring), sec('Do I need to register?', c.register), sec('What to log', c.log), sec('Sending in your log', c.submit),
          c.cabrillo ? sec('Cabrillo contest name', c.cabrillo) : '', sec('Tips', c.tips)].join('') : ''}
        ${made.length ? `<div class="cdsec"><h3>Your QSOs during it</h3><p>${made.length} QSO${made.length === 1 ? '' : 's'} in your log between its start and end${c?.cabrillo ? `, ${counted.length} in its modes` : ''}.</p>
          <p class="hint">${wrapLines(wrapStats(c?.cabrillo ? counted : made)).slice(1).map(esc).join('<br>')}</p>
          ${e.end.getTime() <= nowMs && d.wrapup ? '<button type="button" class="sm" id="cdWrap">Wrap-up…</button>' : ''}
          ${c?.cabrillo && counted.length ? `<button type="button" class="sm primary" id="cdCab" title="Make the Cabrillo log to upload to the sponsor">Cabrillo log… (${counted.length} QSO${counted.length === 1 ? '' : 's'})</button>` : ''}</div>` : ''}
        ${c ? '<p class="hint">Summary written from the sponsor\'s rules. Rules change from year to year: check the official rules before you operate.</p>' : ''}
      </div></form>`;
    det.querySelector('#cdAddEv')?.addEventListener('click', () => {
      const add = tpl ? { ...tpl, calls: [...tpl.calls], bonus: [...(tpl.bonus ?? [])], start: e.start.toISOString().slice(0, 10), end: new Date(e.end.getTime() - 1).toISOString().slice(0, 10), enabled: true, alert: true } : fromRun!;
      d.addEvents([add]);
      d.flash(`${add.name} added to your Events: you'll get alerts when its stations are spotted during it.`);
      render(); openDetail(entriesBetween(new Date(e.start.getTime() - DAY), new Date(e.end.getTime() + DAY), d.events()).find((x) => x.event && x.def?.id === c?.id) ?? e);
    });
    det.querySelector('#cdAddSeries')?.addEventListener('click', () => {
      const add = spMissing.map(eventFromRun).filter((x): x is Omit<EventDef, 'id'> => !!x);
      d.addEvents(add);
      d.flash(`${add.length} events added to your Events, each alerting only on its own station during its own dates.`);
      render(); openDetail(e);
    });
    det.querySelector('#cdMute')?.addEventListener('change', (ev) => {
      const k = muteKey(e);
      prefs.muted = (ev.target as HTMLInputElement).checked ? [...new Set([...prefs.muted, k])] : prefs.muted.filter((x) => x !== k);
      savePrefs(); render(); d.mutedChanged();
    });
    det.querySelector('#cdCab')?.addEventListener('click', () => d.cabrillo(counted, e));
    det.querySelector('#cdWrap')?.addEventListener('click', () => { det.close(); d.wrapup?.(e); });
    det.querySelector('#cdOpenEv')?.addEventListener('click', () => { det.close(); dlg.close(); d.openEvents(); });
    det.querySelector('#cdWatch')?.addEventListener('click', () => {
      const n = d.watchCalls(unwatched);
      d.flash(`${n} call${n === 1 ? '' : 's'} added to the spot alert list.`);
      openDetail(e);
    });
    if (!det.open) det.showModal();
  }

  // ---- events ----
  dlg.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const v = t.closest<HTMLElement>('[data-view]');
    if (v) { prefs.view = v.dataset.view as View; savePrefs(); render(); return; }
    const k = t.closest<HTMLElement>('[data-kind]');
    if (k) { const kk = k.dataset.kind as CalKind; prefs.kinds = prefs.kinds.includes(kk) ? prefs.kinds.filter((x) => x !== kk) : [...prefs.kinds, kk]; savePrefs(); render(); return; }
    const m = t.closest<HTMLElement>('[data-mode]');
    if (m) { const g = m.dataset.mode!; prefs.modes = prefs.modes.includes(g) ? prefs.modes.filter((x) => x !== g) : [...prefs.modes, g]; savePrefs(); render(); return; }
    const gd = t.closest<HTMLElement>('[data-goday]');
    if (gd) { cursor = prefs.utc ? new Date(`${gd.dataset.goday}T12:00:00Z`) : new Date(`${gd.dataset.goday}T12:00:00`); prefs.view = 'day'; savePrefs(); render(); return; }
    const en = t.closest<HTMLElement>('[data-ent]');
    if (en) { const e = shown.get(en.dataset.ent!); if (e) openDetail(e); return; }
  });
  const step = (dir: number) => {
    const v = prefs.view;
    if (v === 'month') cursor = prefs.utc ? new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + dir, 1)) : new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1);
    else cursor = addDays(cursor, dir * (v === 'week' ? 7 : v === 'next' ? NEXT_DAYS : v === 'list' ? 60 : 1));
    render();
  };
  dlg.querySelector('#calPrev')!.addEventListener('click', () => step(-1));
  dlg.querySelector('#calNext')!.addEventListener('click', () => step(1));
  dlg.querySelector('#calToday')!.addEventListener('click', () => { cursor = new Date(); render(); });
  dlg.querySelector('#calUtc')!.addEventListener('change', (ev) => { prefs.utc = (ev.target as HTMLInputElement).checked; savePrefs(); render(); });
  dlg.addEventListener('keydown', (ev) => {
    if ((ev.target as HTMLElement).closest('input, select, textarea')) return;
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); step(-1); } else if (ev.key === 'ArrowRight') { ev.preventDefault(); step(1); }
  });

  return {
    open() { cursor = new Date(); render(); if (!dlg.open) dlg.showModal(); },
    /** For tests: how many contests and events are built in. */
    count: CAL_DEFS.length,
  };
}
