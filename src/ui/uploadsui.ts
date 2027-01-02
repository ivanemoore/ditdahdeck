import { saveFiles as saveFilesNow, type SaveFile } from './savefiles';
import { initBackup } from './backup';
import { onSettingsSaved, save, type Settings } from '../settings';
import { adifToQso, parseAdif } from '../log/adif';
import { onLogSaved, saveLog, type Qso } from '../log/qso';
import { addToHistory, onHistorySaved, saveHistory, type History } from '../log/history';
import { backfillDistance, qsoMiles } from '../log/logview';
import { initSync } from '../sync/engine';
import { eqslConf, isEqslConfirmed, isLotwConfirmed, lotwConf, pullEqsl, pullLotw, reloadConf } from '../net/confirm';
import { platform, tqslLocations, tqslSign } from '../platform';
import { desktopOsName } from '../desktop';
import { initSyncUi } from './syncui';
import { clublogInsert, eqslInsert, ham365Insert, hamqthInsert, isUploaded, lotwAdif, markUploaded, qrzInsert, tqslOk, TQSL_CODES, wavelogInsert, wavelogStations, wrlCheck, wrlInsert, wrlLogbooks, type UploadSettings, type UploadTarget } from '../net/uploads';
import { hamqthBearer } from '../lookup/callbook';
import { activationFile, activationGroups, ACT_GOALS as FILE_GOALS, type ActGroup } from '../actfiles';
import { initActUploads, groupKey } from './actuploads';
import { cachedRef } from '../spots/refs';
import type * as L from 'leaflet';
import { Lf } from '../leafletlazy';
import { dxccOf, loadDxcc } from '../dxcc';
import { computeAwards, gridBounds, US_STATES, type ModeClass } from '../awards';
import { isActive, progress, progressLabel } from '../events';
import { initQslNeed } from './qslneedui';
import { type StatsDeps } from './stats';
import { type ActivateView } from '../activate';
import { type initSettingsDialog } from './settingsdialog';
import { type initLogbookPane } from './logbookpane';
import { type initMapPane } from './mappane';
import { type initFt8 } from '../ft8/panel';
import { type Pane } from './markup';
import { type RadioState } from '../radio/types';
import { type initSpotsTable } from './spotstable';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const inp = (sel: string) => $(sel) as HTMLInputElement;

/** What this part of the app uses from the rest of main.ts (read when used, so start-up order doesn't matter). */
export interface UploadsUiDeps {
  readonly SIG_COLORS: Record<string, string>;
  readonly actView: ActivateView;
  readonly allQsos: () => Qso[];
  readonly applyDisplay: (...a: Parameters<ReturnType<typeof initSettingsDialog>['applyDisplay']>) => ReturnType<ReturnType<typeof initSettingsDialog>['applyDisplay']>;
  readonly downloadText: (...a: Parameters<ReturnType<typeof initLogbookPane>['downloadText']>) => ReturnType<ReturnType<typeof initLogbookPane>['downloadText']>;
  readonly ensureMap: (...a: Parameters<ReturnType<typeof initMapPane>['ensureMap']>) => ReturnType<ReturnType<typeof initMapPane>['ensureMap']>;
  readonly fillSettingsForm: (...a: Parameters<ReturnType<typeof initSettingsDialog>['fillSettingsForm']>) => ReturnType<ReturnType<typeof initSettingsDialog>['fillSettingsForm']>;
  readonly flash: (msg: string, bad?: boolean) => void;
  readonly ft8: ReturnType<typeof initFt8>;
  readonly goodColor: () => string;
  readonly histReady: boolean;
  history: History;
  huntedCache: { n: number; set: Set<string> } | null;
  importedActivated: Record<string, number>;
  importedParks: string[];
  readonly log: (dir: string, text: string) => void;
  readonly logReady: boolean;
  readonly mappaneUi: ReturnType<typeof initMapPane>;
  readonly openCallCard: (...a: Parameters<ReturnType<typeof initLogbookPane>['openCallCard']>) => ReturnType<ReturnType<typeof initLogbookPane>['openCallCard']>;
  readonly openStatsUi: (d: StatsDeps) => Promise<void>;
  readonly pane: () => Pane;
  qsos: Qso[];
  readonly render: (s: RadioState) => void;
  readonly renderActStrip: () => void;
  readonly renderLog: (...a: Parameters<ReturnType<typeof initLogbookPane>['renderLog']>) => ReturnType<ReturnType<typeof initLogbookPane>['renderLog']>;
  readonly renderSpots: (...a: Parameters<ReturnType<typeof initSpotsTable>['renderSpots']>) => ReturnType<ReturnType<typeof initSpotsTable>['renderSpots']>;
  readonly saveAdif: (...a: Parameters<ReturnType<typeof initLogbookPane>['saveAdif']>) => ReturnType<ReturnType<typeof initLogbookPane>['saveAdif']>;
  readonly setPane: (...a: Parameters<ReturnType<typeof initMapPane>['setPane']>) => ReturnType<ReturnType<typeof initMapPane>['setPane']>;
  readonly settings: Settings;
  readonly settingsPane: (_page: string) => HTMLElement;
  readonly st: RadioState;
  readonly unkeyAll: () => Promise<void>;
  readonly updateQInfo: () => void;
  wbIndex: { n: number; map: Map<string, Qso[]> } | null;
}

