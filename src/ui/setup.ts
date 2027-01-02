// First-run setup: callsign and grid, radio, audio devices, then a short "what next". Shown the first time the
// app opens without a callsign; "Run setup again" (bottom of Settings) brings it back.
import { KENWOOD_MODELS } from '../radio/kenwood';
import { listAudioDevices, guessRadioDevice } from '../ft8/engine';
import { YAESU_MODELS } from '../radio/yaesu-models';
import { XIEGU_MODELS } from '../radio/g90';
import { icon } from './icons';
import { RIG_MODELS_SORTED, rigInfo, type RigModel, type Settings } from '../settings';
import { defaultRigAuto, seedPower, type RigAutoSettings } from '../rigauto';

export interface SetupDeps {
  settings: () => Settings;
  save: () => void;
  /** Settings changed: apply them (audio, rig profile, labels). */
  applied: () => void;
  /** Location → grid, or null (the app's own GPS-with-fallback). */
  gridFromLocation: () => Promise<string | null>;
  /** Find my radio: ask each serial port which radio is there. */
  findRadio?: (note: (s: string) => void, ft817?: boolean) => Promise<{ rig: RigModel; baud: number; stopBits: 1 | 2; civAddr?: number; port: { key: string; label: string } | null } | null>;
}

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const CALL_RE = /^[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z](\/[A-Z0-9]{1,4})?$|^[A-Z0-9]{1,4}\/[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z]$/;
const GRID_RE = /^[A-R]{2}[0-9]{2}([A-X]{2})?$/i;

const ICOM_NOTE = 'One USB cable gives CAT (CI-V) and a sound card. In the radio\'s menu set CI-V USB Baud Rate to Auto (or match the baud here), CI-V USB Echo Back off, and DATA MOD to USB for FT8.';
export const FT817_NOTE = 'CAT cable to the ACC (FT-817/818) or CAT jack (FT-857/897); set CAT RATE in the menu to match (38400 is quickest). No USB sound card: FT8 needs an audio interface on the DATA jack, with DIG mode set to USER-U in the menu. Power is set on the radio, not over CAT.';
const RADIO_NOTES: Record<RigModel, string> = {
  ft891: YAESU_MODELS.ft891.note, ft991: YAESU_MODELS.ft991.note, ftdx10: YAESU_MODELS.ftdx10.note, ftdx101d: YAESU_MODELS.ftdx101d.note,
  ftdx101mp: YAESU_MODELS.ftdx101mp.note, ftx1: YAESU_MODELS.ftx1.note,
  ft817: FT817_NOTE, ft857: FT817_NOTE, ft897: FT817_NOTE,
  ts480: KENWOOD_MODELS.ts480.note, ts590: KENWOOD_MODELS.ts590.note, ts890: KENWOOD_MODELS.ts890.note, ts990: KENWOOD_MODELS.ts990.note,
  kx2: KENWOOD_MODELS.kx2.note, kx3: KENWOOD_MODELS.kx3.note, k3: KENWOOD_MODELS.k3.note, k4: KENWOOD_MODELS.k4.note,
  x6100: XIEGU_MODELS.x6100.note, x6200: XIEGU_MODELS.x6200.note, g106: XIEGU_MODELS.g106.note, x5105: XIEGU_MODELS.x5105.note,
  ft710: 'Use the Enhanced COM port for CAT, and set the radio\'s CAT-1 RATE to 38400. For FT8 and the other data modes set DATA MOD SOURCE to USB (rear).',
  g90: 'CAT goes to the COMM port (CI-V 0x70, 19200 baud). FT8 and the other data modes need an audio interface such as a Digirig. Turn the radio on before pressing Connect.',
  qmx: 'One USB cable gives CAT and a sound card. Power follows the supply voltage.',
  uvk5cec: 'FT8 with KD8CEC\'s CEC firmware (0.3Q or later), through an AIOC: its serial port for the radio, its sound card for receive. On the radio, turn DIG.M on in the menu and long-press MENU to open its FT8 screen. The radio makes the FT8 signal itself; set its power on the radio.',
  manual: 'For a radio DitDahDeck can\'t control: give it a name and its bands, modes and power in Settings → Radio. You set the radio to match the frequency DitDahDeck shows.',
  ic7300: ICOM_NOTE, ic705: ICOM_NOTE, ic7610: ICOM_NOTE, ic9700: ICOM_NOTE, ic7100: ICOM_NOTE,
  rigctld: 'Run Hamlib\'s rigctld for your radio (on this computer or another one on the network), then enter its address and port (4532) in Settings → Radio. Audio comes from the radio\'s USB sound card or an interface on this device.',
  flex: 'DitDahDeck talks to the radio over your network (its own API, port 4992): enter the radio\'s address in Settings → Radio (SmartSDR shows it). Open a slice in SmartSDR or on the radio first. Audio isn\'t carried by the API: use SmartSDR\'s DAX audio (Windows) or an interface on the radio\'s rear audio jacks.',
  flrig: 'Run FLRig for your radio with XML-RPC on (port 12345), then enter its address in Settings → Radio. Audio comes from the radio\'s USB sound card or an interface on this device.',
  trusdx: 'CAT over its USB port at 115200 baud (38400 on firmware before 2.00t). It has no sound card: for FT8 and the other data modes connect its audio jacks to the computer (or an interface such as a Digirig). Power follows the supply voltage.',
};

