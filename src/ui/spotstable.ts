import { COMMENT_PROGRAMS, DATA_MODES, filterSpots, hotaSource, modeClass, modeKey, NOT_A_MODE, potaSource, rigModeForSpot, type Spot, type SpotholeFeed } from '../spots/spots';
import { distanceMiles, latLonToGrid } from '../geo';
import { spottedHamSource } from '../spots/spottedham';
import { bandColor, isFresh, isHot, noteFirstSeen } from '../spots/hot';
import { baseCall } from '../lookup/callbook';
import { BANDS, bandOf, FT4_FREQS, MSK144_FREQS, Q65_FREQS, FT8_FREQS, otherFreqs } from '../bands';
import { applyHide, defaultHide, hideCount, isPotaRef, type HideCtx, type WorkedScope } from '../spots/hide';
import { dxccOf, loadDxcc } from '../dxcc';
import { eventsFor, isActive } from '../events';
import { alertReason } from '../alerts';
import { isChased, toggleChase } from '../chase';
import { save, rigInfo, activeRefs, type Settings } from '../settings';
import { fmtDist, toUnit } from '../units';
import { icon } from './icons';
import { type Mode, type Radio, type RadioState } from '../radio/types';
import { type Qso } from '../log/qso';
import { type initFt8 } from '../ft8/panel';
import { viewGet, viewSet } from '../viewstate';
import { spotAnswerable } from '../privileges';
import { placeMenu } from '../wfview';
import type L from 'leaflet';
import { type initDigiStrip } from './digistrip';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const inp = (sel: string) => $(sel) as HTMLInputElement;

/** What this part of the app uses from the rest of main.ts (read when used, so start-up order doesn't matter). */
export interface SpotsTableDeps {
  /** A spot was clicked to tune to it (the rotator can follow). */
  readonly onSpotTuned?: (sp: Spot) => void;
  readonly SIGS: string[];
  readonly SIG_COLORS: Record<string, string>;
  readonly allQsos: () => Qso[];
  readonly checkAlerts: () => void;
  readonly cwFor: (hz: number, r: Radio) => Mode;
  cwManual: boolean | null;
  readonly digiMode: () => string;
  digiRestoringUntil: number;
  readonly feed: SpotholeFeed;
  readonly flash: (msg: string, bad?: boolean) => void;
  readonly ft8: ReturnType<typeof initFt8>;
  readonly hiddenCalls: Set<string>;
  readonly huntedParks: () => Set<string>;
  /** A reference you haven't worked, any program (refs/newref.ts). */
  readonly isNewRef: (ref: string, sig: string) => boolean;
  /** The spot's references you've worked, but not on its band and mode group. */
  readonly newBandModeOf?: (sp: Spot) => { id: string; sig: string }[];
  readonly isCwStripShown: () => boolean;
  lastSpotFetch: number;
  readonly log: (dir: string, text: string) => void;
  readonly map: L.Map | null;
  readonly myLatLon: () => [number, number] | null;
  readonly openLogWindow: (sp: Spot | null) => void;
  readonly qCall: HTMLInputElement;
  readonly qFreq: HTMLInputElement;
  qFreqTouched: boolean;
  readonly qMode: HTMLSelectElement;
  readonly qRef: HTMLInputElement;
  readonly qSig: HTMLSelectElement;
  readonly qsos: Qso[];
  readonly radio: (Radio & { stopCw?: () => void }) | null;
  readonly renderActivity: (list: Spot[]) => void;
  readonly renderBand: () => void;
  readonly renderMap: (list: Spot[]) => void;
  readonly scheduleLookup: () => void;
  selectedSpot: Spot | null;
  readonly setFt8Mode: (on: boolean, setMode?: boolean) => void;
  readonly setRstDefaults: (force?: boolean) => void;
  readonly settings: Settings;
  readonly spotTags: (sp: Spot) => string;
  /** Contest mode: 'cdupe' for a dupe, 'cmult' for a new multiplier (contestbar.ts). */
  readonly contestSpotClass?: (call: string, freqHz: number, mode: string) => string;
  spots: Spot[];
  readonly st: RadioState;
  readonly strip: ReturnType<typeof initDigiStrip>;
  readonly syncOpModeUi: () => void;
  readonly updateCwRx: (cwShown: boolean) => Promise<void>;
  readonly updateCwStrip: () => void;
  readonly updateP2pChip: () => void;
  readonly updateQInfo: () => void;
}

