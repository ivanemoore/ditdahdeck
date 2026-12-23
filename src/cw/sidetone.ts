// Local sidetone: a tone from this computer or phone while CW is sent (Settings → Radio → CW keyer). Used for
// keyboard CW when the radio's own sidetone is off, and for the Test button. Nothing here keys the radio.
import { keyPattern } from '../cwkey';

export class Sidetone {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;

  private node(tone: number) {
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.osc) {
      this.osc = this.ctx.createOscillator();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0;
      this.osc.connect(this.gain).connect(this.ctx.destination);
      this.osc.start();
    }
    this.osc.frequency.value = tone;
    return { ctx: this.ctx, gain: this.gain! };
  }

  /** Play text as CW at a speed, pitch (Hz) and volume (0–1), starting now. Resolves when it has played. */
  playText(text: string, wpm: number, tone: number, volume: number): Promise<void> {
    const { ctx, gain } = this.node(tone);
    const g = gain.gain, v = Math.max(0, Math.min(1, volume)) * 0.6;
    let t = ctx.currentTime + 0.03;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(0, ctx.currentTime);
    const pat = keyPattern(text, wpm);
    pat.forEach((ms, i) => {
      // Short ramps so the tone doesn't click.
      if (i % 2 === 0) { g.setTargetAtTime(v, t, 0.003); g.setTargetAtTime(0, t + ms / 1000, 0.003); }
      t += ms / 1000;
    });
    const total = (t - ctx.currentTime) * 1000;
    return new Promise((r) => setTimeout(r, Math.max(0, total)));
  }

  /** Stop any tone now. */
  stop() {
    if (!this.ctx || !this.gain) return;
    this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.003);
  }
}
