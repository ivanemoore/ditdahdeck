// Desktop integration: the Mac app's menu bar, Dock, notifications, menu bar mini view, quit/sleep safety and
// first-run checks (electron/main.cjs is the other half), plus keyboard shortcuts, dropping ADIF files on the window,
// and the About and Keyboard Shortcuts windows, which every version has.
import { markAppClosing } from './audiorate';
import { platform } from './platform';

export interface DesktopDeps {
  /** Stop all transmitting: PTT off, FT8/CW/voice stopped. */
  unkeyAll: () => Promise<void> | void;
  /** What the window title, Dock badge and menu bar mini view show. */
  status: () => { connected: boolean; transmitting: boolean; decoding: boolean; freqHz: number; mode: string; activating: string; count: number; canSpot: boolean };
  /** Menu and shortcut actions (see ACTIONS). Returns false if the action isn't available right now. */
  act: (action: string) => boolean | void;
  importAdif: (name: string, text: string) => void;
  tuneSpot: (id: string) => void;
  showSpot: (id: string) => void;
  version: string;
  flash: (msg: string, warn?: boolean) => void;
  menuBarOn: () => boolean;
  openDiagnostics: () => void;
  /** Shortcuts you changed (action → keys, as in SHORTCUTS), and saving them. */
  keys?: () => Record<string, string> | undefined;
  saveKeys?: (m: Record<string, string>) => void;
}

const isMac = /Mac|iPhone|iPad/.test(navigator.platform) || /Mac OS/.test(navigator.userAgent);
export const MOD = isMac ? '⌘' : 'Ctrl+';

/** Shortcut, action, what it does. In the Mac app the menu bar owns these; elsewhere the page listens itself. */
export const SHORTCUTS: [string, string, string][] = [
  ['L', 'focus-call', 'Go to the call box'],
  ['Enter', 'log', 'Log the QSO'],
  ['Shift+S', 'spotme', 'Spot me'],
  ['K', 'connect', 'Connect / disconnect the radio'],
  ['.', 'unkey', 'Stop transmitting (everything)'],
  ['G', 'keypad', 'Type a frequency'],
  [']', 'band-up', 'Band up'],
  ['[', 'band-down', 'Band down'],
  ['↓', 'next-spot', 'Next spot (tunes to it)'],
  ['↑', 'prev-spot', 'Previous spot'],
  ['F', 'find', 'Find a call or reference'],
  ['1', 'view-spots', 'Spots'],
  ['2', 'view-map', 'Map'],
  ['3', 'view-log', 'Logbook'],
  ['4', 'view-cal', 'Calendar'],
  ['5', 'view-wf', 'Waterfall'],
  ['6', 'view-act', 'Activate'],
  ['7', 'view-digi', 'Digital'],
  ['8', 'view-ssb', 'SSB'],
  ['9', 'view-cw', 'CW'],
  ['I', 'import', 'Import ADIF'],
  ['E', 'export', 'Export ADIF'],
  ['Shift+E', 'cabrillo', 'Export Cabrillo'],
  ['Shift+A', 'actfiles', 'Activation log files'],
  [',', 'settings', 'Settings'],
  ['Z', 'undo', 'Undo the last change to the log'],
  ['/', 'shortcuts', 'This list'],
];
const KEYNAME: Record<string, string> = { '↓': 'ArrowDown', '↑': 'ArrowUp', Enter: 'Enter' };
/** The ones you can change (the rest are standard, like ⌘, for Settings and ⌘Z for undo). */
export const CHANGEABLE = new Set(['focus-call', 'log', 'spotme', 'connect', 'unkey', 'keypad', 'band-up', 'band-down', 'next-spot', 'prev-spot', 'find']);
/** Keys the system or text editing needs: never offered. */
const RESERVED = new Set(['C', 'V', 'X', 'A', 'Q', 'W', 'H', 'M', 'N', 'T', 'R', 'P', 'S', 'O', 'Shift+Z']);
/** The shortcuts with your changes. */
export function effectiveShortcuts(over: Record<string, string> | undefined): [string, string, string][] {
  return SHORTCUTS.map(([k, a, w]) => [CHANGEABLE.has(a) && over?.[a] ? over[a] : k, a, w]);
}
/** A key press as SHORTCUTS writes it ("L", "Shift+S", "↓"), or null when it can't be a shortcut. */
export function keysOf(e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'metaKey' | 'ctrlKey' | 'altKey'>): string | null {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return null;
  const k = e.key === 'ArrowDown' ? '↓' : e.key === 'ArrowUp' ? '↑' : e.key === 'Enter' ? 'Enter' : e.key.length === 1 ? e.key.toUpperCase() : null;
  if (!k || k === ' ') return null;
  if (e.shiftKey) return /^[A-Z]$/.test(k) ? `Shift+${k}` : null;
  return k;
}
/** Why these keys can't be used for this action (taken or reserved), or null. */
export function keysProblem(keys: string, action: string, over: Record<string, string> | undefined): string | null {
  if (RESERVED.has(keys)) return 'that one is kept for the system or for editing text';
  const taken = effectiveShortcuts(over).find(([k, a]) => k === keys && a !== action);
  return taken ? `already used for “${taken[2]}”` : null;
}