export function initSpotsTable(D: SpotsTableDeps) {


// ======================================================================
// Spots
// ======================================================================
type SortKey = 'age' | 'freq' | 'call' | 'dist' | 'sig';
const SORT_KEYS: SortKey[] = ['age', 'freq', 'call', 'dist', 'sig'];
// The sort, band and search come back as you left them (viewstate.ts).
let sort: { key: SortKey; dir: 1 | -1 } = (() => {
  const v = viewGet<{ key?: string; dir?: number }>('spotSort', {});
  return SORT_KEYS.includes(v.key as SortKey) ? { key: v.key as SortKey, dir: v.dir === -1 ? -1 : 1 } : { key: 'age', dir: 1 };
})();
const ageText = (ms: number) => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${Math.round(s / 3600)}h`; };
const spotDist = (sp: Spot) => {
  const home = D.myLatLon();
  return home && sp.lat !== undefined && sp.lon !== undefined ? distanceMiles(home, [sp.lat, sp.lon]) : null;
};

async function refreshSpots() {
  D.lastSpotFetch = Date.now();
  $('#spStatus').textContent = 'Loading…';
  const shOn = D.settings.spotting.spottedHamFeed !== false;
  const [main, hota, sham] = await Promise.allSettled([D.feed.poll(D.settings.spots.includeDx || D.settings.spots.sigs.some((x) => x === 'DX' || COMMENT_PROGRAMS.includes(x))), hotaSource.fetch(), shOn ? spottedHamSource.fetch() : Promise.resolve([] as Spot[])]);
  const notes: string[] = [];
  let merged: Spot[] = [];
  if (main.status === 'fulfilled') merged = main.value;
  else {
    try { merged = await potaSource.fetch(); notes.push('Spothole down, POTA only'); }
    catch { notes.push(`Spothole: ${(main.reason as Error).message}`); }
  }
  if (hota.status === 'fulfilled') {
    const seen = new Set(merged.filter((x) => x.sigs.includes('HOTA')).map((x) => x.call));
    merged = merged.concat(hota.value.filter((x) => !seen.has(x.call)));
  } else notes.push('HOTA unavailable');
  if (sham.status === 'fulfilled') merged = merged.concat(sham.value);
  else if (shOn) notes.push('Spotted Ham unavailable');
  D.spots = merged;
  noteFirstSeen(merged);
  $('#spStatus').dataset.base = notes.join(' · ');
  D.checkAlerts();
  renderSpots();
}

// ---- Hide ▾ filters ----
let hideCache: { n: number; day: string; calls: Map<string, Set<string>>; refs: Set<string>; grids: Set<string> } | null = null;
function hideIndex() {
  const all = D.allQsos();
  const day = new Date().toISOString().slice(0, 10);
  if (hideCache && hideCache.n === all.length && hideCache.day === day) return hideCache;
  const calls = new Map<string, Set<string>>(); const refs = new Set<string>(); const grids = new Set<string>();
  for (const q of all) {
    const k = baseCall(q.call).toUpperCase();
    const b = bandOf(q.freqHz)?.name ?? '?';
    const set = calls.get(k) ?? calls.set(k, new Set()).get(k)!;
    set.add('ever'); set.add(`b:${b}`);
    if (q.timeOn.slice(0, 10) === day) { set.add('today'); set.add(`t:${b}`); }
    for (const r of (q.theirRef ?? '').split(',')) if (r.trim()) refs.add(r.trim().toUpperCase());
    if (q.grid && q.grid.length >= 4) grids.add(q.grid.slice(0, 4).toUpperCase());
  }
  hideCache = { n: all.length, day, calls, refs, grids };
  return hideCache;
}
let myDxccNo: number | null | undefined;
let dxccReady = false;
function hideCtx(): HideCtx {
  const ix = hideIndex();
  if (D.settings.spots.hide.dxOnly && (myDxccNo === undefined || (myDxccNo === null && D.settings.myCall && dxccReady))) {
    myDxccNo = null;
    const first = !dxccReady;
    void loadDxcc().then(() => { dxccReady = true; myDxccNo = D.settings.myCall ? dxccOf(D.settings.myCall)?.dxcc ?? null : null; if (first) renderSpots(); });
  }
  return {
    workedCall: (call: string, band: string | null, scope: WorkedScope) => {
      const set = ix.calls.get(baseCall(call).toUpperCase());
      if (!set) return false;
      return scope === 'ever' ? true : scope === 'today' ? set.has('today') : scope === 'band' ? set.has(`b:${band}`) : set.has(`t:${band}`);
    },
    workedRef: (ref: string, sig: string) => (sig === 'POTA' && D.huntedParks().has(ref.toUpperCase())) || ix.refs.has(ref.toUpperCase()),
    workedGrid: (g: string) => ix.grids.has(g),
    gridOf: (sp: Spot) => (sp.lat !== undefined && sp.lon !== undefined ? latLonToGrid(sp.lat, sp.lon).slice(0, 4) : null),
    isDx: (call: string) => {
      if (!myDxccNo) return null; // not loaded yet, or my call isn't set
      const d = dxccOf(call);
      return d ? d.dxcc !== myDxccNo : null;
    },
    isEvent: (call: string) => eventsFor(call, D.settings.events).length > 0,
    isWatched,
    isNewPark: (sp: Spot) => sp.refs.some((r) => D.isNewRef(r.id, r.sig ?? sp.sig)),
    isNewBandMode: (sp: Spot) => !!D.newBandModeOf?.(sp).length,
    bandOf: (hz: number) => bandOf(hz)?.name ?? null,
  };
}
/** On the watch list: a watched call, reference or program (not the "new park / new DXCC" alerts). */
const isWatched = (sp: Spot) => {
  const why = alertReason(sp, { ...D.settings.alerts, newPark: false, newDxcc: false }, { newDxcc: () => false, newPark: () => false });
  return !!why;
};
const sfCount = () => hideCount(D.settings.spots.hide) + D.settings.spots.modes.length + (D.settings.spots.maxAgeMin !== 10 ? 1 : 0);
function spotModesOffered(): string[] {
  const present = D.spots.map((sp) => modeKey(sp.mode)).filter((m) => m !== 'CW' && m !== 'SSB' && !NOT_A_MODE.has(m));
  return [...new Set([...DATA_MODES, ...present, ...D.settings.spots.modes.filter((m) => m !== 'CW' && m !== 'SSB' && !NOT_A_MODE.has(m))])];
}
function renderSfMenu() {
  const h = D.settings.spots.hide;
  const ms = new Set(D.settings.spots.modes);
  const n = sfCount();
  for (const id of ['#btnSf']) { $(id).innerHTML = n ? `Spot Filters: <b>${n}</b> ▾` : 'Spot Filters ▾'; $(id).classList.toggle('on', n > 0); }
  const item = (key: string, label: string, on: boolean, title = '') => `<button class="menuitem ${on ? 'on' : ''}" data-sf="${key}" title="${esc(title)}"><span class="check">${on ? '✓' : ''}</span>${label}</button>`;
  const chip = (m: string) => `<button class="sm ${ms.has(m) ? 'on' : ''}" data-spmode="${esc(m)}">${esc(m)}</button>`;
  const scopes: [WorkedScope, string][] = [['bandToday', 'on this band today'], ['today', 'today, any band'], ['band', 'ever, on this band'], ['ever', 'ever, any band']];
  const activeEvents = D.settings.events.filter((e) => isActive(e));
  const watching = D.settings.alerts.calls.length + D.settings.alerts.refs.length + D.settings.alerts.programs.length;
  $('#sfMenu').innerHTML = `
    <div class="sfsec"><button class="menuitem" data-sf="reset" title="All programs, all modes, all bands, the last 10 minutes, nothing hidden"><span class="check">↺</span>Reset all spot filters</button></div>
    <div class="sfsec"><label class="sfage" title="Leave out spots older than this">Spots from the last <select id="fAge" class="sm">${[10, 20, 30, 60].map((m) => `<option value="${m}" ${D.settings.spots.maxAgeMin === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></label></div>
    <div class="sfsec"><div class="sfh">Modes <button class="linkbtn" data-sf="allmodes">${ms.size ? 'All modes' : ''}</button></div>
      <div class="sfchips">${chip('CW')}${chip('SSB')}</div>
      <div class="sfchips">${spotModesOffered().map(chip).join('')}</div>
      <p class="hint">${ms.size ? `Showing ${[...ms].join(', ')}` : 'All modes shown. Tap modes to show only those.'}</p></div>
    <div class="sfsec">${item('dx', 'Include DX cluster / RBN spots', D.settings.spots.includeDx, 'Also show spots of non-activators from the DX cluster and Reverse Beacon Network')}</div>
    <div class="sfsec"><div class="sfh">Hide</div>
      ${item('worked', 'Worked stations', h.worked, 'Hide stations already in your log')}
      <div class="menusub">${scopes.map(([k, l]) => `<label><input type="radio" name="hideScope" value="${k}" ${h.workedScope === k ? 'checked' : ''}/> ${l}</label>`).join('')}</div>
      ${item('refs', 'Worked parks / references', h.refs, 'Hide spots whose park/summit/reference you have already worked (POTA uses your hunted list too)')}
      ${item('grids', 'Worked grids', h.grids, 'Hide spots in grid squares you have already worked (spots with a known location)')}
      ${item('privHide', `Spots outside my privileges${D.settings.licence ? '' : ' <span class="dim">(set your licence in Settings → Station)</span>'}`, !!D.settings.spots.privHide, 'Leave out spots you couldn\'t answer (your licence class\'s privileges, or your region\'s band edges). Otherwise they\'re shown faded, with the reason on hover.')}
      ${item('rigBands', `Bands the ${esc(rigInfo(D.settings.rig).label)} doesn't have`, D.settings.spots.rigBandsOnly !== false, 'Hide spots on bands your radio can\'t work (for example 6 m and 2 m on the G90)')}
    </div>
    <div class="sfsec"><div class="sfh">Only Show</div>
      ${item('dxOnly', 'Show DX only', h.dxOnly, 'Only stations outside your own country')}
      ${item('eventsOnly', `Show Event stations only${activeEvents.length ? '' : ' <span class="dim">(no event on now)</span>'}`, h.eventsOnly, 'Only stations in an active event (Settings → Spots & alerts → Events)')}
      ${item('watchOnly', `Show Watch list only${watching ? '' : ' <span class="dim">(list is empty)</span>'}`, h.watchOnly, 'Only spots matching your watch list (★): calls, references and programs in Settings → Spots & alerts')}
      ${item('newParks', 'Show references I haven\'t worked', !!h.newParks, 'Only parks, summits, bunkers, lighthouses… that aren\'t in your log for that program (POTA also uses your hunted-parks list). Marked NEW PARK, NEW SUMMIT… in the list')}
      ${item('newBandMode', 'Show references new on this band and mode', !!h.newBandMode, 'Parks and other references you\'ve worked, but not on this band in this mode (CW, phone or digital): POTA\'s band and mode awards count each. Marked NEW 20m CW and so on')}
      ${item('p2pOnly', `Show other activators (park-to-park)${activeRefs(D.settings).length ? '' : ' <span class="dim">(you\'re not activating)</span>'}`, !!h.p2pOnly, 'Only stations activating a park, summit or other reference, for park-to-park contacts')}
    </div>
    ${n ? '<div class="sfsec"><button class="menuitem nocheck" data-sf="none">✕ Clear all spot filters</button></div>' : ''}`;
}
// The menu lives on <body> so it also works on the Digital screen (where the filter bar is hidden).
document.body.append($('#sfMenu'));
function toggleSfMenu(btn: HTMLElement) {
  const m = $('#sfMenu') as HTMLElement;
  m.hidden = !m.hidden;
  if (!m.hidden) {
    renderSfMenu();
    placeMenu(m, btn.getBoundingClientRect(), m.offsetWidth || 300); // below or above the button, scrolling if it fits neither
  }
}
$('#btnSf').addEventListener('click', (e) => { e.stopPropagation(); toggleSfMenu($('#btnSf')); });
$('#sfMenu').addEventListener('click', (e) => {
  e.stopPropagation();
  const t = e.target as HTMLElement;
  const mb = t.closest<HTMLElement>('[data-spmode]');
  if (mb) {
    const set = new Set(D.settings.spots.modes); const v = mb.dataset.spmode!;
    set.has(v) ? set.delete(v) : set.add(v);
    D.settings.spots.modes = [...set]; save(D.settings); renderSfMenu(); renderSpots(); return;
  }
  const b = t.closest<HTMLElement>('[data-sf]');
  if (!b) return;
  const k = b.dataset.sf!;
  const h = D.settings.spots.hide;
  if (k === 'reset') {
    D.settings.spots = { ...D.settings.spots, sigs: [], modes: [], maxAgeMin: 10, hideQrt: true, hide: defaultHide() };
    ($('#fBand') as HTMLSelectElement).value = ''; inp('#fCall').value = ''; D.hiddenCalls.clear(); viewSet('spotBand', ''); viewSet('spotFind', '');
    save(D.settings); renderSfMenu(); renderSpots(); void refreshSpots(); return;
  }
  if (k === 'allmodes') D.settings.spots.modes = [];
  else if (k === 'privHide') { D.settings.spots.privHide = !D.settings.spots.privHide; save(D.settings); renderSfMenu(); renderSpots(); return; }
  else if (k === 'rigBands') { D.settings.spots.rigBandsOnly = D.settings.spots.rigBandsOnly === false; save(D.settings); renderSfMenu(); renderSpots(); return; }
  else if (k === 'dx') { D.settings.spots.includeDx = !D.settings.spots.includeDx; save(D.settings); renderSfMenu(); renderSpots(); void refreshSpots(); return; }
  else if (k === 'none') { h.worked = h.refs = h.grids = h.dxOnly = h.eventsOnly = h.watchOnly = h.newParks = h.p2pOnly = h.newBandMode = false; D.settings.spots.modes = []; }
  else if (k in h) (h as unknown as Record<string, boolean>)[k] = !(h as unknown as Record<string, boolean>)[k];
  save(D.settings); renderSfMenu(); renderSpots();
});
$('#sfMenu').addEventListener('change', (e) => {
  const r = e.target as HTMLInputElement;
  if (r.name !== 'hideScope') return;
  D.settings.spots.hide.workedScope = r.value as WorkedScope; D.settings.spots.hide.worked = true;
  save(D.settings); renderSfMenu(); renderSpots();
});
document.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('#sfDrop, #sfMenu')) ($('#sfMenu') as HTMLElement).hidden = true; });

function renderFilters() {
  const present = new Set(D.spots.flatMap((s) => s.sigs).filter((x) => x !== 'DX' && /OTA$/.test(x)));
  const sigs = [...new Set([...D.SIGS, ...present])];
  const sel = new Set(D.settings.spots.sigs);
  const label = sel.size === 0 ? 'All' : sel.size <= 2 ? [...sel].join(', ') : `${sel.size} selected`;
  // DX: with All programs it follows "Include DX cluster / RBN"; with specific programs it's one of the picks.
  const dxOn = sel.size === 0 ? D.settings.spots.includeDx : sel.has('DX');
  $('#btnProgToggle').innerHTML = `Programs: <b>${esc(label)}${sel.size === 0 && D.settings.spots.includeDx ? ' + DX' : ''}</b> ▾`;
  { const n = sfCount(); $('#btnSf').innerHTML = n ? `Spot Filters: <b>${n}</b> ▾` : 'Spot Filters ▾'; $('#btnSf').classList.toggle('on', n > 0); }
  $('#sigChips').innerHTML = `<button class="menuitem ${sel.size === 0 ? 'on' : ''}" data-sig="*"><span class="check">${sel.size === 0 ? '✓' : ''}</span>All programs</button><hr />` +
    sigs.map((x) => `<button class="menuitem ${sel.has(x) ? 'on' : ''}" data-sig="${esc(x)}"><span class="check">${sel.has(x) ? '✓' : ''}</span><span class="sb" style="--c:${D.SIG_COLORS[x] ?? '#8b9bab'}">${esc(x)}</span></button>`).join('') +
    `<hr /><button class="menuitem ${dxOn ? 'on' : ''}" data-sig="DX" title="DX cluster and Reverse Beacon Network spots of stations that aren't activating a program"><span class="check">${dxOn ? '✓' : ''}</span><span class="sb" style="--c:${D.SIG_COLORS.DX}">DX</span> <span class="hint">cluster / RBN</span></button>`;
}
$('#btnProgToggle').addEventListener('click', (e) => {
  e.stopPropagation();
  const m = $('#sigChips') as HTMLElement;
  m.hidden = !m.hidden;
  if (!m.hidden) { // fixed position so a scrolling filter row can't clip it
    placeMenu(m, $('#btnProgToggle').getBoundingClientRect(), m.offsetWidth || 200);
    m.style.overflowY = 'auto';
  }
});
document.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('#progDrop')) ($('#sigChips') as HTMLElement).hidden = true;
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ($('#sigChips') as HTMLElement).hidden = true; });
$('#sigChips').addEventListener('click', (e) => {
  e.stopPropagation(); // keep the menu open so several programs can be ticked
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-sig]');
  if (!b) return;
  const v = b.dataset.sig!;
  if (v === '*') D.settings.spots.sigs = [];
  else if (v === 'DX' && D.settings.spots.sigs.length === 0) { D.settings.spots.includeDx = !D.settings.spots.includeDx; save(D.settings); renderSfMenu(); renderSpots(); void refreshSpots(); return; }
  else { const s = new Set(D.settings.spots.sigs); s.has(v) ? s.delete(v) : s.add(v); D.settings.spots.sigs = [...s]; }
  save(D.settings); renderSpots();
  // DX, DTMBA and JCC come from cluster spots: fetch those too when they're picked.
  if (v === 'DX' || COMMENT_PROGRAMS.includes(v)) void refreshSpots();
});
{ const b = viewGet('spotBand', ''); const fb = $('#fBand') as HTMLSelectElement; fb.value = b; if (fb.value !== b) fb.value = ''; }
inp('#fCall').value = viewGet('spotFind', '');
$('#fBand').addEventListener('change', () => { viewSet('spotBand', ($('#fBand') as HTMLSelectElement).value); renderSpots(); });
// The age select lives in the Spot Filters menu, which is redrawn: listen on the menu.
$('#sfMenu').addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.id !== 'fAge') return; D.settings.spots.maxAgeMin = Number(t.value); save(D.settings); renderSpots(); renderSfMenu(); });
inp('#fCall').addEventListener('input', () => { viewSet('spotFind', inp('#fCall').value); renderSpots(); });
$('#btnSpRefresh').addEventListener('click', () => void refreshSpots());
document.querySelectorAll<HTMLElement>('[data-sort]').forEach((th) => th.addEventListener('click', () => {
  const k = th.dataset.sort as SortKey;
  sort = sort.key === k ? { key: k, dir: (sort.dir * -1) as 1 | -1 } : { key: k, dir: 1 };
  viewSet('spotSort', sort.key === 'age' && sort.dir === 1 ? '' : sort);
  renderSpots();
}));

/** The band the radio is on (nearest band when it's tuned just outside one); null when not connected. */
function rigBand() {
  if (!D.st.connected || !D.st.freqHz) return null;
  return bandOf(D.st.freqHz) ?? BANDS.reduce<(typeof BANDS)[number] | null>((best, b) => {
    const d = Math.min(Math.abs(D.st.freqHz - b.lo), Math.abs(D.st.freqHz - b.hi));
    return d < D.st.freqHz * 0.05 && (!best || d < Math.min(Math.abs(D.st.freqHz - best.lo), Math.abs(D.st.freqHz - best.hi))) ? b : best;
  }, null);
}
function labelRigBand() {
  const o = ($('#fBand') as HTMLSelectElement).querySelector('option[value="@rig"]');
  const rb = rigBand();
  if (o) o.textContent = `Rig's${rb ? ` (${rb.name}m)` : ''}`;
}
/** Max distance (Settings → Spots & alerts → Spot list): spots farther away are hidden; 0 = no limit; spots with no location show. */
function withinDist(sp: Spot): boolean {
  const max = D.settings.spots.maxDist ?? 0;
  if (!max) return true;
  const mi = spotDist(sp);
  return mi === null || (D.settings.units === 'km' ? mi * 1.609 : mi) <= max;
}
/** The spot filters as set now (Programs, band, modes, age, QRT). */
function spotFilterOpts() {
  const fb = ($('#fBand') as HTMLSelectElement).value;
  return {
    sigs: new Set(D.settings.spots.sigs), includeDx: D.settings.spots.includeDx, band: fb === '@rig' ? rigBand()?.name ?? null : fb || null,
    modes: new Set(D.settings.spots.modes), maxAgeMin: D.settings.spots.maxAgeMin, hideQrt: D.settings.spots.hideQrt,
  };
}
/** The radio's bands (the connected radio, else the radio picked in Settings), or null when it has them all. */
function radioBandList(): string[] | null {
  if (D.settings.spots.rigBandsOnly === false) return null;
  return (D.radio && D.st.connected ? D.radio.caps.bands : undefined) ?? (D.settings.rig === 'manual' ? D.settings.manualRig?.bands : rigInfo(D.settings.rig).bands) ?? null;
}
/** Spot filter: on a band the radio has (Spot Filters → Hide → Bands the radio doesn't have). */
function onRadioBand(sp: Spot): boolean {
  const list = radioBandList();
  if (!list) return true;
  const b = bandOf(sp.freqHz)?.name;
  return !!b && list.includes(b);
}
/** Why the list is empty: which filters hide the spots there are. */
function emptySpotsText(): string {
  if (!D.spots.length) return D.lastSpotFetch ? 'No spots right now.' : 'Loading spots…';
  const o = spotFilterOpts();
  const bandFn = (hz: number) => bandOf(hz)?.name ?? null;
  const n = (x: typeof o, rb = true, dist = true) => filterSpots(D.spots, x, bandFn).filter((sp) => !D.hiddenCalls.has(sp.call) && (!rb || onRadioBand(sp)) && (!dist || withinDist(sp))).length;
  const why: string[] = [];
  if (o.sigs.size && n({ ...o, sigs: new Set() })) why.push(`Programs (${[...o.sigs].join(', ')})`);
  if (o.band && n({ ...o, band: null })) why.push(`band ${o.band} m${($('#fBand') as HTMLSelectElement).value === '@rig' ? ' (the radio\'s band)' : ''}`);
  if (o.modes.size && n({ ...o, modes: new Set() })) why.push(`modes (${[...o.modes].join(', ')})`);
  if (n({ ...o, maxAgeMin: 100_000 })) why.push(`age (last ${o.maxAgeMin} min)`);
  if (radioBandList() && n(o, false)) why.push(`bands the ${rigInfo(D.settings.rig).label} doesn't have`);
  if (o.hideQrt && n({ ...o, hideQrt: false })) why.push('hiding QRT');
  if (D.settings.spots.privHide && D.spots.some((sp) => privWhy(sp))) why.push('hiding spots outside your privileges');
  if (!why.length && n(o)) why.push(inp('#fCall').value.trim() ? 'the search box' : 'Spot Filters → Hide / Only show');
  if (!why.length && o.sigs.size && !n({ ...o, sigs: new Set(), band: null, modes: new Set(), maxAgeMin: 100_000 })) why.push('the filters together');
  return `${D.spots.length} spots, none shown${why.length ? `: ${why.join(', ')} ${why.length === 1 ? 'hides' : 'hide'} them` : ''}. Change the filters above, or use Spot Filters → Reset.`;
}
// ---- Power check before digital / CW transmissions ----
/** Highest power the operator has said yes to this session (asked again only if it goes higher). */
let powerAckW = 0;
let powerAsking: Promise<boolean> | null = null;
/** The user said go ahead although the power couldn't be read (this session). */
let powerAckUnknown = false;
async function powerOk(kind: 'digital' | 'CW'): Promise<boolean> {
  // Read the power now: it may have been turned up on the radio's own knob since DitDahDeck last looked.
  if (D.radio?.readPower && D.st.connected && !D.st.tx) await Promise.race([D.radio.readPower().catch(() => undefined), new Promise((r) => setTimeout(r, 1500))]);
  const p = D.st.powerW, max = D.radio?.caps.maxPowerW;
  if (!D.st.connected || !max) return true;
  const limit = D.settings.powerWarnW && D.settings.powerWarnW > 0 ? D.settings.powerWarnW : Math.round(max / 2);
  // Power not known (the radio didn't answer): ask once a session rather than let it through unchecked.
  if (!p) {
    if (max <= limit || powerAckUnknown) return true;
    if (!confirm(`DitDahDeck couldn't read the ${D.st.model}'s power setting. ${kind === 'CW' ? 'CW' : 'Digital modes'} send at full power for long stretches: check the radio is at ${limit} W or less.\n\nTransmit?`)) return false;
    powerAckUnknown = true;
    return true;
  }
  if (p <= limit || p <= powerAckW) return true;
  if (powerAsking) return powerAsking;
  powerAsking = new Promise<boolean>((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'pwrdlg';
    d.innerHTML = `<h2 style="margin-top:0">Transmit at ${p} W?</h2>
      <p>The radio is set to <b>${p} W</b>${max ? ` (its maximum is ${max} W)` : ''}. ${kind === 'CW' ? 'CW' : 'Digital modes'} send at full power for long stretches, which works the radio hard. The usual advice is ${limit} W or less${D.settings.powerWarnW ? ' (your setting)' : ' (half its maximum)'}.</p>
      <div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap">
        <button value="cancel" class="sm">Don't transmit</button>
        <button value="keep" class="sm">Transmit at ${p} W</button>
        <button value="lower" class="sm primary">Lower to ${limit} W and transmit</button>
      </div>
      <p class="hint">Change when this asks in Settings → Radio → "Ask above". You won't be asked again this session unless the power goes higher.</p>`;
    document.body.append(d);
    d.addEventListener('click', async (e) => {
      const v = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.value;
      if (!v) return;
      d.close(); d.remove();
      if (v === 'lower') {
        try { await D.radio?.setPower(limit); powerAckW = limit; resolve(true); } catch (err) { D.flash(`Couldn't set the power: ${(err as Error).message}`, true); resolve(false); }
      } else if (v === 'keep') { powerAckW = p; resolve(true); } else resolve(false);
    });
    d.addEventListener('cancel', () => { d.remove(); resolve(false); });
    d.showModal();
  }).finally(() => { powerAsking = null; });
  return powerAsking;
}