export function initSetup(d: SetupDeps) {
  let found: Awaited<ReturnType<NonNullable<SetupDeps['findRadio']>>> = null;
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgSetup';
  dlg.className = 'wide setup';
  document.body.append(dlg);
  let step = 0;
  let audio: { inputs: { id: string; label: string }[]; outputs: { id: string; label: string }[] } | null = null;

  const S = d.settings;
  const steps = ['Your station', 'Your radio', 'Radio audio', 'Ready'];

  async function render() {
    const s = S();
    const head = `<h2 style="margin-top:0">Welcome to DitDahDeck</h2>
      <ol class="setupsteps">${steps.map((t, i) => `<li class="${i === step ? 'on' : i < step ? 'done' : ''}">${t}</li>`).join('')}</ol>`;
    let body = '';
    if (step === 0) {
      body = `<p>Your callsign and grid go in spots, FT8 messages, log files and uploads.</p>
        <div class="row"><label class="grow">Callsign <input id="suCall" class="mono" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(s.myCall)}" /></label>
        <label style="width:110px">State <input id="suState" maxlength="2" autocapitalize="characters" value="${esc(s.myState)}" /></label></div>
        <div class="row"><label class="grow">First name (optional, for macros) <input id="suName" autocomplete="given-name" value="${esc(s.myName ?? '')}" /></label></div>
        <div class="row"><label class="grow">Grid square <input id="suGrid" class="mono" maxlength="6" value="${esc(s.myGrid)}" placeholder="DM43" /></label>
        <button type="button" class="sm" id="suGps">${icon('pin')} From my location</button></div>
        <p class="hint" id="suErr"></p>`;
    } else if (step === 1) {
      body = `<p>Which radio? You can add more later (Settings → Radio → Radio profile).</p>
        ${d.findRadio ? '<div class="row findrow"><button type="button" class="sm" id="suFind">Find my radio</button><label class="hint inl" title="Only if you have one: they act on any 5 bytes they receive, so looking for them is a small risk for other radios"><input type="checkbox" id="suFind817" /> FT-817/857/897</label><p class="hint grow" id="suFindNote">Plug in and turn on the radio, then let DitDahDeck work it out.</p></div>' : ''}
        <div class="setupradios">${RIG_MODELS_SORTED.map((r) => `<label><input type="radio" name="suRig" value="${r.id}" ${s.rig === r.id ? 'checked' : ''}/> ${esc(r.label)}</label>`).join('')}</div>
        <p class="hint" id="suRigNote">${esc(RADIO_NOTES[s.rig])}</p>`;
    } else if (step === 2) {
      body = `<p>FT8, the CW decoder and the other digital modes listen to the radio's USB sound card and send audio back to it.</p>
        <div id="suAudio"><p class="hint">Looking for audio devices…</p></div>`;
    } else {
      body = `<p>All set. Next:</p>
        <ul class="setupnext">
          <li>Plug in the radio and press <b>Connect</b> at the top left.</li>
          <li>Tap a spot to tune to it and fill in the log bar. Press <b>Log</b> to log.</li>
          <li>Activating? Open the <b>Activate</b> page and add your references under <b>What I'm activating</b>.</li>
          <li>On the <b>Digital</b> screen, press <b>Test TX</b> once to check your audio level and power before your first FT8 QSO.</li>
          <li>The <a href="https://github.com/ivanemoore/ditdahdeck/blob/main/docs/HOWTO.md" target="_blank" rel="noopener">How-To guide</a> walks through everything with screenshots (also linked at the bottom of Settings).</li>
        </ul>`;
    }
    dlg.innerHTML = `<form method="dialog">${head}${body}
      <div class="row" style="justify-content:flex-end;margin-top:14px">
        <button type="button" class="sm" id="suSkip">${step === steps.length - 1 ? '' : 'Skip setup'}</button>
        <span class="spacer"></span>
        ${step ? '<button type="button" class="sm" id="suBack">Back</button>' : ''}
        <button type="button" class="primary" id="suNext">${step === steps.length - 1 ? 'Start' : 'Next'}</button>
      </div></form>`;
    const q = <T extends HTMLElement>(id: string) => dlg.querySelector<T>(`#${id}`)!;
    if (step === steps.length - 1) q('suSkip').hidden = true;
    q('suSkip').addEventListener('click', () => finish());
    dlg.querySelector('#suBack')?.addEventListener('click', () => { step--; void render(); });
    q('suNext').addEventListener('click', () => void next());
    if (step === 0) {
      q('suGps').addEventListener('click', async () => {
        const b = q<HTMLButtonElement>('suGps'); b.disabled = true;
        const g = await d.gridFromLocation(); b.disabled = false;
        if (g) q<HTMLInputElement>('suGrid').value = g;
      });
      setTimeout(() => q<HTMLInputElement>('suCall').focus(), 50);
    }
    if (step === 1) {
      dlg.querySelectorAll<HTMLInputElement>('input[name=suRig]').forEach((r) => r.addEventListener('change', () => { q('suRigNote').textContent = RADIO_NOTES[r.value as RigModel]; found = null; }));
      dlg.querySelector<HTMLInputElement>('input[name=suRig]:checked')?.closest('label')?.scrollIntoView({ block: 'nearest' });
      q('suFind')?.addEventListener('click', async () => {
        const b = q<HTMLButtonElement>('suFind')!; b.disabled = true;
        const f = await d.findRadio!((t) => { q('suFindNote').textContent = t; }, !!q<HTMLInputElement>('suFind817')?.checked);
        b.disabled = false;
        if (!f) return;
        const r = dlg.querySelector<HTMLInputElement>(`input[name=suRig][value="${f.rig}"]`);
        if (r) { r.checked = true; r.scrollIntoView({ block: 'nearest' }); q('suRigNote').textContent = RADIO_NOTES[f.rig]; }
        found = f;
      });
    }
    if (step === 2) await renderAudio();
  }

  async function renderAudio() {
    const box = dlg.querySelector<HTMLElement>('#suAudio')!;
    try {
      if (!audio) {
        // Labels only appear once the microphone permission is granted.
        const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
        tmp.getTracks().forEach((t) => t.stop());
        audio = await listAudioDevices();
      }
    } catch (e) {
      box.innerHTML = `<p class="hint bad">Couldn't list audio devices: ${esc((e as Error).message)}. You can pick them later in Settings → Radio.</p>`;
      return;
    }
    const s = S();
    const inSel = s.ft8.input || guessRadioDevice(audio.inputs, s.rig) || '';
    const outSel = s.ft8.output || guessRadioDevice(audio.outputs, s.rig) || '';
    const opts = (list: { id: string; label: string }[], sel: string) => `<option value="">System default</option>${list.map((x) => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}`;
    box.innerHTML = `<div class="row"><label class="grow">Audio from the radio <select id="suIn">${opts(audio.inputs, inSel)}</select></label></div>
      <div class="row"><label class="grow">Audio to the radio <select id="suOut">${opts(audio.outputs, outSel)}</select></label></div>
      <p class="hint">Usually "USB Audio CODEC" or the radio's name. ${inSel ? 'DitDahDeck picked the likely one.' : 'Plug the radio in and press Back then Next to look again.'}</p>`;
  }

  async function next() {
    const s = S();
    const q = <T extends HTMLElement>(id: string) => dlg.querySelector<T>(`#${id}`);
    if (step === 0) {
      const call = q<HTMLInputElement>('suCall')!.value.trim().toUpperCase();
      const grid = q<HTMLInputElement>('suGrid')!.value.trim();
      if (!CALL_RE.test(call)) { q('suErr')!.textContent = 'That doesn\'t look like a callsign.'; return; }
      if (grid && !GRID_RE.test(grid)) { q('suErr')!.textContent = 'A grid square looks like DM43 or DM43cf.'; return; }
      s.myCall = call;
      s.myState = q<HTMLInputElement>('suState')!.value.trim().toUpperCase();
      s.myName = q<HTMLInputElement>('suName')?.value.trim() || s.myName;
      if (grid) s.myGrid = grid.slice(0, 4).toUpperCase() + grid.slice(4).toLowerCase();
    } else if (step === 1) {
      const r = dlg.querySelector<HTMLInputElement>('input[name=suRig]:checked');
      if (r) {
        const info = rigInfo(r.value as RigModel); s.rig = info.id; s.baudRate = info.baud; s.stopBits = info.stopBits;
        if (found && found.rig === info.id) {
          s.baudRate = found.baud; s.stopBits = found.stopBits;
          if (found.civAddr !== undefined) s.civAddr = found.civAddr;
          if (found.port) s.catPort = { mode: 'fixed', key: found.port.key, label: found.port.label };
        }
        // Start with the recommended power for each mode (Settings → Radio → Automation).
        const ra = (s as typeof s & { rigAuto?: RigAutoSettings }).rigAuto ?? defaultRigAuto();
        if (seedPower(ra, info.id)) (s as typeof s & { rigAuto?: RigAutoSettings }).rigAuto = ra;
      }
    } else if (step === 2) {
      const i = q<HTMLSelectElement>('suIn'), o = q<HTMLSelectElement>('suOut');
      if (i) s.ft8.input = i.value;
      if (o) s.ft8.output = o.value;
    } else { finish(); return; }
    d.save(); d.applied();
    step++;
    await render();
  }

  function finish() {
    S().setupDone = true; d.save(); d.applied();
    dlg.close();
  }

  return {
    open() { step = 0; audio = null; void render(); dlg.showModal(); },
    /** Show it on first run (no callsign yet and never finished or skipped). */
    maybeFirstRun() { if (!S().setupDone && !S().myCall) this.open(); },
  };
}