export function initUploadsUi(D: UploadsUiDeps) {


// ======================================================================
// Online logbooks, POTA files, awards
// ======================================================================
/** Save one or more text files: share sheet where available (Android), otherwise downloads. */
const saveFiles = (files: SaveFile[]) => saveFilesNow(files, D.flash);
const backupUi = initBackup({
  backup: () => D.settings.backup, save: () => save(D.settings), qsos: () => D.qsos, history: () => D.history.qsos,
  flash: D.flash, saveFiles, settingsPane: D.settingsPane('sync'), menuAfter: $('#btnExport'),
  sync: () => ({ on: !!D.settings.sync?.on, lastAt: D.settings.sync?.lastAt ?? 0 }),
  restore: async (files) => {
    for (const f of files) {
      const recs = parseAdif(f.text).map(adifToQso).filter((q): q is Qso => !!q);
      if (!recs.length) continue;
      if (/imported/.test(f.name)) await addToHistory(D.history, recs, f.name);
      else { D.qsos = recs; backfillDistance(D.qsos, D.settings.myGrid); saveLog(D.qsos); }
    }
    D.wbIndex = null; D.renderLog(); D.updateQInfo();
    D.flash(`Log put back from the phone's backup: ${D.qsos.length} QSOs${D.history.qsos.length ? ` and ${D.history.qsos.length} imported` : ''}.`);
  },
});
// ---------- Sync between devices (Google Drive app folder) and settings files ----------
const sync = initSync({
  settings: () => D.settings as unknown as Record<string, unknown> & { sync: Settings['sync'] },
  saveSettings: () => save(D.settings),
  qsos: () => D.qsos,
  setQsos: (list) => { D.qsos = list; saveLog(D.qsos); D.wbIndex = null; D.renderLog(); D.updateQInfo(); D.actView.render(); D.renderActStrip(); },
  settingsChanged: () => { D.applyDisplay(); D.ft8.applySettings(); D.render(D.st); D.updateQInfo(); D.renderActStrip(); D.renderSpots(); if (($('#dlgSettings') as HTMLDialogElement).open) D.fillSettingsForm(); },
  storesChanged: (keys) => {
    if (keys.some((k) => /conf/.test(k))) { reloadConf(); D.renderLog(); }
    if (keys.includes('ditdahdeck.huntedParks.v1')) { try { D.importedParks = JSON.parse(localStorage.getItem('ditdahdeck.huntedParks.v1') ?? '[]'); } catch { /* keep */ } D.huntedCache = null; D.renderSpots(); }
    if (keys.includes('ditdahdeck.activatedParks.v1')) { try { D.importedActivated = JSON.parse(localStorage.getItem('ditdahdeck.activatedParks.v1') ?? '{}'); } catch { /* keep */ } }
    if (keys.includes('ditdahdeck.uploads.v1')) D.renderLog();
    if (keys.includes('ditdahdeck.huntedRefs.v1')) D.renderSpots();
  },
  history: async () => D.history,
  setHistory: async (h) => { D.history = { qsos: h.qsos, files: h.files }; await saveHistory(D.history); D.wbIndex = null; D.renderLog(); D.updateQInfo(); },
  ready: () => ({ log: D.logReady, hist: D.histReady }),
  defaultDevice: platform === 'electron' ? desktopOsName() : platform === 'android' ? (window.matchMedia('(min-width: 700px)').matches ? 'Tablet' : 'Phone') : 'Browser',
});
onLogSaved(() => sync.soon());
onHistorySaved(() => sync.soonHist());
onSettingsSaved(() => sync.soon());
initSyncUi({
  pane: D.settingsPane('sync'), settings: () => D.settings as unknown as Record<string, unknown> & { sync: Settings['sync'] }, save: () => save(D.settings),
  sync, saveFiles, flash: D.flash, version: __APP_VERSION__,
  beforeRestart: async () => { await D.unkeyAll(); saveLog(D.qsos); },
});

type ApiTarget = 'qrz' | 'clublog' | 'wrl' | 'eqsl' | 'hamqth' | 'wavelog' | 'ham365';
const TARGET_NAME: Record<UploadTarget, string> = { qrz: 'QRZ', clublog: 'Club Log', wrl: 'World Radio League', lotw: 'LoTW', eqsl: 'eQSL', hamqth: 'HamQTH', wavelog: 'Wavelog', ham365: 'Ham365' };
const hqCreds = () => D.settings.lookup;
/** Each online logbook that has what it needs, and whether it's set to take each QSO as it's logged. */
function apiTargets(u: UploadSettings): { t: ApiTarget; auto: boolean }[] {
  const hq = hqCreds();
  return ([
    u.qrzKey && { t: 'qrz', auto: u.qrzAuto },
    u.clublogEmail && u.clublogApi && { t: 'clublog', auto: u.clublogAuto },
    u.wrlKey && { t: 'wrl', auto: u.wrlAuto },
    u.eqslPassword && { t: 'eqsl', auto: u.eqslAuto },
    (hq.hamqthKey || (hq.hamqthUser && hq.hamqthPass)) && u.hamqthLog && { t: 'hamqth', auto: !!u.hamqthAuto },
    u.wavelogUrl && u.wavelogKey && u.wavelogStation && { t: 'wavelog', auto: !!u.wavelogAuto },
    u.ham365Code && { t: 'ham365', auto: !!u.ham365Auto },
  ] as ({ t: ApiTarget; auto: boolean } | false | '' | undefined)[]).filter((x): x is { t: ApiTarget; auto: boolean } => !!x);
}
async function hamqthSend(q: Qso) {
  let r = await hamqthInsert(await hamqthBearer(hqCreds()), q, D.settings.uploads.hamqthCall);
  if (r.auth && !hqCreds().hamqthKey) r = await hamqthInsert(await hamqthBearer(hqCreds(), true), q, D.settings.uploads.hamqthCall); // the login token ran out
  return r;
}
const eqCreds = () => ({ user: D.settings.uploads.eqslUser || D.settings.myCall, password: D.settings.uploads.eqslPassword, nickname: D.settings.uploads.eqslNickname });
/** Upload failures are shown (once a minute per service) instead of only going to the CAT log. */
const upErrShown: Record<string, number> = {};
function showUploadError(where: string, msg: string) {
  if (Date.now() - (upErrShown[where] ?? 0) < 60_000) return;
  upErrShown[where] = Date.now();
  D.flash(msg, true);
}
/** Why the last upload to each service failed (for the summary after "Upload pending" / "Send selected"). */
const lastFail: Partial<Record<ApiTarget, string>> = {};
/** "fetch failed" and friends mean the service couldn't be reached at all: say that in plain words. */
function failText(e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  return /fetch failed|Failed to fetch|NetworkError|ENOTFOUND|EAI_AGAIN|ECONNRE|ETIMEDOUT|timed? ?out|ERR_INTERNET|ERR_NAME|ERR_CONNECTION/i.test(m)
    ? "couldn't reach it (no connection, or the network blocked it)" : m.replace(/^Error invoking remote method '[^']+': (TypeError: )?/, '');
}
/** After a batch with failures: a bar that stays until closed, with the reason per service (a flash went by too fast). */
function showFailBar(ok: number, failed: number, where: ApiTarget[]) {
  document.querySelector('#uploadFailBar')?.remove();
  const why = where.filter((w) => lastFail[w]).map((w) => `${TARGET_NAME[w]}: ${lastFail[w]}`);
  const bar = document.createElement('div');
  bar.id = 'uploadFailBar';
  bar.className = 'updbar';
  bar.innerHTML = `<span>Online logbooks: ${ok} sent, ${failed} not sent. ${why.map(esc).join(' · ')}. They stay unsent; try again later (Logbook → Upload).</span><button type="button" class="sm">OK</button>`;
  bar.querySelector('button')!.addEventListener('click', () => bar.remove());
  document.body.append(bar);
}
async function uploadOne(q: Qso, where: ApiTarget): Promise<boolean> {
  const u = D.settings.uploads;
  if (isUploaded(where, q.id)) return true;
  try {
    const r = where === 'qrz' ? await qrzInsert(u.qrzKey, q) : where === 'wrl' ? await wrlInsert(u, q) : where === 'eqsl' ? await eqslInsert(eqCreds(), q)
      : where === 'hamqth' ? await hamqthSend(q) : where === 'wavelog' ? await wavelogInsert(u, q) : where === 'ham365' ? await ham365Insert(u, q) : await clublogInsert(u, q);
    if (r.ok) { markUploaded(where, q.id); return true; }
    D.log('err', `${TARGET_NAME[where]} upload of ${q.call}: ${r.message}`);
    lastFail[where] = r.message.replace(/^(World Radio League|eQSL|QRZ|Club Log|HamQTH|Wavelog|Ham365):?\s*/, '');
    showUploadError(where, `${TARGET_NAME[where]}: ${q.call} not uploaded — ${r.message.replace(/^(World Radio League|eQSL|HamQTH|Wavelog|Ham365):?\s*/, '')}`);
  } catch (e) { D.log('err', `${TARGET_NAME[where]} upload of ${q.call}: ${(e as Error).message}`); lastFail[where] = failText(e); showUploadError(where, `${TARGET_NAME[where]} upload failed: ${failText(e)}`); }
  return false;
}
async function autoUpload(q: Qso) {
  if (D.settings.uploads.hold) return; // held for review: sent with "Upload pending" or "Send selected"
  if (platform === 'web' || !navigator.onLine) return; // offline: stays pending, uploaded when back online
  for (const x of apiTargets(D.settings.uploads)) if (x.auto) await uploadOne(q, x.t);
  D.renderLog();
}
async function uploadPending(quiet = false) {
  const targets: ApiTarget[] = apiTargets(D.settings.uploads).map((x) => x.t);
  if (!targets.length) { if (!quiet) D.flash('Set up an online logbook in Settings → Accounts first (QRZ, Club Log, World Radio League, eQSL, HamQTH, Wavelog or Ham365)', true); return; }
  if (platform === 'web') { if (!quiet) D.flash('Uploads need the desktop or Android app', true); return; }
  if (!navigator.onLine) { if (!quiet) D.flash('No internet right now — the QSOs stay pending and go up when you\'re back online', true); return; }
  const { ok, failed } = await sendBatch(targets, (where) => D.qsos.filter((x) => !isUploaded(where, x.id)));
  D.renderLog();
  if (failed && !quiet) showFailBar(ok, failed, targets); // in the background, the once-a-minute error flash is enough
  else if (!quiet) D.flash(`Uploaded ${ok}`);
}
/** Send to each service in turn. A service that can't be reached three times in a row is skipped for the rest of the
 *  batch (its QSOs count as not sent) instead of waiting out every QSO. */
async function sendBatch(targets: ApiTarget[], listFor: (w: ApiTarget) => Qso[]) {
  let ok = 0, failed = 0;
  for (const where of targets) {
    delete lastFail[where];
    const list = listFor(where);
    let offline = 0;
    for (let i = 0; i < list.length; i++) {
      if (await uploadOne(list[i], where)) { ok++; offline = 0; }
      else { failed++; if (lastFail[where]?.startsWith("couldn't reach") && ++offline >= 3) { failed += list.length - i - 1; break; } }
      await new Promise((r) => setTimeout(r, where === 'wrl' ? 1100 : where === 'eqsl' || where === 'hamqth' || where === 'ham365' ? 600 : 250));
    }
  }
  return { ok, failed };
}
$('#btnUploadPending').addEventListener('click', () => openActFiles({ title: 'Upload to online logbooks' }));
/** Send (or send again) the chosen QSOs to every online logbook that's set up. */
async function uploadSelected(list: Qso[]) {
  if (!list.length) return;
  const u = D.settings.uploads;
  const targets: ApiTarget[] = apiTargets(u).map((x) => x.t);
  const lotw = platform === 'electron' && !!u.lotwLocation;
  if (!targets.length && !lotw) { D.flash('Add QRZ, Club Log, World Radio League, eQSL or LoTW details in Settings → Accounts first', true); return; }
  if (platform === 'web') { D.flash('Uploads need the desktop or Android app', true); return; }
  if (!navigator.onLine) { D.flash('No internet right now', true); return; }
  const names = [...targets.map((t) => TARGET_NAME[t]), ...(lotw ? ['LoTW'] : [])].join(', ');
  if (!confirm(`Send ${list.length} QSO${list.length === 1 ? '' : 's'} to ${names}? QSOs already there are sent again (the services ignore exact duplicates).`)) return;
  const { ok, failed } = await sendBatch(targets, () => list);
  if (lotw) await lotwUpload(true, list);
  D.renderLog();
  if (failed) showFailBar(ok, failed, targets);
  else D.flash(`Sent ${ok}${lotw ? ' · LoTW signed with TQSL' : ''}`);
}
// Activations logged without signal: catch up when the connection comes back (and shortly after start-up).
const anyAutoUpload = () => !D.settings.uploads.hold && apiTargets(D.settings.uploads).some((x) => x.auto);
window.addEventListener('online', () => { setTimeout(() => { if (anyAutoUpload()) void uploadPending(true); }, 5000); });
setTimeout(() => { if (anyAutoUpload() && navigator.onLine) void uploadPending(true); }, 20_000);
setInterval(() => { if (anyAutoUpload() && navigator.onLine) void uploadPending(true); }, 10 * 60_000);

// ---- Wavelog station locations ----
$('#btnWlStations').addEventListener('click', async () => {
  const url = inp('#upWlUrl').value.trim(), key = inp('#upWlKey').value.trim();
  const note = $('#wlNote');
  if (!url || !key) { note.textContent = 'Fill in the address and API key first.'; return; }
  if (platform === 'web') { note.textContent = 'Needs the desktop or Android app.'; return; }
  note.textContent = 'Loading…';
  try {
    const list = await wavelogStations(url, key);
    const sel = $('#upWlStation') as HTMLSelectElement;
    const keep = sel.value;
    sel.innerHTML = list.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}${x.call ? ` (${esc(x.call)})` : ''}${x.active ? ' ✓' : ''}</option>`).join('') || '<option value="">No station locations</option>';
    sel.value = list.some((x) => x.id === keep) ? keep : list.find((x) => x.active)?.id ?? list[0]?.id ?? '';
    note.textContent = `${list.length} station location${list.length === 1 ? '' : 's'} (✓ = the active one)`;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  } catch (e) { note.textContent = failText(e); }
});
// ---- World Radio League logbooks ----
$('#btnWrlBooks').addEventListener('click', async () => {
  const key = inp('#upWrlKey').value.trim();
  if (!key) { $('#wrlNote').textContent = 'Paste your API key first.'; return; }
  if (platform === 'web') { $('#wrlNote').textContent = 'Needs the desktop or Android app.'; return; }
  $('#wrlNote').textContent = 'Loading logbooks…';
  try {
    const books = await wrlLogbooks(key);
    const sel = $('#upWrlBook') as HTMLSelectElement;
    const cur = sel.value || D.settings.uploads.wrlLogbook;
    sel.innerHTML = '<option value="">Default logbook</option>' + books.map((b) => `<option value="${esc(b.id)}" ${b.locked ? 'disabled' : ''}>${esc(b.name)}${b.call ? ` (${esc(b.call)})` : ''}${b.locked ? ' — locked' : ''}</option>`).join('');
    sel.value = books.some((b) => b.id === cur) ? cur : books.length === 1 ? books[0].id : '';
    $('#wrlNote').textContent = `${books.length} logbook${books.length === 1 ? '' : 's'} found${books.length > 1 ? ' — pick one' : ''}`;
  } catch (e) { $('#wrlNote').textContent = `Couldn't load logbooks: ${(e as Error).message}`; }
});

// ---- eQSL received ----

$('#btnEqConf').addEventListener('click', async () => {
  const c = { user: inp('#upEqUser').value.trim() || D.settings.myCall, password: inp('#upEqPass').value, nickname: inp('#upEqNick').value.trim() };
  if (!c.user || !c.password) { $('#eqNote').textContent = 'Enter your eQSL username and password first.'; return; }
  if (platform === 'web') { $('#eqNote').textContent = 'Needs the desktop or Android app.'; return; }
  $('#eqNote').textContent = 'Downloading from eQSL…';
  try {
    const n = await pullEqsl(c); D.renderLog();
    $('#eqNote').textContent = `${n} new eQSL${n === 1 ? '' : 's'} · ${eqslConf.keys.size} received in all`;
  } catch (e) { $('#eqNote').textContent = (e as Error).message; }
});

// ---- TQSL station locations ----
$('#btnLotwFind').addEventListener('click', async () => {
  const r = await tqslLocations();
  if (!r.found) { $('#lotwNote').textContent = 'Couldn\'t find TQSL\'s station locations. Open TQSL and create one (Station Locations tab).'; return; }
  $('#lotwLocs').innerHTML = r.locations.map((l) => `<option value="${esc(l.name)}">${esc(l.call)}${l.grid ? ` ${esc(l.grid)}` : ''}</option>`).join('');
  const cur = inp('#upLotwLoc').value.trim();
  const pick = r.locations.find((l) => l.name === cur) ?? (r.locations.length === 1 ? r.locations[0] : r.locations.find((l) => l.call.toUpperCase() === D.settings.myCall.toUpperCase()));
  if (pick) { inp('#upLotwLoc').value = pick.name; if (!inp('#upLotwCall').value) inp('#upLotwCall').value = pick.call; }
  $('#lotwNote').textContent = r.locations.length
    ? `TQSL locations: ${r.locations.map((l) => `${l.name} (${l.call})`).join(', ')}`
    : 'TQSL has no station locations yet. Create one in TQSL first.';
});

// ---- World Radio League key test ----
$('#btnWrlTest').addEventListener('click', async () => {
  const key = inp('#upWrlKey').value.trim();
  if (!key) { $('#wrlNote').textContent = 'Paste your API key first.'; return; }
  if (platform === 'web') { $('#wrlNote').textContent = 'Needs the desktop or Android app (WRL doesn\'t allow web pages to call it).'; return; }
  $('#wrlNote').textContent = 'Checking…';
  try { $('#wrlNote').textContent = await wrlCheck(key); } catch (e) { $('#wrlNote').textContent = (e as Error).message; }
});

// ---- LoTW ----

function lotwStatus() {
  const unsent = D.qsos.filter((q) => !isUploaded('lotw', q.id)).length;
  return `${unsent} QSO${unsent === 1 ? '' : 's'} not yet sent to LoTW · ${lotwConf.keys.size} confirmation${lotwConf.keys.size === 1 ? '' : 's'}${lotwConf.since ? ` (checked ${lotwConf.since})` : ''}`;
}
async function lotwUpload(quiet = false, only?: Qso[], interactive = false) {
  const u = { ...D.settings.uploads, lotwLocation: inp('#upLotwLoc').value.trim() || D.settings.uploads.lotwLocation, lotwTqslPath: inp('#upLotwPath').value.trim() || D.settings.uploads.lotwTqslPath,
    lotwCall: inp('#upLotwCall').value.trim().toUpperCase() || D.settings.uploads.lotwCall };
  const list = only ?? D.qsos.filter((q) => !isUploaded('lotw', q.id));
  if (!list.length) { if (!quiet) D.flash('Everything is already sent to LoTW'); return; }
  if (!u.lotwLocation) { if (!quiet) D.flash('Set your TQSL station location name in Settings → Accounts → LoTW first', true); return; }
  $('#lotwNote').textContent = interactive ? `TQSL is open: sign the ${list.length} QSOs there (it asks for your certificate's password if it has one)…` : `Signing ${list.length} QSOs with TQSL…`;
  try {
    const r = await tqslSign(lotwAdif(list), { location: u.lotwLocation, path: u.lotwTqslPath, call: u.lotwCall || undefined, interactive });
    if (!r.found) { $('#lotwNote').textContent = 'TQSL isn\'t installed (or set its path). Get it from arrl.org/tqsl-download.'; if (!quiet) D.flash('TQSL not found', true); return; }
    const msg = TQSL_CODES[r.code] ?? `TQSL exit code ${r.code}`;
    if (tqslOk(r.code)) { for (const q of list) markUploaded('lotw', q.id); D.renderLog(); }
    else D.log('err', `LoTW: ${msg}. ${r.out}`);
    const detail = !tqslOk(r.code) ? (r.out.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^TQSL Version/i.test(l)).slice(-2).join(' ') || '') : '';
    const pw = !tqslOk(r.code) && !interactive && /password|passphrase|private key/i.test(r.out);
    $('#lotwNote').textContent = pw ? 'Your callsign certificate has a password, so TQSL needs to ask for it: press "Sign in TQSL…".' : `${msg}${detail ? `: ${detail}` : ''}. ${lotwStatus()}`;
    if (!quiet || !tqslOk(r.code)) D.flash(`LoTW: ${msg}`, !tqslOk(r.code));
  } catch (e) { $('#lotwNote').textContent = (e as Error).message; if (!quiet) D.flash((e as Error).message, true); }
}
$('#btnLotwUp').addEventListener('click', () => void lotwUpload());
$('#btnLotwUpTq').addEventListener('click', () => void lotwUpload(false, undefined, true));
$('#btnLotwExport').addEventListener('click', async () => {
  const list = D.qsos.filter((q) => !isUploaded('lotw', q.id));
  if (!list.length) { D.flash('Everything is already sent to LoTW'); return; }
  await D.downloadText(`lotw-${(D.settings.myCall || 'log').replace(/\//g, '-')}-${new Date().toISOString().slice(0, 10)}.adi`, lotwAdif(list));
  if (confirm(`Saved ${list.length} QSOs for TQSL. Mark them as sent to LoTW? (Choose Cancel if you might not sign this file.)`)) { for (const q of list) markUploaded('lotw', q.id); D.renderLog(); }
  $('#lotwNote').textContent = lotwStatus();
});
$('#btnLotwConf').addEventListener('click', async () => {
  const user = inp('#upLotwUser').value.trim(), pass = inp('#upLotwPass').value;
  if (!user || !pass) { $('#lotwNote').textContent = 'Enter your LoTW website username and password first.'; return; }
  if (platform === 'web') { $('#lotwNote').textContent = 'Needs the desktop or Android app.'; return; }
  $('#lotwNote').textContent = 'Downloading confirmations from LoTW…';
  try {
    const n = await pullLotw(user, pass); D.renderLog();
    $('#lotwNote').textContent = `${n} new confirmation${n === 1 ? '' : 's'}. ${lotwStatus()}`;
  } catch (e) { $('#lotwNote').textContent = (e as Error).message; }
});
/** Check LoTW and eQSL for new confirmations with the saved accounts (apps only). */
/**
 * Download confirmations: LoTW and eQSL, only what's new. `only` limits it to the services due (the daily check).
 * The time of each attempt is kept per service on this device, so a failure waits a day before trying again
 * (both sites block clients that keep retrying).
 */
