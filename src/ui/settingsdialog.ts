import { callHistoryInfo, clearCallHistory, loadCallHistory, saveCallHistory } from '../contest/callhistory';
import { regionOfGrid } from '../region';
import { HUNTED_FORMATS, loadHuntedRefs, parseHuntedRefs, saveHuntedRefs } from '../refs/huntedrefs';
import { inkFor } from '../colors';
import { viewReset } from '../viewstate';
import { batteryExempt, isAndroid, isLightColor, setSystemBars, systemColors, type SystemColors } from '../android';
import { rememberRigAudio } from '../audiorig';
import { canSendUdp, platform } from '../platform';
import { HEARD_COLORS, QSO_COLORS, defaultCwKeyer, defaults, defaultTuning, save, rigInfo, isIcom, isNetRig, isFt817Family, NET_PORTS, activationLabel, defaultPtt, defaultSerialLines, type CwKeyerSettings, type RigModel, type Settings, type RadioTuning } from '../settings';
import { type MapStyle } from '../offlinemaps';
import { defaultManualRig } from '../radio/manual';
import { type Mode, type Radio, type RadioState } from '../radio/types';
import { cachedRef, lookupRef, nearbyRefs, normGrid, offlineRefSets, saveRefsForOffline, searchRefs, type NearbyRef, type RefInfo } from '../spots/refs';
import { gridToLatLon, latLonToGrid, sameGrid } from '../geo';
import { COLOR_CATS, colorsWithDefaults, type ColorKey, type ColorRule } from '../ft8/colors';
import { lookupCall, PROVIDERS, clearCallbookSession, type Provider } from '../lookup/callbook';
import { addBasemap, setMapStyle } from '../basemap';
import { radioAudioDevice, type initDigiStrip } from './digistrip';
import { PROGRAMS, SPOT_ONLY_PROGRAMS } from '../spots/spots';
import { type SoundId } from '../sounds';
import { icon } from './icons';
import { setAudioRate } from '../audiorate';
import { listAudioDevices } from '../ft8/engine';
import { parseParkList } from '../alerts';
import { icomModel } from '../radio/icom';
import { isXiegu, XIEGU_MODELS, type XieguModelId } from '../radio/g90';
import { isYaesuNew, yaesuModel } from '../radio/yaesu-models';
import { isKenwoodFamily, kenwoodModel } from '../radio/kenwood';
import { FT817_NOTE } from './setup';
import { applyCvdColors, applyFieldColors, applyTheme, CVD_COLORS, THEMES } from '../themes';
import { applyLayout, defaultLayout, enableEditing, tagLayout } from '../layout';
import { addSplitter, clamp } from './splitter';
import { sunElevation } from '../solar';
import { initLocation } from './location';
import { saveOffline, type OfflineDeps } from './offlineui';
import { type initMapPane } from './mappane';
import { type initFt8 } from '../ft8/panel';
import { type Pane } from './markup';
import { type initPhone } from './phone';
import { type PskReporter } from '../net/pskreporter';
import { type EventDef } from '../events';
import { type initLogbookPane } from './logbookpane';
import { type initSpotsTable } from './spotstable';
import { type SettingsNav } from './settingsnav';
import { type Sidetone } from '../cw/sidetone';
import { type WsjtxBroadcaster } from '../net/udplog';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const inp = (sel: string) => $(sel) as HTMLInputElement;

/** What this part of the app uses from the rest of main.ts (read when used, so start-up order doesn't matter). */
export interface SettingsDialogDeps {
  /** My grid changed: offer it to the QSOs logged lately under the old one. */
  readonly offerGridFix?: (oldGrid: string) => void;
  /** Switch to a saved radio profile (from Settings → Radio). */
  readonly applyProfile: (name: string) => Promise<void>;
  /** Re-choose the output alert sounds play on. */
  readonly pickAlertOutput?: () => void;
  /** Redraw Heard me with the colours just chosen. */
  readonly restyleHeard?: () => void;
  readonly HUNTED_KEY: string;
  readonly SIGS: string[];
  readonly SIG_COLORS: Record<string, string>;
  readonly SIG_COLORS_BASE: { [x: string]: string; };
  readonly actEditorOnActivate: () => boolean;
  /** JS8 settings changed (a second speed to decode, auto-replies). */
  readonly onJs8Settings?: () => void;
  readonly applyActEdits: () => void;
  readonly applyPane: (...a: Parameters<ReturnType<typeof initMapPane>['applyPane']>) => ReturnType<ReturnType<typeof initMapPane>['applyPane']>;
  readonly closeKeyer: () => Promise<void>;
  readonly flash: (msg: string, bad?: boolean) => void;
  readonly ft8: ReturnType<typeof initFt8>;
  huntedCache: { n: number; set: Set<string> } | null;
  readonly huntedParks: () => Set<string>;
  importedParks: string[];
  readonly keyerS: () => CwKeyerSettings;
  readonly log: (dir: string, text: string) => void;
  readonly lotwStatus: () => string;
  readonly mappaneUi: ReturnType<typeof initMapPane>;
  readonly myLatLon: () => [number, number] | null;
  readonly offlineDeps: OfflineDeps;
  readonly pane: () => Pane;
  readonly phone: ReturnType<typeof initPhone> | null;
  readonly psk: PskReporter;
  readonly radio: (Radio & { stopCw?: () => void }) | null;
  readonly readCwKey: () => Settings['cwKey'];
  readonly readEvents: () => EventDef[];
  readonly readLines: () => Settings['serialLines'];
  readonly readPortSelect: () => Settings['catPort'];
  readonly readPtt: () => Settings['ptt'];
  readonly renderActivatedNote: () => void;
  readonly renderEvents: (l: EventDef[]) => void;
  readonly renderKeyPortSelect: () => void;
  readonly renderLog: (...a: Parameters<ReturnType<typeof initLogbookPane>['renderLog']>) => ReturnType<ReturnType<typeof initLogbookPane>['renderLog']>;
  readonly renderMacros: () => void;
  readonly renderOfflineNote: () => Promise<void>;
  readonly renderPortSelect: (found?: { key: string; label: string }[]) => void;
  readonly renderPttSelect: () => void;
  readonly renderSfMenu: (...a: Parameters<ReturnType<typeof initSpotsTable>['renderSfMenu']>) => ReturnType<ReturnType<typeof initSpotsTable>['renderSfMenu']>;
  readonly renderSpots: (...a: Parameters<ReturnType<typeof initSpotsTable>['renderSpots']>) => ReturnType<ReturnType<typeof initSpotsTable>['renderSpots']>;
  readonly renderVk: () => void;
  readonly setPane: (...a: Parameters<ReturnType<typeof initMapPane>['setPane']>) => ReturnType<ReturnType<typeof initMapPane>['setPane']>;
  settings: Settings;
  readonly settingsNav: SettingsNav | null;
  readonly sidetone: Sidetone;
  readonly spotstableUi: ReturnType<typeof initSpotsTable>;
  readonly st: RadioState;
  readonly startCompanions: () => Promise<void>;
  readonly strip: ReturnType<typeof initDigiStrip>;
  readonly syncSatsButton: () => void;
  readonly tuningS: () => RadioTuning;
  readonly udp: WsjtxBroadcaster;
}