export function initDesktop(d: DesktopDeps) {
  const nat = platform === 'electron' ? window.ditdahdeckNative : undefined;

  // ---- Keyboard shortcuts (the Mac app's menu bar handles them there) ----
  if (!nat?.onMenu) {
    document.addEventListener('keydown', (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      for (const [keys, action] of effectiveShortcuts(d.keys?.())) {
        if (action === 'undo') continue;   // ⌘Z is handled where the log's undo lives
        const shift = keys.startsWith('Shift+'), k = shift ? keys.slice(6) : keys;
        const want = KEYNAME[k] ?? k;
        if (e.shiftKey !== shift) continue;
        if (e.key.toLowerCase() !== want.toLowerCase() && e.key !== want) continue;
        // Leave text editing shortcuts alone inside boxes (except the ones that only make sense there).
        const inBox = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]');
        if (inBox && ['find', 'import', 'export'].includes(action)) continue;
        if (d.act(action) !== false) e.preventDefault();
        return;
      }
    });
  }

  // ---- Drop ADIF files anywhere on the window ----
  let dragDepth = 0;
  const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  document.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; dragDepth++; document.body.classList.add('dropping'); });
  document.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dropping'); } });
  document.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  document.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0; document.body.classList.remove('dropping');
    const files = [...(e.dataTransfer?.files ?? [])];
    const adif = files.filter((f) => /\.(adi|adif)$/i.test(f.name));
    if (!adif.length) { d.flash('Drop an ADIF log (.adi or .adif) to import it', true); return; }
    for (const f of adif) d.importAdif(f.name, await f.text());
  });

  // ---- About and Keyboard Shortcuts windows ----
  function dialog(id: string, html: string) {
    let dlg = document.getElementById(id) as HTMLDialogElement | null;
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = id; dlg.className = 'deskdlg'; document.body.append(dlg); }
    dlg.innerHTML = `<form method="dialog">${html}<div class="row"><span class="grow"></span><button value="ok" class="primary">Close</button></div></form>`;
    dlg.showModal();
  }
  function about() {
    dialog('dlgAbout', `<div class="aboutbox"><img src="./icon.svg" alt="" width="72" height="72" />
      <div><h2>DitDahDeck</h2><p>Version ${d.version}${platform === 'electron' ? ` for ${desktopOsName()}` : platform === 'android' ? ' for Android' : ''}</p>
      <p class="hint">CAT control, spots, logging, digital modes and CW for portable and home operating.</p></div></div>
      <p>© ${new Date().getFullYear() > 2026 ? `2026–${new Date().getFullYear()}` : 2026} Ivan Moore (K7STY). Free software under the <b>GNU General Public License v3</b>: you may use, share and change it under its terms. The source is at <a href="https://github.com/ivanemoore/ditdahdeck" target="_blank" rel="noopener">github.com/ivanemoore/ditdahdeck</a>.</p>
      <h4>With thanks to</h4>
      <ul class="credits">
        <li><b>WSJT-X</b> (Joe Taylor K1JT, Steve Franke K9AN and the WSJT team): the FT8/FT4 and WSPR algorithms DitDahDeck's decoders are derived from (GPL).</li>
        <li><b>OpenStreetMap</b> contributors (map data, ODbL) and <b>Leaflet</b> (maps).</li>
        <li><b>Spothole</b>, <b>POTA</b>, <b>SOTA</b>, <b>WWFF</b> and the other programs for spots and reference data.</li>
        <li><b>N0NBH</b> (HamQSL) for band conditions, <b>CelesTrak</b> for satellite orbits, the <b>FCC</b> for the US licence database.</li>
        <li><b>fldigi</b> for the descriptions of the keyboard modes, and everyone who reported bugs and tested.</li>
      </ul>`);
  }
  const show = (k: string) => `${MOD}${k.replace('Shift+', isMac ? '⇧' : 'Shift+')}`;
  /** Keys that work without ⌘/Ctrl, and the mouse and touch gestures. */
  const OTHER: [string, string][] = [
    ['↑ ↓', 'Tune up / down by the step (outside a text box)'], ['← →', 'Bigger / smaller tuning step'], ['/ or C', 'Go to the call box'],
    ['Enter', 'In the log bar: log the QSO (CW with "Enter sends": CQ, the exchange, then TU and log)'], ['Esc', 'In the log bar: clear it; elsewhere: close a menu or window'],
    ['F1–F8', 'CW macros, or the contest keys with contest mode on. Not while a window is open'],
    ['Click the frequency', 'Type a frequency (MHz or kHz); double-click opens the keypad'],
    ['Wheel / pinch on a waterfall', 'Zoom in and out'], ['Shift+wheel / drag sideways', 'Slide a zoomed waterfall'],
    ['[ or Z, ] or X, Space', 'CW practice: dit, dah, straight key (only in CW practice; never keys the radio)'],
  ];
  function shortcuts() {
    const over = () => d.keys?.() ?? {};
    const render = () => {
      const list = effectiveShortcuts(over());
      dialog('dlgShortcuts', `<h3>Keyboard shortcuts</h3>
      <table class="kbd">${list.map(([k, a, what]) => `<tr><td><kbd>${show(k)}</kbd></td><td>${what}${CHANGEABLE.has(a) && over()[a] ? ' <span class="hint">(changed)</span>' : ''}</td><td>${CHANGEABLE.has(a) && d.saveKeys ? `<button type="button" class="mini" data-kchange="${a}">Change</button>` : ''}</td></tr>`).join('')}</table>
      <h4>Without ${isMac ? '⌘' : 'Ctrl'}</h4>
      <table class="kbd">${OTHER.map(([k, w]) => `<tr><td><kbd>${k}</kbd></td><td>${w}</td></tr>`).join('')}</table>
      ${d.saveKeys ? `<p class="hint" id="kNote">Change: press the button, then the new keys (with ${isMac ? '⌘' : 'Ctrl'}). ${Object.keys(over()).length ? '<button type="button" class="mini" data-kreset>Put them all back</button>' : ''}</p>` : ''}`);
    };
    render();
    const dlg = document.getElementById('dlgShortcuts') as HTMLDialogElement;
    let waiting: string | null = null;
    const save = (m: Record<string, string>) => { d.saveKeys!(m); nat?.setMenuKeys?.(m); render(); };
    dlg.onclick = (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-kreset]')) { save({}); return; }
      const a = t.closest<HTMLElement>('[data-kchange]')?.dataset.kchange;
      if (!a) return;
      waiting = a;
      t.textContent = 'Press the keys…';
      const note = dlg.querySelector('#kNote'); if (note) note.textContent = `Press the new keys for “${SHORTCUTS.find((x) => x[1] === a)?.[2]}” (Esc cancels).`;
    };
    dlg.onkeydown = (e) => {
      if (!waiting) return;
      if (e.key === 'Escape') { e.preventDefault(); waiting = null; render(); return; }
      if (['Meta', 'Control', 'Shift', 'Alt'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      const k = keysOf(e);
      const note = dlg.querySelector('#kNote');
      if (!k) { if (note) note.textContent = `Use ${isMac ? '⌘' : 'Ctrl'} with a letter, number or sign (Shift as well, with a letter).`; return; }
      const def = SHORTCUTS.find((x) => x[1] === waiting)![0];
      const why = keysProblem(k, waiting, over());
      if (why) { if (note) note.textContent = `${show(k)}: ${why}. Try another.`; return; }
      const m = { ...over() };
      if (k === def) delete m[waiting]; else m[waiting] = k;
      waiting = null;
      save(m);
    };
  }

  if (!nat) return { about, shortcuts, update: () => {} };
  // The menu bar uses the shortcuts you changed.
  { const k = d.keys?.(); if (k && Object.keys(k).length) nat.setMenuKeys?.(k); }

  // ---- Quit, close and sleep: stop transmitting first ----
  // 'quit': the radio and audio are about to close, and that's not "connection lost" (tests/quitnoise.ts).
  nat.onUnkey?.(async (why) => { if (why === 'quit') markAppClosing(); await d.unkeyAll(); });
  nat.onMenu?.((a) => {
    if (a === 'about') about();
    else if (a === 'shortcuts') shortcuts();
    else if (a === 'diagnostics') d.openDiagnostics();
    else if (a === 'unkey') { void d.unkeyAll(); d.flash('Stopped transmitting'); }
    else if (d.act(a) === false) d.flash('Not available right now');
  });
  nat.onOpenFile?.((f) => d.importAdif(f.name, f.text));
  nat.onNotifyAction?.((tag, i) => { if (!tag) return; if (i === 0) d.tuneSpot(tag); else d.showSpot(tag); });
  nat.pageReady?.();

  // ---- Title, Dock badge, App Nap and the menu bar mini view, kept up to date ----
  let last = '';
  function update() {
    const s = d.status();
    const f = s.freqHz ? (s.freqHz / 1e6).toFixed(3) : '';
    const title = ['DitDahDeck', [f && `${f} ${s.mode}`, s.activating && `${s.activating} ${s.count}`].filter(Boolean).join(' · ')].filter(Boolean).join(' — ');
    const key = JSON.stringify([title, s.connected, s.transmitting, s.decoding, s.count, s.activating, d.menuBarOn(), s.canSpot]);
    if (key === last) return;
    last = key;
    document.title = title;
    nat!.badge?.(s.activating && s.count ? String(s.count) : '');
    nat!.powerBlock?.(s.connected || s.decoding || s.transmitting);
    nat!.tray?.({
      on: d.menuBarOn(), title: s.transmitting ? `TX ${f}` : f ? `${f}${s.activating ? ` · ${s.count}` : ''}` : 'DDD',
      line: f ? `${f} MHz ${s.mode}` : s.connected ? 'Connected' : 'Radio not connected', activating: s.activating ? `${s.activating}: ${s.count} QSO${s.count === 1 ? '' : 's'}` : '',
      connected: s.connected, canSpot: s.canSpot,
    });
  }
  setInterval(update, 1000);
  update();

  return { about, shortcuts, update };
}

