import { CONTEST_KEYS, contestCq, contestDupe, cwContestPresets, defaultContest, exchangeFor, fmtNr, modeKind, stxOf, type CwContest } from '../cwcontest';
import { expandMacro, save, type CwKeyerSettings, type OpMode, type Settings } from '../settings';
import { cwDurationMs } from '../radio/ft710';
import { isRecording, loadClip, playClip, saveClip, startRecording, stopClip, stopRecording } from '../voice';
import { icon } from './icons';
import { type Mode, type Radio, type RadioState } from '../radio/types';
import { type Keyer } from '../cwkey';
import { type initSpotsTable } from './spotstable';
import { type Sidetone } from '../cw/sidetone';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const inp = (sel: string) => $(sel) as HTMLInputElement;

/** What this part of the app uses from the rest of main.ts (read when used, so start-up order doesn't matter). */
export interface CwStripDeps {
  /** Your QSOs (the contest's dupe check and count). */
  readonly qsos: import('../log/qso').Qso[];
  /** Before CW keys the radio: stop anything else using it (FT8 left running in the background). */
  readonly beforeTx?: () => void;
  readonly cwLog: HTMLElement;
  readonly flash: (msg: string, bad?: boolean) => void;
  readonly getKeyer: () => Promise<Keyer>;
  readonly isCwStripShown: () => boolean;
  readonly keyer: Keyer | null;
  readonly keyerS: () => CwKeyerSettings;
  readonly lineKeying: () => boolean;
  readonly log: (dir: string, text: string) => void;
  readonly logQso: () => Promise<void>;
  readonly powerOk: (...a: Parameters<ReturnType<typeof initSpotsTable>['powerOk']>) => ReturnType<ReturnType<typeof initSpotsTable>['powerOk']>;
  readonly qCall: HTMLInputElement;
  readonly radio: (Radio & { stopCw?: () => void }) | null;
  readonly setOpMode: (m: OpMode) => Promise<void>;
  readonly setPtt: (on: boolean, maxMs?: number) => Promise<void>;
  readonly settings: Settings;
  readonly sidetone: Sidetone;
  readonly ssbFor: (hz: number) => Mode;
  readonly st: RadioState;
}

export function initCwStrip(D: CwStripDeps) {

let cwSeq = 0;
/** Once CW has finished (and nothing new was sent), make sure the radio has gone back to receive. */
/** After CW keyed by DTR/RTS: make sure the radio is back on receive. Not after the radio's own keyer (KM/KY): that
 *  is still sending when sendCw returns, and a TX0 then cut the message off after its first second. */
function releaseAfterCw(seq: number, lineKeyed: boolean) {
  if (!lineKeyed || D.settings.cwKey.method === 'tone') return;
  setTimeout(() => { if (seq === cwSeq) void (D.radio as { endLineKeying?: () => Promise<void> } | null)?.endLineKeying?.(); }, 1200);
}
async function sendCw(raw: string) {
  if (!(D.radio?.sendCw || D.lineKeying()) || !D.radio || !D.st.connected || !raw.trim()) return;
  D.beforeTx?.();
  if (!(await D.powerOk('CW'))) return;
  const text = expandMacro(raw, D.settings, { CALL: D.qCall.value.trim().toUpperCase(), ...contestVars() });
  if (D.cwLog.querySelector('.hint')) D.cwLog.innerHTML = '';
  const line = document.createElement('span');
  line.className = 'sent';
  line.textContent = `${text.toUpperCase()} `;
  D.cwLog.append(line);
  D.cwLog.scrollLeft = D.cwLog.scrollWidth;
  if (!D.st.mode.startsWith('CW')) D.log('err', 'Radio is not in CW mode; the keyer will not transmit.');
  const seq = ++cwSeq;
  // Local sidetone (Settings → Radio → CW keyer), for when the radio's own sidetone is off.
  const ks = D.keyerS();
  const lineKeyed = D.lineKeying();
  // Not with CW by audio tone: the sidetone would go to the same sound output (on a phone, the USB sound card is the
  // only one), so the radio transmitted two copies of the message at once, a little apart. The radio's monitor is the
  // sidetone then.
  const toneTx = lineKeyed && D.settings.cwKey.method === 'tone';
  if (ks.sidetone && !toneTx) void D.sidetone.playText(text, D.st.keySpeedWpm ?? ks.wpm, ks.tone, ks.volume);
  try {
    if (lineKeyed) {
      const k = await D.getKeyer();
      if (D.settings.cwKey.method !== 'tone') await (D.radio as { prepareLineKeying?: () => Promise<void> }).prepareLineKeying?.();
      await k.send(text, D.st.keySpeedWpm ?? D.keyerS().wpm);
    } else if (D.radio.sendCw) await D.radio.sendCw(text);
  } catch (e) { D.log('err', (e as Error).message); D.flash((e as Error).message, true); }
  finally { releaseAfterCw(seq, lineKeyed); }
}
inp('#cwText').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { void sendCw((e.target as HTMLInputElement).value); (e.target as HTMLInputElement).value = ''; }
});
$('#btnCwStop').addEventListener('click', () => {
  D.sidetone.stop();
  D.radio?.stopCw?.();
  D.keyer?.stop();
  cwSeq++;
  void (D.radio as { endLineKeying?: () => Promise<void> } | null)?.endLineKeying?.();
});
document.querySelectorAll<HTMLButtonElement>('[data-wpm]').forEach((b) =>
  b.addEventListener('click', () => {
    const w = Math.max(5, Math.min(50, (D.st.keySpeedWpm ?? D.keyerS().wpm) + Number(b.dataset.wpm)));
    D.keyerS().wpm = w; save(D.settings);
    if (D.radio?.setKeySpeed) void D.radio.setKeySpeed(w); else $('#wpm').textContent = `${w} wpm`;
  }));
