import { keepFields, takeWanted, viewGet, viewSet } from '../viewstate';
import { activationBook, allBooks, bookActs, bookCounts, bookId, deleteBook, moveToBook, shownBookOf, suggestName, type LogbookDef } from '../log/logbooks';
import type * as L from 'leaflet';
import { Lf } from '../leafletlazy';
import { openCallCard as openCallCardUi } from './callcard';
import { isEqslConfirmed, isLotwConfirmed } from '../net/confirm';
import { dxccOf } from '../dxcc';
import { theirActsOf, dateRange, dayLabel, findDuplicates, groupByDay, matchesFilter, programsIn, qsoMiles, type LogFilter } from '../log/logview';
import { activeRefs, activationLabel, defaultLogView, LOG_COLUMNS, save, type Settings } from '../settings';
import { saveLog, toAdifFile, type Qso } from '../log/qso';
import { isUploaded } from '../net/uploads';
import { defaultQsoAudio, getRecording, hasRecording, recordingsSize } from '../qsoaudio';
import { autoFillCandidates, fillMissing, missingDetails, normGrid as validGrid, qsosUnderOldGrid, withMyGrid, type FillAnswer } from '../log/fillin';
import { lookupCall, type Provider } from '../lookup/callbook';
import { lookupOffline } from '../callsigns';
import { backfillDistance } from '../log/logview';
import { bandOf } from '../bands';
import { modeClass, PROGRAMS, type Spot } from '../spots/spots';
import { actsLabel, assignActivation, cleanActs, inOtherActivation, pastActivations, type Act } from '../log/assignact';
import { toUnit } from '../units';
import { icon } from './icons';
import { addToHistory, clearHistory, loadHistory, saveHistory, type History } from '../log/history';
import { activationGroups, type ActGroup } from '../actfiles';
import { isAndroid, notify as phoneNotify, shareBinary, shareFiles } from '../android';
import { contestQsos, entriesBetween, type CalEntry } from '../calendar';
import { newEvent, type EventDef } from '../events';
import { adifToQso, parseAdif } from '../log/adif';
import { type ActivateView } from '../activate';
import { type initMapPane } from './mappane';
import { type initGoals } from './goalsui';
import { type Pane } from './markup';
import { type initSpotsTable } from './spotstable';
import { type WsjtxBroadcaster } from '../net/udplog';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const inp = (sel: string) => $(sel) as HTMLInputElement;

/** What this part of the app uses from the rest of main.ts (read when used, so start-up order doesn't matter). */
export interface LogbookPaneDeps {
  /** The wrap-up window for a finished event or contest (from the Calendar). */
  readonly openWrapup?: (e: import('../calendar').CalEntry) => void;
  readonly SIG_COLORS: Record<string, string>;
  readonly actView: ActivateView;
  readonly allQsos: () => Qso[];
  readonly dlg: HTMLDialogElement;
  readonly drawLogOnMap: (...a: Parameters<ReturnType<typeof initMapPane>['drawLogOnMap']>) => ReturnType<ReturnType<typeof initMapPane>['drawLogOnMap']>;
  readonly ensureMap: (...a: Parameters<ReturnType<typeof initMapPane>['ensureMap']>) => ReturnType<ReturnType<typeof initMapPane>['ensureMap']>;
  readonly flash: (msg: string, bad?: boolean) => void;
  readonly focusQsoOnMap: (...a: Parameters<ReturnType<typeof initMapPane>['focusQsoOnMap']>) => ReturnType<ReturnType<typeof initMapPane>['focusQsoOnMap']>;
  goalsRefreshT: ReturnType<typeof setTimeout> | undefined;
  readonly goalsUi: ReturnType<typeof initGoals> | undefined;
  histReady: boolean;
  history: History;
  readonly logShown: () => boolean;
  readonly mappaneUi: ReturnType<typeof initMapPane>;
  readonly offerUndo: () => void;
  /** Make this the activation I'm on now (Activate page, log bar, spots). */
  readonly setActivations: (acts: Act[]) => void;
  readonly openActFiles: (opts?: { preselect?: ActGroup[]; title?: string }) => void;
  readonly openEditWindow: (id: string) => void;
  readonly openSettings: (page?: string, section?: string) => void;
  readonly pane: () => Pane;
  qsos: Qso[];
  readonly remember: (label: string, hist: boolean, note?: string) => void;
  readonly renderEvents: (l: EventDef[]) => void;
  readonly renderLogHint: () => void;
  readonly renderSpots: (...a: Parameters<ReturnType<typeof initSpotsTable>['renderSpots']>) => ReturnType<ReturnType<typeof initSpotsTable>['renderSpots']>;
  readonly setPane: (...a: Parameters<ReturnType<typeof initMapPane>['setPane']>) => ReturnType<ReturnType<typeof initMapPane>['setPane']>;
  readonly settings: Settings;
  readonly spots: Spot[];
  readonly styleLogMap: (...a: Parameters<ReturnType<typeof initMapPane>['styleLogMap']>) => ReturnType<ReturnType<typeof initMapPane>['styleLogMap']>;
  readonly udp: WsjtxBroadcaster;
  readonly updateQInfo: () => void;
  readonly uploadSelected: (list: Qso[]) => Promise<void>;
  wbIndex: { n: number; map: Map<string, Qso[]> } | null;
}