/** A notification: the Mac app's own (with Tune / Show buttons for a spot), or false to use the usual kind. */
export function desktopNotify(title: string, body: string, spotId?: string): boolean {
  const nat = platform === 'electron' ? window.ditdahdeckNative : undefined;
  if (!nat?.notify) return false;
  nat.notify({ title, body, tag: spotId, actions: spotId ? ['Tune', 'Show'] : [] });
  nat.attention?.();
  return true;
}

/** Things worth checking the first time on a computer (and from Settings): TQSL, serial ports, permissions. */
export async function macChecks(): Promise<{ ok: boolean; text: string; fix?: string; link?: string }[]> {
  const nat = platform === 'electron' ? window.ditdahdeckNative : undefined;
  if (!nat?.macChecks) return [];
  const c = await nat.macChecks();
  const os = c.platform === 'darwin' ? 'mac' : c.platform === 'win32' ? 'windows' : 'linux';
  const out: { ok: boolean; text: string; fix?: string; link?: string }[] = [];
  if (os !== 'windows') {
    const radioPorts = c.ports.filter((p) => os === 'linux' || /usbserial|SLAB|wchusbserial|usbmodem|KK|CP210|ch34/i.test(p));
    out.push(radioPorts.length
      ? { ok: true, text: `Radio serial port${radioPorts.length > 1 ? 's' : ''} found: ${radioPorts.map((p) => p.replace(/^cu\./, '')).join(', ')}` }
      : { ok: false, text: 'No radio serial port found (plug the radio in and turn it on, then check again)',
        fix: os === 'mac'
          ? 'The FT-710 and G90 use Silicon Labs CP210x or WCH CH34x USB chips. Recent macOS has drivers for both built in; on older macOS, or if the port still doesn\'t show, install the maker\'s driver.'
          : 'Linux has drivers for the radios\' USB chips built in. Try another cable (some only charge) and check the radio is on.',
        link: os === 'mac' ? 'https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers' : undefined });
    if (os === 'linux' && c.denied?.length) out.push({ ok: false, text: `Not allowed to open ${c.denied.map((p) => `/dev/${p}`).join(', ')}`,
      fix: 'Add yourself to the serial port group once, then log out and back in: sudo usermod -aG dialout $USER (on Arch and Manjaro the group is uucp).' });
  } else out.push({ ok: true, text: 'Radio serial ports: Windows lists them when you press Connect (COM3, COM4…). The FT-710 and G90 drivers come from Windows Update; if no COM port appears, install the Silicon Labs CP210x driver.', link: 'https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers' });
  try {
    const mic = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    const fix = os === 'mac' ? 'System Settings → Privacy & Security → Microphone → turn on DitDahDeck.'
      : os === 'windows' ? 'Settings → Privacy & security → Microphone → let desktop apps use the microphone.'
      : 'Check the radio\'s USB audio device is the input in your sound settings and isn\'t muted.';
    out.push(mic.state === 'denied'
      ? { ok: false, text: 'Microphone (the radio\'s audio) is blocked', fix: `${fix} Needed for FT8, CW decoding and the waterfall.` }
      : { ok: true, text: mic.state === 'granted' ? 'Microphone (the radio\'s audio): allowed' : `Microphone: ${os === 'mac' ? 'macOS' : 'the computer'} asks the first time you listen` });
  } catch { /* not supported */ }
  out.push(c.tqsl
    ? { ok: true, text: 'TQSL found (for LoTW)' }
    : { ok: false, text: 'TQSL not installed (only needed for LoTW uploads)', link: 'https://www.arrl.org/tqsl-download' });
  const sys = os === 'mac' ? `macOS ${c.os} · ${c.arch === 'arm64' ? 'Apple silicon' : 'Intel'}` : os === 'windows' ? `Windows ${c.os} · ${c.arch}` : `${c.distro || 'Linux'} · ${c.arch}`;
  out.push({ ok: true, text: `DitDahDeck ${c.version} · ${sys}` });
  return out;
}

