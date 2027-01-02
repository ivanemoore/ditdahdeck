import { myBands } from '../region';
import { activeRefs, activationLabel, save, rigInfo, type OpMode, type Settings } from '../settings';
import { BANDS, bandOf } from '../bands';
import { flushQueue, queuedSpots, queueFailed, routeFor, sendSelfSpots, type SelfSpot, type SpotResult } from '../spots/selfspot';
import { baseCall } from '../lookup/callbook';
import { filterSpots, type Spot } from '../spots/spots';
import { isActivator } from '../spots/hide';
import { adifMode, type Qso } from '../log/qso';
import { buildSummary, initSummary, type ActSummary } from './actsummary';
import { activationGroups, activationOutings } from '../actfiles';
import { actGoal, hmm, leaveByMs, leaveByStage, respotReason } from '../acttimer';
import { dueSchedule, loadTold, planRefs, remindText, saveTold, toldKey } from '../schedremind';
import { loadPlans, scheduleEntries } from '../plan';
import { loadTrips } from '../trip';
import { notify } from '../alerts';
import { qsoLatLon } from '../log/logview';
import { initProp } from './prop';
import { httpGetText, httpGetJson } from '../platform';
import { gridToLatLon } from '../geo';
import { initGoals } from './goalsui';
import { dxccOf } from '../dxcc';
import { saveOffline, type OfflineDeps } from './offlineui';
import { isAndroid } from '../android';
import { pruneAreas } from '../offlinemaps';
import { type initPlanner } from './planner';
import { cachedRef, nearbyRefs, type NearbyRef } from '../spots/refs';
import { nearbyCurrentHtml, nearbyHtml, refHistory } from './actnearby';
import type * as L from 'leaflet';
import { Lf, loadLeaflet } from '../leafletlazy';
import { type initTripPlanner } from './tripplanner';
import { type ActivateView } from '../activate';
import { type initLogbookPane } from './logbookpane';
import { type initMapPane } from './mappane';
import { type initSpotsTable } from './spotstable';
import { type initUploadsUi } from './uploadsui';
import { type Pane } from './markup';
import { type Radio, type RadioState } from '../radio/types';
import { type initSettingsDialog } from './settingsdialog';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** What this part of the app uses from the rest of main.ts (read when used, so start-up order doesn't matter). */
export interface ActDashDeps {
  readonly SIG_COLORS: Record<string, string>;
  /** The programs (references) to look for nearby. */
  readonly SIGS: string[];
  readonly actView: ActivateView;
  readonly allQsos: () => Qso[];
  readonly curOpMode: () => OpMode;
  readonly downloadText: (...a: Parameters<ReturnType<typeof initLogbookPane>['downloadText']>) => ReturnType<ReturnType<typeof initLogbookPane>['downloadText']>;
  readonly drawSavedAreas: (...a: Parameters<ReturnType<typeof initMapPane>['drawSavedAreas']>) => ReturnType<ReturnType<typeof initMapPane>['drawSavedAreas']>;
  readonly ensureMap: (...a: Parameters<ReturnType<typeof initMapPane>['ensureMap']>) => ReturnType<ReturnType<typeof initMapPane>['ensureMap']>;
  readonly flash: (msg: string, bad?: boolean) => void;
  goalsUi: ReturnType<typeof initGoals> | undefined;
  readonly hiddenCalls: Set<string>;
  readonly importedActivated: Record<string, number>;
  readonly importedParks: string[];
  lastSpotFetch: number;
  readonly log: (dir: string, text: string) => void;
  readonly mappaneUi: ReturnType<typeof initMapPane>;
  readonly onRadioBand: (...a: Parameters<ReturnType<typeof initSpotsTable>['onRadioBand']>) => ReturnType<ReturnType<typeof initSpotsTable>['onRadioBand']>;
  readonly openActFiles: (...a: Parameters<ReturnType<typeof initUploadsUi>['openActFiles']>) => ReturnType<ReturnType<typeof initUploadsUi>['openActFiles']>;
  readonly pane: () => Pane;
  propPill: ReturnType<typeof initProp> | undefined;
  readonly qFreq: HTMLInputElement;
  readonly qMode: HTMLSelectElement;
  readonly qsos: Qso[];
  readonly radio: (Radio & { stopCw?: () => void }) | null;
  readonly radioBandList: (...a: Parameters<ReturnType<typeof initSpotsTable>['radioBandList']>) => ReturnType<ReturnType<typeof initSpotsTable>['radioBandList']>;
  readonly renderActRows: (...a: Parameters<ReturnType<typeof initSettingsDialog>['renderActRows']>) => ReturnType<ReturnType<typeof initSettingsDialog>['renderActRows']>;
  readonly renderMapExtras: (...a: Parameters<ReturnType<typeof initMapPane>['renderMapExtras']>) => ReturnType<ReturnType<typeof initMapPane>['renderMapExtras']>;
  readonly renderSpots: (...a: Parameters<ReturnType<typeof initSpotsTable>['renderSpots']>) => ReturnType<ReturnType<typeof initSpotsTable>['renderSpots']>;
  readonly setPane: (...a: Parameters<ReturnType<typeof initMapPane>['setPane']>) => ReturnType<ReturnType<typeof initMapPane>['setPane']>;
  readonly settings: Settings;
  readonly settingsdialogUi: ReturnType<typeof initSettingsDialog>;
  readonly spotFilterOpts: (...a: Parameters<ReturnType<typeof initSpotsTable>['spotFilterOpts']>) => ReturnType<ReturnType<typeof initSpotsTable>['spotFilterOpts']>;
  readonly spots: Spot[];
  readonly st: RadioState;
  readonly updateQInfo: () => void;
  readonly uploadsuiUi: ReturnType<typeof initUploadsUi>;
}

export function initActDash(D: ActDashDeps) {


// ======================================================================
// Activation dashboard
// ======================================================================
let lastSelfSpotAt = 0;
// Whether this activation (these references, this UTC day) has been spotted yet: the button says Spot me until it has.
const SPOTTED_KEY = 'ditdahdeck.spottedActivation.v1';
const activationSig = () => `${new Date().toISOString().slice(0, 10)}|${activeRefs(D.settings).map((a) => `${a.sig}:${a.ref.toUpperCase()}`).sort().join(',')}`;
// When this activation started (for time on site), and its leave-by time: kept with the activation's signature.
const START_KEY = 'ditdahdeck.actStart.v1';
function actStart(): { sig: string; at: number; leave?: string; told?: string } {
  const sig = activationSig();
  let v: { sig: string; at: number; leave?: string; told?: string } | null = null;
  try { v = JSON.parse(localStorage.getItem(START_KEY) ?? 'null'); } catch { /* none */ }
  if (!v || v.sig.split('|')[1] !== sig.split('|')[1] || Date.now() - v.at > 20 * 3_600_000) { v = { sig, at: Date.now() }; try { localStorage.setItem(START_KEY, JSON.stringify(v)); } catch { /* full */ } }
  return v;
}
const setActStart = (v: ReturnType<typeof actStart>) => { try { localStorage.setItem(START_KEY, JSON.stringify(v)); } catch { /* full */ } };
let toldReason = '', toldAt = 0;
function markSpotted() { lastSelfSpotAt = Date.now(); try { localStorage.setItem(SPOTTED_KEY, activationSig()); } catch { /* ignore */ } }
const spottedThisActivation = () => { try { return localStorage.getItem(SPOTTED_KEY) === activationSig(); } catch { return lastSelfSpotAt > 0; } };
function activationQsos() {
  const acts = activeRefs(D.settings);
  if (!acts.length) return [];
  const today = new Date().toISOString().slice(0, 10);
  const refs = new Set(acts.map((a) => a.ref.toUpperCase()));
  return D.qsos.filter((q) => q.timeOn.slice(0, 10) === today
    && ((q.myActs ?? []).some((a) => refs.has(a.ref.toUpperCase())) || (q.myRef ?? '').split(',').some((r) => refs.has(r.trim().toUpperCase()))));
}
const ago = (ms: number) => { const m = Math.floor(ms / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
function renderActStrip() {
  const acts = activeRefs(D.settings);
  const strip = $('#actStrip');
  strip.hidden = !acts.length;
  if (!acts.length) return;
  const list = activationQsos();
  $('#actRefs').innerHTML = acts.map((a) => `<span class="sb" style="--c:${D.SIG_COLORS[a.sig] ?? '#8b9bab'}">${esc(a.sig)}</span> <b class="mono">${esc(a.ref)}</b>`).join(' ');
  const goal = actGoal(acts.map((a) => a.sig));
  $('#actN').textContent = String(list.length);
  $('#actGoal').textContent = String(goal);
  $('#actCount').title = `QSOs today (UTC) for this activation: ${goal} make it count (${[...new Set(acts.map((a) => a.sig))].join(', ')})`;
  ($('#actBar') as HTMLElement).style.width = `${Math.min(100, (list.length / goal) * 100)}%`;
  $('#actBar').classList.toggle('done', list.length >= goal);
  const byBand: Record<string, number> = {};
  for (const q of list) { const b = bandOf(q.freqHz)?.name ?? '?'; byBand[b] = (byBand[b] ?? 0) + 1; }
  $('#actBands').textContent = Object.entries(byBand).map(([b, n]) => `${b}m ${n}`).join(' · ');
  const first = list[0] ? Date.parse(list[0].timeOn) : 0;
  const last = list.length ? Date.parse(list[list.length - 1].timeOn) : 0;
  const el = first ? Math.floor((Date.now() - first) / 60_000) : 0;
  const start = actStart();
  $('#actTimer').textContent = `⏱ ${hmm(Date.now() - start.at)}`;
  $('#actTimer').title = `On site since ${new Date(start.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${first ? `; first QSO ${el} min ago` : '; no QSOs yet'}`;
  // Leave by: the countdown, and a reminder 15 minutes before and at the time (once each).
  const li = $('#actLeave') as HTMLInputElement;
  if (document.activeElement !== li) li.value = start.leave ?? '';
  const at = start.leave ? leaveByMs(start.leave) : null;
  $('#actLeaveIn').textContent = at ? (at > Date.now() ? `in ${hmm(at - Date.now())}` : 'now') : '';
  const stage = at ? leaveByStage(at, Date.now()) : null;
  if (stage && start.told !== stage && !(stage === 'soon' && start.told === 'now')) {
    setActStart({ ...start, told: stage });
    leaveBar(stage === 'now' ? `Time to go: it's ${start.leave}. QRT ends the activation (log files, uploads and a summary).` : `15 minutes until you planned to leave (${start.leave}).`);
  }
  $('#actLast').textContent = last ? `last QSO ${ago(Date.now() - last)}` : '';
  const q = queuedSpots();
  updateP2pChip();
  $('#actQueue').textContent = q ? `${q} spot${q === 1 ? '' : 's'} waiting for signal` : '';
  // Nudge: quiet for 10 minutes and no spot in the last 10 minutes.
  const spotted = spottedThisActivation();
  const me = baseCall(D.settings.myCall || '').toUpperCase();
  const mine = me ? D.spots.filter((sp) => baseCall(sp.call).toUpperCase() === me).map((sp) => sp.time) : [];
  const why = respotReason({ now: Date.now(), qsoTimes: list.map((x) => Date.parse(x.timeOn)), lastSelfSpot: lastSelfSpotAt, myLatestSpot: mine.length ? Math.max(...mine) : null, spotted });
  const rb = $('#btnRespot');
  rb.textContent = spotted ? 'Re-spot' : 'Spot me';
  ($('#btnRespotEdit') as HTMLElement).hidden = !spotted; // Spot me already opens the window
  rb.classList.toggle('nudge', !spotted || (!!why && D.st.connected));
  rb.title = !spotted ? 'Spot this activation: choose the frequency, mode and comment'
    : why ? `Spot yourself again? ${why[0].toUpperCase()}${why.slice(1)}` : 'Spot yourself again on the current frequency';
  // Say it once when a reason first appears (and not again for 15 minutes).
  if (spotted && why && D.st.connected && (why.split(' (')[0] !== toldReason || Date.now() - toldAt > 15 * 60_000)) {
    toldReason = why.split(' (')[0]; toldAt = Date.now();
    D.flash(`Re-spot? ${why[0].toUpperCase()}${why.slice(1)}`);
  }
}
/** Park-to-park while activating: other activators on bands the radio has, not yet worked on that band today. */
function updateP2pChip() {
  const btn = $('#btnP2p');
  const acts = activeRefs(D.settings);
  if (!acts.length) { btn.hidden = true; return; }
  const today = new Date().toISOString().slice(0, 10);
  const done = new Set(D.qsos.filter((q) => q.timeOn.slice(0, 10) === today).map((q) => `${baseCall(q.call)}|${bandOf(q.freqHz)?.name}`));
  const me = baseCall(D.settings.myCall || '').toUpperCase();
  // Same mode, program and age filters as the list (so the count matches what clicking shows), any band the radio has.
  const pool = filterSpots(D.spots, { ...D.spotFilterOpts(), band: null }, (hz) => bandOf(hz)?.name ?? null);
  const n = new Set(pool.filter((sp) => isActivator(sp) && !sp.qrt && D.onRadioBand(sp) && !D.hiddenCalls.has(sp.call)
    && baseCall(sp.call).toUpperCase() !== me && !done.has(`${baseCall(sp.call)}|${bandOf(sp.freqHz)?.name}`)).map((sp) => sp.call)).size;
  $('#p2pN').textContent = String(n);
  btn.hidden = !n && !D.settings.spots.hide.p2pOnly;
  btn.classList.toggle('on', !!D.settings.spots.hide.p2pOnly);
}
$('#btnP2p').addEventListener('click', () => {
  const h = D.settings.spots.hide;
  h.p2pOnly = !h.p2pOnly; save(D.settings); D.renderSpots();
  D.flash(h.p2pOnly ? 'Showing other activators only (Spot Filters → Only Show)' : 'Showing all spots again');
});
/** Spot all ready activations on the current frequency, queueing what can't be sent for lack of signal. */
// The frequency and mode of the last self-spot, so Re-spot and QRT work without the radio connected.
const LASTSPOT_KEY = 'ditdahdeck.lastSelfSpot.v1';
function rememberSpot(freqHz: number, mode: string) { try { localStorage.setItem(LASTSPOT_KEY, JSON.stringify({ freqHz, mode, at: Date.now() })); } catch { /* ignore */ } }
function lastSpot(): { freqHz: number; mode: string } | null { try { const j = JSON.parse(localStorage.getItem(LASTSPOT_KEY) ?? 'null'); return j && j.freqHz > 0 && Date.now() - j.at < 24 * 3600_000 ? j : null; } catch { return null; } }
async function quickSpot(comment: string, detailed = false): Promise<void> {
  const acts = activeRefs(D.settings).filter((a) => routeFor(a.sig, D.settings.spotting).ready);
  if (!acts.length) { D.flash('Nothing to spot — add your activation (and any keys) in Settings', true); return; }
  // Frequency: the radio, else the log bar, else your last spot (a QRT goes where you were spotted).
  const prev = lastSpot();
  const typed = parseFloat(D.qFreq.value);
  let freqHz = D.st.connected ? D.st.freqHz : typed > 0 ? typed * 1000 : prev?.freqHz ?? 0;
  let mode = D.st.connected ? (adifMode(D.st.mode).mode === 'SSB' ? 'SSB' : adifMode(D.st.mode).mode) : typed > 0 ? D.qMode.value : prev?.mode ?? D.qMode.value;
  if (!freqHz) {
    const ans = prompt('Frequency to spot (kHz)? The radio isn\'t connected and there\'s no earlier spot to use.', '');
    const k = parseFloat(ans ?? '');
    if (!(k > 0)) return;
    freqHz = k * 1000;
    mode = D.qMode.value || mode;
  }
  const sp: SelfSpot = { myCall: D.settings.myCall, freqHz, mode, comment, activations: acts };
  let results: SpotResult[];
  try { results = await sendSelfSpots(sp, D.settings.spotting); } catch (e) { results = [{ target: 'Spot', ok: false, message: (e as Error).message, network: true, acts }]; }
  const queued = queueFailed(sp, results);
  const ok = results.filter((r) => r.ok);
  if (ok.length) { if (!/\bQRT\b/i.test(comment)) markSpotted(); else lastSelfSpotAt = Date.now(); D.lastSpotFetch = 0; if (!/\bQRT\b/i.test(comment)) rememberSpot(freqHz, mode); }
  for (const r of results) D.log(r.ok ? 'info' : 'err', `Spot ${r.target}: ${r.message}`);
  // QRT: say what each site answered, so a refused QRT doesn't look like it went out.
  if (detailed) { alert(results.map((r) => `${r.ok ? '✓' : '✗'} ${r.target}: ${r.message}`).join('\n') || 'Nothing was spotted.'); renderActStrip(); return; }
  D.flash(ok.length ? `Spotted: ${ok.map((r) => r.target).join(', ')}${queued ? ` · ${queued} queued` : ''}`
    : queued ? `No signal — spot queued, it goes out when you're back online` : `Spot failed: ${results.map((r) => r.message).join('; ')}`, !ok.length && !queued);
  renderActStrip();
}
// The first spot of an activation opens Spot me (frequency, mode and comment to check); after that it re-spots at once.
$('#btnRespot').addEventListener('click', () => { if (spottedThisActivation()) void quickSpot(D.settings.spotting.comment); else $('#btnSpotMe').click(); });
// ▾: the spot window, filled in as Re-spot would send it, to change the frequency, band, mode or comment first.
$('#btnRespotEdit').addEventListener('click', () => $('#btnSpotMe').click());
// ---- Activation summary (after QRT, or the Summary button while activating) ----
const actSummary = initSummary({
  list: () => logSummaries(),
  km: () => D.settings.units === 'km', flash: D.flash,
  groupBy: () => D.settings.sumBy ?? 'outing',
  setGroupBy: (g) => { D.settings.sumBy = g; save(D.settings); },
  savePng: async (name, blob) => {
    const f = new File([blob], name, { type: 'image/png' });
    try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch { /* fall back */ }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
});
/** Every activation in the log: one per outing, or per UTC day and set of references (like the log files). */
function logSummaries(): ActSummary[] {
  const by = new Map<string, { refs: ActSummary['refs']; qsos: Qso[] }>();
  for (const g of (D.settings.sumBy === 'day' ? activationGroups : activationOutings)(D.qsos)) {
    // A two-fer's references have the same QSOs: one summary for them.
    const k = `${g.date}|${g.qsos.map((q) => q.id).join(',')}`;
    const e = by.get(k) ?? by.set(k, { refs: [], qsos: g.qsos }).get(k)!;
    e.refs.push({ sig: g.sig, ref: g.ref });
  }
  return [...by.values()].map((e) => buildSummary(e.qsos, e.refs, e.qsos[0]?.myCall || D.settings.myCall, D.settings.myGrid, (q) => qsoLatLon(q)))
    .sort((a, b) => b.first.localeCompare(a.first));
}
function currentSummary() {
  return buildSummary(activationQsos(), activeRefs(D.settings).map((a) => ({ sig: a.sig, ref: a.ref.toUpperCase() })), D.settings.myCall, D.settings.myGrid, (q) => qsoLatLon(q));
}
$('#btnActSum').addEventListener('click', () => actSummary.open(currentSummary()));
$('#btnSummaries').addEventListener('click', () => actSummary.open());
D.propPill = initProp($('#propPill'), {
  getText: httpGetText, getJson: httpGetJson,
  latLon: () => gridToLatLon(D.settings.myGrid),
  rigBand: () => (D.st.connected ? bandOf(D.st.freqHz)?.name : null) ?? null,
  greyline: () => !!D.settings.mapOpts.greyline,
  setGreyline: (on) => { D.settings.mapOpts = { ...D.settings.mapOpts, greyline: on }; save(D.settings); D.mappaneUi.mapLayersDirty = true; D.renderMapExtras(); },
});
setInterval(() => { if (D.settings.mapOpts.greyline) D.renderMapExtras(); }, 60_000);
D.goalsUi = initGoals($('#goalStrip'), {
  goals: () => D.settings.goals ?? [], setGoals: (g) => { D.settings.goals = g; save(D.settings); },
  streakKind: () => D.settings.streakKind ?? 'hunt', setStreakKind: (k) => { D.settings.streakKind = k; save(D.settings); },
  stripOn: () => D.settings.goalStrip !== false, setStripOn: (on) => { D.settings.goalStrip = on; save(D.settings); },
  qsos: D.allQsos, importedParks: () => D.importedParks, dxccOf: (c) => dxccOf(c)?.dxcc ?? null, flash: D.flash,
});
$('#btnGoals').addEventListener('click', () => D.goalsUi?.open());
setTimeout(() => D.goalsUi?.refresh(), 1500); // once the country data has loaded
setInterval(() => D.goalsUi?.refresh(), 10 * 60_000);
/** Your scheduled activations already posted (sig|ref|yyyy-mm-dd), from Spothole's list of upcoming activations. */
async function postedAlerts(call: string): Promise<Set<string>> {
  const list = (await httpGetJson(`https://spothole.app/api/v3/alerts?dx_call_includes=${encodeURIComponent(baseCall(call))}&limit=200`)) as { start_time_iso?: string; activity_refs?: { activity: string; id: string }[] }[];
  const out = new Set<string>();
  for (const a of Array.isArray(list) ? list : []) for (const r of a.activity_refs ?? []) out.add(`${r.activity}|${r.id}|${(a.start_time_iso ?? '').slice(0, 10)}`);
  return out;
}
// Schedules and the trip planner load the first time they're opened (they're big, and most sessions don't use them).
const offlineDeps: OfflineDeps = { customTiles: D.mappaneUi.customTiles, flash: D.flash, android: isAndroid(), onSaved: () => D.drawSavedAreas() };
// Saved offline maps go a week after their activation or trip.
setTimeout(() => void pruneAreas().then(() => D.drawSavedAreas()), 15_000);
const plannerDeps: Parameters<typeof initPlanner>[0] = {
  saveOffline: (name, places, until) => saveOffline(offlineDeps, name, places, until),
  sigColor: (sig) => D.SIG_COLORS[sig] ?? '',
  getJson: httpGetJson, myGrid: () => D.settings.myGrid, km: () => D.settings.units === 'km', flash: D.flash,
  myCall: () => D.settings.myCall, postedAlerts: (call) => postedAlerts(call), openUrl: (url) => { window.open(url, '_blank', 'noopener'); },
  spotholeKey: () => D.settings.spotting.spotholeKey,
  locate: () => D.settingsdialogUi.getLocation(),
  openTrip: (id) => showTrips(id),
  nearby: (lat, lon, programs) => nearbyRefs(lat, lon, programs),
  tileUrl: D.mappaneUi.customTiles,
  radioBands: () => D.radioBandList() ?? myBands().map((b) => b.name),
  hasVhf: () => !$('#btnSats').classList.contains('gone'),
  showOnMap: (lat, lon, label) => {
    if (D.pane() !== 'map') D.setPane('map');
    setTimeout(async () => {
      if (!(await D.mappaneUi.mapReady()) || !D.mappaneUi.map) return;
      D.mappaneUi.map.setView([lat, lon], 12);
      Lf().circleMarker([lat, lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#f5a524', fillOpacity: 1 }).bindTooltip(esc(label), { permanent: true, direction: 'top' }).addTo(D.mappaneUi.map);
      D.flash('Map tiles you look at are kept for use without signal. For the whole area, use Save map for offline in Schedules');
    }, 150);
  },
  startActivation: (acts) => {
    D.settings.activations = acts.map((a) => ({ sig: a.sig, ref: a.ref }));
    save(D.settings);
    D.renderActRows(D.settings.activations);
    D.actView.render(); renderActStrip(); D.renderSpots();
    D.flash(`Activating ${acts.map((a) => `${a.sig} ${a.ref}`).join(' + ')}`);
  },
};
const tripDeps: Parameters<typeof initTripPlanner>[0] = {
  getJson: httpGetJson, myGrid: () => D.settings.myGrid, myCall: () => D.settings.myCall, km: () => D.settings.units === 'km', flash: D.flash,
  tileUrl: D.mappaneUi.customTiles,
  activated: () => {
    const set = new Set<string>(Object.keys(D.importedActivated).map((r) => `POTA|${r.toUpperCase()}`));
    for (const q of D.qsos) for (const a of q.myActs?.length ? q.myActs : q.mySig && q.myRef ? q.myRef.split(',').map((r) => ({ sig: q.mySig!, ref: r.trim() })) : []) set.add(`${a.sig}|${a.ref.toUpperCase()}`);
    return set;
  },
  postedAlerts: (call) => postedAlerts(call),
  saveFile: (name, text) => void D.downloadText(name, text),
  saveOffline: (name, places, until) => saveOffline(offlineDeps, name, places.map(([lat, lon]) => ({ lat, lon })), until),
  openUrl: (url) => { window.open(url, '_blank', 'noopener'); },
  openPlanner: (sig, ref, at) => showSchedules(ref, at, sig),
};
let plannerP: Promise<ReturnType<typeof initPlanner>> | null = null, tripP: Promise<ReturnType<typeof initTripPlanner>> | null = null;
// Schedules and Trips are Activate's tabs: they load the first time, then live in their panels (Close goes back to Log).
const planner = () => (plannerP ??= import('./planner').then((m) => { const p = m.initPlanner(plannerDeps); p.embed($('#avPlanHost'), () => D.actView.showTab('log')); return p; }));
const tripPlanner = () => (tripP ??= Promise.all([import('./tripplanner'), loadLeaflet()]).then(([m]) => { const t = m.initTripPlanner(tripDeps); t.embed($('#avTripHost'), () => D.actView.showTab('log')); return t; }));
/** Open Activate on a tab (from another screen too). */
function toActTab(t: 'plan' | 'trip') {
  if (!$('#shell').classList.contains('actmode')) $('#btnAct').click();
  if (D.actView.tab !== t) { skipTabOpen = true; D.actView.showTab(t); skipTabOpen = false; }
}
let skipTabOpen = false;
function showSchedules(ref?: string, at?: [number, number], sig?: string) { toActTab('plan'); void planner().then((p) => p.open(ref, at, sig)); }
function showTrips(id?: string) { toActTab('trip'); void tripPlanner().then((t) => t.open(id)); }
const openSchedules = () => { const r = activeRefs(D.settings)[0]; showSchedules(r?.ref, undefined, r?.sig); };
// ---- Activate → Nearby (actnearby.ts) ----
let nearList: NearbyRef[] = [];
let nearAsked = false;
function renderNearby() {
  const cur = new Set(D.settings.activations.filter((a) => a.ref).map((a) => `${a.sig}|${a.ref.toUpperCase()}`));
  $('#avNearCur').innerHTML = nearbyCurrentHtml(D.settings.activations, (sig: string, ref: string) => cachedRef(sig, ref)?.name ?? nearList.find((n) => n.sig === sig && n.ref.toUpperCase() === ref.toUpperCase())?.name ?? '', D.SIG_COLORS);
  if (nearList.length || nearAsked) $('#avNearList').innerHTML = nearbyHtml(nearList, refHistory(D.qsos, D.importedActivated), cur, D.settingsdialogUi.fmtNear, D.SIG_COLORS);
}
async function lookNear(how: 'gps' | 'grid') {
  const where = $('#avNearWhere');
  let lat: number, lon: number;
  if (how === 'gps') {
    where.textContent = 'Getting your location…';
    const loc = await D.settingsdialogUi.getLocation();
    if (!loc) { where.textContent = 'No location (allow it, or use your grid).'; return; }
    ({ lat, lon } = loc);
    where.textContent = loc.source === 'gps' ? `Around you (±${Math.round(loc.accuracy)} m)` : 'Around the location you set';
  } else {
    const ll = gridToLatLon(D.settings.myGrid);
    if (!ll) { where.textContent = 'Set your grid in Settings → Station first.'; return; }
    [lat, lon] = ll;
    where.textContent = `Around the middle of ${D.settings.myGrid}`;
  }
  $('#avNearList').innerHTML = '<p class="hint">Looking up references…</p>';
  try { nearList = await nearbyRefs(lat, lon, SIGS_NEAR()); }
  catch (e) { nearList = []; $('#avNearList').innerHTML = `<p class="hint">Couldn't look them up (${esc((e as Error).message)}). This needs a connection, or references saved for offline in Schedules.</p>`; return; }
  renderNearby();
}
const SIGS_NEAR = () => D.SIGS;
$('#avNearGps').addEventListener('click', () => void lookNear('gps'));
$('#avNearGrid').addEventListener('click', () => void lookNear('grid'));
$('#avNearList').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-nact]');
  const r = b && nearList[Number(b.closest<HTMLElement>('[data-ni]')?.dataset.ni)];
  if (!b || !r) return;
  if (b.dataset.nact === 'plan') { showSchedules(r.ref, undefined, r.sig); return; }
  const now = D.settings.activations.filter((a) => a.ref);
  const same = (a: { sig: string; ref: string }) => a.sig === r.sig && a.ref.toUpperCase() === r.ref.toUpperCase();
  const acts = b.dataset.nact === 'add' ? [...now, { sig: r.sig, ref: r.ref }] : b.dataset.nact === 'remove' ? now.filter((a) => !same(a)) : [{ sig: r.sig, ref: r.ref }];
  setActs(acts);
});
// What you're activating, at the top of Nearby: ✕ takes one off; Log › goes back to logging.
$('#avNearCur').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-ngolog]')) { D.actView.showTab('log'); return; }
  const x = t.closest<HTMLElement>('[data-nrm]');
  if (x) setActs(D.settings.activations.filter((a, i) => a.ref && String(i) !== x.dataset.nrm));
});
/** Set what you're activating (from Nearby: you stay there, to add more). */
function setActs(acts: { sig: string; ref: string }[]) {
  if (acts.length) plannerDeps.startActivation(acts);
  else {
    D.settings.activations = []; save(D.settings);
    D.renderActRows(D.settings.activations); D.actView.render(); renderActStrip(); D.renderSpots();
    D.flash('Not activating anything (hunting)');
  }
  renderNearby();
}
// The first time Nearby opens, look around the grid (no location prompt until asked).
// (After start-up: the Activate view is made after this part.)
setTimeout(() => {
  D.actView.onTab = (t) => {
    if (t === 'near') { renderNearby(); if (!nearAsked) { nearAsked = true; void lookNear('grid'); } }
    // A tab picked by hand: show what's there (the current activation in Schedules, the last trip in Trips).
    if (t === 'plan' && !skipTabOpen) openSchedules();
    if (t === 'trip' && !skipTabOpen) showTrips();
  };
  if (D.actView.tab !== 'log' && $('#shell').classList.contains('actmode')) D.actView.onTab(D.actView.tab);
}, 0);
$('#avHelp').addEventListener('click', () => void import('./help').then(({ cwHelp, showHelp, ssbHelp }) => showHelp(D.curOpMode() === 'cw' ? 'CW screen' : 'SSB screen', D.curOpMode() === 'cw' ? cwHelp() : ssbHelp(), 'activate')));
// The satellites window (and the orbit maths) loads the first time it's opened.
let satWinP: Promise<{ open(): Promise<void> }> | null = null;
$('#btnSats').addEventListener('click', async () => {
  satWinP ??= import('./satwin').then((m) => m.initSatWin({ myGrid: () => D.settings.myGrid, getText: httpGetText, flash: D.flash }));
  void (await satWinP).open();
});
/** The Sats button shows when the radio has 2 m or 70 cm (a handheld or VHF/UHF rig). */
function syncSatsButton() {
  const b = (D.radio && D.st.connected ? D.radio.caps.bands : undefined) ?? (D.settings.rig === 'manual' ? D.settings.manualRig?.bands : rigInfo(D.settings.rig).bands) ?? [];
  $('#btnSats').classList.toggle('gone', !b.some((x) => x === '2' || x === '70c'));
}
syncSatsButton();
/** QRT: end the activation, optionally sending a QRT spot first. Ending never depends on the radio or the spot. */
function askQrt(n: number): Promise<{ spot: boolean; freqKhz?: number } | null> {
  const canSpot = activeRefs(D.settings).some((a) => routeFor(a.sig, D.settings.spotting).ready);
  const knowFreq = (D.st.connected && D.st.freqHz > 0) || parseFloat(D.qFreq.value) > 0 || !!lastSpot()?.freqHz;
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.id = 'dlgQrt';
    dlg.innerHTML = `<h2>End the activation?</h2>
      <p><b>${esc(activationLabel(D.settings))}</b> · ${n} QSO${n === 1 ? '' : 's'} today. Your log is kept.</p>
      <label class="inl"><input type="checkbox" id="qrtSpot" ${canSpot ? 'checked' : 'disabled'} /> Send a QRT spot${canSpot ? '' : ' (nothing set up to spot this activation)'}</label>
      <label id="qrtFreqL" ${canSpot && !knowFreq ? '' : 'hidden'}>Frequency for the spot (kHz) <input id="qrtFreq" inputmode="decimal" class="mono" placeholder="e.g. 14285" /></label>
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button type="button" class="sm" data-q="no">Keep activating</button><button type="button" class="sm primary" data-q="yes">End activation</button></div>`;
    const done = (v: { spot: boolean; freqKhz?: number } | null) => { dlg.close(); dlg.remove(); resolve(v); };
    dlg.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-q]')?.dataset.q;
      if (k === 'no') done(null);
      if (k === 'yes') {
        const spot = (dlg.querySelector('#qrtSpot') as HTMLInputElement).checked;
        const f = parseFloat((dlg.querySelector('#qrtFreq') as HTMLInputElement).value);
        done({ spot, freqKhz: f > 0 ? f : undefined });
      }
    });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); done(null); });
    document.body.append(dlg);
    dlg.showModal();
  });
}
$('#btnQrt').addEventListener('click', async () => {
  const n = activationQsos().length;
  const summary = n ? currentSummary() : null;
  const ans = await askQrt(n);
  if (!ans) return;
  const refs = new Set(activeRefs(D.settings).map((a) => `${a.sig}|${a.ref.toUpperCase()}`));
  // The QRT spot first (it needs the activation's references); whatever it answers, the activation ends.
  if (ans.spot) {
    if (ans.freqKhz && !D.st.connected) D.qFreq.value = String(ans.freqKhz);
    try { await quickSpot(`QRT${n ? ` 73 thanks for ${n} QSOs` : ' 73'}`); } catch (e) { D.log('err', `QRT spot: ${(e as Error).message}`); }
  }
  const today = new Date().toISOString().slice(0, 10);
  try { localStorage.removeItem(START_KEY); } catch { /* ignore */ } // the next activation starts its own clock
  D.settings.activations = []; save(D.settings); renderActStrip(); D.updateQInfo();
  D.flash('Activation ended');
  // Offer this session's log files (and uploads) straight away.
  const session = activationGroups(D.qsos).filter((g) => g.date === today && refs.has(`${g.sig}|${g.ref}`));
  if (session.length) D.openActFiles({ preselect: session, title: 'Activation finished — save your logs' });
  D.uploadsuiUi.backupUi.afterActivation();
  // The summary card, kept with the log (Logbook ⋯ → Activation summaries shows them again).
  if (summary) actSummary.open(summary);
});
async function tryFlushSpots() {
  if (!queuedSpots() || !navigator.onLine) return;
  const r = await flushQueue(D.settings.spotting).catch(() => []);
  if (r.some((x) => x.ok)) { markSpotted(); D.flash(`Sent queued spot: ${r.filter((x) => x.ok).map((x) => x.target).join(', ')}`); }
  renderActStrip();
}
window.addEventListener('online', () => void tryFlushSpots());
setInterval(() => void tryFlushSpots(), 60_000);
setInterval(() => { if (activeRefs(D.settings).length) renderActStrip(); }, 30_000);
// ---- A scheduled activation coming up (schedremind.ts): a reminder 10 minutes before, with a button to start it ----
function checkSchedules() {
  const told = loadTold();
  const due = dueSchedule(scheduleEntries(loadPlans(), loadTrips()), Date.now(), told, activeRefs(D.settings));
  if (!due || document.querySelector('.schedbar')) return;
  const p = due.plan;
  told.add(toldKey(p)); saveTold(told);
  const msg = remindText(p, due.startsIn, (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const bar = document.createElement('div');
  bar.className = 'updbar schedbar';
  bar.innerHTML = `<span>⏰ ${esc(msg)}</span><button type="button" class="sm primary" data-s="start" title="Set what you're activating to ${esc(planRefs(p).map((r) => r.ref).join(' + '))} (nothing is spotted)">Start it now</button><button type="button" class="sm" data-s="open">Open the schedule</button><button type="button" class="sm" data-s="ok">OK</button>`;
  bar.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-s]')?.dataset.s;
    if (!k) return;
    bar.remove();
    if (k === 'start') { plannerDeps.startActivation(planRefs(p)); if (!$('#shell').classList.contains('actmode')) $('#btnAct').click(); }
    if (k === 'open') showSchedules(p.ref, [p.lat, p.lon], p.sig);
  });
  document.body.append(bar);
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* none */ }
  if (document.hidden) void notify('Scheduled activation', msg);
}
setTimeout(checkSchedules, 5000);
setInterval(checkSchedules, 30_000);
function leaveBar(msg: string) {
  document.querySelector('.leavebar')?.remove();
  const bar = document.createElement('div');
  bar.className = 'updbar leavebar';
  bar.innerHTML = `<span>⏰ ${esc(msg)}</span><button type="button" class="sm">OK</button>`;
  bar.querySelector('button')!.addEventListener('click', () => bar.remove());
  document.body.append(bar);
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* none */ }
}
$('#actLeave').addEventListener('change', () => {
  const v = ($('#actLeave') as HTMLInputElement).value;
  const s = actStart();
  setActStart({ ...s, leave: v || undefined, told: undefined });
  if (v) D.flash(`A reminder 15 minutes before ${v}, and at ${v}`);
  renderActStrip();
});

  return {
    activationQsos,
    markSpotted,
    get offlineDeps() { return offlineDeps; },
    rememberSpot,
    lastSpot,
    spottedThisActivation,
    renderActStrip,
    syncSatsButton,
    updateP2pChip,
  };
}