/** The keys in use: the contest keys while the contest is on, your macros otherwise. */
const keys = () => (cc().on ? CONTEST_KEYS : D.settings.macros);
function renderMacros() {
  $('#macros').innerHTML = keys().map((m, i) => `<button class="sm" data-macro="${i}" title="F${i + 1}: ${esc(m.text)}">${esc(m.label)}</button>`).join('');
  document.querySelectorAll<HTMLButtonElement>('[data-macro]').forEach((b) =>
    b.addEventListener('click', () => void sendCw(keys()[Number(b.dataset.macro)].text)));
}
// ---- CW contest / run mode (cwcontest.ts) ----
const cc = (): CwContest => (D.settings.cwContest ??= defaultContest());
/** {NR} and {EXCH} in what's sent. */
function contestVars(mode = logMode()): Record<string, string> {
  if (!cc().on) return {};
  const nr = fmtNr(cc().nr);
  return { NR: nr, CQ: contestCq(cc()), EXCH: exchangeFor(expandMacro(cc().sent, D.settings, { NR: nr }), modeKind(mode)) };
}
/** The mode QSOs are being logged in (the log bar's). */
const logMode = () => (document.querySelector('#qMode') as HTMLSelectElement | null)?.value || D.st.mode || 'CW';
/** The contest bar sits in the panel in use: the CW panel, the voice keyer (SSB) or a keyboard digital mode. */
function placeContest() {
  const bar = $('#cwContest');
  const vis = (sel: string) => { const el = document.querySelector<HTMLElement>(sel); return el && !el.hidden && el.offsetParent !== null ? el : null; };
  // SSB (no panel of its own): above the log bar, while contest mode is on.
  const host = vis('#cwStrip') ?? vis('#vkStrip') ?? (document.querySelector('#wfStrip.indigi .kbdwho:not([hidden])') ? vis('#wfStrip') : null)
    ?? (cc().on && !D.settings.ft8Mode ? $('#contestHost') : $('#cwStrip'));
  const at = host.id === 'wfStrip' ? host.querySelector('.kbdwho') : null;
  let moved = false;
  if (at) { if (bar.nextElementSibling !== at) { at.before(bar); moved = true; } }
  else if (bar.parentElement !== host) { host.append(bar); moved = true; }
  if (moved) renderContest();
}
{ // Follow the panels as they open and close (their hidden attribute and the Digital screen's class).
  const mo = new MutationObserver(() => placeContest());
  for (const sel of ['#cwStrip', '#vkStrip', '#wfStrip', '#wfStrip .kbdwho', '#ft8View', '#shell']) { const el = document.querySelector(sel); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden', 'class'] }); }
}
function renderContest() {
  const c = cc();
  $('#cwContest').classList.toggle('on', c.on);
  inp('#ccOn').checked = c.on;
  { const sc = document.querySelector<HTMLInputElement>('#sContest'); if (sc) sc.checked = c.on; }
  const presets = cwContestPresets(D.settings.myState);
  const pick = $('#ccPick') as HTMLSelectElement;
  if (!pick.options.length) pick.innerHTML = `<option value="">My own contest</option>${presets.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}`;
  pick.value = presets.some((p) => p.id === c.contestId) ? c.contestId : '';
  if (document.activeElement !== inp('#ccSent')) inp('#ccSent').value = c.sent;
  if (document.activeElement !== inp('#ccNr')) inp('#ccNr').value = fmtNr(c.nr);
  if (document.activeElement !== inp('#ccCq')) inp('#ccCq').value = contestCq(c);
  // What to send now, in this mode (on SSB: what to say).
  const now = $('#ccNow');
  if (now) now.textContent = c.on ? (modeKind(logMode()) === 'phone' ? `Call: CQ ${contestCq(c)} ${(D.settings.myCall || '').toUpperCase()} · Say: ${contestVars().EXCH}` : `Send: ${contestVars().EXCH}`) : '';
  const n = D.qsos.filter((q) => q.timeOn >= c.since && (!c.contestId || q.contestId === c.contestId)).length;
  $('#ccInfo').textContent = c.on ? `${n} QSO${n === 1 ? '' : 's'} since ${c.since.slice(0, 16).replace('T', ' ')}z` : '';
  renderMacros(); checkDupe();
}
function checkDupe() {
  const call = ((document.querySelector('#qCall') as HTMLInputElement | null)?.value ?? '').trim().toUpperCase();
  const dupe = cc().on && call.length >= 3 ? contestDupe(D.qsos, cc(), call, D.st.freqHz, logMode()) : undefined;
  $('#ccDupe').hidden = !dupe;
  if (dupe) $('#ccDupe').title = `Worked ${dupe.timeOn.slice(11, 16)}z on this band (${dupe.stx ? `sent ${dupe.stx}` : ''})`;
}
// main.ts hands over the log bar after this runs: listen on the element itself.
(document.querySelector('#qCall') as HTMLInputElement).addEventListener('input', () => { if (cc().on) checkDupe(); });
document.querySelector('#sContest')?.addEventListener('change', (e) => { inp('#ccOn').checked = (e.target as HTMLInputElement).checked; inp('#ccOn').dispatchEvent(new Event('change')); });
inp('#ccOn').addEventListener('change', () => {
  const c = cc();
  c.on = inp('#ccOn').checked;
  if (c.on && !inp('#cwEsm').checked) { inp('#cwEsm').checked = true; D.settings.esm = true; } // contest = Enter sends
  save(D.settings); placeContest(); renderContest();
  document.dispatchEvent(new CustomEvent('ddd-contest'));
  const k = modeKind(logMode());
  D.flash(c.on ? (k === 'cw' ? `Contest mode: F1 CQ, F2 exchange (${contestVars().EXCH}), F3 TU; Enter sends and logs` : k === 'phone' ? `Contest mode: say ${contestVars().EXCH} (shown above the log bar); Enter logs` : `Contest mode: contest macros (CQ, Exch ${contestVars().EXCH}, TU); Enter logs`) : 'Contest mode off');
});
$('#ccPick').addEventListener('change', () => {
  const id = ($('#ccPick') as HTMLSelectElement).value, p = cwContestPresets(D.settings.myState).find((x) => x.id === id);
  const c = cc();
  c.contestId = id; c.name = p?.name ?? ''; if (p) { c.sent = p.sent; c.cq = p.cq; }
  save(D.settings); renderContest();
});
inp('#ccSent').addEventListener('change', () => { cc().sent = inp('#ccSent').value.trim() || '5NN {NR}'; save(D.settings); renderContest(); });
inp('#ccCq').addEventListener('change', () => { cc().cq = inp('#ccCq').value.trim().toUpperCase().replace(/^CQ\s+/, '') || 'TEST'; save(D.settings); renderContest(); });
inp('#ccNr').addEventListener('change', () => { cc().nr = Math.max(1, parseInt(inp('#ccNr').value, 10) || 1); save(D.settings); renderContest(); });
$('#ccRestart').addEventListener('click', () => {
  if (!confirm('Start again: serial numbers from 001, and dupes counted from now?')) return;
  Object.assign(cc(), { nr: 1, since: new Date().toISOString() }); save(D.settings); renderContest();
});
/** For the QSO being logged: the exchanges and the contest (and the serial moves on once it's logged). */
function contestFields(): { stx: string; srx?: string; contestId?: string } | null {
  if (!cc().on) return null;
  const v = contestVars();
  return { stx: stxOf(v.EXCH), srx: inp('#ccRcvd').value.trim().toUpperCase() || undefined, contestId: cc().contestId || undefined };
}
function contestLogged() {
  if (!cc().on) return;
  cc().nr++; inp('#ccRcvd').value = ''; save(D.settings); renderContest();
  document.dispatchEvent(new CustomEvent('ddd-contest'));
}
setTimeout(placeContest, 0); // after main.ts has its QSOs and radio state
(document.querySelector('#qMode') as HTMLSelectElement).addEventListener('change', () => { if (cc().on) renderContest(); });
// ---- CW "Enter sends message" (ESM), F-keys and repeating CQ ----
inp('#cwEsm').checked = D.settings.esm;
inp('#cwEsm').addEventListener('change', () => { D.settings.esm = inp('#cwEsm').checked; save(D.settings); });
inp('#cwRepSec').value = String(D.settings.cwRepeatSec);
inp('#cwRepSec').addEventListener('change', () => { D.settings.cwRepeatSec = Math.max(5, Number(inp('#cwRepSec').value) || 20); inp('#cwRepSec').value = String(D.settings.cwRepeatSec); save(D.settings); });
const cwReady = () => !!(D.radio?.sendCw || (D.radio && D.lineKeying())) && D.st.connected && D.st.mode.startsWith('CW');
const macroFor = (label: string, idx: number) => keys().find((m) => m.label.toUpperCase() === label) ?? keys()[idx];
let esmSentTo = '';
/** Enter in the log bar with ESM on: CQ when the call is empty, exchange once a call is typed, then TU + log. */
function esmEnter(): boolean {
  if (!D.settings.esm || !cwReady()) return false;
  const call = D.qCall.value.trim().toUpperCase();
  stopRepeat();
  if (!call) { const m = macroFor('CQ', 0); if (m) void sendCw(m.text); return true; }
  if (esmSentTo !== call) {
    const m = macroFor('EXCH', 1);
    if (m) void sendCw(m.text.includes('{CALL}') ? m.text : `{CALL} ${m.text}`);
    esmSentTo = call;
    return true;
  }
  const m = macroFor('TU', 2);
  if (m) void sendCw(m.text);
  esmSentTo = '';
  void D.logQso();
  return true;
}
document.addEventListener('keydown', (e) => {
  const n = /^F([1-8])$/.exec(e.key);
  if (!n) return;
  // Never from behind an open window (CW practice above all, which must never key the radio).
  if (document.querySelector('dialog[open]')) return;
  if (cwReady() && keys()[Number(n[1]) - 1]) { e.preventDefault(); stopRepeat(); void sendCw(keys()[Number(n[1]) - 1].text); }
  else if (VOICE_KEYER && vkReady() && Number(n[1]) <= 5) { e.preventDefault(); stopRepeat(); void vkPlay(Number(n[1])); }
});

// Repeating CQ (CW macro 1 or voice message 1) until the operator types a call or presses Stop.
let repTimer: ReturnType<typeof setTimeout> | null = null;
function stopRepeat() {
  if (repTimer) clearTimeout(repTimer);
  repTimer = null;
  inp('#cwRep').checked = false; inp('#vkRep').checked = false;
}
function startRepeat(kind: 'cw' | 'voice') {
  if (repTimer) clearTimeout(repTimer);
  const once = async () => {
    let durMs = 0;
    if (kind === 'cw') {
      const m = D.settings.macros[0];
      if (!m || !cwReady()) { stopRepeat(); return; }
      const text = expandMacro(m.text, D.settings, { CALL: '' });
      durMs = cwDurationMs(text, D.st.keySpeedWpm ?? 20);
      void sendCw(m.text);
    } else {
      if (!vkReady()) { stopRepeat(); return; }
      durMs = ((await vkPlay(1)) ?? 0) * 1000;
    }
    const every = (kind === 'cw' ? D.settings.cwRepeatSec : D.settings.vk.repeatSec) * 1000;
    repTimer = setTimeout(() => void once(), Math.max(every, durMs + 2500));
  };
  void once();
}
inp('#cwRep').addEventListener('change', () => (inp('#cwRep').checked ? startRepeat('cw') : stopRepeat()));
queueMicrotask(() => D.qCall.addEventListener('input', () => { if (repTimer && D.qCall.value.trim()) stopRepeat(); }));
$('#btnCwStop').addEventListener('click', () => stopRepeat());

// ---- Voice keyer: the radio's own voice memories (FT-710 DVS) or clips recorded here ----
const vkSource = (): 'dvs' | 'clips' => (D.settings.vk.source === 'auto' ? (D.radio?.playVoice ? 'dvs' : 'clips') : D.settings.vk.source === 'dvs' && D.radio?.playVoice ? 'dvs' : 'clips');
const vkReady = () => D.st.connected && !!D.radio && ['LSB', 'USB', 'AM', 'FM'].includes(D.st.mode);
const clipLoaded = new Set<number>();
async function refreshClips() {
  clipLoaded.clear();
  for (let i = 1; i <= 5; i++) if (await loadClip(i).catch(() => undefined)) clipLoaded.add(i);
  renderVk();
}
let vkArmRec = false;
let vkRecSlot = 0;
function renderVk() {
  const src = vkSource();
  $('#vkBtns').innerHTML = D.settings.vk.labels.slice(0, 5).map((l, i) => {
    const n = i + 1;
    const empty = src === 'clips' && !clipLoaded.has(n);
    return `<button class="sm ${vkRecSlot === n ? 'on' : ''} ${empty ? 'empty' : ''}" data-vk="${n}" title="F${n}${empty ? ' — nothing recorded yet' : ''}">${n} ${esc(l || `Msg ${n}`)}</button>`;
  }).join('');
  ($('#vkRec') as HTMLElement).hidden = src !== 'clips';
  $('#vkRec').innerHTML = vkRecSlot ? `${icon('stop')} Stop recording` : vkArmRec ? 'Pick a slot…' : `${icon('rec')} Rec`;
  $('#vkRec').classList.toggle('on', vkArmRec || !!vkRecSlot);
  $('#vkRepName').textContent = D.settings.vk.labels[0] || 'msg 1';
  $('#vkNote').textContent = src === 'dvs'
    ? 'Plays the radio\'s voice memories (record them on the radio: DVS → REC).'
    : vkRecSlot ? `Recording ${vkRecSlot}… speak now, then press Stop.` : vkArmRec ? 'Now press the slot to record into.' : '';
}
async function vkPlay(n: number): Promise<number | null> {
  if (!D.radio || !D.st.connected) { D.flash('Connect the radio first', true); return null; }
  if (vkSource() === 'dvs') { await D.radio.playVoice!(n).catch((e) => D.log('err', e.message)); return null; }
  D.beforeTx?.();
  const blob = await loadClip(n);
  if (!blob) { D.flash(`Nothing recorded in voice slot ${n} — press ● Rec, then ${n}`, true); return null; }
  await D.setPtt(true);
  await new Promise((r) => setTimeout(r, 150));
  try {
    return await playClip(blob, D.settings.ft8.output, D.settings.vk.level, () => setTimeout(() => void D.setPtt(false), 150));
  } catch (e) { void D.setPtt(false); D.flash(`Couldn't play the clip: ${(e as Error).message}`, true); return null; }
}
$('#vkBtns').addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-vk]');
  if (!b) return;
  const n = Number(b.dataset.vk);
  if (vkArmRec) {
    vkArmRec = false;
    try { await startRecording(); vkRecSlot = n; } catch (err) { D.flash(`Microphone: ${(err as Error).message}`, true); }
    renderVk();
    return;
  }
  stopRepeat();
  void vkPlay(n);
});
$('#vkRec').addEventListener('click', async () => {
  if (vkRecSlot) {
    const blob = await stopRecording();
    if (blob && blob.size) { await saveClip(vkRecSlot, blob); clipLoaded.add(vkRecSlot); D.flash(`Saved voice message ${vkRecSlot}`); }
    vkRecSlot = 0;
  } else vkArmRec = !vkArmRec;
  renderVk();
});
$('#vkStop').addEventListener('click', () => {
  stopRepeat();
  stopClip();
  if (vkSource() === 'dvs') void D.radio?.stopVoice?.();
  if (D.st.tx) void D.setPtt(false);
});
inp('#vkRepSec').value = String(D.settings.vk.repeatSec);
inp('#vkRepSec').addEventListener('change', () => { D.settings.vk.repeatSec = Math.max(5, Number(inp('#vkRepSec').value) || 15); inp('#vkRepSec').value = String(D.settings.vk.repeatSec); save(D.settings); });
inp('#vkRep').addEventListener('change', () => (inp('#vkRep').checked ? startRepeat('voice') : stopRepeat()));
let vkManual: boolean | null = null;
$('#btnVkToggle').addEventListener('click', () => { vkManual = ($('#vkStrip') as HTMLElement).hidden === true; updateVkStrip(); });
/** The voice keyer is switched off for now (it may come back); its code stays. */
const VOICE_KEYER = false;
function updateVkStrip() {
  const show = VOICE_KEYER && (vkManual ?? vkReady());
  const was = ($('#vkStrip') as HTMLElement).hidden;
  ($('#vkStrip') as HTMLElement).hidden = !show;
  $('#btnVkToggle').classList.toggle('on', show);
  if (show && was) renderVk();
}
void refreshClips();
void isRecording;

