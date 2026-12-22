// Contests dialog: what's on now or soon, links to the rules, your QSOs in each, and the log to send in.
import { bandOf } from '../bands';
import { icon } from './icons';
import { cabrillo, mergeRuns, parseCalendarRss, runQsos, runsBetween, yearlyRuns, type ContestRun } from '../contests';
import type { Qso } from '../log/qso';
import { toAdifFile } from '../log/qso';

export interface ContestDeps {
  qsos: () => Qso[];
  http: (url: string) => Promise<{ status: number; text: string }>;
  canFetch: () => boolean;
  me: () => { call: string; grid: string; state: string; name: string; powerW: number | null };
  version: string;
  save: (name: string, text: string) => Promise<void>;
}

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const FEED = 'https://www.contestcalendar.com/calendar.rss';
const CACHE = 'ditdahdeck.contestrss.v1';
const RANGES = [['now', 'On now'], ['7', 'Next 7 days'], ['30', 'Next 30 days'], ['365', 'Next 12 months'], ['past', 'Past 12 months']] as const;
type Range = typeof RANGES[number][0];
let range: Range = '7';
let search = '';
let showEvents = true;
let live: ContestRun[] = [];
let liveNote = '';
let dlg: HTMLDialogElement | null = null;
let shown: ContestRun[] = [];

async function loadLive(d: ContestDeps, force = false) {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as { t: number; xml: string } | null;
    if (c && !force && Date.now() - c.t < 6 * 3_600_000) { live = parseCalendarRss(c.xml); liveNote = `WA7BNM Contest Calendar, ${Math.round((Date.now() - c.t) / 60_000)} min ago`; return; }
    if (!d.canFetch() || !navigator.onLine) { if (c) live = parseCalendarRss(c.xml); liveNote = c ? 'WA7BNM Contest Calendar (saved copy, offline)' : ''; return; }
    const r = await d.http(FEED);
    if (r.status !== 200 || !/<item>/i.test(r.text)) throw new Error(`HTTP ${r.status}`);
    localStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), xml: r.text }));
    live = parseCalendarRss(r.text);
    liveNote = 'WA7BNM Contest Calendar, just now';
  } catch (e) { liveNote = `Couldn't reach the WA7BNM Contest Calendar (${(e as Error).message}); showing the big contests from their rules.`; }
}