export function initSettingsDialog(D: SettingsDialogDeps) {


// ======================================================================
// Settings dialog
// ======================================================================
const dlg = $('#dlgSettings') as HTMLDialogElement;
$('#btnSettings').addEventListener('click', () => openSettings());
/** Open Settings, on its last page or at a given page and section (the ⚙ buttons around the app). */
function openSettings(page?: string, section?: string) {
  if (dlg.open) { if (page) D.settingsNav?.goTo(page, section); return; }
  fillSettingsForm();
  dlg.showModal();
  D.settingsNav?.refresh();
  if (page) D.settingsNav?.goTo(page, section); else D.settingsNav?.showPage(D.settings.settingsTab);
}
/** Put the current settings into the form's fields. */
/** The form has been filled from the settings at least once (until then there's nothing in it to apply). */
let formFilled = false;
function fillSettingsForm() {
  formFilled = true;
  { const ph = D.settings.phone;
    inp('#phKeep').checked = ph.keepRunning; inp('#phUnkey').checked = ph.unkeyOnBackground; ($('#phSaver') as HTMLSelectElement).value = ph.batterySaver;
    inp('#phTabs').checked = ph.tabs; inp('#phHaptic').checked = ph.haptics; inp('#phNear').checked = ph.nearbyOnActivate; inp('#phBt').checked = ph.useBluetooth;
    $('#phBtName').textContent = ph.btAddress ? `Adapter: ${ph.btName || ph.btAddress}` : isAndroid() ? 'No adapter chosen yet.' : 'Bluetooth needs the Android app.';
    ($('#phBtPick') as HTMLButtonElement).disabled = !isAndroid();
    inp('#phUsb').checked = ph.autoConnectUsb; ($('#phVol') as HTMLSelectElement).value = ph.volumeKeys; inp('#phHead').checked = ph.headsetPtt;
    inp('#phYou').checked = ph.materialYou; inp('#phUpd').checked = ph.updateCheck;
    inp('#mbOn').checked = D.settings.desktop.menuBar; $('#macSec').hidden = platform !== 'electron';
    ($('#phBattBtn') as HTMLButtonElement).disabled = !isAndroid();
    $('#phBattState').textContent = isAndroid() ? '' : 'Background running needs the Android app.';
    if (isAndroid()) void batteryExempt().then((ok) => { $('#phBattState').textContent = ok ? 'Android lets DitDahDeck run in the background.' : 'Android may stop DitDahDeck in the background to save battery. Open battery settings, find DitDahDeck and choose "Don\'t optimize" (or "Unrestricted"; the words differ between phones).'; ($('#phBattBtn') as HTMLButtonElement).hidden = ok; }); }
  gridAtOpen = D.settings.myGrid;
  inp('#sCall').value = D.settings.myCall; inp('#sState').value = D.settings.myState; inp('#sGrid').value = D.settings.myGrid; ($('#sRegion') as HTMLSelectElement).value = String(D.settings.region ?? 0); ($('#sLicence') as HTMLSelectElement).value = D.settings.licence ?? ''; bindRegion(); autoRegionLabel(); inp('#sMyName').value = D.settings.myName ?? '';
  inp('#sHotaKey').value = D.settings.spotting.hotaKey; inp('#sSpotholeKey').value = D.settings.spotting.spotholeKey;
  inp('#sClusterOn').checked = D.settings.spotting.clusterOn; inp('#sClusterHost').value = D.settings.spotting.clusterHost; inp('#sClusterPort').value = String(D.settings.spotting.clusterPort);
  inp('#sShOn').checked = !!D.settings.spotting.spottedHamOn; inp('#sShKey').value = D.settings.spotting.spottedHamKey ?? ''; inp('#sShFeed').checked = D.settings.spotting.spottedHamFeed !== false;
  inp('#sGmaPw').value = D.settings.spotting.gmaPassword; inp('#sTilesPin').value = D.settings.spotting.tilesPin; inp('#sParcKey').value = D.settings.spotting.parcKey ?? '';
  inp('#usOn').checked = !!D.settings.stats?.on; ($('#usReport') as HTMLElement).hidden = true;
  inp('#sSpotComment').value = D.settings.spotting.comment;
  inp('#sTiles').value = (D.settings as Settings & { tileUrl?: string }).tileUrl ?? '';
  ($('#sMapStyle') as HTMLSelectElement).value = (D.settings as Settings & { mapStyle?: MapStyle }).mapStyle ?? 'dark';
  ($('#dBase') as HTMLSelectElement).value = String(D.settings.display.base);
  ($('#dTable') as HTMLSelectElement).value = String(D.settings.display.table);
  ($('#dMenu') as HTMLSelectElement).value = String(D.settings.display.menu ?? 0);
  inp('#dLogBar').checked = D.settings.display.logBar !== false;
  ($('#dLog') as HTMLSelectElement).value = String(D.settings.display.log);
  ($('#dFreq') as HTMLSelectElement).value = String(D.settings.display.freq);
  ($('#dFont') as HTMLSelectElement).value = D.settings.display.font;
  ($('#dUnits') as HTMLSelectElement).value = D.settings.units;
  inp('#dTogether').checked = D.settings.logView.together;
  ($('#dLogPlace') as HTMLSelectElement).value = D.settings.logView.place ?? 'right';
  ($('#dPoUnit') as HTMLSelectElement).value = D.settings.display.poUnit ?? 'w';
  inp('#dPoFull').value = D.settings.display.poFullW ? String(D.settings.display.poFullW) : '';
  inp('#dLowV').value = D.settings.display.lowVolts ? String(D.settings.display.lowVolts) : '';
  ($('#dCvd') as HTMLSelectElement).value = D.settings.display.cvd ?? 'off';
  inp('#dAutoNight').checked = !!D.settings.display.autoNight;
  ($('#dNightTheme') as HTMLSelectElement).value = D.settings.display.nightTheme || 'dusk';
  inp('#dNightDim').value = String(D.settings.display.nightDim ?? 0);
  syncNightForm();
  ($('#dTheme') as HTMLSelectElement).value = D.settings.theme.id;
  inp('#dAccent').value = D.settings.theme.accent || (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#f5a524');
  accentTouched = !!D.settings.theme.accent;
  inp('#dActColor').value = D.settings.display.actColor || actHighlight().color;
  actTouched = !!D.settings.display.actColor;
  $('#gridHint').hidden = true;
  updateGridHint();
  ($('#lkPrimary') as HTMLSelectElement).value = D.settings.lookup.primary;
  ($('#lkFallback') as HTMLSelectElement).value = D.settings.lookup.fallback;
  inp('#lkQrzUser').value = D.settings.lookup.qrzUser; inp('#lkQrzPass').value = D.settings.lookup.qrzPass;
  inp('#lkHqUser').value = D.settings.lookup.hamqthUser; inp('#lkHqPass').value = D.settings.lookup.hamqthPass; inp('#lkHqKey').value = D.settings.lookup.hamqthKey; inp('#lkAutoFill').checked = D.settings.lookup.autoFill !== false;
  $('#lkTestOut').textContent = '';
  updateLkNote();
  inp('#sUdpOn').checked = D.settings.udp.enabled; inp('#sUdpHost').value = D.settings.udp.host;
  inp('#sUdpPort').value = String(D.settings.udp.port); inp('#sUdpId').value = D.settings.udp.clientId;
  inp('#sUdpStatus').checked = D.settings.udp.sendStatus;
  inp('#sUdpDecodes').checked = !!D.settings.udp.sendDecodes;
  { const n = D.settings.n1mm; inp('#sN1On').checked = !!n?.enabled; inp('#sN1Host').value = n?.host ?? '127.0.0.1'; inp('#sN1Port').value = String(n?.port ?? 12060); inp('#sN1Radio').checked = n?.radio ?? true; }
  void callHistoryLoaded().then(showCh);
  const u = D.settings.uploads;
  inp('#upQrzKey').value = u.qrzKey; inp('#upQrzAuto').checked = u.qrzAuto;
  inp('#upClEmail').value = u.clublogEmail; inp('#upClPass').value = u.clublogPassword; inp('#upClCall').value = u.clublogCall;
  inp('#upClApi').value = u.clublogApi; inp('#upClAuto').checked = u.clublogAuto;
  inp('#upConfLotw').checked = u.confAuto?.lotw !== false; inp('#upConfEqsl').checked = u.confAuto?.eqsl !== false; inp('#upConfMobile').checked = !!u.confAuto?.mobile;
  inp('#upHqLog').checked = !!u.hamqthLog; inp('#upHqCall').value = u.hamqthCall ?? ''; inp('#upHqAuto').checked = !!u.hamqthAuto;
  inp('#upWlUrl').value = u.wavelogUrl ?? ''; inp('#upWlKey').value = u.wavelogKey ?? ''; inp('#upWlAuto').checked = !!u.wavelogAuto;
  { const s = $('#upWlStation') as HTMLSelectElement; if (u.wavelogStation && ![...s.options].some((o) => o.value === u.wavelogStation)) s.add(new Option(u.wavelogStationName || `Station ${u.wavelogStation}`, u.wavelogStation)); s.value = u.wavelogStation ?? ''; }
  inp('#upH365Call').value = u.ham365Call ?? ''; inp('#upH365Code').value = u.ham365Code ?? ''; inp('#upH365Auto').checked = !!u.ham365Auto;
  inp('#upWrlKey').value = u.wrlKey; inp('#upWrlAuto').checked = u.wrlAuto; inp('#upTilesKey').value = u.tilesKey ?? '';
  ($('#upWrlBook') as HTMLSelectElement).innerHTML = `<option value="">Default logbook</option>${u.wrlLogbook ? `<option value="${esc(u.wrlLogbook)}">${esc(u.wrlLogbookName || u.wrlLogbook)}</option>` : ''}`;
  ($('#upWrlBook') as HTMLSelectElement).value = u.wrlLogbook;
  inp('#upEqUser').value = u.eqslUser; inp('#upEqPass').value = u.eqslPassword; inp('#upEqNick').value = u.eqslNickname; inp('#upEqAuto').checked = u.eqslAuto;
  inp('#upLotwCall').value = u.lotwCall;
  ($('#btnLotwFind') as HTMLElement).hidden = platform !== 'electron';
  inp('#upHold').checked = !!u.hold;
  inp('#upLotwLoc').value = u.lotwLocation; inp('#upLotwPath').value = u.lotwTqslPath; inp('#upLotwAuto').checked = u.lotwAuto;
  inp('#upLotwUser').value = u.lotwUser; inp('#upLotwPass').value = u.lotwPassword;
  inp('#cpOn').checked = D.settings.companion.enabled; inp('#cpWsjtx').value = String(D.settings.companion.wsjtxPort); inp('#cpJs8').value = String(D.settings.companion.js8Port);
  ($('#upLotwPath').closest('label') as HTMLElement).hidden = platform !== 'electron';
  ($('#upLotwAuto').closest('label') as HTMLElement).hidden = platform !== 'electron';
  ($('#btnLotwUp') as HTMLElement).hidden = platform !== 'electron';
  $('#lotwNote').textContent = D.lotwStatus();
  D.renderEvents(D.settings.events.map((e) => ({ ...e, calls: [...e.calls] })));
  inp('#evWrap').checked = D.settings.wrapups !== false;
  ($('#wfH') as HTMLSelectElement).value = String(D.settings.waterfall.height);
  void D.renderOfflineNote(); D.renderActivatedNote();
  D.renderPortSelect();
  { const m = D.settings.mapOpts; inp('#moSpots').checked = m.spots; ($('#moModes') as HTMLSelectElement).value = m.spotModes; inp('#moLabels').checked = m.labels; inp('#moGrey').checked = !!m.greyline; inp('#moAct').checked = m.activity !== false;
    ($('#moGrids') as HTMLSelectElement).value = m.grids; ($('#moQsos') as HTMLSelectElement).value = m.qsos; ($('#moRange') as HTMLSelectElement).value = String(m.range);
    inp('#moHeardPsk').value = m.heardPsk || HEARD_COLORS.psk; inp('#moHeardRbn').value = m.heardRbn || HEARD_COLORS.rbn; ($('#moHeardLines') as HTMLSelectElement).value = m.heardLines || 'thin';
    inp('#moQsoCol').value = m.qsoColor || QSO_COLORS.qso; inp('#moQsoSel').value = m.qsoSelColor || QSO_COLORS.sel; }
  void D.strip.fillWfDevices();
  ($('#sRig') as HTMLSelectElement).value = D.settings.rig;
  { const n = D.settings.netRig ?? { host: 'localhost', port: NET_PORTS[D.settings.rig] ?? 4532, maxW: 100 };
    inp('#nrHost').value = n.host; inp('#nrPort').value = String(n.port); inp('#nrMaxW').value = String(n.maxW);
    inp('#civAddr').value = D.settings.civAddr ? D.settings.civAddr.toString(16).toUpperCase() : ''; }
  inp('#sUvK5Hf').checked = !!D.settings.uvk5HfBands;
  { const m = D.settings.manualRig ?? defaultManualRig();
    inp('#mrName').value = m.name; inp('#mrMaxW').value = String(m.maxW);
    document.querySelectorAll<HTMLInputElement>('[data-mrband]').forEach((c) => { c.checked = m.bands.includes(c.dataset.mrband!); });
    document.querySelectorAll<HTMLInputElement>('[data-mrmode]').forEach((c) => { c.checked = m.modes.includes(c.dataset.mrmode as Mode); }); }
  inp('#sProfName').value = D.settings.activeProfile;
  updateRigNote();
  void fillAudio();
  renderChaseList();
  inp('#alCalls').value = D.settings.alerts.calls.join(', '); inp('#alRefs').value = D.settings.alerts.refs.join(', ');
  inp('#alProgs').value = D.settings.alerts.programs.join(', ');
  inp('#alNewPark').checked = D.settings.alerts.newPark; inp('#alNewDxcc').checked = D.settings.alerts.newDxcc;
  inp('#alSound').checked = D.settings.alerts.sound; inp('#alNotify').checked = D.settings.alerts.notify; inp('#alVoice').checked = !!D.settings.alerts.voice; inp('#alVoicePh').checked = !!D.settings.alerts.voicePhonetic;
  for (const k of ['watch', 'newOne', 'event'] as const) ($(`#alSnd_${k}`) as HTMLSelectElement).value = D.settings.alerts.sounds[k];
  inp('#alVol').value = String(D.settings.alerts.volume);
  { const sel = $('#alOut') as HTMLSelectElement, want = D.settings.alerts.output ?? 'auto';
    void navigator.mediaDevices?.enumerateDevices().then((all) => {
      sel.querySelectorAll('option[data-dev]').forEach((o) => o.remove());
      for (const d of all.filter((x) => x.kind === 'audiooutput' && x.deviceId !== 'default' && x.deviceId !== 'communications' && x.label)) {
        const o = new Option(d.label, d.deviceId); o.dataset.dev = '1'; sel.add(o);
      }
      sel.value = [...sel.options].some((o) => o.value === want) ? want : 'auto';
    }).catch(() => undefined);
    sel.value = want === '' ? '' : 'auto'; }
  $('#huntedNote').textContent = `${D.huntedParks().size} parks known as hunted${D.importedParks.length ? ` (${D.importedParks.length} imported)` : ''}`;
  { const j = D.settings.ft8.js8; inp('#sJs8Auto').checked = !!j?.autoReply; inp('#sJs8HbAck').checked = !!j?.hbAck; ($('#sJs8HbEvery') as HTMLSelectElement).value = String(j?.hbEvery ?? 0); inp('#sJs8Info').value = j?.info ?? ''; ($('#sJs8Also') as HTMLSelectElement).value = j?.also ?? ''; }
  inp('#pskUp').checked = D.settings.psk.upload; inp('#pskAnt').value = D.settings.psk.antenna;
  $('#pskNote').textContent = canSendUdp() ? `Uploads every 5 minutes while FT8/FT4 is decoding.${D.psk.sent ? ` ${D.psk.sent} reports sent this session.` : ''}${D.psk.lastError ? ` Last error: ${D.psk.lastError}` : ''}` : 'Needs the desktop or Android app (a browser can\'t send UDP).';
  ($('#sVkSrc') as HTMLSelectElement).value = D.settings.vk.source;
  inp('#sVkLabels').value = D.settings.vk.labels.join(', ');
  inp('#sVkLevel').value = String(D.settings.vk.level);
  const sets = offlineRefSets();
  $('#offRefsNote').textContent = sets.length ? `Saved: ${sets.map((x) => `${x.count} refs near ${latLonToGrid(x.lat, x.lon).slice(0, 4)} (${x.at.slice(0, 10)})`).join('; ')}` : 'Nothing saved yet.';
  ($('#sF8Depth') as HTMLSelectElement).value = String(D.settings.ft8.depth);
  inp('#sAllModes').checked = !!D.settings.ft8.allModes;
  inp('#sF8Rep').value = String(D.settings.ft8.maxRepeats);
  inp('#sF8Skip').value = String(D.settings.ft8.skipMin ?? 30);
  inp('#sF8Queue').checked = D.settings.ft8.queueCallers !== false;
  inp('#sF8CmtOn').checked = D.settings.ft8.logCommentOn !== false;
  inp('#sF8Cmt').value = D.settings.ft8.logComment ?? 'DitDahDeck FT8';
  { const t = D.tuningS(); inp('#tnCwOff').value = String(t.cwOffset); inp('#tnSsbW').value = String(t.ssbWidth); inp('#tnDigiW').value = String(t.digiWidth); }
  { const k = D.keyerS();
    ($('#ckType') as HTMLSelectElement).value = k.type; ($('#ckMode') as HTMLSelectElement).value = k.mode; inp('#ckSwap').checked = k.swap;
    ($('#ckInput') as HTMLSelectElement).value = k.input;
    const ms = $('#ckMidi') as HTMLSelectElement;
    if (k.midiId && ![...ms.options].some((o) => o.value === k.midiId)) ms.add(new Option('The device picked before', k.midiId));
    ms.value = k.midiId;
    inp('#ckWpm').value = String(k.wpm); inp('#ckSide').checked = k.sidetone; inp('#ckTone').value = String(k.tone); inp('#ckVol').value = String(k.volume);
    syncKeyerForm(); }
  ($('#spMaxAge') as HTMLSelectElement).value = String(D.settings.spots.maxAgeMin);
  { const r = $('#spRefresh') as HTMLSelectElement; const v = String(D.settings.spots.refreshSec ?? 60); if (![...r.options].some((o) => o.value === v)) r.add(new Option(`${v} s`, v)); r.value = v; }
  inp('#spMaxDist').value = D.settings.spots.maxDist ? String(D.settings.spots.maxDist) : '';
  $('#spDistUnit').textContent = D.settings.units === 'km' ? 'km' : 'mi';
  ($('#sF8QWhen') as HTMLSelectElement).value = D.settings.ft8.queueWhen === 'free' ? 'free' : 'now';
  renderColorTable(colorsWithDefaults(D.settings.ft8.colors));
  $('#sF8Note').textContent = `${isXiegu(D.settings.rig) && D.settings.rig !== 'g90' ? `${rigInfo(D.settings.rig).label}: pick its USB sound card if it has one (X6100, X6200), or an audio interface on its audio jacks; DitDahDeck keys the radio over CI-V.`
    : isKenwoodFamily(D.settings.rig) ? (kenwoodModel(D.settings.rig).usbAudio ? `${rigInfo(D.settings.rig).label}: pick its USB sound card for input and output. DitDahDeck uses the radio's data mode and keys over CAT.` : `${rigInfo(D.settings.rig).label}: pick the audio interface on its audio jacks for input and output. DitDahDeck uses the radio's data mode (USB on the TS-480) and keys over CAT.`)
    : isFt817Family(D.settings.rig) ? `${rigInfo(D.settings.rig).label}: pick the audio interface on its DATA jack for input and output, and set DIG mode to USER-U in the radio's menu; DitDahDeck selects DIG and keys over CAT.`
    : isYaesuNew(D.settings.rig) && D.settings.rig !== 'ft710' && D.settings.rig !== 'ft891' ? `${rigInfo(D.settings.rig).label}: pick its USB sound card ("USB Audio CODEC") for input and output, and set the radio's data audio source to rear/USB. DitDahDeck uses DATA-U and keys over CAT.`
    : D.settings.rig === 'ft891' ? 'FT-891: it has no USB sound card. Use an interface (e.g. a Digirig) on the DATA jack and pick it for input and output; DitDahDeck uses DATA-U and keys over CAT.'
    : D.settings.rig === 'g90'
    ? 'G90: use an audio interface (e.g. Digirig) on the G90\'s audio jacks; DitDahDeck keys the radio over CI-V.'
    : D.settings.rig === 'trusdx' ? '(tr)uSDX: it has no USB sound card. Connect its audio jacks to the computer or an interface (e.g. Digirig) and pick that for input and output; DitDahDeck sets USB mode and keys over CAT.'
    : D.settings.rig === 'qmx' ? 'QMX: pick the QMX USB sound card for input and output. DitDahDeck sets USB mode with USB audio as the source and keys over CAT.'
    : D.settings.rig === 'uvk5cec' ? 'UV-K5 (CEC firmware): pick the AIOC\'s sound card (AllInOneCable) for input. Transmit doesn\'t use audio: DitDahDeck sends the FT8 tones over the cable and the radio makes the signal. TX level doesn\'t apply.'
    : isIcom(D.settings.rig) ? `${rigInfo(D.settings.rig).label}: pick its USB sound card ("USB Audio CODEC") for input and output and set DATA MOD to USB in the radio's menu. DitDahDeck uses USB-D and keys over CI-V.`
    : D.settings.rig === 'flex' ? 'FlexRadio: pick the DAX audio devices (SmartSDR DAX on Windows) or the interface on the radio\'s rear audio jacks; DitDahDeck sets DIGU and keys the radio over the network.'
    : isNetRig(D.settings.rig) ? 'rigctld / FLRig: the audio isn\'t carried over the network. Pick the radio\'s USB sound card (or an interface) plugged into this device; DitDahDeck sets the data mode and keys through rigctld / FLRig.'
    : 'FT-710: set DATA MOD SOURCE to USB. Start with TX level low and raise it until power just stops rising (no ALC).'}${D.settings.ft8.clockMs ? ` FT8 clock correction: ${(D.settings.ft8.clockMs / 1000).toFixed(1)} s.` : ''}`;
  ($('#sBaud') as HTMLSelectElement).value = String(D.settings.baudRate);
  ($('#sARate') as HTMLSelectElement).value = String(D.settings.audioRate || 0);
  inp('#sPwrWarn').value = D.settings.powerWarnW ? String(D.settings.powerWarnW) : '';
  inp('#sPwrDefault').value = D.settings.defaultPowerW ? String(D.settings.defaultPowerW) : '';
  inp('#sMyRig').value = D.settings.myRig ?? ''; inp('#sMyAnt').value = D.settings.myAntenna ?? '';
  ($('#sStop') as HTMLSelectElement).value = String(D.settings.stopBits);
  ($('#sPoll') as HTMLSelectElement).value = D.settings.pollRate ?? 'normal';
  updateRigNote(); // after baud and stop bits: the G90's are fixed
  ($('#sSlot') as HTMLSelectElement).value = String(D.settings.cwSlot);
  ($('#sCwKey') as HTMLSelectElement).value = D.settings.cwKey.method;
  D.renderKeyPortSelect();
  ($('#sPtt') as HTMLSelectElement).value = (D.settings.ptt ?? defaultPtt()).method;
  ($('#sDtr') as HTMLSelectElement).value = (D.settings.serialLines ?? defaultSerialLines()).dtr;
  ($('#sRts') as HTMLSelectElement).value = (D.settings.serialLines ?? defaultSerialLines()).rts;
  ($('#sPttPort') as HTMLSelectElement).value = '';
  D.renderPttSelect();
  inp('#sAwake').checked = D.settings.keepAwake;
  inp('#sReconnect').checked = D.settings.autoReconnect !== false;
  ($('#sMacros') as HTMLTextAreaElement).value = D.settings.macros.map((m) => `${m.label} | ${m.text}`).join('\n');
  $('#udpNote').textContent = canSendUdp()
    ? '127.0.0.1 when PoLo runs on this device; a multicast address (224.0.0.1 or 239.255.0.1) for apps elsewhere on your network.'
    : 'Running in a browser, which cannot send UDP. Use the DitDahDeck app on a computer or Android for logger integration.';
}
// Save as you go: each change is applied and saved a moment later ("✓ Saved" in the header).
let settingsApplyT: ReturnType<typeof setTimeout> | undefined;
let settingsApplying = false;
dlg.querySelector('form')!.addEventListener('change', (e) => {
  const t = e.target as HTMLElement;
  // Not before the form has been filled from the settings: reading an empty form would save blanks (Jan 2027 review:
  // a box changed from outside the open window cleared the callsign).
  if (settingsApplying || !formFilled || t.closest('.ssearch') || !t.closest('.ssec')) return;
  clearTimeout(settingsApplyT);
  settingsApplyT = setTimeout(() => { applySettingsForm(false); D.settingsNav?.saved(); }, 350);
});
dlg.addEventListener('close', () => {
  clearTimeout(settingsApplyT); if (formFilled) applySettingsForm(true);
  // A new grid: offer it to the QSOs just logged under the old one (logged before the location was set).
  if (gridAtOpen !== null && D.settings.myGrid && D.settings.myGrid.toUpperCase() !== gridAtOpen.toUpperCase()) D.offerGridFix?.(gridAtOpen);
  gridAtOpen = null;
});
// Switch radio profiles without leaving Settings: keep what's been changed so far, switch, then show the new radio's settings.
$('#sProfPick').addEventListener('change', async (e) => {
  const name = (e.target as HTMLSelectElement).value;
  if (!name || name === D.settings.activeProfile) return;
  clearTimeout(settingsApplyT); applySettingsForm(false);
  await D.applyProfile(name);
  fillSettingsForm(); updateRigNote();
});
/** The CW keyer form: show only what applies (mode for a paddle, the MIDI device for MIDI). */
function syncKeyerForm() {
  const type = ($('#ckType') as HTMLSelectElement).value, midi = ($('#ckInput') as HTMLSelectElement).value === 'midi';
  ($('#ckMode') as HTMLSelectElement).disabled = type !== 'iambic';
  ($('#ckMidiWrap') as HTMLElement).hidden = !midi; ($('#ckMidiFind') as HTMLElement).hidden = !midi;
}
$('#ckType').addEventListener('change', syncKeyerForm);
$('#moHeardReset').addEventListener('click', () => {
  inp('#moHeardPsk').value = HEARD_COLORS.psk; inp('#moHeardRbn').value = HEARD_COLORS.rbn;
  inp('#moQsoCol').value = QSO_COLORS.qso; inp('#moQsoSel').value = QSO_COLORS.sel;
  inp('#moHeardPsk').dispatchEvent(new Event('change', { bubbles: true }));
});
$('#ckInput').addEventListener('change', syncKeyerForm);
$('#ckMidiFind').addEventListener('click', async () => {
  if (!('requestMIDIAccess' in navigator)) { D.flash('MIDI isn\'t available here', true); return; }
  try {
    const m = await navigator.requestMIDIAccess();
    const sel = $('#ckMidi') as HTMLSelectElement, keep = sel.value;
    sel.innerHTML = '<option value="">Any MIDI input</option>';
    m.inputs.forEach((i) => sel.add(new Option(i.name || i.id, i.id)));
    sel.value = [...sel.options].some((o) => o.value === keep) ? keep : '';
    D.flash(m.inputs.size ? `${m.inputs.size} MIDI input${m.inputs.size === 1 ? '' : 's'} found` : 'No MIDI inputs found: plug in the adapter and try again');
  } catch (e) { D.flash(`MIDI: ${(e as Error).message}`, true); }
});
$('#ckTest').addEventListener('click', () => {
  const tone = Number(inp('#ckTone').value) || 600, vol = Number(inp('#ckVol').value) || 0.5, wpm = Number(inp('#ckWpm').value) || 20;
  void D.sidetone.playText('TEST', wpm, tone, vol);
});
/** "Reset" on a section: its fields go back to the defaults, then are saved. */
function resetSettingsSection(sec: HTMLElement) {
  const fields = [...sec.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input[id], select[id], textarea[id]')];
  const real = D.settings;
  // Fill the form from the defaults (keeping who you are) and note this section's values, then put yours back.
  D.settings = { ...defaults(), myCall: real.myCall, myGrid: real.myGrid, myState: real.myState, myName: real.myName, rig: real.rig, activations: real.activations, uploads: real.uploads, spotting: { ...defaults().spotting, ...real.spotting, comment: defaults().spotting.comment, clusterOn: defaults().spotting.clusterOn, spottedHamFeed: defaults().spotting.spottedHamFeed } };
  settingsApplying = true;
  try {
    fillSettingsForm();
    const vals = fields.map((f) => [f, f instanceof HTMLInputElement && f.type === 'checkbox' ? f.checked : f.value] as const);
    D.settings = real;
    fillSettingsForm();
    for (const [f, v] of vals) { if (typeof v === 'boolean') (f as HTMLInputElement).checked = v; else f.value = v; }
  } finally { D.settings = real; settingsApplying = false; }
  // Parts drawn by their own module (tuning and power) reset through their settings.
  if (sec.querySelector('#raTuneBand')) D.settings.rigAuto = { tuneOnBand: false, tuneLow: true, modePower: {}, cwrLow: true, moveSegment: true };
  applySettingsForm(false);
  if (sec.querySelector('#raTuneBand')) $('#sRig').dispatchEvent(new Event('change'));
  D.settingsNav?.refresh();
  D.settingsNav?.saved();
}
/** Read the form into the settings and apply them. final = the window is closing (asks about the grid). */
/** My grid when Settings opened (to offer a changed grid to the QSOs just logged). */
let gridAtOpen: string | null = null;
function applySettingsForm(final: boolean) {
  queueMicrotask(D.syncSatsButton);
  D.settings.phone = { ...D.settings.phone, keepRunning: inp('#phKeep').checked, unkeyOnBackground: inp('#phUnkey').checked,
    batterySaver: ($('#phSaver') as HTMLSelectElement).value as 'auto' | 'on' | 'off', tabs: inp('#phTabs').checked, haptics: inp('#phHaptic').checked,
    nearbyOnActivate: inp('#phNear').checked, useBluetooth: inp('#phBt').checked, autoConnectUsb: inp('#phUsb').checked,
    volumeKeys: ($('#phVol') as HTMLSelectElement).value as 'off' | 'tune' | 'ptt', headsetPtt: inp('#phHead').checked,
    materialYou: inp('#phYou').checked, updateCheck: inp('#phUpd').checked };
  D.phone?.applyKeys();
  D.settings.desktop.menuBar = inp('#mbOn').checked;
  D.settings.theme = { id: ($('#dTheme') as HTMLSelectElement).value, accent: accentTouched ? inp('#dAccent').value : '' };
  const site = siteGrid();
  const gridNow = inp('#sGrid').value.trim();
  if (final && site && !(gridNow && sameGrid(gridNow, site.grid))
    && confirm(`You're activating ${site.ref}${site.name ? ` (${site.name})` : ''}, which is in grid ${site.grid}.\n\nUpdate your grid from ${gridNow || '(none)'} to ${site.grid}?`)) {
    inp('#sGrid').value = site.grid;
  }
  D.settings.display = readDisplay(); applyDisplay();
  const lk = readLookup();
  if (JSON.stringify(lk) !== JSON.stringify(D.settings.lookup)) clearCallbookSession();
  D.settings.lookup = lk;
  D.settings.myCall = inp('#sCall').value.trim().toUpperCase();
  D.settings.myState = inp('#sState').value.trim().toUpperCase();
  D.settings.myName = inp('#sMyName').value.trim();
  D.settings.myGrid = ((g) => g.slice(0, 4).toUpperCase() + g.slice(4).toLowerCase())(inp('#sGrid').value.trim());
  D.settings.region = Number(($('#sRegion') as HTMLSelectElement).value) || undefined;
  D.settings.licence = (($('#sLicence') as HTMLSelectElement).value || undefined) as typeof D.settings.licence;
  D.settings.spotting = {
    hotaKey: inp('#sHotaKey').value.trim(), spotholeKey: inp('#sSpotholeKey').value.trim(),
    gmaPassword: inp('#sGmaPw').value, tilesPin: inp('#sTilesPin').value.trim(), parcKey: inp('#sParcKey').value.trim(), comment: inp('#sSpotComment').value.trim(),
    spottedHamOn: inp('#sShOn').checked && !!inp('#sShKey').value.trim(), spottedHamKey: inp('#sShKey').value.trim(), spottedHamFeed: inp('#sShFeed').checked,
    clusterOn: inp('#sClusterOn').checked, clusterHost: inp('#sClusterHost').value.trim() || 've7cc.net', clusterPort: Number(inp('#sClusterPort').value) || 23,
  };
  (D.settings as Settings & { mapStyle?: MapStyle }).mapStyle = ($('#sMapStyle') as HTMLSelectElement).value as MapStyle;
  setMapStyle((D.settings as Settings & { mapStyle?: MapStyle }).mapStyle!);
  const tiles = inp('#sTiles').value.trim();
  if (tiles !== ((D.settings as Settings & { tileUrl?: string }).tileUrl ?? '')) {
    (D.settings as Settings & { tileUrl?: string }).tileUrl = tiles;
    if (D.mappaneUi.map) { D.mappaneUi.basemap?.remove(); D.mappaneUi.basemap = addBasemap(D.mappaneUi.map, tiles, 16); }
  }
  D.settings.udp = {
    enabled: inp('#sUdpOn').checked, host: inp('#sUdpHost').value.trim() || '127.0.0.1',
    port: Number(inp('#sUdpPort').value) || 2237, clientId: inp('#sUdpId').value.trim() || 'DitDahDeck',
    sendStatus: inp('#sUdpStatus').checked, sendDecodes: inp('#sUdpDecodes').checked,
  };
  D.settings.n1mm = { enabled: inp('#sN1On').checked, host: inp('#sN1Host').value.trim() || '127.0.0.1', port: Number(inp('#sN1Port').value) || 12060, radio: inp('#sN1Radio').checked };
  D.settings.uploads = { qrzKey: inp('#upQrzKey').value.trim(), qrzAuto: inp('#upQrzAuto').checked,
    clublogEmail: inp('#upClEmail').value.trim(), clublogPassword: inp('#upClPass').value, clublogCall: inp('#upClCall').value.trim().toUpperCase(),
    clublogApi: inp('#upClApi').value.trim(), clublogAuto: inp('#upClAuto').checked,
    wrlKey: inp('#upWrlKey').value.trim(), wrlAuto: inp('#upWrlAuto').checked, wrlLogbook: ($('#upWrlBook') as HTMLSelectElement).value,
    wrlLogbookName: ($('#upWrlBook') as HTMLSelectElement).selectedOptions[0]?.textContent ?? '',
    eqslUser: inp('#upEqUser').value.trim().toUpperCase(), eqslPassword: inp('#upEqPass').value, eqslNickname: inp('#upEqNick').value.trim(), eqslAuto: inp('#upEqAuto').checked,
    lotwCall: inp('#upLotwCall').value.trim().toUpperCase(), lotwKeyPassword: '',
    lotwLocation: inp('#upLotwLoc').value.trim(), lotwTqslPath: inp('#upLotwPath').value.trim(), lotwAuto: inp('#upLotwAuto').checked, hold: inp('#upHold').checked,
    lotwUser: inp('#upLotwUser').value.trim().toUpperCase(), lotwPassword: inp('#upLotwPass').value,
    tilesKey: inp('#upTilesKey').value.trim(), tilesSent: D.settings.uploads.tilesSent, parcSent: D.settings.uploads.parcSent,
    hamqthLog: inp('#upHqLog').checked || undefined, hamqthCall: inp('#upHqCall').value.trim().toUpperCase() || undefined, hamqthAuto: inp('#upHqAuto').checked || undefined,
    wavelogUrl: inp('#upWlUrl').value.trim() || undefined, wavelogKey: inp('#upWlKey').value.trim() || undefined, wavelogAuto: inp('#upWlAuto').checked || undefined,
    wavelogStation: ($('#upWlStation') as HTMLSelectElement).value || undefined, wavelogStationName: ($('#upWlStation') as HTMLSelectElement).selectedOptions[0]?.textContent || undefined,
    ham365Call: inp('#upH365Call').value.trim().toUpperCase() || undefined, ham365Code: inp('#upH365Code').value.trim() || undefined, ham365Auto: inp('#upH365Auto').checked || undefined,
    confAuto: { lotw: inp('#upConfLotw').checked, eqsl: inp('#upConfEqsl').checked, mobile: inp('#upConfMobile').checked } };
  D.settings.events = D.readEvents();
  D.settings.wrapups = inp('#evWrap').checked ? undefined : false;
  const qsoColsWas = `${D.settings.mapOpts.qsoColor}|${D.settings.mapOpts.qsoSelColor}`;
  D.settings.mapOpts = { spots: inp('#moSpots').checked, spotModes: ($('#moModes') as HTMLSelectElement).value as Settings['mapOpts']['spotModes'], labels: inp('#moLabels').checked, greyline: inp('#moGrey').checked,
    grids: ($('#moGrids') as HTMLSelectElement).value as Settings['mapOpts']['grids'], qsos: ($('#moQsos') as HTMLSelectElement).value as Settings['mapOpts']['qsos'], range: Number(($('#moRange') as HTMLSelectElement).value) || 0, activity: inp('#moAct').checked,
    // Only kept when changed from the default, so a later change of default reaches people who never picked one.
    heardPsk: inp('#moHeardPsk').value.toLowerCase() !== HEARD_COLORS.psk ? inp('#moHeardPsk').value : undefined,
    heardRbn: inp('#moHeardRbn').value.toLowerCase() !== HEARD_COLORS.rbn ? inp('#moHeardRbn').value : undefined,
    qsoColor: inp('#moQsoCol').value.toLowerCase() !== QSO_COLORS.qso ? inp('#moQsoCol').value : undefined,
    qsoSelColor: inp('#moQsoSel').value.toLowerCase() !== QSO_COLORS.sel ? inp('#moQsoSel').value : undefined,
    heardLines: (($('#moHeardLines') as HTMLSelectElement).value as 'thin' | 'bold' | 'off') === 'thin' ? undefined : ($('#moHeardLines') as HTMLSelectElement).value as 'bold' | 'off' };
  D.restyleHeard?.();
  if (qsoColsWas !== `${D.settings.mapOpts.qsoColor}|${D.settings.mapOpts.qsoSelColor}`) D.mappaneUi.drawLogOnMap();
  D.mappaneUi.mapLayersDirty = true;
  if ($('#activity').hidden !== !D.settings.mapOpts.activity) { $('#activity').hidden = !D.settings.mapOpts.activity; setTimeout(() => D.mappaneUi.map?.invalidateSize(), 50); if (D.settings.mapOpts.activity) D.renderSpots(); }
  { const c = { ...D.settings.companion, enabled: inp('#cpOn').checked, wsjtxPort: Number(inp('#cpWsjtx').value) || 2238, js8Port: Number(inp('#cpJs8').value) || 2242 };
    const changed = JSON.stringify(c) !== JSON.stringify(D.settings.companion);
    D.settings.companion = c;
    if (changed || final) void D.startCompanions(); }
  const oldIn = radioAudioDevice(D.settings);
  D.settings.waterfall = { ...D.settings.waterfall, source: ($('#wfIn') as HTMLSelectElement).value, height: Number(($('#wfH') as HTMLSelectElement).value) || 140 };
  D.strip.applyWaterfallSettings();
  D.settings.rig = ($('#sRig') as HTMLSelectElement).value as RigModel;
  if (isNetRig(D.settings.rig)) D.settings.netRig = { host: inp('#nrHost').value.trim() || 'localhost', port: Number(inp('#nrPort').value) || NET_PORTS[D.settings.rig], maxW: Math.max(1, Number(inp('#nrMaxW').value) || 100) };
  { const a = parseInt(inp('#civAddr').value.replace(/^0x|h$/gi, ''), 16); D.settings.civAddr = a > 0 && a < 0xe0 ? a : undefined; }
  D.settings.uvk5HfBands = inp('#sUvK5Hf').checked || undefined;
  { const old = D.settings.manualRig ?? defaultManualRig();
    const bands = [...document.querySelectorAll<HTMLInputElement>('[data-mrband]:checked')].map((c) => c.dataset.mrband!);
    const modes = [...document.querySelectorAll<HTMLInputElement>('[data-mrmode]:checked')].map((c) => c.dataset.mrmode as Mode);
    D.settings.manualRig = { ...old, name: inp('#mrName').value.trim() || 'My radio', maxW: Math.max(0.1, Number(inp('#mrMaxW').value) || 5), bands, modes: modes.length ? modes : ['FM'] }; }
  D.settings.catPort = D.readPortSelect();
  { const k = D.readCwKey(); if (JSON.stringify(k) !== JSON.stringify(D.settings.cwKey)) { D.settings.cwKey = k; void D.closeKeyer(); } }
  {
    // PTT and the CAT port's lines: used from the next Connect (the radio is told so if it's connected now).
    const p = D.readPtt()!, l = D.readLines()!;
    const changed = JSON.stringify(p) !== JSON.stringify(D.settings.ptt ?? defaultPtt()) || JSON.stringify(l) !== JSON.stringify(D.settings.serialLines ?? defaultSerialLines());
    D.settings.ptt = p; D.settings.serialLines = l;
    if (changed && final && D.st.connected) D.flash('PTT and serial line settings take effect the next time you connect');
  }
  D.settings.ft8 = {
    ...D.settings.ft8,
    input: ($('#sF8In') as HTMLSelectElement).value, output: ($('#sF8Out') as HTMLSelectElement).value,
    depth: Number(($('#sF8Depth') as HTMLSelectElement).value) as 1 | 2 | 3,
    maxRepeats: Math.max(2, Math.min(30, Number(inp('#sF8Rep').value) || 6)),
    skipMin: Math.max(1, Math.min(720, Number(inp('#sF8Skip').value) || 30)),
    colors: readColorTable(),
    queueCallers: inp('#sF8Queue').checked,
    allModes: inp('#sAllModes').checked || undefined,
    queueWhen: ($('#sF8QWhen') as HTMLSelectElement).value === 'free' ? 'free' : 'now',
    logCommentOn: inp('#sF8CmtOn').checked,
    logComment: inp('#sF8Cmt').value.trim(),
  };
  { const n = (id: string, lo: number, hi: number, d: number) => { const v = Number(inp(id).value); return Number.isFinite(v) && inp(id).value !== '' ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };
    const old = D.tuningS(), dt = defaultTuning();
    const t = { cwOffset: n('#tnCwOff', 300, 1050, dt.cwOffset), ssbWidth: n('#tnSsbW', 0, 4000, dt.ssbWidth), digiWidth: n('#tnDigiW', 0, 4000, dt.digiWidth) };
    D.settings.tuning = t;
    if (t.cwOffset !== old.cwOffset && D.st.connected) void D.radio?.setCwPitch?.(t.cwOffset).catch((e: Error) => D.log('err', e.message));
    const ok = D.keyerS(), dk = defaultCwKeyer();
    const k: CwKeyerSettings = {
      type: ($('#ckType') as HTMLSelectElement).value as CwKeyerSettings['type'], mode: ($('#ckMode') as HTMLSelectElement).value as CwKeyerSettings['mode'],
      swap: inp('#ckSwap').checked, input: ($('#ckInput') as HTMLSelectElement).value === 'midi' ? 'midi' : 'keys', midiId: ($('#ckMidi') as HTMLSelectElement).value,
      wpm: n('#ckWpm', 5, 50, dk.wpm), sidetone: inp('#ckSide').checked, tone: n('#ckTone', 300, 1200, dk.tone), volume: Math.max(0, Math.min(1, Number(inp('#ckVol').value) || 0)),
    };
    D.settings.cwKeyer = k;
    if (k.wpm !== ok.wpm && D.st.connected) void D.radio?.setKeySpeed?.(k.wpm).catch((e: Error) => D.log('err', e.message));
    syncKeyerForm(); }
  { const age = Number(($('#spMaxAge') as HTMLSelectElement).value) || 10, ref = Number(($('#spRefresh') as HTMLSelectElement).value) || 60;
    const dist = Math.max(0, Math.round(Number(inp('#spMaxDist').value) || 0));
    if (age !== D.settings.spots.maxAgeMin || dist !== (D.settings.spots.maxDist ?? 0)) queueMicrotask(() => { D.renderSpots(); D.renderSfMenu(); });
    D.settings.spots = { ...D.settings.spots, maxAgeMin: age, refreshSec: ref, maxDist: dist }; }
  D.ft8.applySettings();
  const list = (sel: string) => inp(sel).value.split(',').map((x) => x.trim()).filter(Boolean);
  D.settings.alerts = { calls: list('#alCalls').map((x) => x.toUpperCase()), refs: list('#alRefs').map((x) => x.toUpperCase()),
    programs: list('#alProgs').map((x) => PROGRAMS.find((p) => p.toUpperCase() === x.toUpperCase()) ?? x),
    newPark: inp('#alNewPark').checked, newDxcc: inp('#alNewDxcc').checked, sound: inp('#alSound').checked, notify: inp('#alNotify').checked, voice: inp('#alVoice').checked, voicePhonetic: inp('#alVoicePh').checked,
    sounds: { watch: ($('#alSnd_watch') as HTMLSelectElement).value as SoundId, newOne: ($('#alSnd_newOne') as HTMLSelectElement).value as SoundId, event: ($('#alSnd_event') as HTMLSelectElement).value as SoundId },
    volume: Number(inp('#alVol').value) || 0.6,
    output: (($('#alOut') as HTMLSelectElement).value === 'auto' ? undefined : ($('#alOut') as HTMLSelectElement).value) };
  D.pickAlertOutput?.();
  if (D.settings.alerts.notify && 'Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
  D.settings.psk = { upload: inp('#pskUp').checked, antenna: inp('#pskAnt').value.trim() };
  { const j = (D.settings.ft8.js8 ??= { submode: 'Normal', txHz: 1000 }); j.autoReply = inp('#sJs8Auto').checked; j.hbAck = inp('#sJs8HbAck').checked; j.hbEvery = Number(($('#sJs8HbEvery') as HTMLSelectElement).value) || 0; j.info = inp('#sJs8Info').value.trim().toUpperCase().slice(0, 60); j.also = ($('#sJs8Also') as HTMLSelectElement).value as NonNullable<typeof j.also>; D.onJs8Settings?.(); }
  D.settings.vk = { ...D.settings.vk, source: ($('#sVkSrc') as HTMLSelectElement).value as Settings['vk']['source'],
    labels: inp('#sVkLabels').value.split(',').map((x) => x.trim()).slice(0, 5), level: Number(inp('#sVkLevel').value) || 0.5 };
  D.renderVk();
  if (oldIn !== radioAudioDevice(D.settings)) void D.strip.restartRadioAudio(radioAudioDevice(D.settings));
  D.settings.baudRate = Number(($('#sBaud') as HTMLSelectElement).value);
  { const w = Number(inp('#sPwrDefault').value); D.settings.defaultPowerW = Number.isFinite(w) && w > 0 ? Math.round(w * 10) / 10 : undefined; }
  { const w = Number(inp('#sPwrWarn').value); const nw = Number.isFinite(w) && w > 0 ? Math.round(w) : 0; if (nw !== (D.settings.powerWarnW ?? 0)) { D.settings.powerWarnW = nw; D.spotstableUi.powerAckW = 0; } }
  D.settings.myRig = inp('#sMyRig').value.trim() || undefined; D.settings.myAntenna = inp('#sMyAnt').value.trim() || undefined;
  // Both powers, the rig and the antenna belong to the radio: kept in its profile as they're changed.
  { const ap = D.settings.profiles.find((p) => p.name === D.settings.activeProfile);
    if (ap) { ap.defaultPowerW = D.settings.defaultPowerW ?? 0; ap.powerWarnW = D.settings.powerWarnW ?? 0; ap.myRig = D.settings.myRig ?? ''; ap.myAntenna = D.settings.myAntenna ?? ''; } }
  { const pl = ($('#dLogPlace') as HTMLSelectElement).value === 'below' ? 'below' : 'right';
    if (pl !== (D.settings.logView.place ?? 'right')) { D.settings.logView.place = pl; $('#btnLogPlace').innerHTML = pl === 'below' ? `${icon('right')} Right` : `${icon('below')} Below`; queueMicrotask(D.applyPane); } }
  if (inp('#dTogether').checked !== D.settings.logView.together) {
    D.settings.logView.together = inp('#dTogether').checked;
    if (!D.settings.logView.together && D.settings.logView.dualLog) D.settings.logView.dualLog = false;
    queueMicrotask(D.applyPane);
  }
  { const u = ($('#dUnits') as HTMLSelectElement).value === 'km' ? 'km' : 'mi';
    if (u !== D.settings.units) { D.settings.units = u; $('#thDist').textContent = u === 'km' ? 'Km' : 'Mi'; D.mappaneUi.mapLayersDirty = true; queueMicrotask(() => { D.renderSpots(); D.renderLog(); }); } }
  { const r = Number(($('#sARate') as HTMLSelectElement).value) || 0;
    if (r !== D.settings.audioRate) { D.settings.audioRate = r; setAudioRate(r); void D.strip.restartRadioAudio(); } }
  D.settings.stopBits = Number(($('#sStop') as HTMLSelectElement).value) as 1 | 2;
  { const pr = ($('#sPoll') as HTMLSelectElement).value as NonNullable<Settings['pollRate']>;
    if (final && pr !== (D.settings.pollRate ?? 'normal') && D.st.connected) D.flash('The new polling rate takes effect the next time you connect');
    D.settings.pollRate = pr; }
  D.settings.cwSlot = Number(($('#sSlot') as HTMLSelectElement).value) as Settings['cwSlot'];
  D.settings.keepAwake = inp('#sAwake').checked;
  D.settings.autoReconnect = inp('#sReconnect').checked;
  D.settings.macros = ($('#sMacros') as HTMLTextAreaElement).value.split('\n').map((l) => l.split('|'))
    .filter((p) => p.length >= 2 && p[0].trim()).map(([label, ...rest]) => ({ label: label.trim(), text: rest.join('|').trim() }));
  save(D.settings);
  // The sound card chosen here is remembered for the radio that's connected (audiorig.ts).
  if (final && D.st.connected) void listAudioDevices().then(({ inputs, outputs }) => { if (rememberRigAudio(D.settings, inputs, outputs)) save(D.settings); }).catch(() => undefined);
  D.renderMacros(); D.renderLog(); D.renderSpots();
  { const u = JSON.stringify(D.settings.udp); if (final || u !== lastUdpCfg) { lastUdpCfg = u; D.udp.start(); } }
}
let lastUdpCfg = '';

async function fillAudio(ask = false) {
  try {
    if (ask) { const t = await navigator.mediaDevices.getUserMedia({ audio: true }); t.getTracks().forEach((x) => x.stop()); }
    const { inputs, outputs } = await listAudioDevices();
    const opts = (list: { id: string; label: string }[], dflt: string, cur: string) =>
      `<option value="">${dflt}</option>${list.filter((d) => d.id && d.id !== 'default').map((d) => `<option value="${esc(d.id)}" ${d.id === cur ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}`;
    ($('#sF8In') as HTMLSelectElement).innerHTML = opts(inputs, 'Default input', D.settings.ft8.input);
    ($('#sF8Out') as HTMLSelectElement).innerHTML = opts(outputs, 'Default output', D.settings.ft8.output);
    if (!ask && inputs.some((d) => d.label.startsWith('Input '))) $('#sF8Note').textContent = 'Press Find devices to see device names (asks for microphone access).';
  } catch (e) { $('#sF8Note').textContent = `Audio devices: ${(e as Error).message}`; }
}
$('#sF8Devs').addEventListener('click', () => void fillAudio(true));
$('#btnHunted').addEventListener('click', () => inp('#fHunted').click());
inp('#fHunted').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!f) return;
  const refs = parseParkList(await f.text());
  if (!refs.length) { alert('No park references (like US-1061) found in that file.'); return; }
  D.importedParks = [...new Set([...D.importedParks, ...refs])];
  try { localStorage.setItem(D.HUNTED_KEY, JSON.stringify(D.importedParks)); } catch { /* full */ }
  D.huntedCache = null;
  $('#huntedNote').textContent = `Imported ${refs.length} parks · ${D.huntedParks().size} known as hunted`;
  D.renderSpots();
});
// Hunted lists for other programs (refs/huntedrefs.ts).
const huntNote = () => { const sig = ($('#huntSig') as HTMLSelectElement).value, n = (loadHuntedRefs()[sig] ?? []).length; $('#huntRefsNote').textContent = n ? `${n} ${sig} references imported` : `Its export: ${HUNTED_FORMATS[sig]?.where ?? ''}`; };
$('#huntSig').addEventListener('change', huntNote);
huntNote();
$('#btnHuntRefs').addEventListener('click', () => inp('#fHuntRefs').click());
inp('#fHuntRefs').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!f) return;
  const sig = ($('#huntSig') as HTMLSelectElement).value;
  const refs = parseHuntedRefs(await f.text(), sig);
  if (!refs.length) { alert(`No ${sig} references (like ${HUNTED_FORMATS[sig].example}) found in that file.`); return; }
  const m = loadHuntedRefs();
  m[sig] = [...new Set([...(m[sig] ?? []), ...refs])];
  saveHuntedRefs(m);
  $('#huntRefsNote').textContent = `Imported ${refs.length} ${sig} references (${m[sig].length} in all)`;
  D.renderSpots();
});
$('#btnHuntRefsClear').addEventListener('click', () => {
  const sig = ($('#huntSig') as HTMLSelectElement).value, m = loadHuntedRefs();
  if (!m[sig]?.length || !confirm(`Forget the ${m[sig].length} imported ${sig} references? Those in your log still count.`)) return;
  delete m[sig]; saveHuntedRefs(m); huntNote(); D.renderSpots();
});
$('#btnSaveRefs').addEventListener('click', async () => {
  const g = inp('#sGrid').value.trim() || D.settings.myGrid;
  const ll = g ? gridToLatLon(g) : null;
  if (!ll) { alert('Set your grid first (or use GPS to get it).'); return; }
  const b = $('#btnSaveRefs') as HTMLButtonElement;
  b.disabled = true; b.textContent = 'Downloading…';
  try {
    const n = await saveRefsForOffline(ll[0], ll[1], D.SIGS);
    $('#offRefsNote').textContent = `Saved ${n} references near ${g.slice(0, 4)}.`;
  } catch (e) { $('#offRefsNote').textContent = `Couldn't save: ${(e as Error).message}`; }
  b.disabled = false; b.textContent = 'Save parks & summits near my grid';
});
// Rows for one platform only (data-only="android"): the GPS clock needs a phone's satellite time; computers have none.
document.querySelectorAll<HTMLElement>('#dlgSettings [data-only]').forEach((el) => { if (el.dataset.only !== platform) el.hidden = true; });
$('#btnGpsTime').addEventListener('click', () => {
  if (!navigator.geolocation) { $('#gpsTimeNote').textContent = 'No location services on this device.'; return; }
  if (platform === 'electron') { $('#gpsTimeNote').textContent = 'This computer has no GPS receiver. Use Sync on the FT8 screen (internet time) instead.'; return; }
  $('#gpsTimeNote').textContent = 'Waiting for a GPS fix…';
  navigator.geolocation.getCurrentPosition((pos) => {
    const offset = pos.timestamp - Date.now();
    // A "fix time" equal to the system clock means the device didn't report satellite time.
    if (Math.abs(offset) < 30) { $('#gpsTimeNote').textContent = 'This device reports its own clock, not GPS time, so there is nothing to correct. Use Sync on the FT8 screen instead.'; return; }
    if (Math.abs(offset) > 120_000) { $('#gpsTimeNote').textContent = `GPS time differs by ${(offset / 1000).toFixed(0)} s — too far to trust; check the device's date and time.`; return; }
    D.settings.ft8.clockMs = Math.round(offset);
    save(D.settings); D.ft8.applySettings();
    $('#gpsTimeNote').textContent = `FT8 clock set from GPS: ${(offset / 1000).toFixed(2)} s correction.`;
  }, (err) => { $('#gpsTimeNote').textContent = `No GPS fix: ${err.message}`; }, { enableHighAccuracy: true, maximumAge: 0, timeout: 60_000 });
});
// ---- Band activity colours (Settings → Digital) ----
function renderColorTable(c: Record<ColorKey, ColorRule>) {
  $('#sF8Colors').innerHTML = COLOR_CATS.map(({ key, label, hint }) => `
    <label title="${esc(hint)}"><input type="checkbox" data-cc-on="${key}" ${c[key].on ? 'checked' : ''} /> ${esc(label)}</label>
    <span class="prev" data-cc-prev="${key}" style="color:${c[key].fg};background:${c[key].bg || 'transparent'}">CQ K7STY DM43</span>
    <input type="color" data-cc-fg="${key}" value="${c[key].fg}" title="Text colour" />
    <span><input type="color" data-cc-bg="${key}" value="${c[key].bg || '#000000'}" title="Background (tick to use)" /> <input type="checkbox" data-cc-bgon="${key}" ${c[key].bg ? 'checked' : ''} title="Use a background colour" /></span>`).join('');
}
function readColorTable(): Record<ColorKey, ColorRule> {
  const out = {} as Record<ColorKey, ColorRule>;
  for (const { key } of COLOR_CATS) {
    const q = (a: string) => document.querySelector<HTMLInputElement>(`[data-cc-${a}="${key}"]`)!;
    out[key] = { on: q('on').checked, fg: q('fg').value, bg: q('bgon').checked ? q('bg').value : '' };
  }
  return out;
}
$('#sF8Colors').addEventListener('input', () => {
  const c = readColorTable();
  for (const { key } of COLOR_CATS) { const el = document.querySelector<HTMLElement>(`[data-cc-prev="${key}"]`)!; el.style.color = c[key].fg; el.style.background = c[key].bg || 'transparent'; }
});
$('#btnF8ColorReset').addEventListener('click', () => renderColorTable(colorsWithDefaults()));
/** Ready-made settings for radios without CAT. */
const MANUAL_PRESETS: Record<string, { name: string; maxW: number; bands: string[]; modes: string[]; vox?: boolean }> = {
  // Pebble HF (HamRadioDuo / WB2CBA, uSDX firmware): 20 m only, ~5 W, CAT off in its firmware; digital modes key on VOX.
  pebble: { name: 'Pebble HF', maxW: 5, bands: ['20'], modes: ['USB', 'LSB', 'CW', 'DATA-U'], vox: true },
  uvk5: { name: 'Handheld (2 m / 70 cm)', maxW: 5, bands: ['2', '70c'], modes: ['FM'] },
};
$('#mrPreset').addEventListener('change', () => {
  const p = MANUAL_PRESETS[($('#mrPreset') as HTMLSelectElement).value];
  if (!p) return;
  inp('#mrName').value = p.name; inp('#mrMaxW').value = String(p.maxW);
  document.querySelectorAll<HTMLInputElement>('[data-mrband]').forEach((c) => { c.checked = p.bands.includes(c.dataset.mrband!); });
  document.querySelectorAll<HTMLInputElement>('[data-mrmode]').forEach((c) => { c.checked = p.modes.includes(c.dataset.mrmode!); });
  if (p.vox) { ($('#sPtt') as HTMLSelectElement).value = 'vox'; ($('#sPtt') as HTMLSelectElement).dispatchEvent(new Event('change')); }
  $('#rigNote').textContent = p.vox
    ? `${p.name}: no CAT, so DitDahDeck doesn't tune it: set the radio to the frequency DitDahDeck shows. For FT8 and the other digital modes, connect its audio to this device (pick it in Audio), turn VOX on in the radio's menu, and keep Transmit (PTT) on VOX: DitDahDeck plays the audio and the radio keys itself.`
    : `${p.name}: set the radio to match DitDahDeck's frequency and mode; key it yourself.`;
  ($('#mrPreset') as HTMLSelectElement).value = '';
});
function updateRigNote() {
  const id = ($('#sRig') as HTMLSelectElement).value as RigModel;
  ($('#sSlotWrap') as HTMLElement).hidden = !isYaesuNew(id);
  // Baud and stop bits don't matter over the QMX's USB; a radio without CAT has no port at all.
  const manual = id === 'manual', net = isNetRig(id);
  for (const sel of ['#sBaud', '#sStop']) ($(sel).closest('label') as HTMLElement).hidden = id === 'qmx' || id === 'uvk5cec' || manual || net;
  ($('#sPoll').closest('label') as HTMLElement).hidden = manual || net; // network radios and no-CAT have their own pace
  $('#manualBox').hidden = !manual;
  $('#uvk5Box').hidden = id !== 'uvk5cec';
  $('#netBox').hidden = !net;
  $('#civBox').hidden = !isIcom(id) && !isXiegu(id);
  for (const sel of ['#sPortRow', '#sPortNote', '#sLinesRow', '#sLinesNote']) ($(sel) as HTMLElement).hidden = manual || net;
  // The G90's CI-V speed is fixed (19200 bps, 1 stop bit): filled in and not changeable.
  const fixed = id === 'g90';
  if (fixed) { ($('#sBaud') as HTMLSelectElement).value = '19200'; ($('#sStop') as HTMLSelectElement).value = '1'; }
  ($('#sBaud') as HTMLSelectElement).disabled = fixed; ($('#sStop') as HTMLSelectElement).disabled = fixed;
  D.renderKeyPortSelect();
  D.renderPttSelect();
  $('#rigNote').textContent = isXiegu(id) && id !== 'g90' ? XIEGU_MODELS[id as XieguModelId].note
    : isFt817Family(id) ? FT817_NOTE
    : isKenwoodFamily(id) ? `${kenwoodModel(id).note} Keyboard CW uses the radio's keyer (KY).`
    : isYaesuNew(id) && id !== 'ft710' ? `${yaesuModel(id).note} For keyboard CW, set CW memory ${($('#sSlot') as HTMLSelectElement).value} to TEXT in the radio's keyer menu; DitDahDeck turns BK-IN on when it sends. FT8 uses DATA-U.`
    : isIcom(id)
    ? `${rigInfo(id).label}: one USB cable gives CAT (CI-V, address ${(icomModel(id)?.addr ?? 0).toString(16).toUpperCase()}h unless you set another) and a USB sound card. In the radio's menu: CI-V USB Baud Rate Auto (or the baud here), CI-V USB Echo Back OFF, and DATA MOD (or MOD Input → DATA) set to USB. Keyboard CW uses the radio's keyer (CI-V command 17).`
    : id === 'rigctld' ? 'Hamlib rigctld: start rigctld for your radio (for example "rigctld -m 3073 -r /dev/ttyUSB0" on a Raspberry Pi by the radio, or the rigctld that comes with WSJT-X), then enter its host and port (4532). Works with any radio Hamlib supports, including network ones. Audio still comes from a sound card on this device.'
    : id === 'flex' ? 'DitDahDeck talks to the radio over your network (its own API, port 4992): enter the radio\'s address in Settings → Radio (SmartSDR shows it). Open a slice in SmartSDR or on the radio first. Audio isn\'t carried by the API: use SmartSDR\'s DAX audio (Windows) or an interface on the radio\'s rear audio jacks.'
    : id === 'flrig' ? 'FLRig: run FLRig for your radio with XML-RPC on (Config → Setup → Server, port 12345), then enter its host and port. Works with any radio FLRig supports. Audio still comes from a sound card on this device.'
    : id === 'g90'
    ? 'G90: CI-V at 19200 bps, 1 stop bit, address 0x70, cable into the display head\'s COMM port. FT8 uses USB mode; CW text sending is not available over CAT.'
    : id === 'manual' ? 'A radio without CAT: DitDahDeck uses the name, bands, modes and power you give it for the spot filters, band menus and log. Connect just starts using it; set the radio to the frequency and mode DitDahDeck shows (click a spot, use the band menu, or double-click the frequency to type it). Transmitting is up to you (PTT or VOX).'
    : id === 'trusdx' ? '(tr)uSDX: CAT over its USB port at 115200 bps (38400 on firmware before 2.00t); DitDahDeck holds DTR high and RTS low, as it needs. It has no sound card, so for FT8 and the other data modes connect its speaker and mic jacks to the computer or an audio interface. Output power follows the supply voltage; CW text can\'t be sent over CAT.'
    : id === 'uvk5cec' ? 'Quansheng UV-K5 with KD8CEC\'s CEC firmware (0.3Q or later): FT8 on 2 m (144.174) and 70 cm (432.065), where its firmware is calibrated, and WSPR on 2 m (144.489). 10 m and 6 m need an external filter (the setting below). Connect an AIOC (or the programming cable plus an audio interface). On the radio, turn DIG.M on in the menu, then long-press MENU to open its FT8 screen; DitDahDeck then sets its frequency and sends each transmission as FT8 tones, which the radio turns into the signal (57600 bps, no DigiManager or special WSJT-X needed). FT8 and WSPR only; power is set on the radio. A transmission can\'t be stopped once it has started.'
    : id === 'qmx' ? 'QMX / QMX+: one USB cable gives CAT and audio. Keyboard CW uses the QMX\'s text buffer (KY); output power is set by its supply voltage. Leave "TS-480 KY mode" off in the QMX System menu. Baud rate doesn\'t matter over USB.'
    : `FT-710: set CAT-1 RATE to match (OPERATION SETTING → GENERAL). For keyboard CW, set CW memory ${($('#sSlot') as HTMLSelectElement).value} to TEXT in the radio's keyer menu (CW SETTING → KEYER); DitDahDeck turns BK-IN on when it sends. FT8 uses DATA-U.`;
}
$('#sSlot').addEventListener('change', () => updateRigNote());
$('#sRig').addEventListener('change', () => {
  const r = rigInfo(($('#sRig') as HTMLSelectElement).value as RigModel);
  // Switching between rigctld and FLRig: their usual ports.
  if (isNetRig(r.id)) { const p = Number(inp('#nrPort').value); if (!p || Object.values(NET_PORTS).includes(p)) inp('#nrPort').value = String(NET_PORTS[r.id]); if (!inp('#nrHost').value.trim()) inp('#nrHost').value = 'localhost'; }
  ($('#sBaud') as HTMLSelectElement).value = String(r.baud);
  ($('#sStop') as HTMLSelectElement).value = String(r.stopBits);
  updateRigNote();
});

// ---- Theme (live preview) ----
let accentTouched = false;
($('#dTheme') as HTMLSelectElement).addEventListener('change', () => {
  accentTouched = false;
  applyTheme(($('#dTheme') as HTMLSelectElement).value);
  inp('#dAccent').value = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
});
inp('#dAccent').addEventListener('input', () => { accentTouched = true; document.documentElement.style.setProperty('--accent', inp('#dAccent').value); });
$('#dAccentReset').addEventListener('click', () => { accentTouched = false; applyTheme(($('#dTheme') as HTMLSelectElement).value); inp('#dAccent').value = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(); });

// ---- Layout editing ----
document.body.insertAdjacentHTML('beforeend', `
<div id="layoutBar" hidden>
  <b>Editing layout</b>
  <span class="hint grow">Drag anything outlined to move it · tap it to hide or show it</span>
  <label>Theme <select id="lyTheme" class="sm"><option value="system">Match the computer (light / dark)</option>${THEMES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select></label>
  <label>Side pane <select id="lySide" class="sm"><option value="right">Right</option><option value="left">Left</option></select></label>
  <label>Width <input type="range" id="lyWidth" min="22" max="60" step="1" /></label>
  <label>Waterfall <input type="range" id="lyWf" min="40" max="300" step="10" /></label>
  <label><input type="checkbox" id="lySwap" /> FT8: My activity first</label>
  <button type="button" class="sm" id="lyMove" title="Move this bar to the other end of the screen">⇅ Move bar</button>
  <button type="button" class="sm" id="lyReset">Reset</button>
  <button type="button" class="sm primary" id="lyDone">Done</button>
</div>`);
function enterLayoutEdit() {
  const l = D.settings.layout;
  ($('#lyTheme') as HTMLSelectElement).value = D.settings.theme.id;
  ($('#lySide') as HTMLSelectElement).value = l.paneSide;
  inp('#lyWidth').value = String(l.paneWidth); inp('#lyWf').value = String(l.wfHeight); inp('#lySwap').checked = l.ft8Swap;
  if (D.pane() === 'none' && !D.settings.ft8Mode) D.setPane('map'); // show the side pane so its place and width can be seen
  $('#shell').classList.add('editing');
  $('#layoutBar').hidden = false;
}
function exitLayoutEdit() {
  $('#shell').classList.remove('editing');
  $('#layoutBar').hidden = true;
  save(D.settings);
  setTimeout(() => D.mappaneUi.map?.invalidateSize(), 50);
  D.flash('Layout saved');
}
const lyChanged = () => { applyLayout(D.settings.layout); save(D.settings); setTimeout(() => D.mappaneUi.map?.invalidateSize(), 50); };
$('#btnEditLayout').addEventListener('click', () => { dlg.close('ok'); setTimeout(enterLayoutEdit, 50); });
($('#lyTheme') as HTMLSelectElement).addEventListener('change', (e) => { D.settings.theme = { id: (e.target as HTMLSelectElement).value, accent: '' }; save(D.settings); applyDisplay(); });
($('#lySide') as HTMLSelectElement).addEventListener('change', (e) => { D.settings.layout.paneSide = (e.target as HTMLSelectElement).value as 'left' | 'right'; lyChanged(); });
inp('#lyWidth').addEventListener('input', () => { D.settings.layout.paneWidth = Number(inp('#lyWidth').value); lyChanged(); });
inp('#lyWf').addEventListener('input', () => { D.settings.layout.wfHeight = Number(inp('#lyWf').value); lyChanged(); });
inp('#lySwap').addEventListener('change', () => { D.settings.layout.ft8Swap = inp('#lySwap').checked; lyChanged(); });
/** Layout, filters, sort and map view back to the start (viewstate.ts holds the filters and map). */
function resetView() {
  document.querySelectorAll<HTMLElement>('[data-lid]').forEach((el) => { el.style.order = ''; });
  D.settings.layout = defaultLayout(); lyChanged();
  viewReset();
  // And on screen now: the logbook filters, the spot band and search, the map.
  (document.getElementById('lfClear') as HTMLButtonElement | null)?.click();
  for (const id of ['fBand', 'fCall']) { const el = document.getElementById(id) as HTMLInputElement | null; if (el && el.value) { el.value = ''; el.dispatchEvent(new Event(id === 'fBand' ? 'change' : 'input')); } }
  D.mappaneUi.map?.setView([30, -40], 2);
}
$('#lyReset').addEventListener('click', () => {
  if (!confirm('Put the layout back to the original? The logbook filters, the spot list\'s sort and search and the map\'s position go back to the start too.')) return;
  resetView(); enterLayoutEdit();
});
$('#btnResetView').addEventListener('click', () => {
  if (!confirm('Put the layout back to the original? The logbook filters, the spot list\'s sort and search and the map\'s position go back to the start too.')) return;
  resetView(); D.flash('Layout, filters and map reset');
});
$('#lyDone').addEventListener('click', exitLayoutEdit);
$('#lyMove').addEventListener('click', () => $('#layoutBar').classList.toggle('top'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#shell').classList.contains('editing')) exitLayoutEdit(); });
tagLayout();
applyLayout(D.settings.layout);
enableEditing(() => D.settings.layout, () => save(D.settings));

// ---- Draggable borders (sizes saved per device) ----
let splitsResize: ReturnType<typeof setTimeout> | undefined;
function applySplits() {
  const sh = $('#shell'), sp = D.settings.splits;
  const set = (k: string, v: string | null) => (v === null ? sh.style.removeProperty(k) : sh.style.setProperty(k, v));
  set('--maplog', sp.maplog ? `${sp.maplog}%` : null);
  set('--maplog-v', sp.maplogv ? `${sp.maplogv}%` : null);
  set('--f8a', sp.f8a ? `${sp.f8a}%` : null);
  set('--cwrx-h', sp.cwrx ? `${sp.cwrx}px` : null);
  set('--wf-hm', sp.wfm ? `${sp.wfm}px` : null);
  // The dragged height of the map/log pane, but never more than the screen leaves for it (a height dragged on a bigger
  // screen, or before the phone turned, would push the map under the bottom tabs): room is kept for a few spots.
  let ph = sp.paneh;
  if (ph && window.matchMedia('(max-width: 760px)').matches) {
    // From the top of the pane to the log bar and bottom tabs (measured from the window: the body grows with the pane).
    const h = (sel: string) => (document.querySelector(sel) as HTMLElement | null)?.getBoundingClientRect().height ?? 0;
    const top = (document.querySelector('.body') as HTMLElement | null)?.getBoundingClientRect().top ?? 0;
    const room = window.innerHeight - top - h('.logbar') - h('#phoneTabs');
    if (room > 200) ph = Math.min(ph, room - 150);
  }
  set('--pane-h', ph ? `${ph}px` : null);
  sh.classList.toggle('paneh', !!sp.paneh);
}
window.addEventListener('resize', () => { clearTimeout(splitsResize); splitsResize = setTimeout(() => { applySplits(); D.mappaneUi.map?.invalidateSize(); }, 150); });
applySplits();
setTimeout(() => { applySplits(); D.mappaneUi.map?.invalidateSize(); }, 600); // again once everything is laid out
const splitSaved = () => { save(D.settings); setTimeout(() => D.mappaneUi.map?.invalidateSize(), 30); };
{
  const aside = document.querySelector<HTMLElement>('.map-pane')!;
  // Side pane width (left edge when the pane is on the right).
  addSplitter({ host: aside, edge: 'left', title: 'Drag to change the width of the side pane',
    move: (x) => {
      const box = aside.parentElement!.getBoundingClientRect();
      const left = D.settings.layout.paneSide === 'left';
      const pct = left ? ((x - box.left) / box.width) * 100 : ((box.right - x) / box.width) * 100;
      D.settings.layout.paneWidth = Math.round(clamp(pct, 18, 80));
      applyLayout(D.settings.layout); D.mappaneUi.map?.invalidateSize();
    },
    done: splitSaved, reset: () => { D.settings.layout.paneWidth = defaultLayout().paneWidth; applyLayout(D.settings.layout); } });
  // Phone: height of the map / logbook above the spots.
  addSplitter({ host: aside, edge: 'bottom', title: 'Drag to change the height of the map / logbook',
    move: (_x, y) => { D.settings.splits.paneh = Math.round(clamp(y - aside.getBoundingClientRect().top, 120, window.innerHeight * 0.8)); applySplits(); D.mappaneUi.map?.invalidateSize(); },
    done: splitSaved, reset: () => { delete D.settings.splits.paneh; applySplits(); } });
  // Map | Logbook when both are shown.
  addSplitter({ host: $('#logView'), edge: 'left', title: 'Drag to share the space between the map and the logbook',
    move: (x) => { const box = aside.getBoundingClientRect(); D.settings.splits.maplog = Math.round(clamp(((x - box.left) / box.width) * 100, 15, 85)); applySplits(); D.mappaneUi.map?.invalidateSize(); },
    done: splitSaved, reset: () => { delete D.settings.splits.maplog; applySplits(); } });
  // Map above the Logbook (stacked).
  addSplitter({ host: $('#logView'), edge: 'top', title: 'Drag to share the space between the map and the logbook',
    move: (_x, y) => { const box = aside.getBoundingClientRect(); D.settings.splits.maplogv = Math.round(clamp(((y - box.top) / box.height) * 100, 15, 85)); applySplits(); D.mappaneUi.map?.invalidateSize(); },
    done: splitSaved, reset: () => { delete D.settings.splits.maplogv; applySplits(); } });
  $('#btnLogPlace').addEventListener('click', () => {
    D.settings.logView.place = D.settings.logView.place === 'below' ? 'right' : 'below';
    $('#btnLogPlace').innerHTML = D.settings.logView.place === 'below' ? `${icon('right')} Right` : `${icon('below')} Below`;
    ($('#dLogPlace') as HTMLSelectElement).value = D.settings.logView.place;
    save(D.settings); D.applyPane();
  });
  // Digital: Band activity | My activity.
  const cols = document.querySelector<HTMLElement>('.f8cols')!;
  addSplitter({ host: cols, edge: 'var-x', left: 'var(--f8a, 60%)', title: 'Drag to resize the Band activity and My activity columns',
    move: (x) => { const box = cols.getBoundingClientRect(); D.settings.splits.f8a = Math.round(clamp(((x - box.left) / box.width) * 100, 20, 80)); applySplits(); },
    done: () => save(D.settings), reset: () => { delete D.settings.splits.f8a; applySplits(); } });
  // Digital waterfall height.
  const f8wf = document.querySelector<HTMLElement>('.f8wfwrap')!;
  addSplitter({ host: f8wf, edge: 'bottom', title: 'Drag to change the waterfall height',
    move: (_x, y) => {
      const h = Math.round(clamp(y - ($('#f8Wf') as HTMLElement).getBoundingClientRect().top, 40, 400));
      if (window.innerWidth <= 760) D.settings.splits.wfm = h; else D.settings.layout.wfHeight = h;
      applyLayout(D.settings.layout); applySplits();
    },
    done: () => save(D.settings), reset: () => { delete D.settings.splits.wfm; D.settings.layout.wfHeight = defaultLayout().wfHeight; applyLayout(D.settings.layout); applySplits(); } });
  // Waterfall strip height (top edge).
  let wfDragH0: number | null = null;
  addSplitter({ host: $('#wfStrip'), edge: 'top', title: 'Drag to change the waterfall height',
    // Relative to where the drag started, so the border stays under the pointer. In the Digital screen the strip
    // sits at the top (its handle is on the bottom edge of the waterfall), so dragging down makes it taller there.
    move: (_x, y, start) => {
      if (wfDragH0 === null) wfDragH0 = ($('#wfCanvas') as HTMLElement).getBoundingClientRect().height;
      const dy = $('#wfStrip').classList.contains('indigi') ? y - start.y : start.y - y;
      D.settings.waterfall.height = Math.round(clamp(wfDragH0 + dy, 40, 500)); D.strip.applyWaterfallSettings();
    },
    done: () => { wfDragH0 = null; save(D.settings); }, reset: () => { D.settings.waterfall.height = 140; D.strip.applyWaterfallSettings(); } });
  // CW decoder text height (top edge).
  addSplitter({ host: $('#cwRx'), edge: 'top', title: 'Drag to change the height of the decoded text',
    move: (_x, y) => { const t = $('#cwRxText') as HTMLElement; D.settings.splits.cwrx = Math.round(clamp(t.getBoundingClientRect().bottom - y - 30, 30, 500)); applySplits(); },
    done: () => save(D.settings), reset: () => { delete D.settings.splits.cwrx; applySplits(); } });
}
applyTheme(D.settings.theme.id, D.settings.theme.accent);

// Display settings → CSS variables
const FONTS: Record<string, string> = {
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  rounded: 'ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", system-ui, sans-serif',
  mono: 'ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Roboto Mono", "DejaVu Sans Mono", "Liberation Mono", Menlo, monospace',
};
let nightNow = false;
/** The phone's wallpaper colors (Android 12+), read once at start-up. */
let sysColors: SystemColors = {};
void systemColors().then((c) => { sysColors = c; if (c.accent && D.settings.phone.materialYou) applyDisplay(); });
/** "Material You": the accent and the panels' tint follow the wallpaper; the dark backgrounds stay dark for contrast. */
function applySystemColors() {
  const c = sysColors, r = document.documentElement.style;
  if (!c.accent) return;
  if (!D.settings.theme.accent) r.setProperty('--accent', c.accent);
  const a = D.settings.theme.accent || c.accent;
  r.setProperty('--tint-accent', `color-mix(in srgb, ${a} 16%, var(--panel))`);
  r.setProperty('--accent-line', `color-mix(in srgb, ${a} 45%, var(--panel))`);
  r.setProperty('--accent-text', `color-mix(in srgb, ${a} 55%, white)`);
  if (document.documentElement.style.getPropertyValue('color-scheme') === 'dark' && c.panel && c.bg) {
    r.setProperty('--panel', `color-mix(in srgb, ${c.panel} 35%, var(--panel))`);
    r.setProperty('--panel2', `color-mix(in srgb, ${c.panel} 30%, var(--panel2))`);
    r.setProperty('--bg', `color-mix(in srgb, ${c.bg} 35%, var(--bg))`);
  }
}
/** The sun more than 6 degrees below the horizon at your grid square (local clock as a fallback). */
function darkOutside(): boolean {
  const ll = gridToLatLon(D.settings.myGrid);
  if (!ll) { const h = new Date().getHours(); return h >= 19 || h < 6; }
  return sunElevation(ll[0], ll[1], new Date()) < -6;
}
setInterval(() => { if (D.settings.display.autoNight && darkOutside() !== nightNow) applyDisplay(); }, 60_000);
function syncNightForm() {
  const on = inp('#dAutoNight').checked;
  ($('#dNightWrap') as HTMLElement).hidden = !on; ($('#dNightDimWrap') as HTMLElement).hidden = !on;
  $('#dNightDimV').textContent = `${inp('#dNightDim').value || 0}%`;
}
/** The Activate page's highlight colour (or the accent), and the text colour that reads on it. */
function actHighlight(chosen = D.settings.display.actColor ?? ''): { color: string; ink: string } {
  const color = /^#[0-9a-f]{6}$/i.test(chosen) ? chosen : (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#f5a524');
  return { color, ink: inkFor(color) };
}
function applyActColor(chosen: string) {
  const { color, ink } = actHighlight(chosen);
  const r = document.documentElement.style;
  r.setProperty('--act-hl', chosen ? color : 'var(--accent)');
  r.setProperty('--act-ink', ink);
}
function applyDisplay(d = D.settings.display) {
  const r = document.documentElement.style;
  // Field mode: everything a quarter bigger and higher contrast (styles.css .fieldmode), for sunlight.
  const k = d.field ? 1.25 : 1;
  r.setProperty('--fs-base', `${Math.round(d.base * k)}px`);
  r.setProperty('--fs-table', `${Math.round(d.table * k)}px`);
  r.setProperty('--fs-log', `${Math.round(d.log * k)}px`);
  r.setProperty('--fs-freq', `${Math.round(d.freq * k)}px`);
  document.documentElement.classList.toggle('menufs', !!d.menu);
  document.getElementById('shell')?.classList.toggle('nologbar', d.logBar === false);
  if (d.menu) r.setProperty('--fs-menu', `${Math.round(d.menu * k)}px`);
  document.documentElement.classList.toggle('fieldmode', !!d.field);
  // After dark: the theme picked for it (Dusk unless changed), with its own colours (not your accent), and the
  // screen darkened as much as asked.
  nightNow = !!d.autoNight && darkOutside();
  const themeId = nightNow ? d.nightTheme || 'dusk' : D.settings.theme.id === 'system' ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : D.settings.theme.id;
  let dim = document.getElementById('nightDim');
  if (!dim) { dim = document.createElement('div'); dim.id = 'nightDim'; dim.setAttribute('aria-hidden', 'true'); document.body.append(dim); }
  dim.style.opacity = String(nightNow ? Math.max(0, Math.min(70, d.nightDim ?? 0)) / 100 : 0);
  applyTheme(themeId, nightNow ? undefined : D.settings.theme.accent);
  if (D.settings.phone.materialYou && !nightNow && !d.field) applySystemColors();
  document.documentElement.classList.toggle('nighttheme', themeId === 'night');
  if (d.field && !nightNow) applyFieldColors(themeId);
  applyCvdColors(d.cvd, themeId);
  applyActColor(d.actColor ?? '');
  // Program colours on the map, band map and badges follow too.
  Object.assign(D.SIG_COLORS, D.SIG_COLORS_BASE, d.cvd && d.cvd !== 'off' ? CVD_COLORS[d.cvd].sigs : {});
  D.mappaneUi.mapLayersDirty = true;
  $('#btnField').classList.toggle('on', !!d.field);
  r.setProperty('--font-ui', FONTS[d.font] ?? FONTS.system);
  setSystemBars(isLightColor(getComputedStyle(document.documentElement).getPropertyValue('--bg')));
  setTimeout(() => D.mappaneUi.map?.invalidateSize(), 50);
}
const readDisplay = (): Settings['display'] => ({
  logBar: inp('#dLogBar').checked, base: Number(($('#dBase') as HTMLSelectElement).value), table: Number(($('#dTable') as HTMLSelectElement).value), menu: Number(($('#dMenu') as HTMLSelectElement).value) || undefined,
  log: Number(($('#dLog') as HTMLSelectElement).value), freq: Number(($('#dFreq') as HTMLSelectElement).value),
  font: ($('#dFont') as HTMLSelectElement).value as Settings['display']['font'],
  poUnit: ($('#dPoUnit') as HTMLSelectElement).value as 'pct' | 'w', poFullW: Number(inp('#dPoFull').value) || 0,
  field: D.settings.display.field,
  lowVolts: Number(inp('#dLowV').value) || 0,
  cvd: ($('#dCvd') as HTMLSelectElement).value as 'off' | 'rg' | 'by',
  autoNight: inp('#dAutoNight').checked, nightTheme: ($('#dNightTheme') as HTMLSelectElement).value, nightDim: Number(inp('#dNightDim').value) || 0,
  actColor: actTouched ? inp('#dActColor').value : '',
});
// Activate highlight: live preview while picking; ↺ goes back to following the accent.
let actTouched = false;
inp('#dActColor').addEventListener('input', () => { actTouched = true; applyActColor(inp('#dActColor').value); });
$('#dActColorReset').addEventListener('click', () => { actTouched = false; applyActColor(''); inp('#dActColor').value = actHighlight().color; });
$('#btnField').addEventListener('click', () => { D.settings.display.field = !D.settings.display.field; save(D.settings); applyDisplay(); });
/** PO meter text: watts (measured if the radio reports it, else meter × full scale) or percent. */
function poText(frac: number): string {
  if (D.settings.display.poUnit === 'pct') return `${Math.round(frac * 100)}%`;
  if (D.st.poWatts != null) return `${D.st.poWatts < 10 ? D.st.poWatts.toFixed(1) : Math.round(D.st.poWatts)} W`;
  const full = D.settings.display.poFullW || D.radio?.caps.maxPowerW || 100;
  const w = frac * full;
  return `${w < 10 ? w.toFixed(1) : Math.round(w)} W`;
}
['#dBase', '#dTable', '#dMenu', '#dLogBar', '#dLog', '#dFreq', '#dFont'].forEach((id) => $(id).addEventListener('change', () => applyDisplay(readDisplay())));
['#dAutoNight', '#dNightTheme', '#dNightDim'].forEach((id) => $(id).addEventListener('input', () => { syncNightForm(); applyDisplay(readDisplay()); }));

// Grid: offer the activation site's grid, or this device's GPS position.
function siteGrid(): { grid: string; ref: string; name: string } | null {
  for (const row of document.querySelectorAll<HTMLElement>('.actrow')) {
    const sig = (row.querySelector('.actsig') as HTMLSelectElement).value;
    const ref = (row.querySelector('.actref') as HTMLInputElement).value.trim().toUpperCase();
    const info = ref ? cachedRef(sig, ref) : undefined;
    if (info?.status !== 'found') continue;
    const grid = info.grid && info.grid.length >= 6 ? info.grid.slice(0, 4).toUpperCase() + info.grid.slice(4, 6).toLowerCase()
      : info.lat !== undefined && info.lon !== undefined ? latLonToGrid(info.lat, info.lon) : '';
    if (grid) return { grid, ref, name: info.name ?? '' };
  }
  return null;
}
function updateGridHint() {
  const site = siteGrid();
  const cur = inp('#sGrid').value.trim();
  const el = $('#gridHint');
  if (!site || (cur && sameGrid(cur, site.grid))) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `${icon('pin')} ${esc(site.ref)}${site.name ? ` (${esc(site.name)})` : ''} is in <b class="mono">${esc(site.grid)}</b>${cur ? `, your grid is <span class="mono">${esc(cur)}</span>` : ''}.
    <button type="button" class="sm" id="btnUseSiteGrid">Use ${esc(site.grid)}</button>`;
  $('#btnUseSiteGrid').addEventListener('click', () => { inp('#sGrid').value = site.grid; updateGridHint(); });
}
inp('#sGrid').addEventListener('input', updateGridHint);
$('#btnGps').addEventListener('click', async () => {
  const btn = $('#btnGps') as HTMLButtonElement;
  btn.disabled = true; btn.innerHTML = `${icon('pin')} …`;
  const loc = await getLocation();
  btn.disabled = false; btn.innerHTML = `${icon('pin')} GPS`;
  if (!loc) return;
  const g = latLonToGrid(loc.lat, loc.lon);
  inp('#sGrid').value = g;
  $('#gridHint').hidden = false;
  $('#gridHint').innerHTML = `${icon('pin')} ${loc.source === 'gps' ? `Location ${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)} (±${Math.round(loc.accuracy)} m)` : 'Location set by hand'} → <b class="mono">${esc(g)}</b>`;
});

// ---- Location: GPS with a retry, then a manual fallback (src/ui/location.ts) ----
const getLocation = initLocation({
  platform: () => platform, startText: () => inp('#sGrid')?.value ?? '', home: D.myLatLon,
  tileUrl: D.mappaneUi.customTiles,
});

// Callsign lookup settings
const readLookup = (): Settings['lookup'] => ({
  primary: ($('#lkPrimary') as HTMLSelectElement).value, fallback: ($('#lkFallback') as HTMLSelectElement).value,
  qrzUser: inp('#lkQrzUser').value.trim(), qrzPass: inp('#lkQrzPass').value,
  hamqthUser: inp('#lkHqUser').value.trim(), hamqthPass: inp('#lkHqPass').value, hamqthKey: inp('#lkHqKey').value.trim(),
  autoFill: inp('#lkAutoFill').checked,
});
function updateLkNote() {
  const l = readLookup();
  const used = new Set([l.primary, l.fallback]);
  ($('.lk-qrz') as HTMLElement).hidden = !used.has('qrz');
  ($('.lk-hamqth') as HTMLElement).hidden = !used.has('hamqth');
  $('#lkNote').textContent = [l.primary, l.fallback].filter((x, i, a) => x !== 'none' && a.indexOf(x) === i)
    .map((id) => { const p = PROVIDERS.find((x) => x.id === id)!; return `${p.label}: ${p.note}`; }).join(' · ');
}
['#lkPrimary', '#lkFallback'].forEach((id) => $(id).addEventListener('change', updateLkNote));
$('#btnLkTest').addEventListener('click', async () => {
  const l = readLookup();
  const call = inp('#sCall').value.trim().toUpperCase() || 'W1AW';
  $('#lkTestOut').textContent = `Looking up ${call}…`;
  clearCallbookSession();
  const res = await lookupCall(call, l.primary as Provider, 'none', { qrzUser: l.qrzUser, qrzPass: l.qrzPass, hamqthUser: l.hamqthUser, hamqthPass: l.hamqthPass, hamqthKey: l.hamqthKey }, false);
  $('#lkTestOut').textContent = res.ok
    ? `✓ ${res.info.call}: ${[res.info.name, res.info.qth, res.info.country, res.info.grid].filter(Boolean).join(' · ')} (via ${res.info.source})`
    : `✕ ${res.error}`;
});

// "Save map here": the map around where you are now, for when the signal goes (src/ui/offlineui.ts).
$('#btnMapHere').addEventListener('click', async () => {
  const btn = $('#btnMapHere') as HTMLButtonElement;
  btn.disabled = true;
  const loc = await getLocation().finally(() => { btn.disabled = false; });
  if (!loc) return;
  saveOffline(D.offlineDeps, activationLabel(D.settings) || `Near ${latLonToGrid(loc.lat, loc.lon)}`, [{ lat: loc.lat, lon: loc.lon }], new Date());
});

// "What can I activate here?" — GPS + nearby references
const dlgNear = $('#dlgNear') as HTMLDialogElement;
let nearFound: NearbyRef[] = [];
let nearGridValue = '';
const fmtNear = (m: number) => (D.settings.units === 'km'
  ? (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`)
  : (m < 1609 ? `${Math.round(m * 1.0936)} yd` : `${(m / 1609.344).toFixed(1)} mi`));
$('#btnNearMe').addEventListener('click', async () => {
  const btn = $('#btnNearMe') as HTMLButtonElement;
  btn.disabled = true; btn.innerHTML = `${icon('pin')} Getting location…`;
  const loc = await getLocation();
  if (!loc) { btn.disabled = false; btn.innerHTML = `${icon('pin')} What can I activate here?`; return; }
  const { lat, lon, accuracy } = loc;
  btn.innerHTML = `${icon('pin')} Looking up references…`;
  try { nearFound = await nearbyRefs(lat, lon, D.SIGS); }
  catch (e) { alert(`Couldn't look up nearby references (${(e as Error).message}). This needs an internet connection.`); nearFound = []; }
  btn.disabled = false; btn.innerHTML = `${icon('pin')} What can I activate here?`;
  if (!nearFound.length) { alert('No references found within 10 km.'); return; }
  nearGridValue = latLonToGrid(lat, lon);
  $('#nearWhere').textContent = loc.source === 'gps'
    ? `You're at ${lat.toFixed(5)}, ${lon.toFixed(5)} (±${Math.round(accuracy)} m), grid ${nearGridValue}.`
    : `Using the location you set (${lat.toFixed(4)}, ${lon.toFixed(4)}), grid ${nearGridValue}.`;
  $('#nearGridVal').textContent = nearGridValue;
  ($('#nearGridRow') as HTMLElement).hidden = sameGrid(inp('#sGrid').value.trim() || 'XX00', nearGridValue);
  const already = new Set(readActRows().map((a) => `${a.sig}|${a.ref}`));
  $('#nearList').innerHTML = nearFound.map((r, i) => `
    <label class="nearitem ${r.likely ? 'likely' : ''}">
      <input type="checkbox" data-near="${i}" ${r.likely || already.has(`${r.sig}|${r.ref.toUpperCase()}`) ? 'checked' : ''} />
      <span class="sb" style="--c:${D.SIG_COLORS[r.sig] ?? '#8b9bab'}">${esc(r.sig)}</span>
      <b class="mono">${esc(r.ref)}</b>
      <span class="nm">${esc(r.name)}</span>
      <span class="hint dist">${r.sig === 'Tiles' ? 'here' : fmtNear(r.distM)}</span>
      <span class="hint note">${r.likely ? '✓ ' : ''}${esc(r.note)}</span>
    </label>`).join('');
  dlgNear.showModal();
});
$('#btnUseNear').addEventListener('click', () => {
  const chosen = [...document.querySelectorAll<HTMLInputElement>('[data-near]')].filter((c) => c.checked).map((c) => nearFound[Number(c.dataset.near)]);
  if (!chosen.length) { dlgNear.close(); return; }
  renderActRows(chosen.map((r) => ({ sig: r.sig, ref: r.ref })));
  if (!($('#nearGridRow') as HTMLElement).hidden && inp('#nearGrid').checked) inp('#sGrid').value = nearGridValue;
  updateGridHint();
  dlgNear.close();
  if (D.actEditorOnActivate()) {
    if (!($('#nearGridRow') as HTMLElement).hidden && inp('#nearGrid').checked && nearGridValue && nearGridValue.toUpperCase() !== D.settings.myGrid.toUpperCase()) {
      const was = D.settings.myGrid; D.settings.myGrid = nearGridValue; D.offerGridFix?.(was);
    }
    D.applyActEdits();
    D.flash(`Activating ${chosen.map((r) => r.ref).join(', ')}`);
  } else D.flash(`Activating ${chosen.map((r) => r.ref).join(', ')} — press Save to keep it`);
});

// Activation rows in Settings — each reference is looked up so a typo shows immediately.
const refInfoHtml = (i?: RefInfo, pending = false) => {
  if (pending) return '<span class="hint">checking…</span>';
  if (!i) return '';
  if (i.status === 'found') return `<span class="refok">✓ ${esc(i.name ?? '')}</span>${i.grid && !(i.name ?? '').includes(i.grid) ? ` <span class="hint mono">${esc(i.grid)}</span>` : ''}`;
  return `<span class="${i.status === 'offline' ? 'hint' : 'refbad'}">${i.status === 'offline' ? '' : '⚠ '}${esc(i.message ?? '')}</span>`;
};
function renderActRows(rows: { sig: string; ref: string }[]) {
  if (!rows.length) { $('#actRows').innerHTML = '<p class="hint actnone">Not activating anything (hunting). Use + Add reference when you head out.</p>'; updateGridHint(); return; }
  $('#actRows').innerHTML = rows.map((a, i) => `
    <div class="actrow" data-i="${i}">
      <select class="actsig">${D.SIGS.filter((x) => !SPOT_ONLY_PROGRAMS.includes(x)).map((x) => `<option ${x === a.sig ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <input class="actref mono ${a.sig === 'Tiles' ? 'grid' : ''}" value="${esc(a.ref)}" placeholder="reference" autocapitalize="characters" autocomplete="off" spellcheck="false" list="refsug${i}" maxlength="20" />
      <datalist id="refsug${i}"></datalist>
      <button type="button" class="mini actpi" data-proginfo="${esc(a.sig)}" title="What is ${esc(a.sig)}? (references, what counts, logs)" aria-label="About ${esc(a.sig)}">ⓘ</button>
      <span class="actinfo">${a.ref ? refInfoHtml(cachedRef(a.sig, a.ref)) : ''}</span>
      <button type="button" class="mini actdel" aria-label="Remove">✕</button>
    </div>`).join('');
  document.querySelectorAll<HTMLElement>('.actrow').forEach((row) => {
    const ref = (row.querySelector('.actref') as HTMLInputElement).value;
    if (ref && cachedRef((row.querySelector('.actsig') as HTMLSelectElement).value, ref)?.status !== 'found') void checkRow(row);
  });
}
const rowTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
async function checkRow(row: HTMLElement) {
  const sig = (row.querySelector('.actsig') as HTMLSelectElement).value;
  const input = row.querySelector('.actref') as HTMLInputElement;
  const ref = input.value.trim().toUpperCase();
  const out = row.querySelector('.actinfo') as HTMLElement;
  if (ref.length < 3) { out.innerHTML = ''; return; }
  out.innerHTML = refInfoHtml(undefined, true);
  const info = await lookupRef(sig, ref);
  if (input.value.trim().toUpperCase() === ref) out.innerHTML = refInfoHtml(info); // ignore stale answers
  updateGridHint();
}
async function suggestRow(row: HTMLElement) {
  const sig = (row.querySelector('.actsig') as HTMLSelectElement).value;
  const input = row.querySelector('.actref') as HTMLInputElement;
  const prefix = input.value.trim();
  const dl = row.querySelector('datalist') as HTMLDataListElement;
  if (prefix.length < 3 || sig === 'Tiles') { dl.innerHTML = ''; return; }
  const list = await searchRefs(sig, prefix);
  dl.innerHTML = list.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
}
$('#actRows').addEventListener('input', (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('.actrow');
  if (!row) return;
  clearTimeout(rowTimers.get(row));
  rowTimers.set(row, setTimeout(() => { void checkRow(row); void suggestRow(row); }, 450));
});
$('#actRows').addEventListener('change', (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('.actrow');
  if (row) void checkRow(row);
});
const readActRows = () => [...document.querySelectorAll<HTMLElement>('.actrow')].map((r) => {
  const sig = (r.querySelector('.actsig') as HTMLSelectElement).value;
  const raw = (r.querySelector('.actref') as HTMLInputElement).value.trim();
  return { sig, ref: sig === 'Tiles' ? normGrid(raw) : raw.toUpperCase() };
}).filter((a) => a.ref);
$('#btnAddAct').addEventListener('click', () => {
  const rows = [...document.querySelectorAll<HTMLElement>('.actrow')].map((r) => ({
    sig: (r.querySelector('.actsig') as HTMLSelectElement).value, ref: (r.querySelector('.actref') as HTMLInputElement).value,
  }));
  rows.push({ sig: rows[rows.length - 1]?.sig ?? 'POTA', ref: '' });
  // The "Not activating" note isn't a row; renderActRows replaces it.
  renderActRows(rows);
  (document.querySelectorAll<HTMLInputElement>('.actref')[rows.length - 1])?.focus();
});
$('#actRows').addEventListener('click', (e) => {
  const del = (e.target as HTMLElement).closest('.actdel');
  if (del) { del.closest('.actrow')!.remove(); if (!document.querySelector('.actrow')) renderActRows([]); }
});

/** Settings → Spots & alerts → Alerts: the to-chase list, each with ✕. */
function renderChaseList() {
  const l = D.settings.chase ?? [];
  const el = $('#alChase');
  el.innerHTML = l.length ? l.map((c: import('../chase').ChaseRef) => `<span class="chip">${c.sig} <b class="mono">${c.ref.replace(/[&<>"]/g, '')}</b>${c.name ? ` ${c.name.replace(/[&<>"]/g, '')}` : ''} <button type="button" class="mini" data-unchase="${c.sig}|${c.ref}" aria-label="Take off">✕</button></span>`).join(' ') : '<i class="hint">none yet</i>';
}
$('#alChase').addEventListener('click', (e) => {
  const k = (e.target as HTMLElement).closest<HTMLElement>('[data-unchase]')?.dataset.unchase;
  if (!k) return;
  D.settings.chase = (D.settings.chase ?? []).filter((c: import('../chase').ChaseRef) => `${c.sig}|${c.ref}` !== k); save(D.settings); renderChaseList();
});

// ---- Call history file (Settings → Logging → Contest mode) ----
const callHistoryLoaded = () => loadCallHistory();
function showCh(m = callHistoryInfo()) {
  const el = document.getElementById('chInfo');
  if (el) el.textContent = m.count ? `${m.name || 'Loaded'}: ${m.count.toLocaleString()} calls` : 'None loaded';
  const rm = document.getElementById('btnChClear') as HTMLButtonElement | null; if (rm) rm.disabled = !m.count;
}
document.getElementById('btnChLoad')?.addEventListener('click', () => {
  const f = document.createElement('input');
  f.type = 'file'; f.accept = '.txt,.csv,text/plain';
  f.addEventListener('change', async () => {
    const file = f.files?.[0];
    if (!file) return;
    const m = await saveCallHistory(file.name, await file.text());
    showCh(m);
    if (!m.count) alert('No calls found in that file. A call history file has a line starting !!Order!!,Call,… naming its columns, then one line per call.');
  });
  f.click();
});
document.getElementById('btnChClear')?.addEventListener('click', () => { void clearCallHistory().then(() => showCh()); });

  return {
    applyDisplay,
    get dlg() { return dlg; },
    fillSettingsForm,
    get fmtNear() { return fmtNear; },
    get getLocation() { return getLocation; },
    openSettings,
    poText,
    get readActRows() { return readActRows; },
    renderActRows,
    resetSettingsSection,
  };
}

/** "Auto (Region 2)": which region Auto picks from the grid being typed. */
function autoRegionLabel() {
  const o = document.querySelector<HTMLOptionElement>('#sRegion option[value="0"]');
  if (!o) return;
  const r = regionOfGrid((document.getElementById('sGrid') as HTMLInputElement | null)?.value ?? '');
  o.textContent = r ? `Auto (Region ${r})` : 'Auto';
}
let regionBound = false;
function bindRegion() {
  if (regionBound) return;
  regionBound = true;
  document.getElementById('sGrid')?.addEventListener('input', autoRegionLabel);
}