/** Merged spots as last shown, by id (a merged line carries every program and reference). */
const shownSpots = new Map<string, Spot>();
const spotById = (id?: string) => (id ? shownSpots.get(id) ?? D.spots.find((x) => x.id === id) : undefined);
/** Why you couldn't answer this spot (outside your licence class's privileges or your region's band), or ''. */
function privWhy(sp: Spot): string { return spotAnswerable(D.settings.licence, sp).why ?? ''; }
/** A spot you'd work split (the station listens elsewhere, where you may transmit). */
const workSplit = (sp: Spot) => spotAnswerable(D.settings.licence, sp).split;
function visibleSpots(): Spot[] {
  const fb = ($('#fBand') as HTMLSelectElement).value;
  const band = fb === '@rig' ? rigBand()?.name ?? null : fb || null;
  let list = filterSpots(D.spots, { ...spotFilterOpts(), band }, (hz) => bandOf(hz)?.name ?? null).filter((s) => !D.hiddenCalls.has(s.call) && onRadioBand(s) && withinDist(s));
  for (const sp of list) shownSpots.set(sp.id, sp);
  if (shownSpots.size > 3000) { shownSpots.clear(); for (const sp of list) shownSpots.set(sp.id, sp); }
  list = applyHide(list, D.settings.spots.hide, hideCtx());
  if (D.settings.spots.privHide) list = list.filter((s) => !privWhy(s));
  const q = inp('#fCall').value.trim().toUpperCase();
  if (q) list = list.filter((s) => s.call.includes(q) || s.refs.some((r) => r.id.toUpperCase().includes(q)));
  const key = (s: Spot): number | string => {
    switch (sort.key) {
      case 'age': return -s.time;
      case 'freq': return s.freqHz;
      case 'call': return s.call;
      case 'sig': return s.sig;
      case 'dist': return spotDist(s) ?? 1e9;
    }
  };
  return list.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
}