const fmt = (d: Date) => `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)}z`;
const local = (d: Date) => d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function until(ms: number): string {
  const m = Math.round(ms / 60_000);
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} days`;
}

export async function openContests(d: ContestDeps) {
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.className = 'wide contestdlg';
    document.body.append(dlg);
    dlg.addEventListener('click', (e) => void onClick(e, d));
    dlg.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'ctSearch') { search = t.value; renderList(d); } });
    dlg.addEventListener('change', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'ctEvents') { showEvents = t.checked; renderList(d); } });
  }
  dlg.innerHTML = `<div class="st-head"><h2>Contests</h2><div class="st-tabs ct-filt">${RANGES.map(([id, l]) => `<button type="button" class="sm ${id === range ? 'on' : ''}" data-ctr="${id}">${l}</button>`).join('')}</div>
    <input id="ctSearch" class="sm" placeholder="Find…" value="${esc(search)}" style="width:120px" />
    <label class="hint inl"><input type="checkbox" id="ctEvents" ${showEvents ? 'checked' : ''} /> Weekly tests &amp; events</label>
    <div class="spacer"></div><button type="button" class="sm" data-ctref title="Fetch the calendar again" aria-label="Refresh">${icon('refresh')}</button><button type="button" class="sm" data-ctclose>Close</button></div>
    <div class="st-body"><div id="ctList"><p class="hint">Loading the contest calendar…</p></div></div>
    <p class="hint st-foot" id="ctNote"></p>`;
  if (!dlg.open) dlg.showModal();
  renderList(d);
  await loadLive(d);
  renderList(d);
}

function runsFor(): ContestRun[] {
  const now = new Date();
  const day = 86_400_000;
  const [from, to] = range === 'now' ? [now, now] : range === 'past' ? [new Date(now.getTime() - 365 * day), now] : [now, new Date(now.getTime() + Number(range) * day)];
  let list = mergeRuns(live.filter((r) => r.end >= from && r.start <= to), runsBetween(from, to));
  if (range === 'now') list = list.filter((r) => r.start <= now && r.end > now);
  if (range === 'past') list = list.filter((r) => r.end <= now).reverse();
  if (!showEvents) list = list.filter((r) => !r.def?.weekly && !r.def?.event);
  const q = search.trim().toLowerCase();
  if (q) list = list.filter((r) => r.name.toLowerCase().includes(q));
  return list;
}

function renderList(d: ContestDeps) {
  if (!dlg) return;
  dlg.querySelectorAll<HTMLElement>('[data-ctr]').forEach((b) => b.classList.toggle('on', b.dataset.ctr === range));
  shown = runsFor().slice(0, 150);
  const now = Date.now();
  const all = d.qsos();
  const box = dlg.querySelector('#ctList')!;
  box.innerHTML = shown.length ? shown.map((r, i) => {
    const on = r.start.getTime() <= now && r.end.getTime() > now;
    const past = r.end.getTime() <= now;
    const mine = r.start.getTime() <= now ? runQsos(r, all) : [];
    const bands = [...new Set(mine.map((q) => bandOf(q.freqHz)?.name).filter(Boolean))];
    const calls = new Set(mine.map((q) => q.call)).size;
    const hist = r.def && !r.def.weekly ? [1, 2, 3].map((k) => {
      const y = r.start.getUTCFullYear() - k;
      const runs = yearlyRuns(r.def!, y).filter((x) => Math.abs(x.start.getUTCMonth() - r.start.getUTCMonth()) <= 1);
      const n = runs.reduce((s, x) => s + runQsos(x, all).length, 0);
      return n ? `${y}: ${n}` : '';
    }).filter(Boolean) : [];
    const mode = r.mode ?? r.def?.mode;
    return `<div class="ct-row ${on ? 'on' : past ? 'past' : ''}">
      <div class="ct-main">
        <div class="ct-name">${on ? '<span class="ct-live">ON NOW</span> ' : ''}<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)}</a>
          ${mode ? `<span class="ct-mode">${mode === 'PH' ? 'SSB' : mode === 'RY' ? 'RTTY' : mode === 'MIXED' ? 'Mixed' : mode}</span>` : ''}${r.def?.event ? '<span class="ct-mode">event</span>' : ''}</div>
        <div class="hint">${fmt(r.start)} → ${fmt(r.end)} · your time ${esc(local(r.start))}${on ? ` · ends in ${until(r.end.getTime() - now)}` : !past ? ` · starts in ${until(r.start.getTime() - now)}` : ''}</div>
        ${r.def ? `<div class="hint">Exchange: ${esc(r.def.exch)}${r.def.url !== r.url ? ` · <a href="${esc(r.def.url)}" target="_blank" rel="noopener">rules</a>` : ''}</div>` : ''}
        ${mine.length ? `<div class="ct-prog"><b>${mine.length}</b> QSOs · ${calls} stations · ${bands.map((b) => `${b}m`).join(' ')}</div>` : on || past ? '<div class="hint">No QSOs in your log for this one.</div>' : ''}
        ${hist.length ? `<div class="hint">Earlier years: ${hist.join(' · ')}</div>` : ''}
      </div>
      <div class="ct-acts">${mine.length ? `${r.def?.event ? '' : `<button type="button" class="sm" data-cab="${i}">Cabrillo…</button>`}<button type="button" class="sm" data-adi="${i}">ADIF</button>` : ''}</div>
    </div>`;
  }).join('') : `<p class="hint">${range === 'now' ? 'Nothing on right now.' : 'No contests in this range.'}</p>`;
  const note = dlg.querySelector('#ctNote')!;
  note.innerHTML = `${esc(liveNote || 'Big contests from their rules (dates worked out from each contest\'s usual weekend; check the rules link).')} ${liveNote.startsWith('WA7BNM') ? '· <a href="https://www.contestcalendar.com/" target="_blank" rel="noopener">WA7BNM Contest Calendar</a>' : ''}`;
}

async function onClick(e: Event, d: ContestDeps) {
  const t = e.target as HTMLElement;
  if (t === dlg) { dlg!.close(); return; }
  if (t.closest('[data-ctclose]')) { dlg!.close(); return; }
  if (t.closest('[data-ctref]')) { await loadLive(d, true); renderList(d); return; }
  const r = t.closest<HTMLElement>('[data-ctr]');
  if (r) { range = r.dataset.ctr as Range; renderList(d); return; }
  const adi = t.closest<HTMLElement>('[data-adi]');
  const cab = t.closest<HTMLElement>('[data-cab]');
  const run = shown[Number((adi ?? cab)?.dataset.adi ?? (adi ?? cab)?.dataset.cab)];
  if (!run) return;
  const list = runQsos(run, d.qsos());
  const me = d.me();
  const base = `${(me.call || 'log').replace(/\//g, '-')}-${(run.def?.key ?? run.name).replace(/[^A-Za-z0-9-]+/g, '-')}-${run.start.getUTCFullYear()}`;
  if (adi) { await d.save(`${base}.adi`, toAdifFile(list)); return; }
  const mode = run.mode ?? run.def?.mode ?? 'MIXED';
  const rst = mode === 'PH' ? '59' : '599';
  const guess = run.def?.exch.match(/state|section/i) ? `{RST} ${me.state}` : run.def?.exch.match(/zone/i) ? '{RST} 3' : run.def?.exch.match(/serial/i) ? '{RST} 001' : `{RST} ${me.state}`;
  const sent = prompt(`Your sent exchange for ${run.name}.\n{RST} is replaced by each QSO's sent report (${rst}).\nThe received exchange is taken from each QSO's notes (or their state).`, guess.replace('{RST} ', '{RST} '));
  if (sent === null) return;
  const power = (me.powerW ?? 100) <= 5 ? 'QRP' : (me.powerW ?? 100) <= 100 ? 'LOW' : 'HIGH';
  await d.save(`${base}.log`, cabrillo(list, { call: me.call, contest: run.def?.key ?? run.name.toUpperCase().replace(/[^A-Z0-9]+/g, '-'), sentExch: sent, power, operator: me.call, grid: me.grid, name: me.name, version: d.version, mode }));
}
