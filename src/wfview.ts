// How a waterfall is shown: a plain waterfall, a spectrum (scope) trace above it like on Icom and Yaesu radios, a filled
// spectrum with peak hold, or a big spectrum alone; with the colours, brightness, contrast, speed, smoothing and (on
// FT8/FT4) a line at each slot change. Shared by the Digital screen's waterfall and the Waterfall strip.
// Callers hand over one row of levels (dB above the noise floor, one per pixel column); this keeps the history and
// draws the picture.
import { level, palette, PALETTES } from './palettes';
import { icon } from './ui/icons';

export type WfLayout = 'wf' | 'scope' | 'fill' | 'spec';
export type WfSpeed = 'slow' | 'normal' | 'fast';
export interface WfLook {
  palette: string; bright: number; contrast: number;
  layout: WfLayout;
  /** Share of the height for the spectrum (percent), where there's a spectrum and a waterfall. */
  specPct: number;
  speed: WfSpeed;
  /** Smoothing: 0 off, 1 some, 2 lots. */
  smooth: number;
  /** Lines across the waterfall at each FT8/FT4 slot change, with the time. */
  slots: boolean;
  /** Decoded FT8/FT4 messages written on the waterfall, inside the slot they were heard in. */
  labels: boolean;
}
export const WF_LAYOUTS: { id: WfLayout; label: string }[] = [
  { id: 'wf', label: 'Waterfall only' },
  { id: 'scope', label: 'Spectrum + waterfall (Icom-style)' },
  { id: 'fill', label: 'Filled spectrum + peak hold + waterfall' },
  { id: 'spec', label: 'Spectrum only' },
];
/** The look from saved settings, with defaults for anything not set yet. */
export function lookFrom(s: { wfPalette?: string; wfBright?: number; wfContrast?: number; wfLayout?: string; wfSpecPct?: number; wfSpeed?: string; wfSmooth?: number; wfSlots?: boolean; wfLabels?: boolean }): WfLook {
  const layout = (WF_LAYOUTS.some((l) => l.id === s.wfLayout) ? s.wfLayout : 'wf') as WfLayout;
  const speed = (['slow', 'normal', 'fast'].includes(s.wfSpeed ?? '') ? s.wfSpeed : 'normal') as WfSpeed;
  return {
    palette: s.wfPalette ?? 'classic', bright: s.wfBright ?? 6, contrast: s.wfContrast ?? 36, layout,
    specPct: clampPct(s.wfSpecPct ?? 40), speed, smooth: Math.max(0, Math.min(2, Math.round(s.wfSmooth ?? 0))), slots: s.wfSlots !== false,
    labels: !!s.wfLabels,
  };
}
/** Zoom steps for the Waterfall strip: 1 = the whole audio span, 2 = half of it… */
export const ZOOMS = [1, 2, 4, 8];
/** The zoom a mode starts with: WSPR's signals are all in 200 Hz, so 1/8 of the span (375 Hz); the rest the whole span. */
export const defaultZoom = (mode: string) => (mode === 'wspr' ? 8 : 1);
export const zoomOf = (z: number | undefined) => (ZOOMS.includes(Number(z)) ? Number(z) : 1);
export const clampPct = (p: number) => Math.max(15, Math.min(80, Math.round(p)));

/** Height of the spectrum area (px) for a layout. */
export function specHeight(look: Pick<WfLook, 'layout' | 'specPct'>, h: number): number {
  if (look.layout === 'wf') return 0;
  if (look.layout === 'spec') return h;
  return Math.round((h * clampPct(look.specPct)) / 100);
}
/** The smoothing factor for each new spectrum (1 = no smoothing). */
export const smoothK = (smooth: number) => [1, 0.45, 0.18][smooth] ?? 1;
/** Rows added per spectrum: slow = every other one, fast = two. */
export function rowsFor(speed: WfSpeed, n: number): number {
  if (speed === 'fast') return 2;
  if (speed === 'slow') return n % 2 === 0 ? 1 : 0;
  return 1;
}
/** dB above the floor → height in the spectrum area (0 = bottom, 1 = top), using brightness and contrast like the colours. */
export const traceFrac = (db: number, bright: number, contrast: number) => Math.max(0, Math.min(1, (db + bright) / Math.max(6, contrast)));

