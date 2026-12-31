import { drawScaleBase } from './ui/freqscale';
import { sideways, WheelSteps } from './wheelsteps';
import { onReopen, useRadioAudio, type AudioUse } from './audiohub';
import type { AnalyserLike } from './analyser';
// Full-width audio waterfall strip (under the spots, above the log bar).
// Draws the radio's receive audio, marks spots inside the passband, and turns a click into a frequency.
export interface WfMarker { hz: number; label: string; color?: string }
export interface WfDeps {
  /** Dial frequency and mode of the radio (mode decides which side of the dial the audio is). */
  rig(): { dialHz: number; mode: string; connected: boolean; pitchHz?: number };
  markers(): WfMarker[];
  /** Click on an RF frequency (already corrected for mode), plus the audio offset clicked. */
  onPick(rfHz: number, audioHz: number): void;
  /** Extra overlay (e.g. the PSK31 receive marker), audio Hz. */
  cursorHz?(): number | null;
  /** Width (Hz) of the signal the receive cursor decodes: drawn as a bracket on the scale and down the waterfall. */
  cursorBw?(): number | null;
  /** A fixed working range (audio Hz), e.g. WSPR's 1400–1600: a bracket on the scale and its edges down the waterfall. */
  bandHz?(): [number, number] | null;
  /** Keep the noise floor near black (keyboard modes, like fldigi); otherwise weak signals keep their full level. */
  quietNoise?(): boolean;
}

/**
 * Audio offset (Hz) → RF frequency for a given dial and mode.
 * In CW the dial shows the frequency of a signal heard at the pitch (e.g. 600 Hz), so audio = pitch ↔ RF = dial.
 */
export function audioToRf(dialHz: number, mode: string, audioHz: number, pitchHz = 0): number {
  const lower = mode === 'LSB' || mode === 'DATA-L' || mode === 'CW-R' || mode === 'RTTY';
  const off = mode.startsWith('CW') ? pitchHz : 0;
  return lower ? dialHz - (audioHz - off) : dialHz + (audioHz - off);
}
export function rfToAudio(dialHz: number, mode: string, rfHz: number, pitchHz = 0): number {
  const lower = mode === 'LSB' || mode === 'DATA-L' || mode === 'CW-R' || mode === 'RTTY';
  const off = mode.startsWith('CW') ? pitchHz : 0;
  return (lower ? dialHz - rfHz : rfHz - dialHz) + off;
}

import { lookFrom, WfView, zoomOf, ZOOMS, type WfLook } from './wfview';
import { touchZoom } from './ui/touchzoom';

/**
 * What part of the audio the strip shows: `span` Hz from `lo`. Zoom 1 = all of 0…maxHz. With `centre` and a selected
 * frequency, that frequency sits in the middle even near an edge (the part below 0 Hz or above maxHz is dark); otherwise
 * the view stays where it was, kept mostly over the audio.
 */
export function viewWindow(maxHz: number, zoom: number, centre: boolean, target: number | null, lo: number): { lo: number; span: number } {
  const span = maxHz / zoomOf(zoom);
  if (centre && target != null && Number.isFinite(target)) return { lo: Math.round(target - span / 2), span };
  if (span >= maxHz) return { lo: 0, span };
  return { lo: Math.round(Math.max(-span / 2, Math.min(maxHz - span / 2, lo))), span };
}

export class WaterfallStrip {
  /** How it looks: layout, colours, brightness, contrast, speed… (shared with the Digital screen). */
  get look(): WfLook { return this.view.look; }
  set look(l: WfLook) { this.view.look = l; this.view.paint(); }
  /** Spectrum and waterfall drawing (wfview.ts). */
  readonly view: WfView;
  private rowDb: Float32Array | null = null;
  /** The input's sample rate (an object so callers can read ctx.sampleRate as with Web Audio). */
  ctx: { readonly sampleRate: number } | null = null;
  analyser: AnalyserLike | null = null;
  /** Audio span shown: 3 kHz for voice/data, narrower in CW so the signals in the CW filter are easy to see. */
  maxHz = 3000;
  /** Zoom (1 = the whole span, 2 = half…) and whether the selected frequency is kept in the middle. */
  zoom = 1;
  centre = true;
  /** The audio shown: viewSpan Hz from viewLo (set by viewWindow on each frame). */
  viewLo = 0;
  viewSpan = 3000;
  /** The zoom changed from the waterfall itself (wheel or buttons): save it. */
  onZoom: ((zoom: number) => void) | null = null;
  running = false;
  /** Per-bin noise floor (dB): evens out the radio's filter shape so the passband isn't one solid colour. */
  private binFloor: Float32Array | null = null;
  private warm = 0;
  private spec: Float32Array<ArrayBuffer> | null = null;
  private frame = 0;
  private drawn = 0;
  private raf = 0;
  /** Audio samples for decoders (PSK31): called with each block at ctx.sampleRate. */
  onSamples: ((d: Float32Array, rate: number) => void) | null = null;
  /** More listeners for the same audio (e.g. the CW decoder). */
  taps = new Set<(d: Float32Array, rate: number) => void>();