let cwManual: boolean | null = D.settings.opMode === 'cw' && !D.settings.ft8Mode; // the CW panel: on in CW (the SSB / CW / Digital menu)
/** Whether this radio can send CW from the keyboard (CAT CW or a keying line). */
let cwCanSend = true;
const rigAutoS = () => D.settings.rigAuto ?? { cwrLow: true, moveSegment: true };
/** CW or CW-R for this band and radio: CW-R on the LSB bands when the radio has it (setting), else CW. */
function cwFor(hz: number, r: Radio): Mode {
  return rigAutoS().cwrLow !== false && r.caps.modes.includes('CW-R') && D.ssbFor(hz) === 'LSB' ? 'CW-R' : 'CW';
}
$('#btnCwToggle').addEventListener('click', () => void D.setOpMode(D.isCwStripShown() ? 'ssb' : 'cw'));

/**
 * A menu where picking the entry that's already selected still does something (tune again: the radio may have
 * moved). Browsers send no change event for that, so the menu is blank while it's open, and puts the entry back
 * if nothing was picked.
 */
function pickAgain(sel: HTMLSelectElement) {
  let prev = '', t: ReturnType<typeof setTimeout> | undefined;
  const end = () => { clearTimeout(t); if (!sel.dataset.picking) return; delete sel.dataset.picking; if (sel.value === '') sel.value = prev; };
  sel.addEventListener('mousedown', () => {
    if (sel.dataset.picking || !sel.value || ![...sel.options].some((o) => o.value === '')) return;
    prev = sel.value; sel.dataset.picking = '1'; sel.value = '';
    t = setTimeout(end, 8000);
  });
  sel.addEventListener('change', () => { clearTimeout(t); delete sel.dataset.picking; }, true);
  sel.addEventListener('blur', end);
  sel.addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Tab') end(); });
}
pickAgain($('#rigBand') as HTMLSelectElement);

  return {
    get cwCanSend() { return cwCanSend; }, set cwCanSend(v: typeof cwCanSend) { cwCanSend = v; },
    cwFor,
    get cwManual() { return cwManual; }, set cwManual(v: typeof cwManual) { cwManual = v; },
    esmEnter,
    contestFields,
    contestLogged,
    get esmSentTo() { return esmSentTo; }, set esmSentTo(v: typeof esmSentTo) { esmSentTo = v; },
    pickAgain,
    renderMacros,
    renderVk,
    get rigAutoS() { return rigAutoS; },
    stopRepeat,
    updateVkStrip,
  };
}
