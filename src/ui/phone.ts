// Phone behaviour (mostly the Android app): never leave the radio keyed, keep running with the screen off, the Back
// button, shortcuts and opened files, the widget, battery saver, haptics, bottom tabs, swipe and pull-to-refresh on
// the spot list, report buttons and saying calls into the Activate page.
import { bestCall } from '../phonetic';
import {
  battery, batteryExempt, isAndroid, keepRunning, listen, notificationsAllowed, onKey, onLaunch, onLifecycle,
  onPhone, onScreen, onServiceAction, setKeys, setWidget, vibrate, type BatteryInfo,
} from '../android';
import type { PhoneSettings } from '../settings';
import { icon } from './icons';

/** How to keep Android from stopping DitDahDeck in the background (said once, and in Settings → Display → Phone). */
export const BATTERY_TIP = 'So DitDahDeck keeps going with the screen off, turn off its battery optimization: Settings → Display → Phone.';

export interface PhoneStatus {
  connected: boolean; rig: string; freqHz: number; mode: string;
  activating: string; count: number; goal: number; digital: boolean; listening: boolean; spots: number; logShown: boolean;
}
export interface PhoneDeps {
  settings: () => PhoneSettings;
  save: () => void;
  /** Stop every kind of transmitting right now (FT8/digital, CW keyboard, voice keyer, PTT). */
  unkey: () => void;
  transmitting: () => boolean;
  status: () => PhoneStatus;
  spotMe: () => void;
  openSpots: () => void;
  openActivate: () => void;
  openDigital: () => void;
  /** The Digital tab tapped while already there: back to the top. */
  digitalTop?: () => void;
  openLog: () => void;
  importAdif: (name: string, text: string) => void;
  /** Close the top window or go back a screen; false when there's nothing left to go back from. */
  back: () => boolean;
  refreshSpots: () => void;
  nextContest: () => string;
  flash: (msg: string, warn?: boolean) => void;
  log: (dir: 'info' | 'err', msg: string) => void;
  /** Tune one step up (+1) or down (-1). */
  tune: (dir: number) => void;
  /** Key or unkey the radio (the usual PTT, with its transmit timeout). */
  ptt: (on: boolean) => void;
  connected: () => boolean;
  /** The radio's USB cable was plugged in: connect if not connected. */
  connectUsb: () => void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const narrow = () => window.matchMedia('(max-width: 700px)').matches;

export function initPhone(d: PhoneDeps) {
  const S = d.settings;
  let stoppedByUser = false;
  let wasActive = false;
  let batt: BatteryInfo | null = null;
  let saver = false;

  // ---------- never leave the radio keyed ----------
  const stopTx = (why: string, always: boolean) => {
    if (!always && !S().unkeyOnBackground) return;
    const was = d.transmitting();
    d.unkey();
    if (was) { d.flash(`Transmit stopped: ${why}.`, true); d.log('err', `Transmit stopped: ${why}`); }
  };
  void onPhone((state) => { if (state !== 'idle') stopTx(state === 'ringing' ? 'a phone call is coming in' : 'a phone call started', true); });
  void onScreen((on) => { if (!on) stopTx('the screen turned off', false); });
  void onLifecycle((state) => { if (state === 'stop') stopTx('DitDahDeck went to the background', false); });

  // ---------- keep running, widget, battery ----------
  const freqText = (st: PhoneStatus) => (st.freqHz ? `${(st.freqHz / 1e6).toFixed(3)} MHz ${st.mode}` : '');
  async function tick() {
    const st = d.status();
    const active = st.connected || !!st.activating || st.listening;
    if (!active) stoppedByUser = false;
    if (active && !wasActive && isAndroid()) {
      // Ask for notifications once, the first time there's something to show (Android 13+).
      let asked = true;
      try { asked = !!localStorage.getItem('dd.notifyAsked'); if (!asked) localStorage.setItem('dd.notifyAsked', '1'); } catch { /* storage off */ }
      void notificationsAllowed(!asked);
    }
    if (active && !wasActive && isAndroid() && S().keepRunning) void askBatteryOnce();
    wasActive = active;
    const title = st.activating ? `Activating ${st.activating} · ${st.count}${st.goal ? `/${st.goal}` : ''}` : st.connected ? `Connected to ${st.rig}` : 'DitDahDeck is listening';
    const text = [freqText(st), st.digital ? 'Digital screen' : '', st.spots ? `${st.spots} spots` : ''].filter(Boolean).join(' · ');
    await keepRunning(S().keepRunning && active && !stoppedByUser, title, text, st.listening);
    if (st.activating) setWidget(`Activating ${st.activating}`, `${st.count}${st.goal ? ` / ${st.goal}` : ''} QSOs`, freqText(st));
    else setWidget('DitDahDeck', st.connected ? freqText(st) || `Connected to ${st.rig}` : 'Not connected', d.nextContest());
  }
  /** Android's battery optimization can stop the keep-running service after a while: say once how to turn it off.
   *  The user does it themselves (Settings → Display → Phone opens Android's list); the app doesn't ask Android. */
  async function askBatteryOnce() {
    try { if (localStorage.getItem('dd.battAsked')) return; localStorage.setItem('dd.battAsked', '1'); } catch { return; }
    if (await batteryExempt()) return;
    d.flash(BATTERY_TIP);
  }
  async function batteryTick() {
    batt = await battery();
    const mode = S().batterySaver;
    saver = mode === 'on' || (mode === 'auto' && !!batt && !batt.charging && batt.level <= 30);
    document.documentElement.classList.toggle('saver', saver);
    const el = document.getElementById('actBatt');
    if (el) {
      el.hidden = !batt;
      if (batt) { el.textContent = `${batt.charging ? '⚡' : '🔋'} ${batt.level}%${saver ? ' · saver' : ''}`; el.classList.toggle('warn', batt.level <= 20 && !batt.charging); el.title = `Phone battery${batt.tempC ? `, ${batt.tempC.toFixed(0)} °C` : ''}${saver ? '. Battery saver is on: spots refresh less often and the waterfall runs slower.' : ''}`; }
    }
  }
  setInterval(() => void tick(), 4000);
  setTimeout(() => void tick(), 1500);
  setInterval(() => void batteryTick(), 60_000);
  void batteryTick();

  void onServiceAction((a) => {
    if (a === 'spotme') d.spotMe();
    if (a === 'stop') { stoppedByUser = true; d.flash('Stopped running in the background. It starts again the next time you connect or activate.'); }
  });

  // ---------- Back button ----------
  (window as Window & { ddBack?: () => boolean }).ddBack = () => {
    if (!document.getElementById('pocketLock')?.hidden) return true;   // locked: Back does nothing
    const more = document.getElementById('phoneMore');
    if (more && !more.hidden) { more.hidden = true; return true; }
    return d.back();
  };

  // ---------- shortcuts, notification taps and opened files ----------
  void onLaunch((a) => {
    if (a.action === 'activate') d.openActivate();
    else if (a.action === 'log') { d.openActivate(); setTimeout(() => (document.getElementById('avAdd') as HTMLInputElement | null)?.focus(), 300); }
    else if (a.action === 'spotme') d.spotMe();
    else if (a.action === 'usb') { if (S().autoConnectUsb && !d.connected()) { d.flash('Radio plugged in: connecting…'); setTimeout(() => d.connectUsb(), 800); } }
    else if (a.action === 'file' && a.text) d.importAdif(a.name ?? 'file', a.text);
    else if (a.action === 'file') d.flash(`Couldn't read ${a.name ?? 'that file'}.`, true);
  });

  // ---------- bottom tabs ----------
  const tabs = document.createElement('nav');
  tabs.id = 'phoneTabs';
  tabs.innerHTML = [
    ['spots', 'spots', 'Spots'], ['activate', 'megaphone', 'Activate'], ['digital', 'digital', 'Digital'], ['log', 'book', 'Log'], ['more', 'more', 'More'],
  ].map(([k, ic, label]) => `<button type="button" data-tab="${k}">${icon(ic)}<span>${label}</span></button>`).join('');
  const more = document.createElement('div');
  more.id = 'phoneMore'; more.hidden = true;
  document.body.append(tabs, more);
  tabs.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (!b) return;
    if (S().haptics) vibrate(15);
    const t = b.dataset.tab;
    more.hidden = t !== 'more' || !more.hidden;
    if (t === 'spots') d.openSpots();
    else if (t === 'activate') d.openActivate();
    else if (t === 'digital') { if (b.classList.contains('on')) d.digitalTop?.(); else d.openDigital(); } // tapped again: back to the top
    else if (t === 'log') d.openLog();
    else if (t === 'more' && !more.hidden) fillMore();
    setTimeout(syncTabs, 50);
  });
  function fillMore() {
    // Everything in the top toolbar that's shown, as a sheet of big buttons.
    const tools = [...document.querySelectorAll<HTMLButtonElement>('.tools button')]
      .filter((b) => !b.hidden && !b.classList.contains('gone') && !['btnAct', 'btnLogbook', 'btnFt8'].includes(b.id));
    more.innerHTML = `<div class="pmore">${tools.map((b, i) => `<button type="button" data-mi="${i}" class="${b.classList.contains('on') ? 'on' : ''}">${b.querySelector('svg')?.outerHTML ?? ''}<span>${esc(b.id === 'propPill' ? 'Bands' : b.id === 'btnField' ? 'Sunlight' : (b.getAttribute('aria-label') || b.textContent?.trim() || b.title.split(':')[0]).split(',')[0])}</span></button>`).join('')}</div>`;
    more.querySelector('.pmore')!.insertAdjacentHTML('afterbegin', `<button type="button" data-lock>${icon('lock')}<span>Pocket lock</span></button>`);
    more.querySelectorAll<HTMLElement>('[data-mi]').forEach((x) => x.addEventListener('click', () => { more.hidden = true; tools[Number(x.dataset.mi)].click(); }));
    more.querySelector('[data-lock]')?.addEventListener('click', () => { more.hidden = true; lock(); });
  }
  const syncTabs = () => {
    document.documentElement.classList.toggle('phonetabs', S().tabs);
    const shell = document.getElementById('shell');
    const st = d.status();
    const cur = shell?.classList.contains('actmode') ? 'activate' : st.digital ? 'digital' : st.logShown && narrow() ? 'log' : 'spots';
    tabs.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === cur && more.hidden === true));
    document.documentElement.classList.toggle('plog', cur === 'log' && S().tabs);
  };
  setInterval(syncTabs, 700);
  syncTabs();

  // ---------- spot list: swipe a row to tune (right) or hide (left); pull down to refresh ----------
  let sx = 0, sy = 0, row: HTMLElement | null = null, pulling = false;
  const pane = document.querySelector<HTMLElement>('.spots-pane');
  const pull = document.createElement('div');
  pull.className = 'pullhint'; pull.textContent = 'Pull to refresh';
  pane?.prepend(pull);
  pane?.addEventListener('touchstart', (e) => {
    const t = e.touches[0]; sx = t.clientX; sy = t.clientY;
    row = (e.target as HTMLElement).closest<HTMLElement>('tr[data-id], tr.spot, tbody tr');
    pulling = pane.scrollTop <= 0;
  }, { passive: true });
  pane?.addEventListener('touchmove', (e) => {
    const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (row && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      row.style.transform = `translateX(${Math.max(-120, Math.min(120, dx))}px)`;
      row.classList.toggle('swr', dx > 60); row.classList.toggle('swl', dx < -60);
    } else if (pulling && dy > 0 && Math.abs(dy) > Math.abs(dx)) {
      pull.style.height = `${Math.min(70, dy / 2)}px`;
      pull.classList.toggle('ready', dy > 120);
      pull.textContent = dy > 120 ? 'Release to refresh' : 'Pull to refresh';
    }
  }, { passive: true });
  pane?.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (row) {
      row.style.transform = ''; row.classList.remove('swr', 'swl');
      if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (S().haptics) vibrate(25);
        if (dx > 0) row.click();
        else (row.querySelector<HTMLElement>('[data-hide], .hidebtn, [data-hidecall]') ?? null)?.click();
      }
    }
    if (pulling && dy > 120 && Math.abs(dy) > Math.abs(dx)) { if (S().haptics) vibrate(20); d.refreshSpots(); d.flash('Refreshing spots…'); }
    pull.style.height = '0'; pull.classList.remove('ready');
    row = null; pulling = false;
  }, { passive: true });

  // ---------- Activate page: report buttons and saying calls ----------
  function enhanceActivate() {
    const form = document.getElementById('avForm');
    const add = document.getElementById('avAdd') as HTMLInputElement | null;
    if (form && !form.querySelector('.rptchips')) {
      const rcvd = form.querySelector<HTMLInputElement>('[data-f="rstRcvd"]');
      const chips = document.createElement('div');
      chips.className = 'rptchips';
      chips.innerHTML = `<span class="hint">Report received</span>${['59', '57', '55', '53', '599', '579', '559', '539'].map((r) => `<button type="button" class="chip" data-rpt="${r}">${r}</button>`).join('')}`;
      chips.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rpt]');
        if (!b || !rcvd) return;
        rcvd.value = b.dataset.rpt!; rcvd.dispatchEvent(new Event('input', { bubbles: true }));
        if (S().haptics) vibrate(10);
      });
      form.querySelector('.qfrow')?.after(chips);
    }
    if (add && !document.getElementById('avVoice')) {
      const mic = document.createElement('button');
      mic.type = 'button'; mic.id = 'avVoice'; mic.className = 'sm icob';
      mic.title = 'Say the call (phonetics are fine: "kilo seven sierra tango yankee")';
      mic.setAttribute('aria-label', 'Say the call');
      mic.innerHTML = icon('mic');
      mic.hidden = !isAndroid();
      mic.addEventListener('click', async () => {
        mic.classList.add('on');
        try {
          const guesses = await listen();
          const call = bestCall(guesses);
          if (!call) { d.flash(`Didn't hear a call sign in "${guesses[0] ?? ''}". Try again, letter by letter.`, true); return; }
          add.value = call;
          add.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
          if (S().haptics) vibrate(20);
        } catch (e) { d.flash((e as Error).message, true); }
        finally { mic.classList.remove('on'); }
      });
      add.after(mic);
    }
  }
  setInterval(enhanceActivate, 1500);
  enhanceActivate();

  // Phone: fold "What I'm activating" to one line while activating, and bring the log form into view when a call is picked.
  const phoneSize = () => window.matchMedia('(max-width: 760px)').matches;
  let foldedFor = '';
  setInterval(() => {
    const ed = document.getElementById('actEditor');
    const h3 = ed?.querySelector('h3');
    if (!ed || !h3) return;
    const label = d.status().activating;
    ed.classList.toggle('foldable', phoneSize() && !!label);
    if (!phoneSize() || !label) { ed.classList.remove('folded'); foldedFor = ''; return; }
    if (foldedFor !== label) { foldedFor = label; ed.classList.add('folded'); }   // fold again when what you're activating changes
    let sum = h3.querySelector<HTMLElement>('.foldsum');
    if (!sum) { sum = document.createElement('span'); sum.className = 'foldsum'; h3.append(sum); }
    sum.textContent = ed.classList.contains('folded') ? label : '';
  }, 800);
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const h3 = t.closest('#actEditor.foldable h3');
    if (h3) { document.getElementById('actEditor')?.classList.toggle('folded'); return; }
    if (phoneSize() && !t.closest('[data-avdel]') && t.closest('#avList [data-avid], #avNext')) {
      setTimeout(() => document.querySelector('.avwork')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    }
  }, true);   // before the list redraws itself

  // ---------- volume keys and headset button ----------
  let pttHeld = false;
  const applyKeys = () => void setKeys(S().volumeKeys, S().headsetPtt);
  applyKeys();
  void onKey((key, down) => {
    if (key === 'headset') {
      if (!down || !d.connected()) return;
      const on = !d.transmitting();
      d.ptt(on);
      vibrate(on ? 60 : [30, 40, 30]);
      return;
    }
    const mode = S().volumeKeys;
    if (mode === 'tune' && down) { d.tune(key === 'volup' ? 1 : -1); if (S().haptics) vibrate(8); }
    if (mode === 'ptt' && d.connected()) {
      if (down && !pttHeld) { pttHeld = true; d.ptt(true); vibrate(40); }
      else if (!down && pttHeld) { pttHeld = false; d.ptt(false); }
    }
  });
  // Never leave it keyed if the release got lost (the app went away mid-press).
  void onLifecycle(() => { if (pttHeld) { pttHeld = false; d.ptt(false); } });

  // ---------- pocket lock: ignore touches until you press and hold ----------
  const lockEl = document.createElement('div');
  lockEl.id = 'pocketLock'; lockEl.hidden = true;
  lockEl.innerHTML = `<div class="plbox"><div class="plring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" /></svg>${icon('lock')}</div>
    <b>Locked</b><span>Press and hold to unlock</span><span class="hint" id="plInfo"></span></div>`;
  document.body.append(lockEl);
  let holdTimer = 0;
  function lock() {
    lockEl.hidden = false;
    const st = d.status();
    (lockEl.querySelector('#plInfo') as HTMLElement).textContent = st.activating ? `${st.activating} · ${st.count} QSOs` : freqText(st);
    if (S().haptics) vibrate(30);
  }
  const unhold = () => { clearTimeout(holdTimer); lockEl.classList.remove('holding'); };
  lockEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!(e.target as HTMLElement).closest('.plring')) return;
    lockEl.classList.add('holding');
    holdTimer = window.setTimeout(() => { unhold(); lockEl.hidden = true; if (S().haptics) vibrate([20, 40, 20]); }, 1200);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => lockEl.addEventListener(ev, unhold));
  lockEl.addEventListener('contextmenu', (e) => e.preventDefault());
  (window as Window & { ddLocked?: () => boolean }).ddLocked = () => !lockEl.hidden;
  // A lock button on the Activate screen too, where the phone goes in a pocket between QSOs.
  if (!document.getElementById('avLock')) {
    document.getElementById('avReturn')?.insertAdjacentHTML('afterend', `<button class="sm icob" id="avLock" title="Pocket lock: ignore touches until you press and hold" aria-label="Pocket lock">${icon('lock')}</button>`);
    document.getElementById('avLock')?.addEventListener('click', () => lock());
  }

  return {
    /** Lock the screen against pocket touches. */
    lock,
    /** After the phone settings change. */
    applyKeys,
    /** Battery saver on (slower spot refresh and waterfall). */
    get saver() { return saver; },
    /** A short buzz for a logged QSO (longer pattern for an alert). */
    buzz(kind: 'log' | 'alert' | 'goal') {
      if (!S().haptics) return;
      vibrate(kind === 'log' ? 35 : kind === 'goal' ? [60, 80, 60, 80, 160] : [80, 60, 80]);
    },
  };
}
