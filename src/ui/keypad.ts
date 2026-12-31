// The frequency number pad: big keys for a touch screen (typing works too), and band buttons.

export interface KeypadDeps {
  connected: () => boolean;
  freqHz: () => number;
  setFrequency: (hz: number) => void;
  bands: () => string[];
  /** A band button: the same as picking the band in the radio bar. */
  pickBand: (band: string) => void;
  /** A key was pressed (for a vibration on phones). */
  tap: () => void;
}

/** Typed frequency → Hz: MHz below 1000 (14.074), kHz below a million (14074), else Hz. 0 when it isn't a number. */
export const typedHz = (v: string) => { const n = Number(v.replace(',', '.')); return !n ? 0 : Math.round(n < 1000 ? n * 1e6 : n < 1e6 ? n * 1e3 : n); };
/** A number pad for the frequency (big keys for a touch screen; typing works too). */
export function showKeypad(d: KeypadDeps & { notConnected?: () => void }) {
  if (!d.connected()) { d.notConnected?.(); return; }
  let dlg = document.getElementById('dlgKeypad') as HTMLDialogElement | null;
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'dlgKeypad'; dlg.className = 'keypad';
    const bands = d.bands();
    dlg.innerHTML = `<form method="dialog">
      <div class="kpshow"><input id="kpVal" autocomplete="off" inputmode="none" aria-label="Frequency" /><span class="hint" id="kpHint">MHz (14.074) or kHz (14074)</span></div>
      <div class="kpkeys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>
      <div class="kpbands">${bands.map((b) => `<button type="button" class="chip" data-band="${b}">${b}m</button>`).join('')}</div>
      <div class="row"><button type="button" id="kpClear">Clear</button><span class="grow"></span><button value="cancel">Cancel</button><button type="button" class="primary" id="kpSet">Tune</button></div>
    </form>`;
    document.body.append(dlg);
    const val = dlg.querySelector('#kpVal') as HTMLInputElement;
    const hint = () => { const hz = typedHz(val.value); (dlg!.querySelector('#kpHint') as HTMLElement).textContent = hz ? `${(hz / 1e6).toFixed(hz % 1000 ? 6 : hz % 1e3 === 0 && hz % 1e4 ? 3 : 3).replace(/(\.\d{3}\d*?)0+$/, '$1')} MHz` : 'MHz (14.074) or kHz (14074)'; };
    const go = (hz: number) => { if (!hz) return; dlg!.close(); d.setFrequency(hz); };
    dlg.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k], [data-band]');
      if (!b) return;
      d.tap();
      // A band: the same as picking it in the radio bar (last frequency used there, for this mode).
      if (b.dataset.band) { dlg!.close(); d.pickBand(b.dataset.band); return; }
      const k = b.dataset.k!;
      val.value = k === '⌫' ? val.value.slice(0, -1) : k === '.' && val.value.includes('.') ? val.value : val.value + k;
      hint();
    });
    val.addEventListener('input', hint);
    val.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(typedHz(val.value)); } });
    dlg.querySelector('#kpClear')!.addEventListener('click', () => { val.value = ''; hint(); });
    dlg.querySelector('#kpSet')!.addEventListener('click', () => go(typedHz(val.value)));
  }
  const val = dlg.querySelector('#kpVal') as HTMLInputElement;
  // A touch screen gets the big keys only; with a keyboard you can type straight away.
  val.inputMode = window.matchMedia('(pointer: coarse)').matches ? 'none' : 'decimal';
  val.value = '';
  (dlg.querySelector('#kpHint') as HTMLElement).textContent = `Now ${(d.freqHz() / 1e6).toFixed(3)} MHz`;
  dlg.showModal();
  if (!window.matchMedia('(pointer: coarse)').matches) val.focus();
}