async function checkConfirmations(quiet: boolean, only?: ('lotw' | 'eqsl')[]): Promise<string> {
  if (platform === 'web') return 'Checking confirmations needs the desktop or Android app.';
  const u = D.settings.uploads;
  const out: string[] = [];
  const failed: string[] = [];
  let total = 0;
  const want = (k: 'lotw' | 'eqsl') => !only || only.includes(k);
  const tried = (k: 'lotw' | 'eqsl', err?: string) => { try { localStorage.setItem(`ditdahdeck.confCheck.${k}`, JSON.stringify({ at: Date.now(), err: err ?? '' })); } catch { /* full */ } };
  if (want('lotw') && u.lotwUser && u.lotwPassword) {
    try { const n = await pullLotw(u.lotwUser, u.lotwPassword); D.renderLog(); total += n; out.push(`LoTW: ${n} new`); tried('lotw'); } catch (e) { const m = failText(e); out.push(`LoTW: ${m}`); failed.push(`LoTW: ${m}`); tried('lotw', m); }
  }
  if (want('eqsl') && u.eqslPassword && (u.eqslUser || D.settings.myCall)) {
    try { const n = await pullEqsl({ user: u.eqslUser || D.settings.myCall, password: u.eqslPassword, nickname: u.eqslNickname }); D.renderLog(); total += n; out.push(`eQSL: ${n} new`); tried('eqsl'); } catch (e) { const m = failText(e); out.push(`eQSL: ${m}`); failed.push(`eQSL: ${m}`); tried('eqsl', m); }
  }
  if (!out.length) return 'Set up LoTW or eQSL in Settings → Accounts to check confirmations.';
  if (total) D.log('info', `Confirmations: ${out.join(' · ')}`);
  if (!quiet || total) D.flash(`${total} new confirmation${total === 1 ? '' : 's'} (${out.join(' · ')})`);
  else if (failed.length) D.flash(`Couldn't download confirmations (${failed.join(' · ')}). Trying again tomorrow.`, true); // once, then a day's wait
  return out.join(' · ');
}
/** The daily check: each service that's set up, turned on, and last tried more than a day ago (on Android, Wi-Fi only unless allowed). */
function confDue(): ('lotw' | 'eqsl')[] {
  const u = D.settings.uploads, a = u.confAuto ?? {};
  if (platform === 'web' || !navigator.onLine) return [];
  const net = (navigator as Navigator & { connection?: { type?: string } }).connection?.type;
  if (platform === 'android' && !a.mobile && net === 'cellular') return [];
  const last = (k: string) => { try { return Number(JSON.parse(localStorage.getItem(`ditdahdeck.confCheck.${k}`) ?? '{}').at) || Number(localStorage.getItem('ditdahdeck.confCheck.v1') || 0); } catch { return 0; } };
  const out: ('lotw' | 'eqsl')[] = [];
  if (a.lotw !== false && u.lotwUser && u.lotwPassword && Date.now() - last('lotw') > 86_400_000) out.push('lotw');
  if (a.eqsl !== false && u.eqslPassword && Date.now() - last('eqsl') > 86_400_000) out.push('eqsl');
  return out;
}
const confTick = () => { const due = confDue(); if (due.length) void checkConfirmations(true, due); };
setTimeout(confTick, 60_000);
setInterval(confTick, 30 * 60_000);
setInterval(() => { if (platform === 'electron' && !D.settings.uploads.hold && D.settings.uploads.lotwAuto && D.settings.uploads.lotwLocation) void lotwUpload(true); }, 30 * 60_000);

