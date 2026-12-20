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

import { level, palette } from './palettes';

export class WaterfallStrip {
  /** Colour scheme, brightness and contrast (shared with the Digital screen). */
  look = { palette: 'classic', bright: 6, contrast: 36 };
  ctx: AudioContext | null = null;
  stream: MediaStream | null = null;
  analyser: AnalyserNode | null = null;
  source: MediaStreamAudioSourceNode | null = null;
  /** Audio span shown: 3 kHz for voice/data, narrower in CW so the signals in the CW filter are easy to see. */
  maxHz = 3000;
  running = false;
  /** Per-bin noise floor (dB): evens out the radio's filter shape so the passband isn't one solid colour. */
  private binFloor: Float32Array | null = null;
  private warm = 0;
  private spec: Float32Array<ArrayBuffer> | null = null;
  private floor: number | null = null;
  private frame = 0;
  private drawn = 0;
  private raf = 0;
  /** Audio samples for decoders (PSK31): called with each block at ctx.sampleRate. */
  onSamples: ((d: Float32Array, rate: number) => void) | null = null;
  /** More listeners for the same audio (e.g. the CW decoder). */
  taps = new Set<(d: Float32Array, rate: number) => void>();
  private proc: ScriptProcessorNode | null = null;

  constructor(private wf: HTMLCanvasElement, private scale: HTMLCanvasElement, private deps: WfDeps) {
    const pick = (e: MouseEvent) => {
      const r = this.wf.getBoundingClientRect();
      const audio = Math.round(((e.clientX - r.left) / r.width) * this.maxHz);
      const rig = this.deps.rig();
      this.deps.onPick(audioToRf(rig.dialHz, rig.mode, audio, rig.pitchHz), audio);
    };
    wf.addEventListener('click', pick);
    scale.addEventListener('click', pick);
  }

  async start(deviceId: string) {
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 8192;
    this.analyser.smoothingTimeConstant = 0.2;
    this.source.connect(this.analyser);
    this.proc = this.ctx.createScriptProcessor(2048, 1, 1);
    this.proc.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0), r = this.ctx!.sampleRate;
      this.onSamples?.(d, r);
      for (const t of this.taps) t(d, r);
    };
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    this.source.connect(this.proc).connect(mute).connect(this.ctx.destination);
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.running = true;
    const loop = () => { if (!this.running) return; this.raf = requestAnimationFrame(loop); if (this.frame++ % 2 === 0) this.draw(); };
    loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.proc?.disconnect(); this.proc = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null; this.stream = null; this.analyser = null; this.source = null;
  }

  private fit() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(200, Math.round(this.wf.clientWidth * dpr));
    const h = Math.max(40, Math.round(this.wf.clientHeight * dpr));
    if (this.wf.width !== w || this.wf.height !== h) { this.wf.width = w; this.wf.height = h; }
    if (this.scale.width !== w) this.scale.width = w;
  }

  drawScale() {
    const c = this.scale.getContext('2d');
    if (!c) return;
    const w = this.scale.width, h = this.scale.height, px = (hz: number) => (hz / this.maxHz) * w;
    const rig = this.deps.rig();
    c.clearRect(0, 0, w, h);
    c.fillStyle = getComputedStyle(this.scale).color || '#7d8a99';
    c.font = `${10 * (window.devicePixelRatio || 1)}px system-ui`;
    const step = this.maxHz <= 1500 ? 200 : 500;
    for (let hz = step; hz < this.maxHz; hz += step) {
      c.fillRect(px(hz), h - 5, 1, 5);
      const label = rig.connected && rig.dialHz ? (audioToRf(rig.dialHz, rig.mode, hz, rig.pitchHz) / 1000).toFixed(step < 500 ? 2 : 1) : String(hz);
      c.fillText(label, px(hz) + 2, 11 * (window.devicePixelRatio || 1));
    }
    for (const m of this.deps.markers()) {
      if (m.hz < 0 || m.hz > this.maxHz) continue;
      c.fillStyle = m.color ?? '#ffb020';
      c.fillRect(px(m.hz) - 1, h - 9, 3, 9);
      c.fillText(m.label, px(m.hz) + 3, h - 2);
    }
    const cur = this.deps.cursorHz?.();
    if (cur != null) { c.fillStyle = '#3ddc97'; c.fillRect(px(cur) - 1, 0, 3, h); }
    // CW: a line where a zero-beat signal sits (the dial frequency).
    if (rig.mode.startsWith('CW') && rig.pitchHz && rig.pitchHz < this.maxHz) { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(px(rig.pitchHz), 0, 1, h); }
  }

  private draw() {
    const a = this.analyser, ctx = this.ctx;
    if (!a || !ctx || !this.wf.isConnected || this.wf.offsetParent === null) return;
    this.fit();
    const rig = this.deps.rig();
    const span = rig.mode.startsWith('CW') ? 1200 : 3000;
    const c = this.wf.getContext('2d')!;
    const w = this.wf.width, h = this.wf.height;
    if (span !== this.maxHz) { this.maxHz = span; c.clearRect(0, 0, w, h); this.drawScale(); }
    if (!this.spec || this.spec.length !== a.frequencyBinCount) { this.spec = new Float32Array(a.frequencyBinCount); this.binFloor = null; }
    a.getFloatFrequencyData(this.spec);
    c.drawImage(this.wf, 0, 0, w, h - 1, 0, 1, w, h - 1);
    const row = c.createImageData(w, 1);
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
    this.floor = ref;
    const pal = palette(this.look.palette);
    for (let x = 0; x < w; x++) {
      const bin = Math.min(this.spec.length - 1, Math.round(((x / w) * this.maxHz) / binHz));
      const db = this.spec[bin];
      let v = 0;
      if (Number.isFinite(db)) {
        const gap = ref - fl[bin]; // how far this bin's noise is below the passband noise
        v = gap > 18 ? level(db - ref, this.look.bright, this.look.contrast) : level(db - fl[bin] - Math.max(0, gap), this.look.bright, this.look.contrast);
      }
      const [r, g, b] = pal[v] ?? pal[0];
      row.data.set([r, g, b, 255], x * 4);
    }
    c.putImageData(row, 0, 0);
    const cur = this.deps.cursorHz?.();
    if (cur != null) { c.fillStyle = 'rgba(61,220,151,.9)'; c.fillRect(Math.round((cur / this.maxHz) * w), 0, 1, 1); }
    if (this.drawn++ % 15 === 0) this.drawScale();
  }
}
