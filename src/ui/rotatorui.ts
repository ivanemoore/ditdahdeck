// Rotator: Settings → Radio → Rotator, the heading button at the top (⟲ 123°) and its menu, and point() for the
// call details and clicked spots (Jan 2027). The protocol side is in ../rotator.ts.
import { azGap, beamTo, defaultRotator, Gs232Rotator, longPath, normAz, RotctldRotator, type Rotator, type RotatorSettings } from '../rotator';
import { canTcp, pickSerial, TcpTransport } from '../platform';
import { save, type Settings } from '../settings';
import { SimRotctld } from '../transport/sim-rotator';
import { setCallCardBeam } from './callcard';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface RotatorDeps {
  settings: Settings;
  flash: (m: string, bad?: boolean) => void;
  log: (dir: 'info' | 'err', m: string) => void;
  /** The station being worked (the call in the log bar), with its location if known. */
  target: () => { call: string; ll?: [number, number] | null; grid?: string } | null;
}

export function initRotator(d: RotatorDeps) {
  let rot: Rotator | null = null;
  let az: number | null = null;
  let goal: number | null = null;
  let goalLabel = '';
  let poll: ReturnType<typeof setInterval> | null = null;
  const cfg = (): RotatorSettings => d.settings.rotator ?? defaultRotator();
  const btn = $('#btnRot') as HTMLButtonElement;

  function paint() {
    btn.hidden = !rot;
    const arrive = goal !== null && az !== null && azGap(az, goal) > 2;
    btn.textContent = `⟲ ${az === null ? '—' : `${Math.round(az)}°`}${arrive ? ` → ${goal}°` : ''}`;
    btn.title = rot ? `${rot.label}: heading ${az === null ? 'unknown' : `${Math.round(az)}°`}${arrive ? `, turning to ${goal}° (${goalLabel})` : ''}. Click to turn or stop` : '';
    const c = document.getElementById('rotConnect'); if (c) c.textContent = rot ? 'Disconnect' : 'Connect';
  }
  async function read() {
    if (!rot) return;
    try { az = await rot.azimuth(); } catch { az = null; }
    if (goal !== null && az !== null && azGap(az, goal) <= 2) goal = null;
    paint();
  }

  /** `quiet`: the automatic try at start-up (a line in the log, not an error, if rotctld isn't running). */
  async function connect(quiet = false) {
    const c = cfg();
    if (c.kind === 'none') { d.flash('Choose a rotator in Settings → Radio → Rotator first', true); return false; }
    await disconnect();
    try {
      let r: Rotator;
      if (c.kind === 'rotctld') {
        const sim = c.host === 'sim' && new URLSearchParams(location.search).has('demo');
        if (!sim && !canTcp()) throw new Error('A network rotator needs the DitDahDeck app (Mac, Windows, Linux or Android)');
        const t = sim ? new SimRotctld() : new TcpTransport(c.host || 'localhost', c.port || 4533);
        await t.open();
        r = new RotctldRotator(t);
        t.onClose = () => lost(r);
      } else {
        const t = await pickSerial({ baudRate: 9600, stopBits: 1 });
        await t.open();
        r = new Gs232Rotator(t);
        t.onClose = () => lost(r); // unplugged
      }
      const first = await r.azimuth();
      rot = r; az = first;
      d.log('info', `Rotator connected: ${r.label}${first === null ? ' (no heading yet)' : `, heading ${Math.round(first)}°`}`);
      poll = setInterval(() => void read(), 2000);
      paint();
      return true;
    } catch (e) {
      const m = `Couldn't connect to the rotator: ${(e as Error).message}`;
      if (quiet) d.log('info', `${m} (Settings → Radio → Rotator → Connect to try again)`); else d.flash(m, true);
      return false;
    }
  }
  function lost(r: Rotator) { if (rot === r) { rot = null; az = null; goal = null; d.flash('The rotator connection closed', true); stopPoll(); paint(); } }
  function stopPoll() { if (poll) clearInterval(poll); poll = null; }
  async function disconnect() {
    stopPoll();
    const r = rot; rot = null; az = null; goal = null;
    if (r) await r.close().catch(() => undefined);
    paint();
  }

  /** Turn to `deg` (label: what it's pointing at, for the heading's tooltip and the note). */
  async function point(deg: number, label: string) {
    if (!rot) { d.flash('Connect the rotator first (Settings → Radio → Rotator)', true); return; }
    const t = normAz(deg);
    try {
      await rot.turnTo(t);
      goal = t; goalLabel = label;
      d.flash(`Turning the beam to ${t}° (${label})`);
      paint();
    } catch (e) { d.flash(`The rotator didn't turn: ${(e as Error).message}`, true); }
  }
  /** Point at a place from my grid; false when the bearing can't be worked out. */
  function pointAt(to: [number, number] | string, label: string, long = false): boolean {
    const b = beamTo(d.settings.myGrid, to, long);
    if (b === null) { d.flash(d.settings.myGrid ? `${label}: location not known` : 'Set your grid in Settings to point the beam', true); return false; }
    void point(b, `${label}${long ? ', long path' : ''}`);
    return true;
  }

  // The heading button's menu.
  let menu: HTMLDivElement | null = null;
  function closeMenu() { menu?.remove(); menu = null; }
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu) { closeMenu(); return; }
    const tg = d.target();
    const where = tg ? (tg.ll ?? tg.grid ?? null) : null;
    const sp = where ? beamTo(d.settings.myGrid, where) : null;
    menu = document.createElement('div');
    menu.className = 'pmenu rotmenu';
    menu.innerHTML = `<b class="pmh">Beam ${az === null ? '' : `· now ${Math.round(az)}°`}</b>
      <div class="row rotgo"><input type="number" class="rotAz mono" min="0" max="359" placeholder="Bearing °" aria-label="Bearing in degrees" /><button type="button" class="sm primary" data-r="go">Turn</button></div>
      ${tg && sp !== null ? `<button type="button" data-r="short">${esc(tg.call)}: short path ${sp}°</button><button type="button" data-r="long">${esc(tg.call)}: long path ${longPath(sp)}°</button>` : tg ? `<span class="hint">${esc(tg.call)}: location not known yet</span>` : ''}
      <button type="button" data-r="stop" class="danger">Stop</button>
      <button type="button" data-r="off">Disconnect</button>`;
    document.body.append(menu);
    const r = btn.getBoundingClientRect();
    menu.style.cssText = `position:fixed;top:${Math.round(r.bottom + 4)}px;left:${Math.round(Math.max(4, Math.min(innerWidth - 284, r.left)))}px`;
    const inp = menu.querySelector<HTMLInputElement>('.rotAz')!;
    inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); menu!.querySelector<HTMLElement>('[data-r=go]')!.click(); } });
    menu.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const k = (ev.target as HTMLElement).closest<HTMLElement>('[data-r]')?.dataset.r;
      if (!k) return;
      if (k === 'go') { const v = Number(inp.value); if (inp.value === '' || !Number.isFinite(v)) { inp.focus(); return; } void point(v, 'bearing'); }
      else if (k === 'short' || k === 'long') pointAt(where!, tg!.call, k === 'long');
      else if (k === 'stop') { void rot?.stop().then(() => { goal = null; d.flash('Rotator stopped'); void read(); }).catch((er) => d.flash(`Stop failed: ${(er as Error).message}`, true)); }
      else if (k === 'off') void disconnect();
      closeMenu();
    });
    setTimeout(() => inp.focus(), 0);
  });
  document.addEventListener('click', (e) => { if (menu && !menu.contains(e.target as Node)) closeMenu(); });

  // Settings → Radio → Rotator.
  const kindSel = document.getElementById('rotKind') as HTMLSelectElement | null;
  function fill() {
    const c = cfg();
    if (!kindSel) return;
    kindSel.value = c.kind;
    (document.getElementById('rotHost') as HTMLInputElement).value = c.host;
    (document.getElementById('rotPort') as HTMLInputElement).value = String(c.port || 4533);
    (document.getElementById('rotFollow') as HTMLInputElement).checked = !!c.follow;
    document.querySelectorAll<HTMLElement>('.rotNet').forEach((el) => { el.hidden = c.kind !== 'rotctld'; });
  }
  function readForm() {
    if (!kindSel) return;
    d.settings.rotator = {
      kind: kindSel.value as RotatorSettings['kind'],
      host: (document.getElementById('rotHost') as HTMLInputElement).value.trim() || 'localhost',
      port: Number((document.getElementById('rotPort') as HTMLInputElement).value) || 4533,
      follow: (document.getElementById('rotFollow') as HTMLInputElement).checked,
    };
    save(d.settings);
    document.querySelectorAll<HTMLElement>('.rotNet').forEach((el) => { el.hidden = d.settings.rotator!.kind !== 'rotctld'; });
  }
  fill();
  document.getElementById('btnSettings')?.addEventListener('click', () => setTimeout(fill, 0));
  ['rotKind', 'rotHost', 'rotPort', 'rotFollow'].forEach((id) => document.getElementById(id)?.addEventListener('change', readForm));
  document.getElementById('rotConnect')?.addEventListener('click', () => { readForm(); void (rot ? disconnect() : connect()); });

  // Connect by itself at start-up when a network rotator is set (a serial one needs the port chosen).
  if (cfg().kind === 'rotctld' && canTcp() && !navigator.webdriver) setTimeout(() => void connect(true), 4000);

  setCallCardBeam({ connected: () => !!rot, point: (deg, label) => void point(deg, label) });

  return {
    connected: () => !!rot,
    point, pointAt, connect, disconnect,
    /** A spot was clicked: follow it when that's turned on. */
    spotClicked(call: string, where: [number, number] | string | null) { if (rot && cfg().follow && where) pointAt(where, call); },
    get heading() { return az; },
  };
}
export type RotatorUi = ReturnType<typeof initRotator>;