// Activation log files (every programme) + online-logbook catch-up
const dlgPota = $('#dlgPota') as HTMLDialogElement;
let actG: ActGroup[] = [];
const actUploads = initActUploads({ settings: () => D.settings, save: () => save(D.settings), flash: D.flash, groups: () => actG, version: __APP_VERSION__ });
let actPreselect: Set<string> | null = null;
/** The first and last QSO times of an activation (ms). */
const groupSpan = (g: ActGroup): [number, number] => { const t = g.qsos.map((q) => Date.parse(q.timeOn)).filter(Number.isFinite); return t.length ? [Math.min(...t), Math.max(...t)] : [0, 0]; };
/**
 * The most recent activation: the references worked last, together (an n-fer is several references at once, so all
 * whose QSOs overlap the newest one, give or take an hour).
 */
function recentGroups(): Set<ActGroup> {
  const spans = actG.map((g) => [g, groupSpan(g)] as const);
  const newest = spans.reduce<readonly [ActGroup, [number, number]] | null>((m, x) => (!m || x[1][1] > m[1][1] ? x : m), null);
  if (!newest) return new Set();
  const [a, b] = newest[1], hr = 3600_000;
  return new Set(spans.filter(([, [s0, s1]]) => s1 >= a - hr && s0 <= b + hr).map(([g]) => g));
}
function inWhen(g: ActGroup, when: string): boolean {
  if (when === 'all') return true;
  if (when === 'recent') return recentGroups().has(g);
  const days = when === '24h' ? 1 : when === '7d' ? 7 : 30;
  return groupSpan(g)[1] >= Date.now() - days * 86_400_000;
}
function renderActFiles() {
  const sig = ($('#potaSig') as HTMLSelectElement).value;
  const when = ($('#potaWhen') as HTMLSelectElement).value;
  const list = actG.filter((g) => (!sig || g.sig === sig) && inWhen(g, when));
  $('#potaCount').textContent = `${list.length} activation${list.length === 1 ? '' : 's'}`;
  $('#potaList').innerHTML = list.length ? list.map((g) => {
    const i = actG.indexOf(g);
    const goal = FILE_GOALS[g.sig] ?? 0;
    const okN = !goal || g.qsos.length >= goal;
    const checked = actPreselect ? actPreselect.has(groupKey(g)) : (i < 4 && g.date === actG[0].date);
    const f = activationFile(g, D.settings.myCall, __APP_VERSION__);
    return `<label class="potarow"><input type="checkbox" data-pg="${i}" ${checked ? 'checked' : ''} />
      <b class="pill">${esc(g.sig)}</b> <b class="mono">${esc(g.ref)}</b> <span class="mono">${g.date}</span>
      <span class="${okN ? 'ok' : 'warn'}">${g.qsos.length} QSO${g.qsos.length === 1 ? '' : 's'}${goal ? (okN ? ' ✓' : ` (needs ${goal})`) : ''}</span>
      <span class="hint">${esc(cachedRef(g.sig, g.ref)?.name ?? '')} · ${esc(f.how)}</span>
      ${f.url ? `<button type="button" class="sm" data-upurl="${esc(f.url)}" title="Open ${esc(f.url)} to sign in and upload the file">Upload page ↗</button>` : ''}${f.email ? `<button type="button" class="sm" data-upmail="${i}" title="Save the file and open an email to your WWFF log manager">Email…</button>` : ''}</label>`;
  }).join('') : '<p class="hint">No activations in DitDahDeck\'s log yet. Set what you\'re activating before logging.</p>';
  ($('#potaWwff') as HTMLElement).hidden = !list.some((g) => g.sig === 'WWFF');
  ($('#potaWwffTo') as HTMLInputElement).value = D.settings.wwffLogEmail ?? '';
}
function renderUploadNote() {
  const u = D.settings.uploads;
  const parts: string[] = [];
  const pend = (w: UploadTarget) => D.qsos.filter((q) => !isUploaded(w, q.id)).length;
  for (const x of apiTargets(u)) parts.push(`${TARGET_NAME[x.t]} ${pend(x.t)}`);
  if (platform === 'electron' && u.lotwLocation) parts.push(`LoTW ${pend('lotw')}`);
  $('#potaUpNote').textContent = parts.length
    ? `QSOs not yet uploaded: ${parts.join(' · ')}. QSOs logged without internet stay here until they're uploaded${navigator.onLine ? '.' : ' — you look offline right now.'}`
    : 'No online logbooks set up (Settings → Accounts: QRZ, Club Log, World Radio League, eQSL, HamQTH, Wavelog, Ham365, LoTW).';
  ($('#btnPotaUpload') as HTMLButtonElement).disabled = !parts.length;
}
function openActFiles(opts: { preselect?: ActGroup[]; title?: string } = {}) {
  actG = activationGroups(D.qsos);
  actPreselect = opts.preselect ? new Set(opts.preselect.map(groupKey)) : null;
  const sigs = [...new Set(actG.map((g) => g.sig))];
  ($('#potaSig') as HTMLSelectElement).innerHTML = '<option value="">All</option>' + sigs.map((x) => `<option>${esc(x)}</option>`).join('');
  $('#potaTitle').textContent = opts.title ?? 'Activation log files';
  // Just finished: only that activation (change Show for older ones). Opened from the menu: the last 30 days.
  ($('#potaWhen') as HTMLSelectElement).value = opts.preselect ? 'recent' : (actG.length > 20 ? '30d' : 'all');
  renderActFiles();
  renderUploadNote();
  actUploads.renderNotes();
  if (!dlgPota.open) dlgPota.showModal();
}
$('#btnPotaFiles').addEventListener('click', () => openActFiles());
$('#potaSig').addEventListener('change', renderActFiles);
$('#potaList').addEventListener('change', () => actUploads.renderNotes());
// Upload page ↗ (the programme's site, to sign in and upload the file) and WWFF's Email… step.
$('#potaList').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const url = t.closest<HTMLElement>('[data-upurl]')?.dataset.upurl;
  if (url) { e.preventDefault(); window.open(url, '_blank', 'noopener'); return; }
  const mi = t.closest<HTMLElement>('[data-upmail]')?.dataset.upmail;
  if (mi === undefined) return;
  e.preventDefault();
  const to = (D.settings.wwffLogEmail ?? '').trim();
  if (!to) { D.flash('Put your WWFF log manager\'s email address in the box below first', true); ($('#potaWwffTo') as HTMLInputElement).focus(); return; }
  const g = actG[Number(mi)];
  const f = activationFile(g, D.settings.myCall, __APP_VERSION__);
  const call = (D.settings.myCall || '').toUpperCase();
  void saveFiles([{ name: f.name, text: f.text, about: { sig: g.sig, ref: g.ref, name: cachedRef(g.sig, g.ref)?.name ?? '', date: g.date, qsos: g.qsos.length, how: f.how } }]).then(() => {
    const body = `Hello,\n\nAttached is my WWFF log for ${g.ref} on ${g.date}: ${g.qsos.length} QSOs, in the file ${f.name}.\n\n73,\n${call}`;
    window.open(`mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(`WWFF log ${g.ref} ${call} ${g.date}`)}&body=${encodeURIComponent(body)}`, '_blank');
    D.flash(`Saved ${f.name}: attach it to the email`);
  });
});
$('#potaWwffTo').addEventListener('change', () => { D.settings.wwffLogEmail = ($('#potaWwffTo') as HTMLInputElement).value.trim() || undefined; save(D.settings); });
$('#potaWhen').addEventListener('change', renderActFiles);
$('#btnPotaSave').addEventListener('click', async () => {
  const chosen = [...document.querySelectorAll<HTMLInputElement>('[data-pg]')].filter((c) => c.checked).map((c) => actG[Number(c.dataset.pg)]);
  if (!chosen.length) return;
  await saveFiles(chosen.map((g) => {
    const f = activationFile(g, D.settings.myCall, __APP_VERSION__);
    return { name: f.name, text: f.text, about: { sig: g.sig, ref: g.ref, name: cachedRef(g.sig, g.ref)?.name ?? '', date: g.date, qsos: g.qsos.length, how: f.how } };
  }));
});
$('#btnPotaUpload').addEventListener('click', async () => {
  const b = $('#btnPotaUpload') as HTMLButtonElement;
  b.disabled = true; b.textContent = 'Uploading…';
  await uploadPending();
  if (platform === 'electron' && D.settings.uploads.lotwLocation) await lotwUpload(true);
  b.textContent = 'Upload pending now';
  renderUploadNote();
});