/** "Mac", "Windows" or "Linux": the computer the desktop app runs on. */
export const desktopOsName = () => /Mac/.test(navigator.userAgent) ? 'Mac' : /Windows/.test(navigator.userAgent) ? 'Windows' : 'Linux';

const escH = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The "Checking this Mac" window. */
export function showChecks(list: { ok: boolean; text: string; fix?: string; link?: string }[], again: () => void) {
  let dlg = document.getElementById('dlgMacChecks') as HTMLDialogElement | null;
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlgMacChecks'; dlg.className = 'deskdlg'; document.body.append(dlg); }
  dlg.innerHTML = `<form method="dialog"><h3>Checking this computer</h3><ul class="checks">${list.map((c) => `<li class="${c.ok ? 'ok' : 'warn'}"><span>${c.ok ? '✓' : '!'}</span><div>${escH(c.text)}${c.fix ? `<p class="hint">${escH(c.fix)}</p>` : ''}${c.link ? `<p><a href="${escH(c.link)}" target="_blank" rel="noopener">${escH(c.link.replace(/^https:\/\//, ''))}</a></p>` : ''}</div></li>`).join('')}</ul>
    <div class="row"><button type="button" id="mcAgain">Check again</button><span class="grow"></span><button value="ok" class="primary">Done</button></div></form>`;
  dlg.querySelector('#mcAgain')!.addEventListener('click', () => { dlg!.close(); again(); });
  if (!dlg.open) dlg.showModal();
}

/** After the app's page crashed last time: a bar offering the diagnostics report (nothing is sent anywhere). */
export async function crashNotice(record: (c: { at: string; reason: string; exitCode: number; version: string }) => void, saveReport: () => void) {
  const nat = platform === 'electron' ? window.ditdahdeckNative : undefined;
  const c = await nat?.lastCrash?.();
  if (!c) return;
  record(c);
  const bar = document.createElement('div');
  bar.className = 'updbar';
  bar.innerHTML = `<span>DitDahDeck stopped unexpectedly last time (${escH(c.reason)}). A diagnostics report helps fix it, and nothing is sent unless you send it.</span><button type="button" class="sm primary" data-c="diag">Save a report…</button><button type="button" class="sm" data-c="crash">Show crash files</button><button type="button" class="sm" data-c="x">Dismiss</button>`;
  bar.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-c]')?.dataset.c;
    if (!k) return;
    if (k === 'diag') saveReport();
    if (k === 'crash') void nat?.openPath?.('crashes');
    bar.remove();
  });
  document.body.append(bar);
}