export function initLogbookPane(D: LogbookPaneDeps) {


// ======================================================================
// Logbook (right pane)
// ======================================================================
// ---- Callsign page ----
let ccMarker: L.Layer | null = null;
function openCallCard(call: string) {
  return openCallCardUi(call, {
    myGrid: () => D.settings.myGrid, units: () => D.settings.units,
    lookup: () => ({ primary: D.settings.lookup.primary, fallback: D.settings.lookup.fallback, qrzUser: D.settings.lookup.qrzUser, qrzPass: D.settings.lookup.qrzPass,
      hamqthUser: D.settings.lookup.hamqthUser, hamqthPass: D.settings.lookup.hamqthPass, hamqthKey: D.settings.lookup.hamqthKey }),
    qsos: D.allQsos, isImported: (q) => !D.qsos.includes(q),
    confirmed: (q) => ({ lotw: isLotwConfirmed(q), eqsl: isEqslConfirmed(q) }),
    dxcc: (c) => dxccOf(c), sigColor: (sig) => D.SIG_COLORS[sig] ?? '#8b9bab',
    spotted: (c) => { const sp = D.spots.find((x) => x.call === c); return sp ? { sig: sp.sig, ref: sp.refs.map((r) => r.id).join(','), freqHz: sp.freqHz, mode: sp.mode } : null; },
    showOnMap: (c, ll) => {
      if (D.pane() !== 'map') D.setPane('map');
      setTimeout(() => {
        D.ensureMap(); if (!D.mappaneUi.map) return;
        ccMarker?.remove();
        ccMarker = Lf().marker(ll, { icon: Lf().divIcon({ className: 'qsotarget', html: `<i></i><b>${esc(c)}</b>`, iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(D.mappaneUi.map);
        D.mappaneUi.map.setView(ll, Math.max(D.mappaneUi.map.getZoom(), 5));
        setTimeout(() => { ccMarker?.remove(); ccMarker = null; }, 60_000);
      }, 120);
    },
    online: () => navigator.onLine,
  });
}

// Selection, filters and paging for the logbook.
const logSel = new Set<string>();
let logAnchor = '';
let logLimit = 400;
let logDupes: Set<string> | null = null;
const logFilter = (): LogFilter => ({
  sig: ($('#lfSig') as HTMLSelectElement).value, ref: inp('#lfRef').value, text: inp('#lfText').value, ids: logDupes ?? undefined,
  band: ($('#lfBand') as HTMLSelectElement).value, mode: ($('#lfMode') as HTMLSelectElement).value,
  role: ($('#lfRole') as HTMLSelectElement).value as LogFilter['role'],
  ...(($('#lfWhen') as HTMLSelectElement).value === 'act' ? { act: activeRefs(D.settings) } : {}),
  ...dateRange(($('#lfWhen') as HTMLSelectElement).value, new Date(), inp('#lfFrom').value, inp('#lfTo').value),
});
// The filters come back as you left them (viewstate.ts); "Filters (n)" and ✕ show they're on.
const storeLogFilters = keepFields($('.logfilt'), 'logFilters', ['lbView']); // the logbook shown is kept on its own
/** Imported QSOs (from ADIF files), by id. */
let histIds = new Set<string>();
const isImportedQso = (q: Qso) => histIds.has(q.id);
/** The QSOs the logbook draws from: both logs by default. */
const logSource = (): Qso[] => {
  const list = D.allQsos();
  const v = viewBook();
  const all = books();
  return v === null ? list : list.filter((q) => shownBookOf(q, all) === v);
};
// ---- Logbooks (log/logbooks.ts): which one QSOs go into, and which the list shows ----
const books = () => allBooks(D.settings.logbooks);
const activeBook = () => (books().some((b) => b.id === (D.settings.activeBook ?? '')) ? D.settings.activeBook ?? '' : '');
/** The logbook the list shows, or null for all of them. */
function viewBook(): string | null {
  const sel = $('#lbView') as HTMLSelectElement | null;
  const v = sel && sel.options.length ? sel.value : '@active'; // '' is the main logbook
  if (v === '@all') return null;
  if (v === '@active') return activeBook();
  return books().some((b) => b.id === v) ? v : activeBook();
}
function renderBooks() {
  const all = books(), counts = bookCounts(D.allQsos(), books()), act = activeBook();
  const label = (b: LogbookDef) => `${b.name} (${counts.get(b.id) ?? 0})`;
  const a = $('#lbActive') as HTMLSelectElement;
  const ah = all.map((b) => `<option value="${esc(b.id)}" ${b.id === act ? 'selected' : ''}>${esc(label(b))}</option>`).join('') + '<option value="@new">+ New logbook…</option>';
  if (a.dataset.h !== ah) { a.innerHTML = ah; a.dataset.h = ah; }
  a.value = act;
  const v = $('#lbView') as HTMLSelectElement, cur = v.options.length ? v.value : viewGet<string>('lbView', '@active');
  const vh = `<option value="@active">This logbook</option><option value="@all">All logbooks</option>${all.length > 1 ? all.map((b) => `<option value="${esc(b.id)}">${esc(label(b))}</option>`).join('') : ''}`;
  if (v.dataset.h !== vh) { v.innerHTML = vh; v.dataset.h = vh; }
  v.value = [...v.options].some((o) => o.value === cur) ? cur : '@active';
  $('.lbbar').classList.toggle('one', all.length === 1);
  v.hidden = all.length === 1; // one logbook: nothing to pick
}
function saveBooks() { save(D.settings); renderBooks(); renderLog(); }
/** Make a logbook (a small window): name, what it's for, date, program and reference, event. Resolves to its id. */
function newBookDialog(prefill: Partial<LogbookDef> = {}): Promise<string | null> {
  return new Promise((done) => {
    const today = new Date().toISOString().slice(0, 10);
    const now = activeRefs(D.settings).map((a) => ({ sig: a.sig, ref: a.ref ?? '' }));
    const startActs = prefill.sig || prefill.acts ? bookActs(prefill) : now;
    const b: LogbookDef = { id: bookId(), name: '', basis: prefill.basis ?? (now.length ? 'activation' : 'day'), date: prefill.date ?? today, event: prefill.event };
    const actRow = (a: { sig: string; ref: string }) => `<div class="row lbactrow"><label>Program <select class="lbSig">${PROGRAMS.map((p) => `<option ${p === a.sig ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
        <label class="grow">Reference <input class="lbRef mono" value="${esc(a.ref)}" autocapitalize="characters" placeholder="e.g. US-1234" /></label>
        <button type="button" class="sm lbactrm" title="Remove this one" aria-label="Remove">✕</button></div>`;
    const dlg = document.createElement('dialog');
    dlg.className = 'deskdlg lbdlg';
    dlg.innerHTML = `<form method="dialog"><h2>New logbook</h2>
      <div class="row"><label>For <select class="lbBasis"><option value="activation">An activation</option><option value="day">A day</option><option value="event">An event</option><option value="generic">Nothing in particular</option></select></label>
        <label>Date <input type="date" class="lbDate" value="${esc(b.date ?? '')}" /></label></div>
      <div class="lbact"><div class="lbacts">${(startActs.length ? startActs : [{ sig: 'POTA', ref: '' }]).map(actRow).join('')}</div>
        <button type="button" class="sm lbactadd" title="An n-fer, or another program at the same place (POTA and WWFF, say)">+ Another program or reference</button></div>
      <div class="row lbev"><label class="grow">Event <input class="lbEvent" value="${esc(b.event ?? '')}" list="lbEvents" /></label><datalist id="lbEvents">${D.settings.events.map((e) => `<option value="${esc(e.name)}">`).join('')}</datalist></div>
      <label>Name <input class="lbName" /></label>
      <label class="ck"><input type="checkbox" class="lbUse" checked /> <span>Log into it now</span></label>
      <div class="row" style="justify-content:flex-end"><button value="cancel">Cancel</button><button value="ok" class="primary">Make it</button></div></form>`;
    document.body.append(dlg);
    const q = <T extends HTMLElement>(c: string) => dlg.querySelector(c) as T;
    const basis = q<HTMLSelectElement>('.lbBasis'); basis.value = b.basis;
    let named = false;
    const actsNow = () => [...dlg.querySelectorAll<HTMLElement>('.lbactrow')].map((r) => ({ sig: (r.querySelector('.lbSig') as HTMLSelectElement).value, ref: (r.querySelector('.lbRef') as HTMLInputElement).value.trim().toUpperCase() }));
    dlg.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.lbactadd')) { const last = actsNow().pop(); q<HTMLElement>('.lbacts').insertAdjacentHTML('beforeend', actRow({ sig: last?.sig ?? 'POTA', ref: '' })); (dlg.querySelector('.lbactrow:last-child .lbRef') as HTMLInputElement).focus(); sync(); }
      else if (t.closest('.lbactrm')) { if (dlg.querySelectorAll('.lbactrow').length > 1) t.closest('.lbactrow')!.remove(); else { (t.closest('.lbactrow')!.querySelector('.lbRef') as HTMLInputElement).value = ''; } sync(); }
    });
    const sync = () => {
      const v = basis.value as LogbookDef['basis'];
      q<HTMLElement>('.lbact').hidden = v !== 'activation'; q<HTMLElement>('.lbev').hidden = v !== 'event'; q<HTMLElement>('.lbDate').parentElement!.hidden = v === 'generic';
      dlg.querySelectorAll<HTMLElement>('.lbactrm').forEach((x) => { x.hidden = dlg.querySelectorAll('.lbactrow').length < 2; });
      if (!named) q<HTMLInputElement>('.lbName').value = suggestName({ basis: v, date: q<HTMLInputElement>('.lbDate').value, acts: actsNow(), event: q<HTMLInputElement>('.lbEvent').value.trim() });
    };
    dlg.addEventListener('input', (e) => { if ((e.target as HTMLElement).classList.contains('lbName')) named = true; else sync(); });
    dlg.addEventListener('change', sync);
    sync();
    dlg.addEventListener('close', () => {
      if (dlg.returnValue !== 'ok') { dlg.remove(); done(null); return; }
      const v = basis.value as LogbookDef['basis'];
      const date = q<HTMLInputElement>('.lbDate').value || today;
      const nb: LogbookDef = v === 'activation'
        ? activationBook(b.id, date, actsNow().filter((a, i, all) => a.ref || all.length === 1), q<HTMLInputElement>('.lbName').value)
        : { id: b.id, basis: v, name: q<HTMLInputElement>('.lbName').value.trim() || suggestName({ basis: v }),
          ...(v !== 'generic' ? { date } : {}),
          ...(v === 'event' ? { event: q<HTMLInputElement>('.lbEvent').value.trim() || undefined } : {}) };
      D.settings.logbooks = [...(D.settings.logbooks ?? []), nb];
      if (q<HTMLInputElement>('.lbUse').checked) D.settings.activeBook = nb.id;
      saveBooks();
      D.flash(`Made logbook ${nb.name}${D.settings.activeBook === nb.id ? ': new QSOs go into it' : ''}`);
      dlg.remove(); done(nb.id);
    }, { once: true });
    dlg.showModal();
  });
}
$('#lbActive').addEventListener('change', async () => {
  const a = $('#lbActive') as HTMLSelectElement;
  if (a.value === '@new') { a.value = activeBook(); await newBookDialog(); return; }
  D.settings.activeBook = a.value || undefined;
  saveBooks();
  D.flash(`Logging into ${books().find((b) => b.id === a.value)?.name ?? 'the main logbook'}`);
});
$('#lbView').addEventListener('change', () => { viewSet('lbView', ($('#lbView') as HTMLSelectElement).value); logSel.clear(); renderLog(); });
/** Rename or delete logbooks. Deleting asks first, and its QSOs go to the logbook you're logging into. */
$('#btnLbManage').addEventListener('click', () => {
  const dlg = document.createElement('dialog');
  dlg.className = 'deskdlg lbdlg';
  let pick = activeBook();
  const draw = () => {
    const counts = bookCounts(D.allQsos(), books()), act = activeBook();
    if (!books().some((b) => b.id === pick)) pick = act;
    const b = books().find((x) => x.id === pick)!;
    const what = b.basis === 'activation' ? bookActs(b).map((a) => `${a.sig} ${a.ref}`).join(', ') || 'an activation' : b.basis === 'day' ? `a day${b.date ? ` (${b.date})` : ''}` : b.basis === 'event' ? `an event${b.event ? ` (${b.event})` : ''}` : '';
    dlg.innerHTML = `<form method="dialog"><h2>Logbooks</h2>
      <p class="hint">A logbook only groups QSOs: every one counts for the stats, worked-before, references, awards and the map.</p>
      <label>Logbook <select class="lbPick">${books().map((x) => `<option value="${esc(x.id)}" ${x.id === pick ? 'selected' : ''}>${esc(x.name)} (${counts.get(x.id) ?? 0})${x.id === act ? ' · logging into it' : ''}</option>`).join('')}</select></label>
      <div class="lbedit">
        <label class="grow">Name <input class="lbRename" value="${esc(b.name)}" ${b.id ? '' : 'disabled title="The main logbook keeps its name"'} /></label>
        ${b.id && b.basis !== 'generic' ? `<label>Date <input type="date" class="lbEditDate" value="${esc(b.date ?? '')}" /></label>` : ''}
        ${b.id && b.basis === 'activation' ? `<div class="lbacts">${(bookActs(b).length ? bookActs(b) : [{ sig: 'POTA', ref: '' }]).map((a) => `<div class="row lbactrow"><label>Program <select class="lbSig">${PROGRAMS.map((p) => `<option ${p === a.sig ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
          <label class="grow">Reference <input class="lbRef mono" value="${esc(a.ref)}" autocapitalize="characters" placeholder="e.g. US-1234" /></label>
          <button type="button" class="sm lbactrm" title="Remove this one" aria-label="Remove">✕</button></div>`).join('')}</div>
          <button type="button" class="sm lbactadd" title="An n-fer, or another program at the same place">+ Another program or reference</button>` : ''}
        <p class="hint">${counts.get(b.id) ?? 0} QSOs${what ? ` · for ${esc(what)}` : ''}${b.id === act ? ' · new QSOs go into it' : ''}</p>
        <div class="row">${b.id !== act ? '<button type="button" class="sm" data-use>Log into this one</button>' : ''}${b.id ? '<button type="button" class="sm danger" data-del>Delete…</button>' : ''}</div>
      </div>
      <p class="hint">Offering a logbook when an activation starts: Settings → Logging → Logbooks.</p>
      <div class="row"><button type="button" class="sm" data-new>+ New logbook…</button><span class="spacer"></span><button value="ok" class="primary">Done</button></div></form>`;
  };
  draw();
  dlg.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.classList.contains('lbPick')) { pick = t.value; draw(); return; }
    const b = D.settings.logbooks?.find((x) => x.id === pick);
    if (!b) return;
    if (t.classList.contains('lbRename')) { if (t.value.trim()) { b.name = t.value.trim(); saveBooks(); draw(); } return; }
    if (t.classList.contains('lbEditDate')) { b.date = t.value || b.date; saveBooks(); return; }
    if (t.classList.contains('lbSig') || t.classList.contains('lbRef')) saveActs(b);
  });
  dlg.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-new]')) { const id = await newBookDialog(); if (id) pick = id; draw(); return; }
    const eb = D.settings.logbooks?.find((x) => x.id === pick);
    if (eb && t.closest('.lbactadd')) {
      saveActs(eb);
      eb.acts = [...bookActs(eb), { sig: bookActs(eb).at(-1)?.sig ?? 'POTA', ref: '' }];
      draw(); (dlg.querySelector('.lbactrow:last-child .lbRef') as HTMLInputElement | null)?.focus(); return;
    }
    if (eb && t.closest('.lbactrm')) {
      const rows = [...dlg.querySelectorAll('.lbactrow')], i = rows.indexOf(t.closest('.lbactrow')!);
      saveActs(eb);
      const l = bookActs(eb).filter((_, k) => k !== i);
      Object.assign(eb, activationBook(eb.id, eb.date ?? '', l.length ? l : [{ sig: 'POTA', ref: '' }], eb.name));
      if (l.length < 2) delete eb.acts;
      saveBooks(); draw(); return;
    }
    if (t.closest('[data-use]')) { D.settings.activeBook = pick || undefined; saveBooks(); D.flash(`Logging into ${books().find((x) => x.id === pick)?.name}`); draw(); return; }
    if (!t.closest('[data-del]') || !pick) return;
    const id = pick;
    const b = books().find((x) => x.id === id)!, n = bookCounts(D.allQsos(), books()).get(id) ?? 0;
    const into = activeBook() === id ? '' : activeBook();
    const intoName = books().find((x) => x.id === into)?.name ?? 'the main logbook';
    if (!confirm(`Delete the logbook "${b.name}"?${n ? ` Its ${n} QSO${n === 1 ? '' : 's'} move to ${intoName} (they aren't deleted).` : ''}`)) return;
    D.remember(`Deleted logbook ${b.name}`, true);
    D.settings.logbooks = deleteBook(D.settings.logbooks ?? [], [...D.qsos, ...D.history.qsos], id, into);
    if (D.settings.activeBook === id) D.settings.activeBook = undefined;
    saveLog(D.qsos); void saveHistory(D.history);
    saveBooks(); D.offerUndo(); pick = activeBook(); draw();
  });
  /** The programs and references typed in → the logbook (the name stays as it is). */
  function saveActs(b: LogbookDef) {
    const acts = [...dlg.querySelectorAll<HTMLElement>('.lbactrow')].map((r) => ({ sig: (r.querySelector('.lbSig') as HTMLSelectElement).value, ref: (r.querySelector('.lbRef') as HTMLInputElement).value.trim().toUpperCase() }))
      .filter((a, i, all) => a.ref || all.length === 1);
    const nb = activationBook(b.id, b.date ?? '', acts, b.name);
    b.sig = nb.sig; b.ref = nb.ref; if (nb.acts) b.acts = nb.acts; else delete b.acts;
    saveBooks();
  }
  dlg.addEventListener('close', () => dlg.remove(), { once: true });
  document.body.append(dlg);
  dlg.showModal();
});
// Settings → Logging → Logbooks: offer a logbook when an activation starts (on by default once you have logbooks).
{
  const box = document.getElementById('sOfferBooks') as HTMLInputElement | null;
  const sync = () => { if (box) box.checked = D.settings.offerActBooks ?? (D.settings.logbooks ?? []).length > 0; };
  sync();
  document.getElementById('btnSettings')?.addEventListener('click', sync);
  box?.addEventListener('change', () => { D.settings.offerActBooks = box.checked; save(D.settings); });
}
/** Move the selected QSOs to a logbook (or a new one). */
$('#btnSelBook').addEventListener('click', () => {
  const list = selectedQsos();
  if (!list.length) return;
  const dlg = document.createElement('dialog');
  dlg.className = 'deskdlg lbdlg';
  dlg.innerHTML = `<form method="dialog"><h2>Move ${list.length} QSO${list.length === 1 ? '' : 's'} to</h2>
    <select class="lbTo">${books().map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}<option value="@new">+ A new logbook…</option></select>
    <div class="row" style="justify-content:flex-end"><button value="cancel">Cancel</button><button value="ok" class="primary">Move</button></div></form>`;
  document.body.append(dlg);
  dlg.addEventListener('close', async () => {
    const to = (dlg.querySelector('.lbTo') as HTMLSelectElement).value;
    dlg.remove();
    if (dlg.returnValue !== 'ok') return;
    const dest = to === '@new' ? await newBookDialog() : to;
    if (dest === null) return;
    const ids = new Set(list.map((q) => q.id));
    const hadImported = D.history.qsos.some((q) => ids.has(q.id));
    D.remember(`Moved ${list.length} QSO${list.length === 1 ? '' : 's'} to a logbook`, hadImported);
    const n = moveToBook(D.qsos, ids, dest) + moveToBook(D.history.qsos, ids, dest);
    saveLog(D.qsos); if (hadImported) void saveHistory(D.history);
    logSel.clear(); saveBooks(); D.offerUndo();
    D.flash(`Moved ${n} QSO${n === 1 ? '' : 's'} to ${books().find((b) => b.id === dest)?.name ?? 'the main logbook'}`);
  }, { once: true });
  dlg.showModal();
});
const filteredLog = () => { const f = logFilter(); return logSource().filter((q) => matchesFilter(q, f)); };
const findQso = (id: string) => D.qsos.find((q) => q.id === id) ?? D.history.qsos.find((q) => q.id === id);
const uploadBadges = (q: Qso) => `${isImportedQso(q) ? '<i class="upb imp" title="Imported from an ADIF file">I</i>' : ''}${isUploaded('qrz', q.id) ? '<i class="upb" title="In QRZ Logbook">Q</i>' : ''}${isUploaded('clublog', q.id) ? '<i class="upb" title="In Club Log">C</i>' : ''}${isUploaded('wrl', q.id) ? '<i class="upb" title="In World Radio League">W</i>' : ''}${isUploaded('hamqth', q.id) ? '<i class="upb" title="In the HamQTH logbook">H</i>' : ''}${isUploaded('wavelog', q.id) ? '<i class="upb" title="In Wavelog">V</i>' : ''}${isUploaded('ham365', q.id) ? '<i class="upb" title="In Ham365 / HRDLOG.net">3</i>' : ''}${isEqslConfirmed(q) ? '<i class="upb conf" title="eQSL received">E</i>' : isUploaded('eqsl', q.id) ? '<i class="upb" title="Sent to eQSL">E</i>' : ''}${isLotwConfirmed(q) ? '<i class="upb conf" title="Confirmed in LoTW">L</i>' : isUploaded('lotw', q.id) ? '<i class="upb" title="Sent to LoTW">l</i>' : ''}`;
const sigBadge = (sig: string, ref: string) => `<span class="sb" style="--c:${D.SIG_COLORS[sig] ?? '#8b9bab'}">${esc(sig)}</span> <span class="mono">${esc(ref)}</span>`;
/** One logbook cell. */
function logCell(col: string, q: Qso): string {
  switch (col) {
    case 'date': return `<td class="mono dim">${q.timeOn.slice(0, 10)}</td>`;
    case 'time': return `<td class="mono dim">${q.timeOn.slice(11, 16)}z</td>`;
    case 'call': return `<td><a class="mono lcall" href="#" data-call="${esc(q.call)}" title="Details for ${esc(q.call)}">${esc(q.call)}</a></td>`;
    case 'freq': return `<td class="mono lfq">${(q.freqHz / 1000).toFixed(1)}</td>`;
    case 'band': return `<td class="mono">${bandOf(q.freqHz)?.name ? `${bandOf(q.freqHz)!.name}m` : ''}</td>`;
    case 'mode': return `<td><span class="mb m-${modeClass(q.mode)}">${esc(q.mode)}</span></td>`;
    case 'sent': return `<td class="mono">${esc(q.rstSent)}</td>`;
    case 'rcvd': return `<td class="mono">${esc(q.rstRcvd)}</td>`;
    case 'power': return `<td class="mono dim">${q.powerW ? `${Math.round(q.powerW)} W` : ''}</td>`;
    case 'grid': return `<td class="mono">${esc(q.grid ?? '')}</td>`;
    case 'state': return `<td>${esc(q.state ?? '')}</td>`;
    case 'country': return `<td class="ell">${esc(q.country ?? '')}</td>`;
    case 'name': return `<td class="ell">${esc(q.name ?? '')}</td>`;
    case 'dist': { const mi = qsoMiles(q, D.settings.myGrid); return `<td class="mono dim num">${mi === null ? '' : Math.round(toUnit(mi, D.settings.units)).toLocaleString()}</td>`; }
    case 'ref': {
      // Only what they were activating (your side is in the My activation column).
      const t = theirActsOf(q);
      return `<td class="ell">${t.length ? sigBadge(q.theirSig!, t.map((a) => a.ref).join(',')) : ''}</td>`;
    }
    case 'myref': return `<td class="ell">${(q.myActs ?? []).map((a) => sigBadge(a.sig, a.ref)).join(' ') || (q.myRef ? sigBadge(q.mySig ?? '', q.myRef) : '')}</td>`;
    case 'status': return `<td class="nowrap">${uploadBadges(q)}</td>`;
    case 'notes': return `<td class="ell dim">${esc(q.comment ?? '')}</td>`;
    default: return '<td></td>';
  }
}
function renderLogFilters() {
  const sel = $('#lfSig') as HTMLSelectElement, cur = sel.value;
  const src = logSource();
  const progs = programsIn(src);
  const ms = $('#lfMode') as HTMLSelectElement, mcur = ms.value;
  const modes = [...new Set(src.map((q) => q.mode))].sort();
  const mhtml = '<option value="">All modes</option>' + modes.map((m) => `<option>${esc(m)}</option>`).join('');
  if (ms.dataset.h !== mhtml) { ms.innerHTML = mhtml; ms.dataset.h = mhtml; ms.value = takeWanted(ms, modes.includes(mcur) ? mcur : ''); }
  const html = '<option value="">All programs</option>' + progs.map((x) => `<option>${esc(x)}</option>`).join('');
  if (sel.dataset.h !== html) { sel.innerHTML = html; sel.dataset.h = html; sel.value = takeWanted(sel, progs.includes(cur) ? cur : ''); }
  { const lbl = activationLabel(D.settings);
    $('#lfWhenAct').textContent = lbl ? `Current activation (${lbl}, today)` : 'Current activation (none set)'; }
  ($('#lfRole') as HTMLElement).hidden = !sel.value && !inp('#lfRef').value.trim();
}
function renderLog() {
  renderBooks();
  clearTimeout(D.goalsRefreshT); D.goalsRefreshT = setTimeout(() => D.goalsUi?.refresh(), 400);
  $('#logCount').textContent = String(D.qsos.length);
  const today = new Date().toISOString().slice(0, 10);
  const todays = D.qsos.filter((q) => q.timeOn.slice(0, 10) === today);
  D.renderLogHint();
  if (typeof D.actView !== 'undefined' && $('#shell').classList.contains('actmode')) D.actView.renderLog();
  histIds = new Set(D.history.qsos.map((q) => q.id));
  for (const id of [...logSel]) if (!findQso(id)) logSel.delete(id);
  updateLogSelUi();
  if (!D.logShown()) return;
  renderLogFilters();
  const list = filteredLog();
  const total = D.qsos.length + D.history.qsos.length;
  const filtered = list.length !== total || logFiltersOn() > 0; // a filter that matches everything still shows ✕
  ($('#lfClear') as HTMLElement).hidden = !filtered || !!logDupes;
  $('#lfDupes').classList.toggle('on', !!logDupes);
  updateLogFiltBtn();
  $('#logSummary').textContent = filtered
    ? `${list.length.toLocaleString()} of ${total.toLocaleString()} shown`
    : `${todays.length} today · ${D.qsos.length} on this device${D.history.qsos.length ? ` · ${D.history.qsos.length} imported` : ''}`;
  const cols = D.settings.logView.cols.filter((c) => LOG_COLUMNS.some((x) => x.id === c));
  const head = `<thead><tr><th class="lsel"><input type="checkbox" id="logSelAll" title="Select all shown" /></th>${cols.map((c) => {
    const l = c === 'dist' ? (D.settings.units === 'km' ? 'Km' : 'Mi') : c === 'sent' ? 'Sent' : c === 'rcvd' ? 'Rcvd' : c === 'freq' ? 'kHz' : c === 'ref' ? 'Their ref' : c === 'status' ? 'Up' : LOG_COLUMNS.find((x) => x.id === c)!.label;
    return `<th class="lc-${c}">${esc(l)}</th>`; }).join('')}<th></th></tr></thead>`;
  const groups = groupByDay(list);
  let shown = 0;
  const body: string[] = [];
  for (const g of groups) {
    if (shown >= logLimit) break;
    const refs = [...new Set(g.qsos.flatMap((q) => (q.myActs ?? []).map((a) => `${a.sig} ${a.ref}`)))];
    body.push(`<tr class="logday${g.date === today ? ' today' : ''}"><td colspan="${cols.length + 2}"><span class="ldate">${esc(dayLabel(g.date))}</span>
      <span class="hint">${g.qsos.length} QSO${g.qsos.length === 1 ? '' : 's'}${refs.length ? ` · ${esc(refs.join(', '))}` : ''}</span>
      <span class="ldayacts"><button class="mini" data-dsel="${g.date}" title="Select this day's QSOs">Select</button><button class="mini" data-dexp="${g.date}" title="Export this day's QSOs (ADIF, or the activation files)">Export</button><button class="mini" data-dcab="${g.date}" title="This day's QSOs as a Cabrillo contest log">Cabrillo</button></span></td></tr>`);
    for (const q of g.qsos) {
      if (shown++ >= logLimit) break;
      const cls = [logSel.has(q.id) ? 'sel' : '', logDupes?.has(q.id) ? 'dupe' : ''].join(' ');
      body.push(`<tr class="logr ${cls}" data-id="${q.id}"><td class="lsel"><input type="checkbox" data-pick="${q.id}" ${logSel.has(q.id) ? 'checked' : ''} aria-label="Select" /><button class="mini ledit" data-edit="${q.id}" title="Edit this QSO">✎</button></td>${cols.map((c) => logCell(c, q)).join('')}
        <td class="lacts">${hasRecording(q.id) ? `<button class="mini" data-play="${q.id}" title="Play the recording of this QSO">▶</button>` : ''}<button class="mini" data-del="${q.id}" title="Delete this QSO">✕</button></td></tr>`);
    }
  }
  const more = list.length > logLimit ? `<div class="logmore"><button class="sm" id="logMoreRows">Show ${Math.min(400, list.length - logLimit)} more (${list.length - logLimit} older)</button></div>` : '';
  $('#logList').innerHTML = list.length ? `<table class="logtbl">${head}<tbody>${body.join('')}</tbody></table>${more}`
    : total ? (logDupes ? '' : '<p class="hint">Nothing matches the filters.</p>')
    : `<div class="emptystate">${icon('book')}<b>No QSOs yet</b>
        <ol><li>Click a spot (or type a call in the log bar at the bottom).</li><li>Fill in the reports and press <b>Log</b>.</li>
        <li>Already have a log? <b>⋯ → Import ADIF</b> brings it in (from POTA, QRZ, LoTW or another logger).</li></ol></div>`;
  const all = document.querySelector<HTMLInputElement>('#logSelAll');
  if (all) { all.checked = list.length > 0 && list.every((q) => logSel.has(q.id)); all.indeterminate = !all.checked && list.some((q) => logSel.has(q.id)); }
  D.drawLogOnMap();
}
function updateLogSelUi() {
  const n = logSel.size;
  $('#logSelN').textContent = n ? `${n} selected` : '';
  $('#logMoreSelN').textContent = n ? `(${n})` : '(none)';
  $('#logMoreSel').hidden = !n;
  document.querySelectorAll<HTMLButtonElement>('#logMore [data-needsel]').forEach((b) => { b.disabled = !n; });
}
/** Re-mark selected rows without rebuilding the table. */
function refreshLogSel() {
  document.querySelectorAll<HTMLElement>('#logList tr.logr').forEach((tr) => {
    const on = logSel.has(tr.dataset.id!);
    tr.classList.toggle('sel', on);
    const cb = tr.querySelector<HTMLInputElement>('[data-pick]'); if (cb) cb.checked = on;
  });
  updateLogSelUi();
  D.styleLogMap();
}
function selectLog(id: string, how: 'only' | 'toggle' | 'range') {
  if (how === 'range' && logAnchor) {
    const ids = [...document.querySelectorAll<HTMLElement>('#logList tr.logr')].map((tr) => tr.dataset.id!);
    const a = ids.indexOf(logAnchor), b = ids.indexOf(id);
    if (a >= 0 && b >= 0) { for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) logSel.add(x); refreshLogSel(); return; }
  }
  if (how === 'toggle') { if (logSel.has(id)) logSel.delete(id); else logSel.add(id); }
  else { const was = logSel.size === 1 && logSel.has(id); logSel.clear(); if (!was) logSel.add(id); }
  logAnchor = id;
  refreshLogSel();
  if (logSel.has(id)) D.focusQsoOnMap(id);
}
/** A call link, ✎ or ✕ in a logbook row (the Logbook, or the Activate page's). True when it was one. */
function logRowAction(e: Event): boolean {
  const t = e.target as HTMLElement;
  const callA = t.closest<HTMLElement>('[data-call]');
  if (callA) { e.preventDefault(); void openCallCard(callA.dataset.call!); return true; }
  const ed = t.closest<HTMLElement>('[data-edit]');
  if (ed) { D.openEditWindow(ed.dataset.edit!); return true; }
  const pl = t.closest<HTMLElement>('[data-play]');
  if (pl) { void playRecording(pl.dataset.play!); return true; }
  const del = t.closest<HTMLElement>('[data-del]');
  if (del) {
    if (!confirm('Delete this QSO from DitDahDeck\'s log? (It stays in your logger if it was already sent.)')) return true;
    const id = del.dataset.del!;
    D.remember('Deleted a QSO', histIds.has(id));
    if (histIds.has(id)) { D.history.qsos = D.history.qsos.filter((q) => q.id !== id); void saveHistory(D.history); D.wbIndex = null; }
    else { D.qsos = D.qsos.filter((q) => q.id !== id); saveLog(D.qsos); }
    logSel.delete(id); renderLog(); D.offerUndo(); return true;
  }
  return false;
}
/** The logbook's table (your chosen columns) for a short list, without the selection boxes. */
function miniLogTable(list: Qso[]): string {
  const cols = D.settings.logView.cols.filter((c) => LOG_COLUMNS.some((x) => x.id === c) && c !== 'status');
  const head = `<thead><tr><th></th>${cols.map((c) => {
    const l = c === 'dist' ? (D.settings.units === 'km' ? 'Km' : 'Mi') : c === 'sent' ? 'Sent' : c === 'rcvd' ? 'Rcvd' : c === 'freq' ? 'kHz' : c === 'ref' ? 'Their ref' : LOG_COLUMNS.find((x) => x.id === c)!.label;
    return `<th class="lc-${c}">${esc(l)}</th>`; }).join('')}<th></th></tr></thead>`;
  const rows = list.map((q) => `<tr class="logr" data-id="${q.id}"><td class="lsel"><button class="mini ledit" data-edit="${q.id}" title="Edit this QSO">✎</button></td>${cols.map((c) => logCell(c, q)).join('')}
    <td class="lacts"><button class="mini" data-del="${q.id}" title="Delete this QSO">✕</button></td></tr>`).join('');
  return `<table class="logtbl">${head}<tbody>${rows}</tbody></table>`;
}
$('#logList').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (logRowAction(e)) return;
  const pick = t.closest<HTMLInputElement>('[data-pick]');
  if (pick) { selectLog(pick.dataset.pick!, (e as MouseEvent).shiftKey ? 'range' : 'toggle'); return; }
  if (t.id === 'logSelAll') {
    const list = filteredLog();
    if ((t as HTMLInputElement).checked) list.forEach((q) => logSel.add(q.id)); else list.forEach((q) => logSel.delete(q.id));
    refreshLogSel(); return;
  }
  const ds = t.closest<HTMLElement>('[data-dsel]');
  if (ds) { filteredLog().filter((q) => q.timeOn.startsWith(ds.dataset.dsel!)).forEach((q) => logSel.add(q.id)); refreshLogSel(); return; }
  const dc = t.closest<HTMLElement>('[data-dcab]');
  if (dc) { openCabrilloNow(filteredLog().filter((q) => q.timeOn.startsWith(dc.dataset.dcab!)), { title: dayLabel(dc.dataset.dcab!), contest: '' }); return; }
  const dx = t.closest<HTMLElement>('[data-dexp]');
  if (dx) { void exportDay(dx.dataset.dexp!); return; }
  if (t.id === 'logMoreRows') { logLimit += 400; renderLog(); return; }
  const row = t.closest<HTMLElement>('tr.logr');
  if (row) { const me = e as MouseEvent; selectLog(row.dataset.id!, me.shiftKey ? 'range' : me.metaKey || me.ctrlKey ? 'toggle' : 'only'); }
});
$('#logList').addEventListener('dblclick', (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('tr.logr');
  if (row && !(e.target as HTMLElement).closest('a,button,input')) D.openEditWindow(row.dataset.id!);
});
/** A day's QSOs: the activation files when it was an activation, otherwise one ADIF file. */
async function exportDay(date: string) {
  const day = filteredLog().filter((q) => q.timeOn.startsWith(date));
  const groups = activationGroups(day.filter((q) => !histIds.has(q.id)));
  if (groups.length) { D.openActFiles({ preselect: groups, title: `Export ${dayLabel(date)}` }); return; }
  await saveAdif(day, `${(D.settings.myCall || 'log').replace(/\//g, '-')}-${date}.adi`);
}
async function saveAdif(list: Qso[], name: string) {
  if (!list.length) { D.flash('Nothing to export'); return; }
  if (isAndroid()) { try { await shareFiles([{ name, text: toAdifFile(list) }]); } catch (e) { D.flash((e as Error).message, true); } return; }
  const file = new File([toAdifFile(list)], name, { type: 'text/plain' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch { /* fall through */ }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const selectedQsos = () => D.allQsos().filter((q) => logSel.has(q.id));
['#lfSig', '#lfRole', '#lfBand', '#lfMode', '#lfFrom', '#lfTo'].forEach((id) => $(id).addEventListener('change', () => { logLimit = 400; renderLog(); }));
['#lfRef', '#lfText'].forEach((id) => $(id).addEventListener('input', () => { logLimit = 400; renderLog(); }));
$('#lfWhen').addEventListener('change', () => {
  const custom = ($('#lfWhen') as HTMLSelectElement).value === 'custom';
  ($('#lfFrom') as HTMLElement).hidden = !custom; ($('#lfTo') as HTMLElement).hidden = !custom;
  logLimit = 400; renderLog();
});
// In a narrow logbook pane the filters fold away behind "Filters ▾ (n)", so the list gets the room.
function logFiltersOn() {
  return [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.logfilt select, .logfilt input')]
    .filter((e) => !e.hidden && e.value && e.value !== '' && !(e.id === 'lbView' && e.value === '@active') && (e as HTMLInputElement).type !== 'file').length + (logDupes ? 1 : 0);
}
function updateLogFiltBtn() {
  const n = logFiltersOn();
  const open = $('#logView').classList.contains('filtopen');
  $('#btnLogFilt').textContent = `Filters${n ? ` (${n})` : ''} ${open ? '▴' : '▾'}`;
  $('#btnLogFilt').classList.toggle('fset', n > 0);
}
$('#btnLogFilt').addEventListener('click', () => { $('#logView').classList.toggle('filtopen'); updateLogFiltBtn(); });
new ResizeObserver(([e]) => { $('#logView').classList.toggle('narrowlog', e.contentRect.width > 0 && e.contentRect.width < 620); }).observe($('#logView'));
$('.logfilt').addEventListener('change', () => updateLogFiltBtn());
$('#lfClear').addEventListener('click', () => {
  ['#lfSig', '#lfRole', '#lfBand', '#lfMode', '#lfWhen'].forEach((id) => { ($(id) as HTMLSelectElement).value = ''; });
  ($('#lbView') as HTMLSelectElement).value = '@active'; viewSet('lbView', '@active');
  inp('#lfRef').value = ''; inp('#lfText').value = ''; inp('#lfFrom').value = ''; inp('#lfTo').value = '';
  ($('#lfFrom') as HTMLElement).hidden = true; ($('#lfTo') as HTMLElement).hidden = true;
  storeLogFilters(); updateLogFiltBtn();
  renderLog();
});
function toggleDupes(on = !logDupes) {
  if (!on) { logDupes = null; ($('#logDupNote') as HTMLElement).hidden = true; renderLog(); return; }
  const groups = findDuplicates(logSource());
  logDupes = new Set([...groups.values()].flat());
  const n = groups.size;
  $('#logDupNote').innerHTML = `${n ? `<b>${n}</b> set${n === 1 ? '' : 's'} of duplicates (${logDupes.size} QSOs): the same call, UTC day, band and mode for the same place. Select the extra ones and use ⋯ → Delete selected, or edit them.` : 'No duplicates found.'}
    <button class="mini" id="dupSelExtra" title="Select all but the first QSO of each set" ${n ? '' : 'hidden'}>Select extras</button>
    <button class="mini" id="dupClose">Done</button>`;
  ($('#logDupNote') as HTMLElement).hidden = false;
  $('#dupClose').onclick = () => toggleDupes(false);
  $('#dupSelExtra').onclick = () => {
    for (const ids of groups.values()) {
      const sorted = ids.map((id) => findQso(id)!).sort((a, b) => a.timeOn.localeCompare(b.timeOn));
      sorted.slice(1).forEach((q) => logSel.add(q.id));
    }
    refreshLogSel();
  };
  renderLog();
}
$('#lfDupes').addEventListener('click', () => toggleDupes());
$('#btnFindDupes').addEventListener('click', () => { if (!D.logShown()) D.setPane('log'); toggleDupes(true); });
$('#btnSelClear').addEventListener('click', () => { logSel.clear(); refreshLogSel(); });
$('#btnSelExport').addEventListener('click', () => void saveAdif(selectedQsos(), `${(D.settings.myCall || 'log').replace(/\//g, '-')}-selected-${new Date().toISOString().slice(0, 10)}.adi`));
// ---- Put the selected QSOs in an activation (contacts made before the activation was set up) ----
function openAssignActivation() {
  const list = selectedQsos();
  if (!list.length) return;
  const now = activeRefs(D.settings).map((a) => ({ sig: a.sig, ref: a.ref }));
  const past = pastActivations(D.allQsos());
  const today = new Date().toISOString().slice(0, 10);
  const hasToday = list.some((q) => q.timeOn.slice(0, 10) === today);
  const progs = (sel: string) => PROGRAMS.map((p) => `<option${p === sel ? ' selected' : ''}>${esc(p)}</option>`).join('');
  const d = document.createElement('dialog');
  d.className = 'assignact';
  d.innerHTML = `<form method="dialog">
    <h3 style="margin-top:0">Put ${list.length} QSO${list.length === 1 ? '' : 's'} in an activation</h3>
    <p class="hint">For contacts made before you set up the activation, or logged under the wrong one. It changes your references (MY_SIG / MY_POTA_REF…) on these QSOs.</p>
    ${now.length ? `<label class="aaopt"><input type="radio" name="aa" value="now" checked> The one set now: <b>${esc(actsLabel(now))}</b></label>` : ''}
    ${past.length ? `<label class="aaopt"><input type="radio" name="aa" value="past"${now.length ? '' : ' checked'}> One from the log: <select id="aaPast">${past.map((p, i) => `<option value="${i}">${esc(p.day)} · ${esc(p.label)} · ${p.count} QSO${p.count === 1 ? '' : 's'}</option>`).join('')}</select></label>` : ''}
    <label class="aaopt"><input type="radio" name="aa" value="new"${now.length || past.length ? '' : ' checked'}> A new one:</label>
    <div class="aanew">${[0, 1, 2].map((i) => `<div class="row"><select class="aaSig">${progs(i === 0 ? 'POTA' : '')}</select><input class="aaRef" placeholder="${i === 0 ? 'US-4432' : 'optional'}" autocapitalize="characters" spellcheck="false"></div>`).join('')}</div>
    <label class="aaopt"><input type="radio" name="aa" value="none"> No activation (take them out of one)</label>
    <label class="aaopt" id="aaSetWrap"><input type="checkbox" id="aaSet"${hasToday && !now.length ? ' checked' : ''}> Also make it the activation I'm on now (new contacts go in it too)</label>
    <p class="hint" id="aaWarn"></p>
    <p class="hint">QSOs already sent to online logbooks, or in log files you've saved, aren't changed there: send or save them again.</p>
    <div class="row" style="justify-content:flex-end;gap:8px"><button value="cancel" class="sm">Cancel</button><button value="ok" class="sm primary" id="aaOk">Put them in</button></div>
  </form>`;
  document.body.append(d);
  const q = <T extends HTMLElement>(s: string) => d.querySelector(s) as T;
  const choice = () => (d.querySelector('input[name=aa]:checked') as HTMLInputElement | null)?.value ?? 'new';
  const chosen = (): Act[] | null => {
    const c = choice();
    if (c === 'now') return now;
    if (c === 'past') return past[Number(q<HTMLSelectElement>('#aaPast').value)]?.acts ?? null;
    if (c === 'none') return [];
    const rows = [...d.querySelectorAll('.aanew .row')].map((r) => ({ sig: (r.querySelector('.aaSig') as HTMLSelectElement).value, ref: (r.querySelector('.aaRef') as HTMLInputElement).value }));
    const acts = cleanActs(rows);
    return acts.length ? acts : null;
  };
  const refresh = () => {
    const acts = chosen();
    q<HTMLElement>('#aaSetWrap').hidden = choice() === 'none' || choice() === 'now';
    q<HTMLButtonElement>('#aaOk').disabled = acts === null;
    const other = acts ? inOtherActivation(list, acts) : [];
    q<HTMLElement>('#aaWarn').textContent = other.length ? `${other.length} of them ${other.length === 1 ? 'is' : 'are'} in another activation now and will move.` : '';
  };
  d.addEventListener('input', refresh);
  d.addEventListener('change', refresh);
  d.querySelectorAll('.aanew input, .aanew select').forEach((el) => el.addEventListener('focus', () => { (d.querySelector('input[value=new]') as HTMLInputElement).checked = true; refresh(); }));
  refresh();
  d.addEventListener('close', () => {
    const acts = d.returnValue === 'ok' ? chosen() : null;
    const setNow = q<HTMLInputElement>('#aaSet').checked && choice() !== 'none' && choice() !== 'now';
    d.remove();
    if (acts === null) return;
    const hadImported = list.some((x) => !D.qsos.includes(x));
    D.remember(acts.length ? `Put ${list.length} QSO${list.length === 1 ? '' : 's'} in ${actsLabel(acts)}` : `Took ${list.length} QSO${list.length === 1 ? '' : 's'} out of their activation`, hadImported);
    const n = assignActivation(list, acts);
    saveLog(D.qsos);
    if (hadImported) void saveHistory(D.history);
    if (setNow && acts.length) D.setActivations(acts);
    renderLog(); D.offerUndo();
    D.flash(n ? `${n} QSO${n === 1 ? '' : 's'} ${acts.length ? `now in ${actsLabel(acts)}` : 'taken out of their activation'}${setNow ? '; that\'s also the activation you\'re on now' : ''}` : 'Nothing to change: they were already there');
  }, { once: true });
  d.showModal();
}
$('#btnSelAct').addEventListener('click', () => openAssignActivation());
$('#btnSelDelete').addEventListener('click', () => {
  const list = selectedQsos();
  if (!list.length || !confirm(`Delete ${list.length} selected QSO${list.length === 1 ? '' : 's'} from DitDahDeck's log? (They stay in your logger and online logbooks if already sent.)`)) return;
  const hadImported = D.history.qsos.some((q) => logSel.has(q.id));
  D.remember(`Deleted ${list.length} QSO${list.length === 1 ? '' : 's'}`, hadImported);
  D.qsos = D.qsos.filter((q) => !logSel.has(q.id)); saveLog(D.qsos);
  if (hadImported) { D.history.qsos = D.history.qsos.filter((q) => !logSel.has(q.id)); void saveHistory(D.history); D.wbIndex = null; }
  logSel.clear(); renderLog(); D.offerUndo();
  if (logDupes) toggleDupes(true);
});
$('#btnSelLogger').addEventListener('click', async () => {
  const list = selectedQsos();
  if (!D.settings.udp.enabled) { D.flash('Logging over UDP is off (Settings → Logging)', true); return; }
  if (!confirm(`Send ${list.length} selected QSO${list.length === 1 ? '' : 's'} to the logger (${D.settings.udp.host}:${D.settings.udp.port})? It may create duplicates there.`)) return;
  for (const q of list) { await D.udp.logQso(q); await new Promise((r) => setTimeout(r, 100)); }
  D.flash(`Sent ${list.length} QSOs to the logger`);
});
$('#btnSelUpload').addEventListener('click', () => void D.uploadSelected(selectedQsos()));
$('#btnLogCols').addEventListener('click', () => {
  $('#colList').innerHTML = LOG_COLUMNS.map((c) => `<label class="colpick"><input type="checkbox" value="${c.id}" ${D.settings.logView.cols.includes(c.id) ? 'checked' : ''} /> ${esc(c.label)}</label>`).join('');
  ($('#dlgCols') as HTMLDialogElement).showModal();
});
$('#dlgCols').addEventListener('close', () => {
  if (($('#dlgCols') as HTMLDialogElement).returnValue !== 'ok') return;
  const picked = [...document.querySelectorAll<HTMLInputElement>('#colList input:checked')].map((c) => c.value);
  D.settings.logView.cols = picked.length ? picked : ['time', 'call'];
  save(D.settings); renderLog();
});
$('#colReset').addEventListener('click', () => {
  const d = defaultLogView().cols;
  document.querySelectorAll<HTMLInputElement>('#colList input').forEach((c) => { c.checked = d.includes(c.value); });
});
$('#btnLogStats').addEventListener('click', () => $('#btnAwards').click());
// Cabrillo contest logs (from a contest in the calendar, or the selected QSOs).
const openCabrilloNow = (list: Qso[], preset: import('./cabrilloui').CabrilloPreset) => {
  if (!list.length) { D.flash('Nothing to export'); return; }
  // No contest named: if the QSOs fall in a contest on the calendar, start from that one (and only its QSOs).
  if (!preset.contest) {
    const g = guessContest(list);
    if (g) { list = g.list; preset = { ...preset, title: `${g.entry.name} ${g.entry.start.getUTCFullYear()}`, contest: g.entry.def!.cabrillo!, ...g.entry.def!.cab }; }
  }
  void openCabrilloUi(list, preset);
};
const openCabrilloUi = (list: Qso[], preset: import('./cabrilloui').CabrilloPreset) => import('./cabrilloui').then((m) => m.openCabrillo({
  me: () => ({ call: D.settings.myCall, state: D.settings.myState, grid: D.settings.myGrid, name: D.settings.myName }), version: __APP_VERSION__, save: downloadText, flash: D.flash,
}, list, preset));
/** The calendar contest most of these QSOs were made in (at least half of them), with its QSOs. */
function guessContest(list: Qso[]) {
  const times = list.map((q) => q.timeOn).sort();
  const from = new Date(new Date(times[0]).getTime() - 86_400_000), to = new Date(new Date(times[times.length - 1]).getTime() + 86_400_000);
  let best: { entry: CalEntry; list: Qso[] } | null = null;
  for (const e of entriesBetween(from, to).filter((x) => x.def?.cabrillo && x.kind !== 'sprint')) {
    const got = contestQsos(e, list);
    if (got.length && (!best || got.length > best.list.length)) best = { entry: e, list: got };
  }
  return best && best.list.length * 2 >= list.length ? best : null;
}
$('#btnSelCabrillo').addEventListener('click', () => openCabrilloNow(selectedQsos(), { title: 'selected QSOs', contest: '' }));
// The calendar icon lights up while a contest or event is on (the kinds picked in the calendar's filter).
function updateCalLive() {
  let kinds = ['contest', 'event', 'mine'];
  let muted: string[] = [];
  try { const p = JSON.parse(localStorage.getItem('ditdahdeck.cal.v1') ?? '{}'); if (Array.isArray(p.kinds)) kinds = p.kinds; if (Array.isArray(p.muted)) muted = p.muted; } catch { /* defaults */ }
  const key = (e: CalEntry) => (e.event ? `mine:${e.event.id}` : e.def?.id ?? e.key);
  const now = new Date();
  const on = entriesBetween(new Date(now.getTime() - 60_000), new Date(now.getTime() + 60_000), D.settings.events)
    .filter((e) => kinds.includes(e.kind) && !muted.includes(key(e)) && e.start <= now && e.end > now);
  const b = $('#btnCal');
  b.classList.toggle('live', on.length > 0);
  // A contest or event just started: a notification on the phone (once each).
  if (isAndroid() && on.length) {
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem('dd.calNotified') ?? '[]'); } catch { /* none */ }
    const fresh = on.filter((e) => !seen.includes(e.key) && now.getTime() - e.start.getTime() < 30 * 60_000);
    for (const e of fresh) void phoneNotify(`On now: ${e.name}`, e.def?.exchange?.[0] ? `Exchange: ${e.def.exchange[0]}` : 'Open the calendar for the details.', 'spots');
    if (fresh.length) { try { localStorage.setItem('dd.calNotified', JSON.stringify([...seen, ...fresh.map((e) => e.key)].slice(-60))); } catch { /* storage off */ } }
  }
  b.title = on.length ? `On now: ${on.map((e) => e.name).join(', ')}. Click for the calendar.` : 'Calendar: contests and operating events coming up, with their rules, exchange and how to take part';
}
updateCalLive();
setInterval(updateCalLive, 60_000);
// Calendar: contests and operating events.
let calWinP: Promise<{ open(): void }> | null = null;
$('#btnCal').addEventListener('click', async () => {
  calWinP ??= import('./calendar').then((m) => m.initCalendar({
    events: () => D.settings.events,
    qsos: D.allQsos,
    addEvents: (list) => {
      D.settings.events = [...D.settings.events, ...list.map((e) => newEvent(e))];
      save(D.settings);
      if (D.dlg.open) D.renderEvents(D.settings.events.map((e) => ({ ...e, calls: [...e.calls] })));
      D.renderSpots();
    },
    watchCalls: (calls) => {
      const have = new Set(D.settings.alerts.calls.map((c) => c.toUpperCase()));
      const add = calls.map((c) => c.toUpperCase()).filter((c) => !have.has(c));
      D.settings.alerts.calls = [...D.settings.alerts.calls, ...add];
      save(D.settings);
      if (D.dlg.open) inp('#alCalls').value = D.settings.alerts.calls.join(', ');
      D.renderSpots();
      return add.length;
    },
    watched: () => D.settings.alerts.calls,
    openEvents: () => D.openSettings('spots', 'events'),
    mutedChanged: updateCalLive,
    cabrillo: (list, e) => openCabrilloNow(list, { title: `${e.name} ${e.start.getUTCFullYear()}`, contest: e.def?.cabrillo ?? '', ...e.def?.cab }),
    wrapup: (e) => D.openWrapup?.(e),
    flash: D.flash,
  }));
  (await calWinP).open();
  $('#dlgCal')?.addEventListener('close', updateCalLive, { once: true });
});
$('#btnLogbook').addEventListener('click', () => D.setPane('log'));
// "⋯" menu
$('#btnLogMore').addEventListener('click', (e) => {
  e.stopPropagation();
  const m = $('#logMore');
  m.hidden = !m.hidden;
  if (m.hidden || window.matchMedia('(max-width: 700px)').matches) return;
  // On top of everything (the toolbar too): the menu lives on <body>, placed by the button. It opens downward if
  // there's room, otherwise upward (the logbook below the map), and scrolls if it's still too long.
  if (m.parentElement !== document.body) document.body.append(m);
  const r = $('#btnLogMore').getBoundingClientRect();
  const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
  m.style.maxHeight = '';
  m.classList.add('floating');
  m.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
  const up = m.scrollHeight > below && above > below;
  m.style.top = up ? 'auto' : `${r.bottom + 4}px`;
  m.style.bottom = up ? `${window.innerHeight - r.top + 4}px` : 'auto';
  m.style.maxHeight = `${Math.max(160, up ? above : below)}px`;
});
document.addEventListener('click', () => { $('#logMore').hidden = true; });
// ADIF import → history
$('#btnImport').addEventListener('click', () => inp('#fImport').click());
inp('#fImport').addEventListener('change', async (e) => {
  const files = [...((e.target as HTMLInputElement).files ?? [])];
  (e.target as HTMLInputElement).value = '';
  let added = 0, read = 0;
  for (const f of files) {
    try {
      const recs = parseAdif(await f.text()).map(adifToQso).filter((q): q is Qso => !!q);
      // Into the logbook you're logging into, if you say so (a whole history landing in today's activation logbook would be a surprise).
      const into = activeBook();
      if (into && recs.length && confirm(`Put the ${recs.length} QSO${recs.length === 1 ? '' : 's'} from ${f.name} into the logbook "${books().find((x) => x.id === into)?.name}"?\n\nCancel puts them in the main logbook.`)) for (const r of recs) r.book = into;
      read += recs.length;
      added += await addToHistory(D.history, recs, f.name);
    } catch (err) { alert(`Couldn't import ${f.name}: ${(err as Error).message}`); }
  }
  D.wbIndex = null;
  renderLog(); D.updateQInfo();
  alert(read ? `Imported ${added} QSO${added === 1 ? '' : 's'} (${read - added} already there).\n\nThey're used for worked-before, hunting and awards. They aren't sent to your logger or included in DitDahDeck's exports.`
    : 'No QSOs found in that file. Is it an ADIF (.adi) export?');
});
$('#btnClearHist').addEventListener('click', async () => {
  if (!D.history.qsos.length) { D.flash('No imported history'); return; }
  if (!confirm(`Remove the ${D.history.qsos.length} imported QSOs? Your DitDahDeck log isn't affected.${D.settings.sync.on ? '\n\nSync is on, so they\'re removed from your other devices too.' : ''}`)) return;
  await clearHistory(D.history); D.wbIndex = null; renderLog(); D.updateQInfo();
});
void loadHistory().then((h) => { D.history = h; D.histReady = true; D.wbIndex = null; renderLog(); D.updateQInfo(); });
async function downloadText(name: string, text: string) {
  if (isAndroid()) { try { await shareFiles([{ name, text }]); } catch (e) { D.flash((e as Error).message, true); } return; }
  const file = new File([text], name, { type: 'text/plain' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch { /* fall through */ }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('#btnExport').addEventListener('click', () => {
  const name = `ditdahdeck-${activationLabel(D.settings).replace(/[^A-Z0-9-]+/gi, '_') || 'log'}-${new Date().toISOString().slice(0, 10)}.adi`;
  void saveAdif(filteredLog(), name);
});
$('#btnExportCab').addEventListener('click', () => openCabrilloNow(filteredLog(), { title: 'the logbook as shown', contest: '' }));
$('#btnResend').addEventListener('click', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const todays = D.qsos.filter((q) => q.timeOn.slice(0, 10) === today);
  if (!confirm(`Send today's ${todays.length} QSOs to the logger again? It may create duplicates there.`)) return;
  for (const q of todays) { await D.udp.logQso(q); await new Promise((r) => setTimeout(r, 100)); }
  D.flash(`Re-sent ${todays.length} QSOs`);
});
$('#btnClearLog').addEventListener('click', () => {
  if (!confirm(D.settings.sync.on ? 'Delete all QSOs in your DitDahDeck log? Sync is on, so they\'re deleted on your other devices too. Export first if you need them.' : 'Delete all QSOs stored in DitDahDeck on this device? Export first if you need them.')) return;
  D.remember('Cleared the log', false);
  D.qsos = []; saveLog(D.qsos); renderLog(); D.offerUndo();
});

// ---- QSO recordings (qsoaudio.ts): a small player at the bottom, with Save ----
let playUrl = '';
async function playRecording(id: string) {
  const wav = await getRecording(id);
  const q = findQso(id);
  if (!wav) { D.flash('That recording is gone (deleted to make room?)', true); return; }
  document.querySelector('.qaplayer')?.remove();
  if (playUrl) URL.revokeObjectURL(playUrl);
  playUrl = URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' }));
  const bar = document.createElement('div');
  bar.className = 'updbar qaplayer';
  const name = `${q?.call ?? 'qso'}-${(q?.timeOn ?? '').slice(0, 16).replace(/[-:T]/g, '')}.wav`.replace(/[^A-Za-z0-9._-]/g, '_');
  bar.innerHTML = `<span><b>${esc(q?.call ?? '')}</b> ${esc((q?.timeOn ?? '').slice(0, 16).replace('T', ' '))}z ${esc(q?.mode ?? '')}</span>
    <audio controls autoplay src="${playUrl}"></audio><a class="btn sm" href="${playUrl}" download="${esc(name)}">Save</a><button type="button" class="sm" data-qa="x" aria-label="Close">✕</button>`;
  // The Android app's web view ignores download links: there, Save goes through the share sheet (Files, Drive, email…).
  if (isAndroid()) bar.querySelector('a[download]')!.addEventListener('click', (e) => {
    e.preventDefault();
    let bin = ''; for (let i = 0; i < wav.length; i += 0x8000) bin += String.fromCharCode(...wav.subarray(i, i + 0x8000));
    void shareBinary(name, btoa(bin), 'audio/wav').catch((er) => D.flash((er as Error).message, true));
  });
  bar.querySelector('[data-qa=x]')!.addEventListener('click', () => { bar.remove(); URL.revokeObjectURL(playUrl); playUrl = ''; });
  document.body.append(bar);
}

// Settings → Logging → QSO recordings.
{
  const on = document.getElementById('qaOn') as HTMLInputElement | null;
  const sec = document.getElementById('qaSec') as HTMLSelectElement | null;
  const max = document.getElementById('qaMax') as HTMLInputElement | null;
  const fill = () => {
    const c = D.settings.qsoAudio ?? defaultQsoAudio();
    if (!on || !sec || !max) return;
    on.checked = c.on; sec.value = String(c.seconds); max.value = String(c.maxMb);
    void recordingsSize().then((r) => { const n = document.getElementById('qaNote'); if (n) n.textContent = `A ▶ appears on the QSO in the logbook; click it to listen or save the WAV file. ${r.count ? `${r.count} recording${r.count === 1 ? '' : 's'}, ${(r.bytes / 1048576).toFixed(1)} MB.` : ''}`; });
  };
  const read = () => {
    if (!on || !sec || !max) return;
    D.settings.qsoAudio = { on: on.checked, seconds: Number(sec.value) as 30 | 60 | 120, maxMb: Math.max(20, Number(max.value) || 250) };
    save(D.settings);
  };
  fill();
  document.getElementById('btnSettings')?.addEventListener('click', () => setTimeout(fill, 0));
  [on, sec, max].forEach((el) => el?.addEventListener('change', read));
}

// ---- Fill in missing details after the fact, and change my grid (Jan 2027) ----
/** Put changed QSOs back where they live (this device's log or the imported log) and save. */
function putBack(changed: Qso[]) {
  if (!changed.length) return;
  const byId = new Map(changed.map((q) => [q.id, q]));
  let hist = false;
  D.qsos = D.qsos.map((q) => byId.get(q.id) ?? q);
  if (D.history.qsos.some((q) => byId.has(q.id))) { hist = true; D.history.qsos = D.history.qsos.map((q) => byId.get(q.id) ?? q); }
  backfillDistance(changed.map((q) => (D.qsos.find((x) => x.id === q.id) ?? D.history.qsos.find((x) => x.id === q.id))!).filter(Boolean), D.settings.myGrid);
  saveLog(D.qsos); if (hist) void saveHistory(D.history);
  renderLog();
}
/** The callbook (or, with none set, the offline call database) for one call. */
async function lookForFill(call: string): Promise<FillAnswer> {
  const lk = D.settings.lookup;
  if (lk.primary !== 'none') {
    if (navigator.onLine === false) return 'failed';
    const r = await lookupCall(call, lk.primary as Provider, lk.fallback as Provider, lk, true);
    if (r.ok) return { name: r.info.name, qth: r.info.qth, state: r.info.state, county: r.info.county, country: r.info.country, grid: r.info.grid, lat: r.info.lat, lon: r.info.lon, dxcc: r.info.dxcc };
    if (!r.notFound) return 'failed';
  }
  const o = await lookupOffline(call).catch(() => null);
  return o ? { name: o.name, qth: o.qth, state: o.state } : 'notfound';
}
let filling = false;
/** Look the calls up again and fill what's empty. `quiet`: the automatic run (a line only when something changed). */
async function runFill(list: Qso[], quiet: boolean) {
  if (filling || !list.length) return;
  filling = true;
  const changed: Qso[] = [];
  try {
    const r = await fillMissing(list, lookForFill, (q) => changed.push(q), {
      gapMs: 350, onStep: (i, n) => { if (!quiet) $('#logHint').textContent = `Looking up ${i} of ${n}…`; },
    });
    // Undo only when something was filled (the "looked up" marks alone aren't worth an Undo step).
    if (!quiet && r.filled) D.remember(`Filled in details for ${r.filled} QSO${r.filled === 1 ? '' : 's'}`, list.some(isImportedQso));
    putBack(changed);
    const msg = r.filled ? `Filled in details for ${r.filled} QSO${r.filled === 1 ? '' : 's'}` : 'Nothing new to fill in';
    const more = [r.notFound ? `${r.notFound} not in the callbook` : '', r.stopped ? 'stopped: can\'t reach the callbook (offline?)' : r.failed ? `${r.failed} couldn't be looked up` : ''].filter(Boolean).join(' · ');
    if (!quiet || r.filled) D.flash(more ? `${msg} · ${more}` : msg, !quiet && r.stopped);
    if (!quiet && r.filled) D.offerUndo();
  } finally { filling = false; }
}
$('#btnSelFill').addEventListener('click', () => { void runFill(selectedQsos(), false); });
$('#btnFillAll').addEventListener('click', () => {

  const list = filteredLog().filter(missingDetails);
  if (!list.length) { D.flash('Every QSO shown has its name, place and grid'); return; }
  if (list.length > 50 && !confirm(`Look up ${list.length} QSOs with missing details? It takes about ${Math.ceil(list.length * 0.4 / 60)} min, one call at a time.`)) return;
  void runFill(list, false);
});
/** Automatically, once back online (and a minute after start-up): this device's QSOs of the last two weeks still waiting. */
function autoFill() {
  if (D.settings.lookup.autoFill === false || navigator.onLine === false || navigator.webdriver) return;
  const list = autoFillCandidates(D.qsos).slice(0, 100);
  if (list.length) void runFill(list, true);
}
window.addEventListener('online', () => setTimeout(autoFill, 5000));
setTimeout(autoFill, 60_000);

/** Change my grid on the selected QSOs. */
function changeMyGrid(list: Qso[], suggest: string) {
  if (!list.length) return;
  const dlg = document.createElement('dialog');
  dlg.className = 'deskdlg lbdlg';
  const had = [...new Set(list.map((q) => q.myGrid || '(none)'))].slice(0, 4).join(', ');
  dlg.innerHTML = `<form method="dialog"><h2>My grid for ${list.length} QSO${list.length === 1 ? '' : 's'}</h2>
    <p class="hint">Where you were for these contacts. Now: ${esc(had)}. Distances are worked out again; QSOs already sent to online logbooks keep the old grid there until you send them again.</p>
    <label>Grid <input class="mgGrid mono" value="${esc(suggest)}" maxlength="8" autocomplete="off" spellcheck="false" /></label>
    <div class="row" style="justify-content:flex-end"><button value="cancel">Cancel</button><button value="ok" class="primary">Change</button></div></form>`;
  document.body.append(dlg);
  const box = dlg.querySelector<HTMLInputElement>('.mgGrid')!;
  dlg.querySelector('form')!.addEventListener('submit', (e) => {
    if ((e.submitter as HTMLButtonElement | null)?.value === 'ok' && !validGrid(box.value)) { e.preventDefault(); box.setCustomValidity('A grid like DM43 or DM43cf'); box.reportValidity(); }
  });
  box.addEventListener('input', () => box.setCustomValidity(''));
  dlg.addEventListener('close', () => {
    const g = validGrid(box.value);
    dlg.remove();
    if (dlg.returnValue !== 'ok' || !g) return;
    D.remember(`Changed my grid on ${list.length} QSO${list.length === 1 ? '' : 's'}`, list.some(isImportedQso));
    putBack(list.map((q) => withMyGrid(q, g)!));
    D.flash(`My grid is ${g} on ${list.length} QSO${list.length === 1 ? '' : 's'}`);
    D.offerUndo();
  }, { once: true });
  dlg.showModal(); box.select();
}
/** My grid changed (Settings, or a park's grid): offer it to the QSOs of the last 12 hours logged under the old one. */
function offerGridFix(oldGrid: string) {
  const g = validGrid(D.settings.myGrid);
  if (!g) return;
  const list = qsosUnderOldGrid(D.qsos, oldGrid, Date.now() - 12 * 3_600_000).filter((q) => (q.myGrid ?? '').toUpperCase() !== g.toUpperCase());
  document.querySelector('.gridfixbar')?.remove();
  if (!list.length) return;
  const bar = document.createElement('div');
  bar.className = 'updbar gridfixbar';
  bar.innerHTML = `<span>Your grid is now <b>${esc(g)}</b>. ${list.length} QSO${list.length === 1 ? '' : 's'} from the last 12 hours ${list.length === 1 ? 'has' : 'have'} ${oldGrid ? `<b>${esc(oldGrid)}</b>` : 'no grid'}. Were they made here?</span>
    <button type="button" class="sm primary" data-g="yes">Change ${list.length === 1 ? 'it' : 'them'} to ${esc(g)}</button><button type="button" class="sm" data-g="pick">Choose…</button><button type="button" class="sm" data-g="no">No</button>`;
  bar.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-g]')?.dataset.g;
    if (!k) return;
    bar.remove();
    if (k === 'yes') {
      D.remember(`Changed my grid on ${list.length} QSO${list.length === 1 ? '' : 's'}`, false);
      putBack(list.map((q) => withMyGrid(q, g)!));
      D.flash(`My grid is ${g} on ${list.length} QSO${list.length === 1 ? '' : 's'}`); D.offerUndo();
    } else if (k === 'pick') { logSel.clear(); list.forEach((q) => logSel.add(q.id)); renderLog(); D.flash(`Selected the ${list.length}: untick any made elsewhere, then Log ⋯ → Change my grid…`); }
  });
  document.body.append(bar);
  setTimeout(() => bar.remove(), 120_000);
}
$('#btnSelMyGrid').addEventListener('click', () => { changeMyGrid(selectedQsos(), D.settings.myGrid); });

  return {
    openCabrilloNow,
    downloadText,
    get filteredLog() { return filteredLog; },
    logRowAction,
    get logSel() { return logSel; },
    changeMyGrid,
    offerGridFix,
    miniLogTable,
    openCallCard,
    renderLog,
    saveAdif,
    selectLog,
  };
}