  constructor(private wf: HTMLCanvasElement, private scale: HTMLCanvasElement, private deps: WfDeps) {
    this.view = new WfView(wf);
    this.view.look = lookFrom({});
    // The receive cursor (PSK etc.) leaves a thin trail down the waterfall.
    this.view.onRow = (g, w) => {
      const band = this.deps.bandHz?.();
      if (band) {
        g.fillStyle = 'rgba(154,220,245,.8)';
        g.fillRect(Math.round(this.frac(band[0]) * w), 0, 1, 1);
        g.fillRect(Math.round(this.frac(band[1]) * w), 0, 1, 1);
      }
      const cur = this.deps.cursorHz?.();
      if (cur == null) return;
      const bw = this.deps.cursorBw?.();
      if (bw) { // the bracket's edges, like fldigi's: which signal is being decoded
        g.fillStyle = 'rgba(255,72,72,.8)';
        g.fillRect(Math.round(this.frac(cur - bw / 2) * w), 0, 1, 1);
        g.fillRect(Math.round(this.frac(cur + bw / 2) * w), 0, 1, 1);
      } else { g.fillStyle = 'rgba(61,220,151,.9)'; g.fillRect(Math.round(this.frac(cur) * w), 0, 1, 1); }
    };
    // On a touch screen: pinch to zoom, drag sideways to slide (when not centred on a frequency).
    const tz = touchZoom(wf, { zoom: (dir, x) => this.zoomBy(dir, this.hzAt(x)), pan: (share) => { if (!this.centre || this.target() == null) this.pan(-share); } });
    const pick = (e: MouseEvent) => {
      if (tz.swallowClick()) return;
      // Work out the view first: before the first frame is drawn (audio still opening) it's still the default one,
      // and a click in the middle would land on 1500 Hz rather than on the centred frequency shown a moment later.
      this.reframe();
      const audio = Math.round(this.hzAt(e.clientX));
      if (audio < 0 || audio > this.maxHz) return; // the dark part beyond the audio
      const rig = this.deps.rig();
      this.deps.onPick(audioToRf(rig.dialHz, rig.mode, audio, rig.pitchHz), audio);
    };
    wf.addEventListener('click', pick);
    scale.addEventListener('click', pick);
    // Scroll to zoom (around the pointer when not centring); sideways or with Shift to slide along the audio.
    // A step per mouse notch or per bit of trackpad scrolling (wheelsteps.ts), not one per event.
    const zoomW = new WheelSteps(), panW = new WheelSteps();
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const side = e.shiftKey ? e.deltaY : e.deltaX;
      if (Math.abs(side) > Math.abs(e.shiftKey ? 0 : e.deltaY)) {
        const n = panW.step(sideways(e));
        if (n && (!this.centre || this.target() == null)) this.pan(-n * 0.15);
        return;
      }
      const n = zoomW.step(e);
      for (let i = 0; i < Math.abs(n); i++) this.zoomBy(n > 0 ? 1 : -1, this.hzAt(e.clientX));
    };
    wf.addEventListener('wheel', wheel, { passive: false });
    scale.addEventListener('wheel', wheel, { passive: false });
  }

  /** Audio Hz → 0…1 across the canvas. */
  frac(hz: number) { return (hz - this.viewLo) / this.viewSpan; }
  /** A screen x → audio Hz. */
  hzAt(clientX: number) { const r = this.wf.getBoundingClientRect(); return this.viewLo + ((clientX - r.left) / Math.max(1, r.width)) * this.viewSpan; }
  /** The selected frequency to keep in the middle (the receive or transmit cursor; the pitch in CW). */
  target(): number | null {
    const c = this.deps.cursorHz?.();
    if (c != null) return c;
    const rig = this.deps.rig();
    return rig.mode.startsWith('CW') && rig.pitchHz ? rig.pitchHz : null;
  }
  /** One zoom step in (+1) or out (−1), keeping `anchorHz` under the pointer when not centring. */
  zoomBy(dir: 1 | -1, anchorHz?: number) {
    const i = ZOOMS.indexOf(zoomOf(this.zoom)), next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))];
    if (next === this.zoom) return;
    if (!(this.centre && this.target() != null)) {
      const a = anchorHz ?? this.viewLo + this.viewSpan / 2, f = (a - this.viewLo) / this.viewSpan;
      this.viewLo = a - f * (this.maxHz / next);
    }
    this.zoom = next;
    this.onZoom?.(next);
    this.reframe();
  }
  /** Slide along the audio by a share of the span (when not centring). */
  pan(share: number) { this.viewLo += share * this.viewSpan; this.reframe(); }
  /** Put the selected frequency in the middle now (centring off: once). */
  recentre() {
    const t = this.target();
    if (t == null) return;
    this.viewLo = t - this.viewSpan / 2;
    this.reframe(true);
  }
  /** Work out the view again; move the history with it. `force` keeps a recentred lo even when not centring. */
  reframe(force = false) {
    const oldLo = this.shownLo, oldSpan = this.shownSpan;
    const v = force ? { lo: Math.round(this.viewLo), span: this.maxHz / zoomOf(this.zoom) } : viewWindow(this.maxHz, this.zoom, this.centre, this.target(), this.viewLo);
    this.viewLo = v.lo; this.viewSpan = v.span;
    if (v.lo === this.shownLo && v.span === oldSpan) return;
    const w = this.wf.width;
    if (oldSpan > 0 && w) this.view.reframe(oldSpan / v.span, ((oldLo - v.lo) / v.span) * w);
    this.shownLo = v.lo; this.shownSpan = v.span;
    this.drawScale();
  }
  /** The window the history was drawn with. */
  private shownLo = 0;
  private shownSpan = 3000;

  /** The shared radio audio (audiohub.ts) while running. */
  private use: AudioUse | null = null;
  private offReopen: (() => void) | null = null;
  private readonly tap = (d: Float32Array, r: number) => {
    this.onSamples?.(d, r);
    for (const t of this.taps) t(d, r);
  };
  private buildNodes() {
    const u = this.use!;
    this.ctx = { get sampleRate() { return u.sampleRate; } };
    try { this.analyser?.disconnect(); } catch { /* already gone */ }
    this.analyser = u.createAnalyser(8192, 0.2);
  }

  async start(deviceId: string) {
    this.stop();
    this.use = await useRadioAudio(deviceId, this.tap);
    this.buildNodes();
    this.offReopen = onReopen(() => { if (this.use) this.buildNodes(); });
    this.running = true;
    const loop = () => { if (!this.running) return; this.raf = requestAnimationFrame(loop); if (this.frame++ % 2 === 0) this.draw(); };
    loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.offReopen?.(); this.offReopen = null;
    try { this.analyser?.disconnect(); } catch { /* already gone */ }
    this.use?.release(); this.use = null;
    this.ctx = null; this.analyser = null;
  }

  private fit() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(200, Math.round(this.wf.clientWidth * dpr));
    const h = Math.max(40, Math.round(this.wf.clientHeight * dpr));
    if (this.wf.width !== w || this.wf.height !== h) { this.wf.width = w; this.wf.height = h; }
  }

  drawScale() {
    const rig = this.deps.rig();
    const base = drawScaleBase(this.scale, {
      minHz: this.viewLo,
      maxHz: this.viewLo + this.viewSpan,
      toRf: rig.connected && rig.dialHz ? (hz) => audioToRf(rig.dialHz!, rig.mode, hz, rig.pitchHz) : null,
    });
    if (!base) return;
    const { g: c, dpr } = base;
    const h = this.scale.height, px = base.px;
    c.font = `${Math.round(10 * dpr)}px system-ui`;
    for (const m of this.deps.markers()) {
      if (m.hz < Math.max(0, this.viewLo) || m.hz > Math.min(this.maxHz, this.viewLo + this.viewSpan)) continue;
      c.fillStyle = m.color ?? '#ffb020';
      c.fillRect(px(m.hz) - 1, h - 9, 3, 9);
      c.fillText(m.label, px(m.hz) + 3, h - 2);
    }
    const band = this.deps.bandHz?.();
    if (band) {
      // The working range, like the RTTY bracket but light blue and fixed: a bar along the bottom with end posts.
      const a = px(band[0]), b = px(band[1]), t = Math.max(2, Math.round(3 * dpr));
      c.fillStyle = 'rgba(154,220,245,.18)'; c.fillRect(a, 0, b - a, h);
      c.fillStyle = '#9adcf5';
      c.fillRect(a, h - t, b - a, t); c.fillRect(a, h - 3 * t, t / 1.5, 3 * t); c.fillRect(b - t / 1.5, h - 3 * t, t / 1.5, 3 * t);
    }
    const cur = this.deps.cursorHz?.();
    if (cur != null) {
      const bw = this.deps.cursorBw?.();
      if (bw) {
        // A red bracket under the scale over the decoded signal's width, with the centre marked.
        const a = px(cur - bw / 2), b = px(cur + bw / 2), t = Math.max(2, Math.round(3 * dpr));
        c.fillStyle = '#ff4848';
        c.fillRect(a, h - t, b - a, t); c.fillRect(a, h - 3 * t, t / 1.5, 3 * t); c.fillRect(b - t / 1.5, h - 3 * t, t / 1.5, 3 * t);
        c.fillStyle = '#3ddc97'; c.fillRect(px(cur) - 1, 0, 2, h - t);
      } else { c.fillStyle = '#3ddc97'; c.fillRect(px(cur) - 1, 0, 3, h); }
    }
    // CW: a line where a zero-beat signal sits (the dial frequency).
    if (rig.mode.startsWith('CW') && rig.pitchHz && rig.pitchHz < this.maxHz) { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(px(rig.pitchHz), 0, 1, h); }
  }

  private draw() {
    const a = this.analyser, ctx = this.ctx;
    if (!a || !ctx || !this.wf.isConnected || this.wf.offsetParent === null) return;
    this.fit();
    const rig = this.deps.rig();
    const span = rig.mode.startsWith('CW') ? 1200 : 3000;
    const w = this.wf.width;
    if (span !== this.maxHz) {
      this.maxHz = span; this.view.clear();
      const v = viewWindow(span, this.zoom, this.centre, this.target(), span / 2 - span / zoomOf(this.zoom) / 2);
      this.viewLo = this.shownLo = v.lo; this.viewSpan = this.shownSpan = v.span;
      this.drawScale();
    } else this.reframe();
    if (!this.spec || this.spec.length !== a.frequencyBinCount) { this.spec = new Float32Array(a.frequencyBinCount); this.binFloor = null; }
    a.getFloatFrequencyData(this.spec);
    const binHz = ctx.sampleRate / a.fftSize;
    const nBins = Math.min(this.spec.length, Math.ceil(this.maxHz / binHz) + 2);
    // Noise floor per bin: follows the noise down quickly and up slowly, so signals don't raise it.
    if (!this.binFloor || this.binFloor.length !== this.spec.length) { this.binFloor = Float32Array.from(this.spec, (v) => (Number.isFinite(v) ? v : -140)); this.warm = 0; }
    const fl = this.binFloor;
    const warming = this.warm++ < 40; // first couple of seconds: settle quickly
    for (let i = 0; i < nBins; i++) {
      const v = Number.isFinite(this.spec[i]) ? this.spec[i] : -140;
      const up = v - fl[i];
      if (warming) fl[i] += up * 0.3;
      else if (up < 0) fl[i] += up * 0.3;
      else fl[i] += up > 30 ? up * 0.02 : Math.min(0.12, up); // slow rise; faster if the noise jumped a lot (band change, AGC)
    }
    // Bins far below the loudest noise are outside the radio's filter: show them dark rather than amplified.
    const sorted = Array.from(fl.subarray(Math.max(1, Math.round(100 / binHz)), nBins)).sort((x, y) => x - y);
    const ref = sorted.length ? sorted[Math.floor(sorted.length * 0.9)] : -100;
    if (!this.rowDb || this.rowDb.length !== w) this.rowDb = new Float32Array(w);
    const quiet = this.deps.quietNoise?.() ?? false;
    for (let x = 0; x < w; x++) {
      const hz = this.viewLo + (x / w) * this.viewSpan;
      if (hz < 0 || hz > this.maxHz) { this.rowDb[x] = NaN; continue; } // beyond the audio: dark
      const bin = Math.min(this.spec.length - 1, Math.round(hz / binHz));
      const db = this.spec[bin];
      if (!Number.isFinite(db)) { this.rowDb[x] = NaN; continue; }
      const gap = ref - fl[bin]; // how far this bin's noise is below the passband noise
      const d = gap > 18 ? db - ref : db - fl[bin] - Math.max(0, gap);
      // Soft noise gate: the noise floor's ups and downs (a few dB) stay near black, signals keep their full level.
      this.rowDb[x] = !quiet ? d : d < 5 ? (d - 5) * 0.5 - 2 : d - 7;
    }
    this.view.push(this.rowDb);
    if (this.drawn++ % 15 === 0) this.drawScale();
  }
}
