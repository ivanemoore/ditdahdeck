import { drawScaleBase } from './ui/freqscale';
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

import { lookFrom, WfView, type WfLook } from './wfview';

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
      const cur = this.deps.cursorHz?.();
      if (cur == null) return;
      const bw = this.deps.cursorBw?.();
      if (bw) { // the bracket's edges, like fldigi's: which signal is being decoded
        g.fillStyle = 'rgba(255,72,72,.8)';
        g.fillRect(Math.round(((cur - bw / 2) / this.maxHz) * w), 0, 1, 1);
        g.fillRect(Math.round(((cur + bw / 2) / this.maxHz) * w), 0, 1, 1);
      } else { g.fillStyle = 'rgba(61,220,151,.9)'; g.fillRect(Math.round((cur / this.maxHz) * w), 0, 1, 1); }
    };
    const pick = (e: MouseEvent) => {
      const r = this.wf.getBoundingClientRect();
      const audio = Math.round(((e.clientX - r.left) / r.width) * this.maxHz);
      const rig = this.deps.rig();
      this.deps.onPick(audioToRf(rig.dialHz, rig.mode, audio, rig.pitchHz), audio);
    };
    wf.addEventListener('click', pick);
    scale.addEventListener('click', pick);
  }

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
      maxHz: this.maxHz,
      toRf: rig.connected && rig.dialHz ? (hz) => audioToRf(rig.dialHz!, rig.mode, hz, rig.pitchHz) : null,
    });
    if (!base) return;
    const { g: c, dpr } = base;
    const h = this.scale.height, px = base.px;
    c.font = `${Math.round(10 * dpr)}px system-ui`;
    for (const m of this.deps.markers()) {
      if (m.hz < 0 || m.hz > this.maxHz) continue;
      c.fillStyle = m.color ?? '#ffb020';
      c.fillRect(px(m.hz) - 1, h - 9, 3, 9);
      c.fillText(m.label, px(m.hz) + 3, h - 2);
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
    if (span !== this.maxHz) { this.maxHz = span; this.view.clear(); this.drawScale(); }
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
      const bin = Math.min(this.spec.length - 1, Math.round(((x / w) * this.maxHz) / binHz));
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