// Awards
const dlgAwards = $('#dlgAwards') as HTMLDialogElement;
let gridLayer: L.LayerGroup | null = null;
async function renderAwards() {
  $('#awBody').innerHTML = '<p class="hint">Working it out…</p>';
  await loadDxcc();
  const a = computeAwards(D.allQsos(), dxccOf, ($('#awBand') as HTMLSelectElement).value, ($('#awMode') as HTMLSelectElement).value as ModeClass);
  // pota.app lists (all bands/modes) count too when no band/mode filter is set.
  const unfiltered = !($('#awBand') as HTMLSelectElement).value && !($('#awMode') as HTMLSelectElement).value;
  if (unfiltered) {
    for (const r of D.importedParks) a.parksHunted.add(r);
    for (const [r, n] of Object.entries(D.importedActivated)) a.parksActivated.set(r, Math.max(n, a.parksActivated.get(r) ?? 0));
  }
  const conts = ['NA', 'SA', 'EU', 'AF', 'AS', 'OC', 'AN'];
  const dx = [...a.dxcc.values()].sort((x, y) => x.name.localeCompare(y.name));
  const act = [...a.parksActivated.entries()].sort((x, y) => y[1] - x[1]);
  $('#awBody').innerHTML = `
    <p class="hint">${a.qsos} QSOs counted (your DitDahDeck log plus imported history).</p>
    ${D.settings.events.filter((e) => e.calls.length).map((e) => { const pr = progress(e, D.allQsos()); return `<section><h3>${esc(e.emoji)} ${esc(e.name)} <span class="awn">${progressLabel(pr)}</span>${pr.done ? ' <span class="ok">complete</span>' : ''}</h3>
      <div class="wasgrid">${e.calls.filter((c) => !c.includes('*')).map((c, i, arr) => { const nth = arr.slice(0, i).filter((x) => x === c).length; return `<span class="${(pr.contexts.get(c)?.size ?? 0) > nth ? 'yes' : ''}">${esc(c)}</span>`; }).join('')}${[...pr.worked.keys()].filter((c) => !e.calls.includes(c)).map((c) => `<span class="yes">${esc(c)}</span>`).join('')}${(e.bonus ?? []).map((c) => `<span class="${pr.bonus.has(c) ? 'yes' : ''}" title="Bonus">${esc(c)}★</span>`).join('')}</div>
      <p class="hint">${esc(e.start)} → ${esc(e.end)}${isActive(e) ? ' · on now' : ''}</p></section>`; }).join('')}
    <section><h3>Worked All States <span class="awn">${a.states.size}/50</span></h3>
      <div class="wasgrid">${US_STATES.map((st2) => `<span class="${a.states.has(st2) ? 'yes' : ''}" title="${a.states.get(st2) ?? 'not yet'}">${st2}</span>`).join('')}</div>
      ${a.states.size < 50 ? `<p class="hint">Needed: ${US_STATES.filter((x) => !a.states.has(x)).join(' ')}</p>` : '<p class="ok">All 50 worked!</p>'}</section>
    <section><h3>DXCC <span class="awn">${a.dxcc.size}</span></h3>
      <p class="hint">${conts.map((c) => `${c} ${dx.filter((d) => d.continent === c).length}`).join(' · ')}</p>
      <div class="dxlist">${dx.map((d) => `<span title="first ${d.first}">${esc(d.name)}</span>`).join('')}</div></section>
    <section><h3>Grids <span class="awn">${a.grids.size}</span></h3>
      <div class="dxlist mono">${[...a.grids.keys()].sort().map((g) => `<span>${g}</span>`).join('')}</div></section>
    <section><h3>POTA <span class="awn">${a.parksHunted.size} hunted · ${a.parksActivated.size} activated</span></h3>
      ${act.length ? `<div class="dxlist">${act.map(([p2, n]) => `<span>${esc(p2)}${n > 1 ? ` ×${n}` : ''}</span>`).join('')}</div>` : '<p class="hint">No valid activations (10+ QSOs in a UTC day) logged in DitDahDeck yet.</p>'}
      <p class="hint">${unfiltered ? 'Includes the hunted and activated park lists imported from pota.app (Settings → Spots &amp; alerts).' : 'With a band or mode picked, only QSOs in your logs count (pota.app lists have no band/mode).'}</p></section>`;
  ($('#btnGridMap') as HTMLButtonElement).onclick = () => {
    if (D.pane() !== 'map') D.setPane('map');
    setTimeout(() => {
      D.ensureMap();
      if (!D.mappaneUi.map) return;
      gridLayer?.remove();
      gridLayer = Lf().layerGroup(  [...a.grids.keys()].map((g) => Lf().rectangle(gridBounds(g), { color: D.goodColor(), weight: 0.6, fillOpacity: 0.25 }).bindTooltip(g))).addTo(D.mappaneUi.map);
      D.flash(`${a.grids.size} worked grids on the map — click Map twice to clear`);
    }, 100);
    dlgAwards.close();
  };
}
$('#btnAwards').addEventListener('click', () => void D.openStatsUi(statsDeps()));
const qslNeed = initQslNeed({
  qsos: D.allQsos, confirmed: (q) => isLotwConfirmed(q) || isEqslConfirmed(q),
  dxccName: (q) => dxccOf(q.call)?.name ?? (q.dxcc ? `DXCC ${q.dxcc}` : null),
  loadDxcc, exportAdif: (list, name) => void D.saveAdif(list, name),
  uploadedTo: (q) => (['qrz', 'clublog', 'wrl', 'eqsl', 'lotw', 'hamqth', 'wavelog', 'ham365'] as UploadTarget[]).filter((t) => isUploaded(t, q.id)).map((t) => ({ qrz: 'QRZ', clublog: 'Club Log', wrl: 'WRL', eqsl: 'eQSL', lotw: 'LoTW', hamqth: 'HamQTH', wavelog: 'Wavelog', ham365: 'Ham365' } as Record<string, string>)[t] ?? t),
  checkNow: () => checkConfirmations(false),
});
$('#btnQslNeed').addEventListener('click', () => void qslNeed.open());
const statsDeps = (): StatsDeps => ({
  qsos: D.allQsos, confirmed: (q) => isLotwConfirmed(q) || isEqslConfirmed(q), dxccOf, loadDxcc,
  miles: (q) => qsoMiles(q, D.settings.myGrid), units: () => D.settings.units, events: () => D.settings.events,
  sigColor: (sig) => D.SIG_COLORS[sig] ?? '#8b9bab',
  importedPota: () => ({ hunted: D.importedParks, activated: D.importedActivated }),
  showGrids: (grids) => {
    if (D.pane() !== 'map') D.setPane('map');
    setTimeout(() => {
      D.ensureMap(); if (!D.mappaneUi.map) return;
      gridLayer?.remove();
      gridLayer = Lf().layerGroup(grids.map((g) => Lf().rectangle(gridBounds(g), { color: D.goodColor(), weight: 0.6, fillOpacity: 0.25 }).bindTooltip(g))).addTo(D.mappaneUi.map);
      D.flash(`${grids.length} worked grids on the map — click Map twice to clear`);
    }, 100);
  },
  openCall: (c) => void D.openCallCard(c),
});
($('#awBand') as HTMLSelectElement).addEventListener('change', () => void renderAwards());
($('#awMode') as HTMLSelectElement).addEventListener('change', () => void renderAwards());

  return {
    autoUpload,
    get backupUi() { return backupUi; },
    get gridLayer() { return gridLayer; }, set gridLayer(v: typeof gridLayer) { gridLayer = v; },
    lotwStatus,
    openActFiles,
    get saveFiles() { return saveFiles; },
    uploadSelected,
  };
}
