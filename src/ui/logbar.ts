import { dxccOf } from '../dxcc';
import { noteQso } from '../usage';
import { activeRefs, activationLabel, stationFor, type Settings } from '../settings';
import { bearing, distanceMiles, gridToLatLon } from '../geo';
import { fmtDist } from '../units';
import { bandOf } from '../bands';
import { spotActs } from '../refs/newref';
import { baseCall, lookupCall, type CallInfo, type Provider } from '../lookup/callbook';
import { lookupOffline } from '../callsigns';
import { adifMode, defaultRst, newId, saveLog, type Qso } from '../log/qso';
import { canSendUdp } from '../platform';
import { backfillDistance } from '../log/logview';
import { notify as phoneNotify } from '../android';
import { type Ft8Contact } from '../ft8/panel';
import { type initActDash } from './actdash';
import { type initUploadsUi } from './uploadsui';
import { type initCwStrip } from './cwstrip';
import { type initPhone } from './phone';
import { type initLogbookPane } from './logbookpane';
import { type initSpotsTable } from './spotstable';
import { mergeSpots, type Spot } from '../spots/spots';
import { type RadioState } from '../radio/types';
import { type initDigiStrip } from './digistrip';
import { type WsjtxBroadcaster } from '../net/udplog';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** What this part of the app uses from the rest of main.ts (read when used, so start-up order doesn't matter). */
/** A keyboard-mode box's value when it's on screen and filled in. */
const kbdVal = (id: string) => { const el = document.getElementById(id) as HTMLInputElement | null; const v = el && el.offsetParent !== null ? el.value.trim() : ''; return v || undefined; };

export interface LogBarDeps {
  /** A QSO was just logged (the QSO recording keeps its audio). */
  readonly onLogged?: (q: Qso) => void;
  readonly actGoal: () => number;
  readonly activationQsos: (...a: Parameters<ReturnType<typeof initActDash>['activationQsos']>) => ReturnType<ReturnType<typeof initActDash>['activationQsos']>;
  readonly autoUpload: (...a: Parameters<ReturnType<typeof initUploadsUi>['autoUpload']>) => ReturnType<ReturnType<typeof initUploadsUi>['autoUpload']>;
  readonly cwstripUi: ReturnType<typeof initCwStrip>;
  readonly esmEnter: (...a: Parameters<ReturnType<typeof initCwStrip>['esmEnter']>) => ReturnType<ReturnType<typeof initCwStrip>['esmEnter']>;
  readonly flash: (msg: string, bad?: boolean) => void;
  readonly log: (dir: string, text: string) => void;
  readonly myLatLon: () => [number, number] | null;
  readonly offerUndo: () => void;
  readonly phone: ReturnType<typeof initPhone> | null;
  readonly qCall: HTMLInputElement;
  readonly qFreq: HTMLInputElement;
  qFreqTouched: boolean;
  readonly qMode: HTMLSelectElement;
  qModeTouched: boolean;
  readonly qNotes: HTMLInputElement;
  readonly qRcvd: HTMLInputElement;
  readonly qRef: HTMLInputElement;
  readonly qSent: HTMLInputElement;
  readonly qSig: HTMLSelectElement;
  readonly qTime: HTMLInputElement;
  qTimeTouched: boolean;
  readonly qsos: Qso[];
  readonly remember: (label: string, hist: boolean, note?: string) => void;
  readonly renderLog: (...a: Parameters<ReturnType<typeof initLogbookPane>['renderLog']>) => ReturnType<ReturnType<typeof initLogbookPane>['renderLog']>;
  readonly renderSpots: (...a: Parameters<ReturnType<typeof initSpotsTable>['renderSpots']>) => ReturnType<ReturnType<typeof initSpotsTable>['renderSpots']>;
  selectedSpot: Spot | null;
  readonly settings: Settings;
  readonly spots: Spot[];
  readonly st: RadioState;
  readonly stopRepeat: (...a: Parameters<ReturnType<typeof initCwStrip>['stopRepeat']>) => ReturnType<ReturnType<typeof initCwStrip>['stopRepeat']>;
  readonly strip: ReturnType<typeof initDigiStrip>;
  readonly udp: WsjtxBroadcaster;
  /** N1MM-style UDP messages (off unless turned on). */
  readonly n1mm?: Pick<import('../net/n1mmudp').N1mmBroadcaster, 'contact'>;
  readonly workedWith: (call: string) => Qso[];
}

export function initLogBar(D: LogBarDeps) {

D.qMode.addEventListener('change', () => { D.qModeTouched = true; setRstDefaults(true); });
D.qTime.addEventListener('input', () => { D.qTimeTouched = true; });

function updateQInfo() {
  const call = D.qCall.value.trim().toUpperCase();
  const sp = D.selectedSpot && D.selectedSpot.call === call ? D.selectedSpot : D.spots.find((s) => s.call === call) ?? null;
  const ci = callInfo && callInfo.call === call ? callInfo : null;
  const parts: string[] = [];
  if (call && activeRefs(D.settings).length && ((sp && sp.sig !== 'DX' && sp.refs.length) || D.qRef.value.trim())) parts.push('<b class="p2p" title="Park-to-park: you are both activating">P2P</b>');
  const name = ci?.name ?? sp?.opName;
  if (name) parts.push(`<b>${esc(name)}</b>`);
  if (sp?.refs[0]?.name) parts.push(esc(sp.refs[0].name));
  const where = ci ? [ci.qth, ci.country && !/^united states/i.test(ci.country) ? ci.country : ''].filter(Boolean).join(', ') : sp?.location;
  if (where) parts.push(esc(where));
  if (ci?.grid) parts.push(`<span class="mono">${esc(ci.grid)}</span>`);
  const home = D.myLatLon();
  // Distance: to the activation site when it's a spot, otherwise to the station's address.
  const pt: [number, number] | null = sp?.lat !== undefined && sp.lon !== undefined ? [sp.lat, sp.lon]
    : ci?.lat !== undefined && ci.lon !== undefined ? [ci.lat, ci.lon] : ci?.grid ? gridToLatLon(ci.grid) : null;
  if (home && pt) parts.push(fmtDist(distanceMiles(home, pt), D.settings.units), `${Math.round(bearing(home, pt))}°`);
  renderWorkedBefore(call);
  const lk = $('#qInfo').dataset.lk ?? '';
  const status = !call ? '' : lk === 'pending' ? ' <span class="hint">looking up…</span>'
    : lk === 'notfound' && !parts.length ? '<span class="hint">Not found in callbook</span>'
      : lk.startsWith('err:') ? ` <span class="warn" title="${esc(lk.slice(4))}">⚠ lookup failed</span>` : '';
  const src = ci ? ` <span class="hint">· ${esc(ci.source)}</span>` : '';
  $('#qInfo').innerHTML = parts.length ? parts.join(' · ') + src + status
    : status || `<span class="hint">${call ? 'No info' : 'Tap a spot or type a call'}</span>`;
}
/** Worked-before strip above the log bar: past QSOs with this station (own log + imported history). */
function renderWorkedBefore(call: string) {
  const strip = $('#wbStrip');
  const prior = call.length >= 3 ? D.workedWith(call) : [];
  if (!prior.length) { strip.hidden = true; strip.innerHTML = ''; return; }
  const bands = [...new Set(prior.map((q) => bandOf(q.freqHz)?.name).filter(Boolean))];
  const modes = [...new Set(prior.map((q) => q.mode))];
  const today = new Date().toISOString().slice(0, 10);
  const curBand = bandOf(D.st.connected ? D.st.freqHz : parseFloat(D.qFreq.value) * 1000 || 0)?.name;
  const dupe = prior.some((q) => q.timeOn.slice(0, 10) === today && bandOf(q.freqHz)?.name === curBand);
  strip.hidden = false;
  strip.innerHTML = `<b class="${dupe ? 'warn' : ''}">${dupe ? '⚠ Worked today on this band · ' : ''}Worked ${esc(baseCall(call))} ${prior.length}×</b>
    <span class="hint">${esc(bands.map((b) => `${b}m`).join(' '))} · ${esc(modes.join(' '))} · since ${prior[prior.length - 1].timeOn.slice(0, 10)}</span>
    ${prior.slice(0, 8).map((q) => `<span class="wbq" title="${esc([q.call, q.rstSent && `${q.rstSent}/${q.rstRcvd}`, q.name, q.comment].filter(Boolean).join(' · '))}">${q.timeOn.slice(0, 10)} <b>${bandOf(q.freqHz)?.name ?? '?'}m</b> ${esc(q.mode)}${q.theirRef ? ` <span class="ref">${esc(q.theirRef)}</span>` : ''}</span>`).join('')}
    ${prior.length > 8 ? `<span class="hint">+${prior.length - 8} more</span>` : ''}`;
}
D.qCall.addEventListener('input', () => {
  if (D.selectedSpot && D.selectedSpot.call !== D.qCall.value.trim().toUpperCase()) D.selectedSpot = null;
  updateQInfo();
});

// ---- Callsign lookup (QRZ / HamQTH / HamDB / Callook / Spothole) ----
let callInfo: CallInfo | null = null;
let lookupSeq = 0;
let lookupTimer: ReturnType<typeof setTimeout> | null = null;
const lkCreds = () => ({ qrzUser: D.settings.lookup.qrzUser, qrzPass: D.settings.lookup.qrzPass,
  hamqthUser: D.settings.lookup.hamqthUser, hamqthPass: D.settings.lookup.hamqthPass, hamqthKey: D.settings.lookup.hamqthKey });
function scheduleLookup() {
  if (lookupTimer) clearTimeout(lookupTimer);
  const call = D.qCall.value.trim().toUpperCase();
  if (callInfo && callInfo.call !== call) callInfo = null;
  if (call.length < 3) return;
  lookupTimer = setTimeout(async () => {
    const seq = ++lookupSeq;
    $('#qInfo').dataset.lk = 'pending';
    // Something to show straight away while the callbook answers: the offline database, else your last QSO with them.
    const quick = await quickLookup(call);
    if (seq !== lookupSeq || D.qCall.value.trim().toUpperCase() !== call) return;
    if (quick && !callInfo) callInfo = quick;
    updateQInfo();
    let res: Awaited<ReturnType<typeof lookupCall>> = D.settings.lookup.primary === 'none' ? { ok: false, notFound: true, error: 'off' }
      : await lookupCall(call, D.settings.lookup.primary as Provider, D.settings.lookup.fallback as Provider, lkCreds());
    if (!res.ok) { // no internet or not in the callbook: try the offline database
      if (quick) res = { ok: true, info: quick };
    }
    if (seq !== lookupSeq || D.qCall.value.trim().toUpperCase() !== call) return; // stale
    callInfo = res.ok ? { ...res.info, call } : null;
    $('#qInfo').dataset.lk = res.ok ? '' : res.notFound ? 'notfound' : `err:${res.error}`;
    updateQInfo();
  }, 350);
}
D.qCall.addEventListener('input', scheduleLookup);
/** Offline database (FCC) first, then the name and state from your most recent QSO with that call. */
async function quickLookup(call: string): Promise<CallInfo | null> {
  const o = await lookupOffline(call).catch(() => null);
  if (o) return { call, name: o.name, qth: o.qth, state: o.state, country: 'United States', source: 'offline (FCC)' } as CallInfo;
  const b = baseCall(call).toUpperCase();
  for (let i = D.qsos.length - 1; i >= 0; i--) {
    const q = D.qsos[i];
    if (baseCall(q.call).toUpperCase() === b && (q.name || q.state)) return { call, name: q.name, state: q.state, grid: q.grid, source: 'your log' } as CallInfo;
  }
  return null;
}

function setRstDefaults(force = false) {
  const d = defaultRst(['FT4', 'MSK144', 'Q65'].includes(D.qMode.value) ? 'FT8' : D.qMode.value);
  if (force || !D.qSent.value) D.qSent.placeholder = d;
  if (force || !D.qRcvd.value) D.qRcvd.placeholder = d;
}

/** Keep frequency, mode and time in the log bar following the rig and the clock until the user edits them. */
function syncLogBar() {
  if (D.st.connected && !D.qFreqTouched && document.activeElement !== D.qFreq) D.qFreq.value = (D.st.freqHz / 1000).toFixed(1);
  if (D.st.connected && !D.qModeTouched && !D.selectedSpot) {
    const m = D.strip.wfMode && D.strip.wfMode !== 'wspr' && $('#wfStrip').classList.contains('indigi') ? D.strip.kbdLogMode() : adifMode(D.st.mode).mode;
    if (D.qMode.value !== m && [...D.qMode.options].some((o) => o.value === m)) { D.qMode.value = m; setRstDefaults(true); }
  }
  if (!D.qTimeTouched && document.activeElement !== D.qTime) D.qTime.value = new Date().toISOString().slice(11, 16).replace(':', '');
}

function renderLogHint() {
  const dest = !D.settings.udp.enabled ? 'UDP off' : canSendUdp() ? `→ ${D.settings.udp.host}:${D.settings.udp.port}` : 'saved locally (browser: no UDP)';
  const today = new Date().toISOString().slice(0, 10);
  const label = activationLabel(D.settings);
  const n = D.qsos.filter((q) => q.timeOn.slice(0, 10) === today && (!label || q.myRef === label)).length;
  const me = D.settings.myCall ? `${D.settings.myCall}${label ? ` @ ${label}` : ''}` : 'Set your call in Settings';
  const act = label ? ` · ${n}/10${n >= 10 ? ' ✓' : ''}` : ` · ${n} today`;
  const el = $('#logHint');
  el.classList.remove('bad');
  el.textContent = `${me}${act} · ${dest}`;
}

const findDup = (q: Qso) => D.qsos.find((x) => x.call === q.call && x.mode === q.mode && bandOf(x.freqHz)?.name === bandOf(q.freqHz)?.name
  && x.timeOn.slice(0, 10) === q.timeOn.slice(0, 10) && (x.theirRef ?? '') === (q.theirRef ?? ''));
async function commitQso(q: Qso) {
  backfillDistance([q], D.settings.myGrid);
  // Into the active logbook (if it still exists).
  if (q.book === undefined && D.settings.activeBook && (D.settings.logbooks ?? []).some((b) => b.id === D.settings.activeBook)) q.book = D.settings.activeBook;
  { const st = stationFor(D.settings); if (q.myRig === undefined && st.myRig) q.myRig = st.myRig; if (q.myAntenna === undefined && st.myAntenna) q.myAntenna = st.myAntenna; }
  D.remember(`Logged ${q.call}`, false, D.settings.udp.enabled || (!D.settings.uploads.hold && (D.settings.uploads.qrzAuto || D.settings.uploads.clublogAuto || D.settings.uploads.wrlAuto || D.settings.uploads.eqslAuto || D.settings.uploads.lotwAuto)) ? 'If it already went to your logger or an online logbook, remove it there too.' : undefined);
  const before = D.activationQsos().length;
  D.qsos.push(q);
  saveLog(D.qsos);
  noteQso(q); // the anonymous daily report counts QSOs by mode, if it's on (usage.ts)
  D.phone?.buzz('log');
  { // Activation valid: tell the phone (a buzz and a notification when the screen's off).
    const goal = D.actGoal(), n = D.activationQsos().length;
    if (goal && before < goal && n >= goal) { D.phone?.buzz('goal'); void phoneNotify(`${activationLabel(D.settings)} is valid`, `${n} QSOs: that's the ${goal} needed. Nice work!`, 'activate'); }
  }
  D.onLogged?.(q);
  await D.udp.logQso(q);
  if (D.n1mm) {
    const c = D.cwstripUi?.contest, sc = c?.scoreOf(q) ?? { isMult: false }, dx = dxccOf(q.call);
    D.n1mm.contact(q, { contestName: q.contestId || 'DXLOG', points: sc.points, isMult: sc.isMult, isRun: c?.on ? !c.cc().sp : false, station: 'DitDahDeck', continent: dx?.continent, countryPrefix: dx?.prefix });
  }
  void D.autoUpload(q);
  D.renderLog();
  D.flash(`✓ Logged ${q.call}${q.theirRef ? ` · ${q.theirSig ?? ''} ${q.theirRef}` : ''}`);
  D.offerUndo();
}
/**
 * The activator program/refs for a call if it's in the current spots: its spots merged as in the spot list (every
 * program and reference: a POTA + PARC n-fer arrives as several spots). The newest frequency's line wins.
 */
const spotOf = (call: string) => mergeSpots(D.spots.filter((sp) => sp.call === call && sp.sig !== 'DX'))[0];
/** An FT8 contact finished by the sequencer → full log record. */
async function logFt8(c: Ft8Contact): Promise<Qso | null> {
  if (!D.settings.myCall) return null;
  const sp = spotOf(c.call);
  let info: CallInfo | null = null;
  try {
    const r = await Promise.race([lookupCall(c.call, D.settings.lookup.primary as Provider, D.settings.lookup.fallback as Provider, D.settings.lookup, true), new Promise<null>((res) => setTimeout(() => res(null), 4000))]);
    if (r?.ok) info = r.info;
  } catch { /* offline */ }
  const q: Qso = {
    id: newId(), timeOn: c.timeOn, call: c.call, freqHz: c.freqHz || D.st.freqHz, mode: c.mode,
    rstSent: c.rstSent, rstRcvd: c.rstRcvd,
    name: info?.name ?? sp?.opName, qth: info?.qth, state: info?.state, county: info?.county, country: info?.country ?? c.country,
    grid: c.grid ?? info?.grid, lat: c.grid ? undefined : info?.lat, lon: c.grid ? undefined : info?.lon,
    theirSig: sp?.sig, theirRef: sp?.refs.map((r) => r.id).join(',') || undefined, theirActs: sp?.refs.length ? spotActs(sp) : undefined,
    mySig: activeRefs(D.settings)[0]?.sig, myRef: activationLabel(D.settings) || undefined,
    myActs: activeRefs(D.settings).length ? activeRefs(D.settings).map((a) => ({ ...a })) : undefined,
    myCall: D.settings.myCall, myGrid: D.settings.myGrid || undefined, powerW: (D.st.connected && D.st.powerW != null && D.st.powerW > 0 ? D.st.powerW : D.settings.defaultPowerW) || undefined,
    comment: D.settings.ft8.logCommentOn !== false ? (D.settings.ft8.logComment ?? 'DitDahDeck FT8').trim() || undefined : undefined,
    stx: c.stx, srx: c.srx, contestId: c.contestId,
  };
  // The sequencer can see the same exchange twice (e.g. the partner repeats after our RR73): log once.
  const dup = findDup(q);
  if (dup && Math.abs(Date.parse(dup.timeOn) - Date.parse(q.timeOn)) < 10 * 60_000) return null;
  await commitQso(q);
  if (c.contestId) D.cwstripUi?.contestLogged(); // the serial number moves on
  return q;
}
async function logQso() {
  const call = D.qCall.value.trim().toUpperCase();
  if (!/^[A-Z0-9/]{3,}$/.test(call)) { D.qCall.focus(); return; }
  if (!D.settings.myCall) { D.flash('Set your callsign in Settings first', true); return; }
  const khz = parseFloat(D.qFreq.value.replace(',', '.'));
  const freqHz = Number.isFinite(khz) ? (khz < 100 ? khz * 1e6 : khz * 1000) : D.st.freqHz;
  const mode = D.qMode.value;
  const submode = mode === 'SSB' ? (D.st.connected && D.st.mode === 'LSB' ? 'LSB' : D.st.connected && D.st.mode === 'USB' ? 'USB' : freqHz < 10e6 ? 'LSB' : 'USB') : undefined;
  const t = D.qTime.value.replace(/\D/g, '');
  const now = new Date();
  const timeOn = /^\d{4}$/.test(t)
    ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), Number(t.slice(0, 2)), Number(t.slice(2)))).toISOString()
    : now.toISOString();
  const rst = defaultRst(['FT4', 'MSK144', 'Q65'].includes(mode) ? 'FT8' : mode);
  const q: Qso = {
    id: newId(), timeOn, call, freqHz, mode, submode,
    rstSent: D.qSent.value.trim() || rst, rstRcvd: D.qRcvd.value.trim() || rst,
    // A name / QTH they sent on the air (keyboard modes' Name and QTH boxes) beats the callbook's.
    name: kbdVal('kbdName') ?? (callInfo?.call === call ? callInfo.name : undefined) ?? (D.selectedSpot?.call === call ? D.selectedSpot.opName : undefined),
    qth: kbdVal('kbdQth') ?? (callInfo?.call === call ? callInfo.qth : undefined),
    state: callInfo?.call === call ? callInfo.state : undefined,
    county: callInfo?.call === call ? callInfo.county : undefined,
    country: callInfo?.call === call ? callInfo.country : undefined,
    grid: callInfo?.call === call ? callInfo.grid : undefined,
    lat: callInfo?.call === call ? callInfo.lat : undefined, lon: callInfo?.call === call ? callInfo.lon : undefined,
    theirSig: D.qSig.value || undefined, theirRef: D.qRef.value.trim().toUpperCase() || undefined,
    // From a spot on several programs (PARC and POTA): each reference keeps its own program, unless it was edited.
    theirActs: D.selectedSpot?.call === call && D.selectedSpot.refs.length > 1 && D.selectedSpot.refs.map((r) => r.id.toUpperCase()).join(',') === D.qRef.value.trim().toUpperCase() ? spotActs(D.selectedSpot) : undefined,
    mySig: activeRefs(D.settings)[0]?.sig, myRef: activationLabel(D.settings) || undefined,
    myActs: activeRefs(D.settings).length ? activeRefs(D.settings).map((a) => ({ ...a })) : undefined,
    myCall: D.settings.myCall, myGrid: D.settings.myGrid || undefined, powerW: (D.st.connected && D.st.powerW != null && D.st.powerW > 0 ? D.st.powerW : D.settings.defaultPowerW) || undefined,
    comment: D.qNotes.value.trim() || undefined,
    ...(D.cwstripUi?.contestFields() ?? {}),
  };
  // Contest mode: an exchange that doesn't fit the contest, or a band change too soon (PRO contests' 5 minutes).
  { const why = D.cwstripUi?.contest?.contestCheck(freqHz, mode); if (why && !confirm(`${why}\n\nLog it anyway?`)) return; }
  if (!q.contestId && findDup(q) && !confirm(`${call} is already logged today on this band and mode. Log again?`)) return; // in a contest, the DUPE badge says so
  await commitQso(q);
  D.cwstripUi?.contestLogged();
  [D.qCall, D.qSent, D.qRcvd, D.qRef, D.qNotes].forEach((el) => { el.value = ''; });
  for (const id of ['kbdName', 'kbdQth']) { const el = document.getElementById(id) as HTMLInputElement | null; if (el) el.value = ''; }
  D.qSig.value = '';
  D.selectedSpot = null;
  callInfo = null;
  $('#qInfo').dataset.lk = '';
  D.qFreqTouched = D.qModeTouched = D.qTimeTouched = false;
  syncLogBar();
  updateQInfo();
  D.renderLog();
  D.renderSpots();
  D.qCall.focus();
}
$('#btnLog').addEventListener('click', () => void logQso());
$('.logbar').addEventListener('keydown', (e) => {
  if ((e as KeyboardEvent).key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { if (!D.esmEnter()) void logQso(); }
  if ((e as KeyboardEvent).key === 'Escape') { D.stopRepeat(); D.cwstripUi.esmSentTo = ''; [D.qCall, D.qSent, D.qRcvd, D.qRef, D.qNotes].forEach((el) => { el.value = ''; }); D.selectedSpot = null; updateQInfo(); }
});
D.udp.onError = (m) => D.log('err', `UDP: ${m}`);

  return {
    commitQso,
    get findDup() { return findDup; },
    get lkCreds() { return lkCreds; },
    logFt8,
    logQso,
    renderLogHint,
    scheduleLookup,
    setRstDefaults,
    get spotOf() { return spotOf; },
    syncLogBar,
    updateQInfo,
  };
}