/** ☆ beside a NEW reference (or ★ on one you're chasing): click to add it to the to-chase list, or take it off. */
function chaseBtn(sp: Spot): string {
  if (sp.sig === 'DX' || !sp.refs.length) return '';
  const r = sp.refs.find((x) => isChased(D.settings.chase, x.sig ?? sp.sig, x.id)) ?? sp.refs.find((x) => D.isNewRef(x.id, x.sig ?? sp.sig));
  if (!r) return '';
  const on = isChased(D.settings.chase, r.sig ?? sp.sig, r.id);
  return ` <button class="mini chasebtn${on ? ' on' : ''}" data-chase="${esc(sp.id)}" data-chaseref="${esc(r.id)}" data-chasesig="${esc(r.sig ?? sp.sig)}" title="${on ? `On your to-chase list: click to take ${esc(r.id)} off` : `Chase ${esc(r.id)}: an alert whenever it's spotted, until it's in your log`}" aria-label="${on ? 'Chasing' : 'Chase'}">${on ? '★' : '☆'}</button>`;
}
function renderSpots() {
  renderFilters();
  D.updateP2pChip();
  labelRigBand();
  { const a = document.querySelector<HTMLSelectElement>('#fAge'); if (a) a.value = String(D.settings.spots.maxAgeMin); }
  const list = visibleSpots();
  const today = new Date().toISOString().slice(0, 10);
  const worked = new Set(D.qsos.filter((q) => q.timeOn.slice(0, 10) === today).map((q) => q.call));
  const myRefActive = activeRefs(D.settings).length > 0;
  const hunted = D.huntedParks();
  /** A shape before the call as well as a colour, so it reads in colour-blind mode too: ✓ worked today, ★ new park. */
  const mark = (sp: Spot) => worked.has(sp.call) ? '<span class="mk mk-worked" title="Worked today">✓</span>'
    : sp.sigs.includes('POTA') && sp.refs.some((r) => isPotaRef(r.id) && !hunted.has(r.id)) ? '<span class="mk mk-new" title="A park you haven\'t worked">★</span>' : '';
  document.querySelectorAll<HTMLElement>('[data-sort]').forEach((th) =>
    th.classList.toggle('sorted', th.dataset.sort === sort.key));

  const rowHtml = (sp: Spot) => {
    const ref = sp.refs.map((r) => r.id).join(', ');
    const name = sp.refs[0]?.name || sp.comment;
    const d = spotDist(sp);
    const onFreq = D.st.connected && Math.abs(D.st.freqHz - sp.freqHz) < 600;
    const cls = [onFreq ? 'tuned' : '', worked.has(sp.call) ? 'worked' : '', D.selectedSpot?.id === sp.id ? 'sel' : '',
      myRefActive && sp.sig !== 'DX' ? 'p2p' : '', isFresh(sp) ? 'fresh' : '', isHot(sp) ? 'hot' : '', D.contestSpotClass?.(sp.call, sp.freqHz, sp.mode || 'CW') ?? ''];
    // Outside your privileges: faded, with the reason on hover (Spot Filters → Hide can leave them out).
    const why = privWhy(sp);
    if (why) cls.push('nopriv');
    const split = !why && workSplit(sp);
    return { sp, ref, name, d, cls: cls.join(' '), why, split };
  };
  const rows = list.slice(0, 300).map(rowHtml);
  $('#spotRows').innerHTML = rows.map(({ sp, ref, name, d, cls, why, split }) => `
    <tr class="${cls}" data-spot="${esc(sp.id)}"${sp.merged || why ? ` title="${[why && `Outside your privileges: ${why}`, sp.merged ? `${sp.merged} spots merged from ${(sp.sources ?? []).join(', ')}` : ''].filter(Boolean).map((x) => esc(x)).join('\n')}"` : ''}>
      <td class="mono dim">${ageText(sp.time)}${sp.merged ? `<sup class="mrg" ${isHot(sp) ? 'title="Spotted by several people in the last few minutes"' : ''}>×${sp.merged}</sup>` : ''}${isFresh(sp) ? '<sup class="newtag" title="Just appeared">new</sup>' : ''}</td>
      <td class="mono call">${mark(sp)}${esc(sp.call)}</td>
      <td class="mono fq" style="--bc:${bandColor(sp.freqHz)}">${(sp.freqHz / 1000).toFixed(1)}</td>
      <td><span class="mb m-${modeClass(sp.mode)}">${esc(sp.mode || '?')}</span></td>
      <td>${sp.sig !== 'DX' ? sp.sigs.map((x) => `<span class="sb" data-proginfo="${esc(x)}" title="What is ${esc(x)}?" style="--c:${D.SIG_COLORS[x] ?? '#8b9bab'}">${esc(x)}</span>`).join(' ') : '<span class="dim">DX</span>'}</td>
      <td class="mono">${esc(ref)}${chaseBtn(sp)}${D.spotTags(sp)}${split ? ' <b class="tag split" title="They\'re listening elsewhere (split): answer where your licence allows">split</b>' : ''}</td>
      <td class="wide ell">${esc(name)}</td>
      <td class="ell dim">${esc(sp.location ?? '')}</td>
      <td class="mono dim">${d === null ? '' : Math.round(toUnit(d, D.settings.units))}</td>
      <td class="acts"><button class="mini logat" data-logspot="${esc(sp.id)}" title="Log a QSO with ${esc(sp.call)}">@</button></td>
      <td class="acts"><button class="mini" data-hide="${esc(sp.call)}" title="Hide ${esc(sp.call)} for this session" aria-label="Hide">${icon('x')}</button></td>
    </tr>`).join('') || `<tr><td colspan="11" class="hint" style="padding:16px">${esc(emptySpotsText())}</td></tr>`;
  $('#spotCards').innerHTML = rows.map(({ sp, ref, name, d, cls }) => `
    <div class="card ${cls}" data-spot="${esc(sp.id)}" role="button" tabindex="0">
      <button class="mini logat cardlog" data-logspot="${esc(sp.id)}" title="Log a QSO with ${esc(sp.call)}">@</button>
      <span class="mono fq" style="color:${bandColor(sp.freqHz)}">${(sp.freqHz / 1000).toFixed(1)}</span>
      <b class="mono call">${mark(sp)}${esc(sp.call)}</b>
      <span class="mb m-${modeClass(sp.mode)}">${esc(sp.mode || '?')}</span>
      <span class="dim age">${ageText(sp.time)}</span>
      <span class="sub">${sp.sig !== 'DX' ? `<span class="sb" style="--c:${D.SIG_COLORS[sp.sig] ?? '#8b9bab'}">${esc(sp.sig)}</span> ${esc(ref)}${D.spotTags(sp)} · ` : ''}${esc(name)}${d !== null ? ` · ${fmtDist(d, D.settings.units)}` : ''}</span>
    </div>`).join('') || `<p class="hint" style="padding:16px">${esc(emptySpotsText())}</p>`;
  const base = $('#spStatus').dataset.base;
  $('#spStatus').textContent = `${list.length} spots${D.lastSpotFetch ? ` · ${ageText(D.lastSpotFetch)} ago` : ''}${base ? ` · ${base}` : ''}`;
  $('#btnSpRefresh').title = `Refresh spots · ${$('#spStatus').textContent}`;
  D.renderMap(list);
  D.renderActivity(list);
  D.renderBand();
}
$('.spots-pane').addEventListener('click', (e) => {
  const lg = (e.target as HTMLElement).closest<HTMLElement>('[data-logspot]');
  if (lg) { e.stopPropagation(); const sp = spotById(lg.dataset.logspot); if (sp) D.openLogWindow(sp); return; }
  const ch = (e.target as HTMLElement).closest<HTMLElement>('[data-chase]');
  if (ch) {
    e.stopPropagation();
    const sp = spotById(ch.dataset.chase), sig = ch.dataset.chasesig!, ref = ch.dataset.chaseref!;
    const was = isChased(D.settings.chase, sig, ref);
    D.settings.chase = toggleChase(D.settings.chase, { sig, ref, name: sp?.refs.find((r) => r.id === ref)?.name });
    save(D.settings); renderSpots();
    D.flash(was ? `${ref} is off your to-chase list` : `Chasing ${ref}: you'll get an alert whenever it's spotted (Settings → Spots & alerts → Alerts lists them)`);
    return;
  }
  const hide = (e.target as HTMLElement).closest<HTMLElement>('[data-hide]');
  if (hide) { e.stopPropagation(); D.hiddenCalls.add(hide.dataset.hide!); renderSpots(); return; }
  const row = (e.target as HTMLElement).closest<HTMLElement>('[data-spot]');
  if (row) { const sp = spotById(row.dataset.spot); if (sp) void tuneToSpot(sp); }
});