export class WfView {
  look: WfLook = lookFrom({});
  /** Slot length (ms) and the clock, for slot lines; null = no slots (not FT8/FT4). */
  slots: { ms: number; now: () => number } | null = null;
  private hist = document.createElement('canvas');
  private avg: Float32Array | null = null;
  private peak: Float32Array | null = null;
  private n = 0;
  private lastSlot = -1;
  /** Rows drawn so far, and the row count when each recent slot began (to place decoded messages in their slot). */
  private rowsDrawn = 0;
  private slotRow = new Map<number, number>();
  private dragging = false;
  private dragged = false;
  /** Draw on each new waterfall row (y = 0), e.g. a receive cursor that leaves a trail. */
  onRow: ((g: CanvasRenderingContext2D, w: number) => void) | null = null;
  /** Called as the spectrum height is dragged (percent); `done` at the end, to save it. */
  onSpecPct: ((pct: number, done: boolean) => void) | null = null;

  constructor(private c: HTMLCanvasElement) {
    // Drag the border between the spectrum and the waterfall to change their heights.
    const near = (e: PointerEvent) => {
      if (this.look.layout !== 'scope' && this.look.layout !== 'fill') return false;
      const r = c.getBoundingClientRect();
      const y = ((e.clientY - r.top) / r.height) * c.height;
      return Math.abs(y - specHeight(this.look, c.height)) < 7 * (window.devicePixelRatio || 1);
    };
    c.addEventListener('pointermove', (e) => {
      if (this.dragging) {
        const r = c.getBoundingClientRect();
        this.look.specPct = clampPct(((e.clientY - r.top) / r.height) * 100);
        this.dragged = true;
        this.onSpecPct?.(this.look.specPct, false);
        this.paint();
        return;
      }
      c.style.cursor = near(e) ? 'ns-resize' : '';
    });
    c.addEventListener('pointerdown', (e) => {
      if (!near(e)) return;
      this.dragging = true; this.dragged = false;
      c.setPointerCapture(e.pointerId);
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    const end = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      try { c.releasePointerCapture(e.pointerId); } catch { /* not captured */ }
      if (this.dragged) this.onSpecPct?.(this.look.specPct, true);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    // A drag isn't a click (which would tune).
    c.addEventListener('click', (e) => { if (this.dragged) { this.dragged = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }

  /**
   * The span or the left edge changed: move and stretch the history to match, so the old rows stay under their
   * frequencies (scale = old span / new span; dx = canvas px the picture moves right).
   */
  reframe(scale: number, dx: number) {
    const w = this.hist.width, h = this.hist.height;
    if (!w || !h) return;
    const nh = document.createElement('canvas'); nh.width = w; nh.height = h;
    const g = nh.getContext('2d');
    if (g) { g.imageSmoothingEnabled = false; g.drawImage(this.hist, 0, 0, w, h, dx, 0, w * scale, h); }
    this.hist = nh; this.avg = null; this.peak = null;
    this.paint();
  }

  /** Clear the history (a new span, band or mode). */
  clear() { const g = this.hist.getContext('2d'); g?.clearRect(0, 0, this.hist.width, this.hist.height); this.avg = null; this.peak = null; }

  /** Add one spectrum: dB above the noise floor per pixel column (NaN = nothing there). */
  push(db: Float32Array) {
    const c = this.c, w = c.width, h = c.height;
    if (this.hist.width !== w || this.hist.height !== h) {
      const old = this.hist.width ? this.hist : null;
      const nh = document.createElement('canvas'); nh.width = w; nh.height = h;
      if (old) nh.getContext('2d')!.drawImage(old, 0, 0, old.width, old.height, 0, 0, w, h);
      this.hist = nh; this.avg = null; this.peak = null;
    }
    if (!this.avg || this.avg.length !== w) { this.avg = Float32Array.from(db, (v) => (Number.isFinite(v) ? v : -30)); this.peak = Float32Array.from(this.avg); }
    const k = smoothK(this.look.smooth), avg = this.avg, peak = this.peak!;
    for (let x = 0; x < w; x++) {
      const v = Number.isFinite(db[x]) ? db[x] : -30;
      avg[x] += (v - avg[x]) * k;
      peak[x] = Math.max(peak[x] - 0.35, avg[x]);
    }
    const rows = rowsFor(this.look.speed, this.n++);
    if (rows && this.look.layout !== 'spec') {
      const g = this.hist.getContext('2d')!;
      const pal = palette(this.look.palette);
      const row = g.createImageData(w, 1);
      for (let x = 0; x < w; x++) {
        const v = Number.isFinite(db[x]) ? level(this.look.smooth ? avg[x] : db[x], this.look.bright, this.look.contrast) : 0;
        const [r, gg, b] = pal[v] ?? pal[0];
        row.data[x * 4] = r; row.data[x * 4 + 1] = gg; row.data[x * 4 + 2] = b; row.data[x * 4 + 3] = 255;
      }
      for (let i = 0; i < rows; i++) {
        g.drawImage(this.hist, 0, 0, w, h - 1, 0, 1, w, h - 1);
        g.putImageData(row, 0, 0);
        this.rowsDrawn++;
        this.onRow?.(g, w);
      }
      this.slotLine(g, w);
    }
    this.paint();
  }

  /** A line (and the time) across the waterfall when a new FT8/FT4 slot starts. */
  private slotLine(g: CanvasRenderingContext2D, w: number) {
    if (!this.slots) { this.lastSlot = -1; return; }
    const now = this.slots.now(), slot = Math.floor(now / this.slots.ms);
    if (slot === this.lastSlot) return;
    const first = this.lastSlot < 0;
    this.lastSlot = slot;
    this.slotRow.set(slot, this.rowsDrawn);
    for (const k of this.slotRow.keys()) if (k < slot - 8) this.slotRow.delete(k);
    if (first || !this.look.slots) return;
    const dpr = window.devicePixelRatio || 1;
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.fillRect(0, 0, w, Math.max(1, Math.round(dpr)));
    const t = new Date(slot * this.slots.ms);
    const label = `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}:${String(t.getUTCSeconds()).padStart(2, '0')}`;
    g.font = `${Math.round(10 * dpr)}px ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Roboto Mono", "DejaVu Sans Mono", "Liberation Mono", Menlo, monospace`;
    g.textBaseline = 'top';
    g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeText(label, 4 * dpr, 2 * dpr);
    g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(label, 4 * dpr, 2 * dpr);
  }

  /**
   * Write decoded messages on the waterfall: each one vertically at its audio frequency, reading upwards from where its
   * slot began, cut to fit the slot. `slotMs` is the slot's start (epoch ms); `maxHz` is the frequency at the right edge.
   */
  label(slotMs: number, items: { hz: number; text: string; color: string }[], maxHz: number, minHz = 0) {
    if (!this.slots || !this.look.labels || this.look.layout === 'spec' || !items.length) return;
    const start = this.slotRow.get(Math.floor(slotMs / this.slots.ms));
    if (start === undefined) return;
    const g = this.hist.getContext('2d');
    if (!g) return;
    const w = this.hist.width, dpr = window.devicePixelRatio || 1;
    const y0 = this.rowsDrawn - start;          // where the slot began, counted down from the top (newest) row
    const room = y0 - 4 * dpr;
    if (y0 <= 0 || room < 20 * dpr || y0 > this.hist.height) return;
    const size = Math.round(10 * dpr);
    g.save();
    g.font = `${size}px ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Roboto Mono", "DejaVu Sans Mono", "Liberation Mono", Menlo, monospace`;
    g.textBaseline = 'middle';
    g.lineWidth = 3 * dpr; g.lineJoin = 'round';
    for (const it of items) {
      const x = ((it.hz - minHz) / (maxHz - minHz)) * w;
      if (x < size || x > w - 2) continue;
      let t = it.text;
      while (t.length > 3 && g.measureText(t).width > room) t = `${t.slice(0, -2)}…`;
      g.save();
      g.translate(x, y0 - 2 * dpr);
      g.rotate(-Math.PI / 2);
      g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(t, 0, 0);
      g.fillStyle = it.color; g.fillText(t, 0, 0);
      g.restore();
    }
    g.restore();
    this.paint();
  }

  /** Draw the spectrum and the waterfall history onto the canvas. */
  paint() {
    const c = this.c, w = c.width, h = c.height;
    const g = c.getContext('2d')!;
    const sh = specHeight(this.look, h);
    if (sh < h) g.drawImage(this.hist, 0, 0, w, h - sh, 0, sh, w, h - sh);
    if (!sh) return;
    const pal = palette(this.look.palette);
    const dpr = window.devicePixelRatio || 1;
    // Background: near black for the Icom-style scope, the palette's dark end for the others.
    const dark = pal[10];
    g.fillStyle = this.look.layout === 'scope' ? '#05080d' : `rgb(${dark[0]},${dark[1]},${dark[2]})`;
    g.fillRect(0, 0, w, sh);
    // Grid: 10 dB steps above the noise floor, and 6 columns.
    const { bright, contrast } = this.look;
    const Y = (db: number) => sh - 3 * dpr - traceFrac(db, bright, contrast) * (sh - 8 * dpr);
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1;
    g.fillStyle = 'rgba(255,255,255,.5)'; g.font = `${Math.round(10 * dpr)}px system-ui, sans-serif`; g.textBaseline = 'bottom';
    for (let db = 10; db <= contrast; db += 10) {
      const y = Math.round(Y(db)) + 0.5;
      if (y < 10 * dpr || y > sh - 6 * dpr) continue;
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      g.fillText(`+${db} dB`, w - 44 * dpr, y - 1);
    }
    for (let i = 1; i < 6; i++) { const x = Math.round((w * i) / 6) + 0.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, sh); g.stroke(); }
    if (!this.avg) return;
    const avg = this.avg, peak = this.peak!;
    if (this.look.layout === 'fill' || this.look.layout === 'spec') {
      g.beginPath(); g.moveTo(0, sh);
      for (let x = 0; x < w; x++) g.lineTo(x, Y(avg[x]));
      g.lineTo(w, sh); g.closePath();
      const f = pal[200];
      g.fillStyle = `rgba(${f[0]},${f[1]},${f[2]},.5)`; g.fill();
      g.beginPath();
      for (let x = 0; x < w; x++) { const y = Y(peak[x]); if (x) g.lineTo(x, y); else g.moveTo(x, y); }
      g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = dpr; g.stroke();
    }
    g.beginPath();
    for (let x = 0; x < w; x++) { const y = Y(avg[x]); if (x) g.lineTo(x, y); else g.moveTo(x, y); }
    g.strokeStyle = this.look.layout === 'scope' ? '#e6f3ff' : '#ffffff'; g.lineWidth = 1.3 * dpr; g.stroke();
    // The border between the spectrum and the waterfall (drag it).
    if (sh < h) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, sh - Math.round(dpr), w, Math.max(1, Math.round(dpr))); }
  }
}

/** The look menu (layout, colours, brightness, contrast, spectrum height, speed, smoothing, slot lines). */
export function lookMenuHtml(p: string, withSlots: boolean, withView = false): string {
  return `<div class="dropdown wflook">
    <button type="button" class="sm icob" id="${p}LookBtn" title="Waterfall look: layout, colours, speed and more" aria-label="Waterfall look">${icon('palette')}</button>
    <div class="menu wflookmenu" id="${p}LookMenu" hidden>
      <label>Layout <select id="${p}Layout">${WF_LAYOUTS.map((l) => `<option value="${l.id}">${l.label}</option>`).join('')}</select></label>
      <label>Colours <select id="${p}Pal">${PALETTES.map((x) => `<option value="${x.id}">${x.label}</option>`).join('')}</select></label>
      <label>Brightness <input type="range" id="${p}Bright" min="-12" max="24" step="1" /></label>
      <label>Contrast <input type="range" id="${p}Contrast" min="12" max="70" step="1" title="Left = more contrast" /></label>
      <label data-specpct>Spectrum height <input type="range" id="${p}SpecPct" min="15" max="80" step="1" title="Or drag the line between the spectrum and the waterfall" /></label>
      ${withView ? `<label>Span <select id="${p}Zoom" title="How much of the audio to show (or scroll over the waterfall, or the − and + buttons)">${ZOOMS.map((z) => `<option value="${z}">${z === 1 ? 'Full' : `1/${z}`}</option>`).join('')}</select></label>
      <label class="wfchk"><span><input type="checkbox" id="${p}Centre" /> Keep the selected frequency in the centre</span></label>` : ''}
      <label>Speed <select id="${p}Speed"><option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option></select></label>
      <label>Smoothing <select id="${p}Smooth"><option value="0">Off</option><option value="1">Some</option><option value="2">Lots</option></select></label>
      ${withSlots ? `<label class="wfchk"><span><input type="checkbox" id="${p}Slots" /> Slot lines with the time (FT8/FT4)</span></label>
      <label class="wfchk"><span><input type="checkbox" id="${p}Labels" /> Decoded messages on the waterfall (CQs in green)</span></label>` : ''}
      <p class="hint">${withView ? 'Colours and layout are shared with the Digital screen; Span and centring are for this waterfall.' : 'Shared by the Digital screen and the Waterfall strip.'}</p>
    </div></div>`;
}

/**
 * Put a menu by its button, kept on screen: below it if it fits, otherwise above it (the Waterfall strip is at the
 * bottom of the window), and scrolling if it fits neither way.
 */
export function placeMenu(menu: HTMLElement, r: DOMRect, width: number) {
  const pad = 8, vh = window.innerHeight;
  menu.style.maxHeight = '';
  menu.style.left = `${Math.max(6, Math.min(r.right - width, window.innerWidth - width - 10))}px`;
  const h = menu.scrollHeight;
  const below = vh - r.bottom - pad - 4, above = r.top - pad - 4;
  if (h <= below || below >= above) {
    menu.style.top = `${r.bottom + 4}px`;
    menu.style.maxHeight = `${Math.max(120, below)}px`;
  } else {
    const fit = Math.min(h, above);
    menu.style.top = `${r.top - 4 - fit}px`;
    menu.style.maxHeight = `${fit}px`;
  }
}

type LookSettings = { wfZoom?: number; wfCentre?: boolean; wfPalette?: string; wfBright?: number; wfContrast?: number; wfLayout?: string; wfSpecPct?: number; wfSpeed?: string; wfSmooth?: number; wfSlots?: boolean; wfLabels?: boolean };
/** Wire up a look menu: fill it from settings, save changes, and call back so the views redraw. */
export function bindLookMenu(root: ParentNode, p: string, s: () => LookSettings, save: () => void, changed: () => void) {
  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const menu = $(`${p}LookMenu`);
  const fill = () => {
    const l = lookFrom(s());
    $<HTMLSelectElement>(`${p}Layout`).value = l.layout;
    $<HTMLSelectElement>(`${p}Pal`).value = l.palette;
    $<HTMLInputElement>(`${p}Bright`).value = String(l.bright);
    $<HTMLInputElement>(`${p}Contrast`).value = String(l.contrast);
    $<HTMLInputElement>(`${p}SpecPct`).value = String(l.specPct);
    $<HTMLSelectElement>(`${p}Speed`).value = l.speed;
    $<HTMLSelectElement>(`${p}Smooth`).value = String(l.smooth);
    const sl = root.querySelector<HTMLInputElement>(`#${p}Slots`); if (sl) sl.checked = l.slots;
    const lb = root.querySelector<HTMLInputElement>(`#${p}Labels`); if (lb) lb.checked = l.labels;
    const zm = root.querySelector<HTMLSelectElement>(`#${p}Zoom`); if (zm) zm.value = String(zoomOf(s().wfZoom));
    const ce = root.querySelector<HTMLInputElement>(`#${p}Centre`); if (ce) ce.checked = s().wfCentre !== false;
    (menu.querySelector('[data-specpct]') as HTMLElement).hidden = l.layout !== 'scope' && l.layout !== 'fill';
  };
  fill();
  $(`${p}LookBtn`).addEventListener('click', (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    if (menu.hidden) return;
    fill();
    placeMenu(menu, $(`${p}LookBtn`).getBoundingClientRect(), 330);
  });
  menu.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', () => { menu.hidden = true; });
  const read = () => {
    const x = s();
    x.wfLayout = $<HTMLSelectElement>(`${p}Layout`).value;
    x.wfPalette = $<HTMLSelectElement>(`${p}Pal`).value;
    x.wfBright = Number($<HTMLInputElement>(`${p}Bright`).value);
    x.wfContrast = Number($<HTMLInputElement>(`${p}Contrast`).value);
    x.wfSpecPct = Number($<HTMLInputElement>(`${p}SpecPct`).value);
    x.wfSpeed = $<HTMLSelectElement>(`${p}Speed`).value;
    x.wfSmooth = Number($<HTMLSelectElement>(`${p}Smooth`).value);
    const sl = root.querySelector<HTMLInputElement>(`#${p}Slots`); if (sl) x.wfSlots = sl.checked;
    const lb = root.querySelector<HTMLInputElement>(`#${p}Labels`); if (lb) x.wfLabels = lb.checked;
    const zm = root.querySelector<HTMLSelectElement>(`#${p}Zoom`); if (zm) x.wfZoom = zoomOf(Number(zm.value));
    const ce = root.querySelector<HTMLInputElement>(`#${p}Centre`); if (ce) x.wfCentre = ce.checked;
    (menu.querySelector('[data-specpct]') as HTMLElement).hidden = x.wfLayout !== 'scope' && x.wfLayout !== 'fill';
    changed();
  };
  menu.addEventListener('input', read);
  menu.addEventListener('change', () => { read(); save(); });
  return { refresh: fill };
}
