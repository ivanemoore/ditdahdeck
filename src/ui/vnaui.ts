// Antenna SWR sweep with a NanoVNA (H4 or F V2, stock firmware or DipStick) over USB: pick a band, sweep, see the SWR
// across it with the best match and the 2:1 range, keep sweeps by antenna and compare them. Rig ▾ → SWR sweep.
import { BANDS, bandOf } from '../bands';
import { allocation } from '../region';
import { bestOf, NanoVna, toSwr, type SwrPoint } from '../vna/nanovna';
import { SimNanoVnaTransport } from '../transport/sim-nanovna';
import { pickSerial, platform } from '../platform';
import type { Transport } from '../radio/types';

export interface SavedSweep { id: string; antenna: string; label: string; t: number; points: [number, number, number, number][] }
export const SWEEPS_KEY = 'ditdahdeck.sweeps.v1';
const MAX_SAVED = 40;

export interface VnaDeps {
  antenna: () => string;
  freqHz: () => number;
  /** Is the radio on the USB serial port (Android has one, so the NanoVNA needs it free)? */
  radioOnUsb: () => boolean;
  flash: (m: string, bad?: boolean) => void;
  saveText: (name: string, text: string) => void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const mhz = (hz: number) => (hz / 1e6).toFixed(3);
/** How many gaps between the SWR chart's frequency labels: up to 6, as many as fit with room between them. */
export function vnaTicks(width: number, labelW: number): number {
  return Math.max(2, Math.min(6, Math.floor(width / (labelW * 1.7))));   // the end labels are pulled inside: more than a label's room
}
export function loadSweeps(): SavedSweep[] { try { const v = JSON.parse(localStorage.getItem(SWEEPS_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
function storeSweeps(l: SavedSweep[]) { for (;;) { try { localStorage.setItem(SWEEPS_KEY, JSON.stringify(l.slice(0, MAX_SAVED))); return; } catch { if (!l.length) return; l.pop(); } } }

/** The range to sweep for a band: its allocation, plus a margin each side so the dip shows when it's off the band. */
export function bandRange(band: string): [number, number] {
  if (band === 'hf') return [1.8e6, 30e6];
  const b = allocation(band) ?? BANDS.find((x) => x.name === band) ?? BANDS[3];
  const w = b.hi - b.lo, m = Math.max(w * 0.4, 150e3);
  return [Math.max(100e3, b.lo - m), b.hi + m];
}
/** The summary line of a sweep. */
export function sweepText(pts: SwrPoint[], band?: { lo: number; hi: number }): string {
  const b = bestOf(pts);
  if (!b) return 'No points';
  const m = b.min;
  let s = `Best ${m.swr.toFixed(2)}:1 at ${mhz(m.hz)} MHz (${Math.round(m.r)} ${m.x >= 0 ? '+' : '−'} j${Math.abs(Math.round(m.x))} Ω)`;
  if (b.lo !== undefined) {
    s += `; under 2:1 from ${mhz(b.lo)} to ${mhz(b.hi!)} MHz`;
    if (band) s += band.lo >= b.lo && band.hi <= b.hi! ? ' (the whole band)' : b.hi! < band.lo || b.lo > band.hi ? ' (outside the band)' : ' (part of the band)';
  } else s += '; nowhere under 2:1';
  if (band && (m.hz < band.lo || m.hz > band.hi)) s += `. The dip is ${m.hz < band.lo ? 'below' : 'above'} the band: the antenna is ${m.hz < band.lo ? 'too long' : 'too short'}`;
  return s;
}

export function initVnaUi(d: VnaDeps) {
  let vna: NanoVna | null = null, pts: SwrPoint[] = [], overlay: SwrPoint[] | null = null, overlayName = '', busy = false, repeat = false;
  let dlg: HTMLDialogElement | null = null;
  const q = <T extends HTMLElement>(s: string) => dlg!.querySelector(s) as T;
  const range = (): [number, number] => {
    const b = q<HTMLSelectElement>('.vnBand').value;
    if (b === 'custom') { const a = Number(q<HTMLInputElement>('.vnFrom').value) * 1e6, z = Number(q<HTMLInputElement>('.vnTo').value) * 1e6; return a > 0 && z > a ? [a, z] : [13.5e6, 15e6]; }
    return bandRange(b);
  };
  const bandEdges = () => { const b = q<HTMLSelectElement>('.vnBand').value; return b === 'hf' || b === 'custom' ? undefined : allocation(b) ?? undefined; };

  function open() {
    if (!dlg) build();
    renderSaved(); status();
    if (!dlg!.open) dlg!.showModal();
    requestAnimationFrame(draw);
  }
  function build() {
    dlg = document.createElement('dialog');
    dlg.id = 'dlgVna'; dlg.className = 'deskdlg vnadlg';
    const cur = bandOf(d.freqHz())?.name ?? '20';
    dlg.innerHTML = `<form method="dialog">
      <div class="sumhead"><h2>Antenna SWR sweep</h2><span class="spacer"></span><button value="close" class="sm">Close</button></div>
      <div class="row"><button type="button" class="sm primary vnConn">Connect the NanoVNA</button><span class="hint vnInfo"></span></div>
      <div class="row">
        <label>Band <select class="vnBand">${BANDS.filter((b) => b.hi <= 60e6 && allocation(b.name)).map((b) => `<option value="${b.name}" ${b.name === cur ? 'selected' : ''}>${b.name} m</option>`).join('')}<option value="hf">All HF (1.8–30 MHz)</option><option value="custom">Custom…</option></select></label>
        <label class="vnCust" hidden>From <input class="vnFrom sm" inputmode="decimal" size="7" placeholder="MHz" /></label><label class="vnCust" hidden>to <input class="vnTo sm" inputmode="decimal" size="7" placeholder="MHz" /></label>
        <button type="button" class="sm vnGo" disabled>Sweep</button>
        <label class="hint inl" title="Sweep over and over, for adjusting the antenna"><input type="checkbox" class="vnRep" /> <span>Keep sweeping</span></label>
      </div>
      <canvas class="vnPlot" height="260"></canvas>
      <div class="vnRead hint mono">&nbsp;</div>
      <p class="vnSum"></p>
      <div class="row"><label class="grow">Antenna <input class="vnAnt" maxlength="40" /></label><button type="button" class="sm vnSave" disabled>Save sweep</button><button type="button" class="sm vnCsv" disabled>Export CSV</button></div>
      <h3>Saved sweeps</h3><div class="vnSaved"></div>
      <p class="hint">Uses the NanoVNA's own calibration: calibrate it at the end of the feed line (DipStick walks you through OPEN, SHORT and LOAD). The NanoVNA's screen pauses while DitDahDeck sweeps.${platform === 'android' ? ' On a phone the NanoVNA takes the USB port: disconnect the radio first.' : ''}</p>
    </form>`;
    document.body.append(dlg);
    q<HTMLInputElement>('.vnAnt').value = d.antenna();
    q('.vnConn').addEventListener('click', () => void (vna ? disconnect() : connect()));
    q('.vnGo').addEventListener('click', () => void sweep());
    q('.vnBand').addEventListener('change', () => { dlg!.querySelectorAll<HTMLElement>('.vnCust').forEach((x) => { x.hidden = q<HTMLSelectElement>('.vnBand').value !== 'custom'; }); pts = []; draw(); summary(); });
    q('.vnRep').addEventListener('change', () => { repeat = q<HTMLInputElement>('.vnRep').checked; if (repeat && vna && !busy) void sweep(); });
    q('.vnSave').addEventListener('click', save);
    q('.vnCsv').addEventListener('click', () => {
      if (!pts.length) return;
      const name = `${(q<HTMLInputElement>('.vnAnt').value.trim() || 'antenna').replace(/[^\p{L}\p{N} ._-]/gu, '')} sweep ${new Date().toISOString().slice(0, 10)}.csv`;
      d.saveText(name, `MHz,SWR,R ohm,X ohm\n${pts.map((p) => `${(p.hz / 1e6).toFixed(6)},${p.swr.toFixed(3)},${p.r.toFixed(1)},${p.x.toFixed(1)}`).join('\n')}\n`);
    });
    q('.vnSaved').addEventListener('click', (e) => {
      const t = e.target as HTMLElement, id = t.closest<HTMLElement>('[data-sid]')?.dataset.sid;
      const s = id ? loadSweeps().find((x) => x.id === id) : undefined;
      if (!s) return;
      if (t.closest('[data-sdel]')) { if (confirm(`Delete the sweep "${s.antenna}, ${s.label}"?`)) { storeSweeps(loadSweeps().filter((x) => x.id !== id)); if (overlayName === s.id) overlay = null; renderSaved(); draw(); } return; }
      overlay = overlayName === s.id ? null : s.points.map(([hz, swr, r, x]) => ({ hz, swr, r, x }));
      overlayName = overlay ? s.id : '';
      renderSaved(); draw();
    });
    dlg.addEventListener('close', () => { repeat = false; q<HTMLInputElement>('.vnRep').checked = false; });
    const cv = q<HTMLCanvasElement>('.vnPlot');
    cv.addEventListener('pointermove', (e) => readout(e));
    new ResizeObserver(() => draw()).observe(cv);
  }

  function status() {
    if (!dlg) return;
    q('.vnConn').textContent = vna ? 'Disconnect' : 'Connect the NanoVNA';
    q('.vnInfo').textContent = vna ? vna.info : 'Plug the NanoVNA into USB, turn it on, then connect.';
    q<HTMLButtonElement>('.vnGo').disabled = !vna || busy;
    q<HTMLButtonElement>('.vnSave').disabled = q<HTMLButtonElement>('.vnCsv').disabled = !pts.length;
  }
  async function connect() {
    if (platform === 'android' && d.radioOnUsb()) { d.flash('Disconnect the radio first: on a phone the NanoVNA needs the USB port', true); return; }
    let t: Transport;
    try {
      // Demo mode: a pretend NanoVNA on a pretend antenna.
      t = new URLSearchParams(location.search).has('demo') ? new SimNanoVnaTransport() : await pickSerial({ baudRate: 115200, stopBits: 1 });
    } catch (e) { if ((e as Error).name !== 'NotFoundError') d.flash((e as Error).message, true); return; }
    const v = new NanoVna(t);
    q('.vnInfo').textContent = 'Connecting…';
    try { await v.open(); vna = v; d.flash(`Connected: ${v.info}`); }
    catch (e) { await v.close(); d.flash((e as Error).message, true); }
    status();
  }
  async function disconnect() { repeat = false; const v = vna; vna = null; await v?.close(); status(); }
  async function sweep() {
    if (!vna || busy) return;
    busy = true; status();
    const [a, b] = range();
    try {
      const pieces = b - a > 10e6 ? 4 : 1;
      pts = (await vna.sweep(a, b, pieces, (k) => { if (pieces > 1) q('.vnSum').textContent = `Sweeping… ${k} of ${pieces}`; })).map(toSwr);
    } catch (e) { d.flash(`Sweep failed: ${(e as Error).message}`, true); repeat = false; }
    busy = false; status(); draw(); summary();
    if (repeat && vna && dlg?.open) setTimeout(() => void sweep(), 300);
  }
  function summary() { if (dlg) q('.vnSum').textContent = pts.length ? sweepText(pts, bandEdges()) : ''; }
  function save() {
    if (!pts.length) return;
    const antenna = q<HTMLInputElement>('.vnAnt').value.trim() || 'Antenna';
    const b = q<HTMLSelectElement>('.vnBand'), label = `${b.options[b.selectedIndex].text}, ${new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`;
    const l = loadSweeps();
    l.unshift({ id: `s${Date.now().toString(36)}`, antenna, label, t: Date.now(), points: pts.map((p) => [Math.round(p.hz), +p.swr.toFixed(3), +p.r.toFixed(1), +p.x.toFixed(1)]) });
    storeSweeps(l); renderSaved();
    d.flash(`Saved the sweep for ${antenna}`);
  }
  function renderSaved() {
    if (!dlg) return;
    const l = loadSweeps();
    q('.vnSaved').innerHTML = l.length ? l.map((s) => {
      const best = bestOf(s.points.map(([hz, swr, r, x]) => ({ hz, swr, r, x })));
      return `<div class="vnrow${overlayName === s.id ? ' on' : ''}" data-sid="${s.id}"><b>${esc(s.antenna)}</b> <span class="hint">${esc(s.label)}</span>${best ? ` <span class="mono">${best.min.swr.toFixed(2)}:1 @ ${mhz(best.min.hz)}</span>` : ''}<button type="button" class="mini" data-sshow>${overlayName === s.id ? 'Hide' : 'Compare'}</button><button type="button" class="mini" data-sdel aria-label="Delete">✕</button></div>`;
    }).join('') : '<p class="hint">Saved sweeps show here: compare one with the sweep you just made (after moving the antenna, trimming it, or at another park).</p>';
  }

  // ---- the plot: SWR 1–5 against frequency, the band shaded, 1.5 / 2 / 3 lines ----
  let geom = { x0: 0, w: 1, a: 0, b: 1 };
  function draw() {
    if (!dlg) return;
    const cv = q<HTMLCanvasElement>('.vnPlot'), dpr = window.devicePixelRatio || 1;
    const W = Math.max(300, cv.clientWidth), H = 260;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d')!; g.scale(dpr, dpr);
    const css = (v: string, f: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || f;
    const ink = css('--muted', '#8b9bab'), line = css('--line', '#2a3440'), acc = css('--accent', '#f5a524'), good = css('--good', '#3ddc97');
    const [a, b] = pts.length ? [pts[0].hz, pts[pts.length - 1].hz] : range();
    const x0 = 34, x1 = W - 8, y0 = 8, y1 = H - 22, top = 5;
    const X = (hz: number) => x0 + ((hz - a) / (b - a)) * (x1 - x0), Y = (s: number) => y1 - ((Math.min(top, s) - 1) / (top - 1)) * (y1 - y0);
    geom = { x0, w: x1 - x0, a, b };
    g.clearRect(0, 0, W, H);
    const be = bandEdges();
    if (be) { g.fillStyle = 'rgba(61,220,151,0.08)'; g.fillRect(X(Math.max(a, be.lo)), y0, X(Math.min(b, be.hi)) - X(Math.max(a, be.lo)), y1 - y0); }
    g.font = '11px system-ui, sans-serif'; g.fillStyle = ink; g.strokeStyle = line; g.lineWidth = 1;
    for (const s of [1, 1.5, 2, 3, 4, 5]) { g.beginPath(); g.moveTo(x0, Y(s)); g.lineTo(x1, Y(s)); g.setLineDash(s === 2 ? [] : [2, 3]); g.stroke(); g.fillText(`${s}`, 4, Y(s) + 4); }
    g.setLineDash([]);
    // As many frequency labels as fit (on a phone 6 ran into each other at the right-hand end), each centred on its
    // tick and kept inside the chart.
    const ticks = vnaTicks(x1 - x0, g.measureText('14.000').width);
    for (let i = 0; i <= ticks; i++) {
      const hz = a + ((b - a) * i) / ticks, t = (hz / 1e6).toFixed(b - a > 5e6 ? 1 : 3), w = g.measureText(t).width;
      g.fillText(t, Math.max(x0 - 4, Math.min(x1 - w, X(hz) - w / 2)), H - 6);
    }
    const plot = (p: SwrPoint[], color: string, width: number) => {
      g.beginPath(); g.strokeStyle = color; g.lineWidth = width;
      p.forEach((pt, i) => (i ? g.lineTo(X(pt.hz), Y(pt.swr)) : g.moveTo(X(pt.hz), Y(pt.swr)))); g.stroke();
    };
    if (overlay?.length) plot(overlay.filter((p) => p.hz >= a && p.hz <= b), ink, 1.5);
    if (pts.length) {
      plot(pts, acc, 2);
      const m = bestOf(pts)!.min;
      g.fillStyle = good; g.beginPath(); g.arc(X(m.hz), Y(m.swr), 4, 0, 7); g.fill();
    } else { g.fillStyle = ink; g.fillText(vna ? 'Press Sweep' : 'Connect the NanoVNA, then Sweep', x0 + 10, y0 + 20); }
  }
  function readout(e: PointerEvent) {
    if (!pts.length || !dlg) return;
    const r = (e.target as HTMLElement).getBoundingClientRect(), hz = geom.a + ((e.clientX - r.left - geom.x0) / geom.w) * (geom.b - geom.a);
    const p = pts.reduce((x, y) => (Math.abs(y.hz - hz) < Math.abs(x.hz - hz) ? y : x));
    q('.vnRead').textContent = `${mhz(p.hz)} MHz  SWR ${p.swr >= 99 ? '—' : p.swr.toFixed(2)}  Z ${Math.round(p.r)} ${p.x >= 0 ? '+' : '−'} j${Math.abs(Math.round(p.x))} Ω`;
  }
  return { open };
}