/** The Digital screen's mode for a spot, if DitDahDeck runs that mode ('' = not one of ours). */
function digiModeForSpot(sp: Spot): string {
  const u = sp.mode.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (u === 'FT8' || u === 'FT4' || u === 'MSK144' || u === 'Q65' || u === 'RTTY' || u === 'WSPR' || u === 'SSTV') return u;
  if (u.startsWith('RTTY')) return 'RTTY';
  const psk = u.match(/^B?PSK(31|63|125)/);
  if (psk) return `PSK${psk[1]}`;
  if (u.startsWith('OLIVIA') || u.startsWith('CONTESTI')) return 'OLIVIA';
  if (u === 'FELDHELL' || u === 'HELL') return 'HELL';
  if (u.startsWith('JS8')) return 'JS8';
  // MFSK16/32 and THOR8–22 are built in; other fldigi modes go through the fldigi bridge.
  const mf = u.match(/^(MFSK(16|32)|THOR(8|11|16|22))$/);
  if (mf) return 'MFSK';
  if (/^(MFSK|DOMINO|DOMX|THOR|MT63|THROB|HELL)/.test(u)) return 'FLDIGI';
  return '';
}
/**
 * Go where a clicked spot is, on the right screen: a digital spot in a mode DitDahDeck runs opens the Digital
 * screen in that mode (FT8/FT4: the band's dial frequency, and call the station when it's heard; keyboard modes:
 * the signal on the waterfall); a CW spot opens the CW panel in CW / CW-R; a phone spot closes both and sets
 * USB/LSB/AM/FM.
 */
async function goToSpot(sp: Spot, r: Radio, m: ReturnType<typeof rigModeForSpot>) {
  const dm = digiModeForSpot(sp);
  const closeCw = () => { if (D.isCwStripShown()) { D.cwManual = false; D.updateCwStrip(); void D.updateCwRx(false); } };
  if (dm) {
    closeCw();
    const sel = $('#f8Mode') as HTMLSelectElement;
    // MFSK / THOR: the speed the spot names.
    const sp16 = sp.mode.toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^(MFSK(16|32)|THOR(8|11|16|22))$/);
    const mfSel = document.querySelector<HTMLSelectElement>('#mfMode');
    if (sp16 && mfSel && mfSel.value !== sp16[1]) { mfSel.value = sp16[1]; mfSel.dispatchEvent(new Event('change')); }
    if (D.digiMode() !== dm) { sel.value = dm; sel.dispatchEvent(new Event('change')); await new Promise((res) => setTimeout(res, 50)); }
    if (!D.settings.ft8Mode) D.setFt8Mode(true, false);
    const band = bandOf(sp.freqHz)?.name;
    const want = rigInfo(D.settings.rig).dataMode;
    const dataMode: Mode = r.caps.modes.includes(want) ? want : 'USB';
    D.digiRestoringUntil = Date.now() + 2000;
    if (dm === 'SSTV') {
      // SSTV spots give the dial (it's a phone-band mode): LSB below 10 MHz, USB above.
      await r.setFrequency(sp.freqHz);
      const sb: Mode = sp.freqHz < 10e6 ? 'LSB' : 'USB';
      if (r.caps.modes.includes(sb)) await r.setMode(sb);
    } else if (dm === 'FT8' || dm === 'FT4' || dm === 'MSK144' || dm === 'Q65') {
      const dials = dm === 'FT4' ? FT4_FREQS : dm === 'MSK144' ? MSK144_FREQS : dm === 'Q65' ? Q65_FREQS : FT8_FREQS;
      await r.setFrequency(band && dials[band] ? dials[band] : sp.freqHz);
      await r.setMode(dataMode);
      void D.ft8.huntCall(sp.call);
    } else {
      // Keyboard modes: the dial below the signal, so it sits at the mode's usual audio frequency on the waterfall.
      // JS8: the band's usual JS8 dial, when the signal is in its passband (everyone there shares one dial).
      const audio = otherFreqs(dm)?.audioHz ?? 1500;
      const js8Dial = dm === 'JS8' && band ? otherFreqs('JS8')?.dials[band] : undefined;
      await r.setFrequency(js8Dial && sp.freqHz > js8Dial + 100 && sp.freqHz < js8Dial + 3000 ? js8Dial : Math.round(sp.freqHz - audio));
      await r.setMode(dataMode);
      if (D.strip.KBD_MODES.includes(dm as typeof D.strip.wfMode)) D.strip.startKbdDecoder(audio);
    }
    return;
  }
  if (m === 'CW') {
    if (D.settings.ft8Mode) D.setFt8Mode(false, false);
    if (!D.isCwStripShown()) {
      D.cwManual = true;
      D.updateCwStrip();
      void D.updateCwRx(true);
    }
    await r.setFrequency(sp.freqHz);
    await r.setMode(D.cwFor(sp.freqHz, r));
    return;
  }
  // Phone (and digital modes DitDahDeck doesn't run): off the CW panel and the Digital screen.
  closeCw();
  if (D.settings.ft8Mode) D.setFt8Mode(false, false);
  const mm = (m && !r.caps.modes.includes(m as Mode) && m.startsWith('DATA') ? 'USB' : m) as Mode;
  await r.setFrequency(sp.freqHz);
  if (mm && r.caps.modes.includes(mm)) await r.setMode(mm);
}
// "Back to where I was": the frequency before a run of spot clicks (kept for 30 minutes).
let backPoint: { hz: number; mode: Mode; digi: boolean; at: number } | null = null;
function rememberBackPoint() {
  if (backPoint && Date.now() - backPoint.at < 30 * 60_000) { backPoint.at = Date.now(); return; }
  if (!D.st.freqHz) return;
  backPoint = { hz: D.st.freqHz, mode: D.st.mode as Mode, digi: !!D.settings.ft8Mode, at: Date.now() };
  showBackFreq();
}
function showBackFreq() {
  const b = $('#btnBackFreq');
  b.hidden = !backPoint;
  if (backPoint) { $('#backFreqVal').textContent = (backPoint.hz / 1e6).toFixed(3); b.title = `Back to ${(backPoint.hz / 1e6).toFixed(3)} MHz ${backPoint.mode}, where you were before clicking spots`; }
}
$('#btnBackFreq').addEventListener('click', async () => {
  const bp = backPoint;
  backPoint = null; showBackFreq();
  if (!bp || !D.radio || !D.st.connected || D.st.tx) return;
  try {
    if (bp.digi && !D.settings.ft8Mode) D.setFt8Mode(true);
    else if (!bp.digi && D.settings.ft8Mode) D.setFt8Mode(false, false);
    await D.radio.setFrequency(bp.hz);
    if (D.radio.caps.modes.includes(bp.mode)) await D.radio.setMode(bp.mode);
    D.syncOpModeUi();
  } catch (e) { D.log('err', (e as Error).message); }
});
setInterval(() => { if (backPoint && Date.now() - backPoint.at > 30 * 60_000) { backPoint = null; showBackFreq(); } }, 60_000);
async function tuneToSpot(sp: Spot) {
  D.onSpotTuned?.(sp);
  D.selectedSpot = sp;
  D.qCall.value = sp.call;
  D.qSig.value = D.SIGS.includes(sp.sig) ? sp.sig : '';
  D.qRef.value = sp.refs.map((r) => r.id).join(',');
  const m = rigModeForSpot(sp);
  D.qMode.value = m === 'CW' ? 'CW' : m === 'DATA-U' ? (sp.mode === 'FT4' ? 'FT4' : 'FT8') : m === 'AM' ? 'AM' : m === 'FM' ? 'FM' : 'SSB';
  D.qFreqTouched = false;
  D.qFreq.value = (sp.freqHz / 1000).toFixed(1);
  if (D.radio && D.st.connected && !D.st.tx) {
    rememberBackPoint();
    try { await goToSpot(sp, D.radio, m); } catch (e) { D.log('err', (e as Error).message); }
    D.syncOpModeUi();
  }
  D.updateQInfo();
  D.scheduleLookup();
  D.setRstDefaults(true);
  renderSpots();
  if (D.map && sp.lat !== undefined && sp.lon !== undefined && !D.map.getBounds().contains([sp.lat, sp.lon])) D.map.panTo([sp.lat, sp.lon]);
}

  return {
    get ageText() { return ageText; },
    labelRigBand,
    onRadioBand,
    get powerAckW() { return powerAckW; }, set powerAckW(v: typeof powerAckW) { powerAckW = v; },
    powerOk,
    radioBandList,
    refreshSpots,
    renderSfMenu,
    renderSpots,
    get spotById() { return spotById; },
    spotFilterOpts,
    tuneToSpot,
    visibleSpots,
  };
}
