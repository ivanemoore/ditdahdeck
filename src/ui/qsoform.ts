// A clean QSO entry form, used by the Log window (@ on a spot) and the Activate screen.
export interface QsoFields {
  call: string; date: string; time: string; freqKhz: string; mode: string;
  /** TX power (W), as TX_PWR in ADIF. */
  power: string;
  rstSent: string; rstRcvd: string; sig: string; ref: string;
  name: string; qth: string; state: string; grid: string; notes: string;
}
export interface Looked { name?: string; qth?: string; state?: string; grid?: string; source?: string }
export interface QsoFormDeps {
  programs: string[];
  modes: string[];
  defaultRst: (mode: string) => string;
  lookup?: (call: string) => Promise<Looked | null>;
  /** One line about past contacts with this call ('' = none). */
  workedBefore?: (call: string) => string;
  /** Suggestions while typing a call (offline database / check partial). */
  suggest?: (prefix: string) => string[];
}

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
let seq = 0;
const AUTO = ['name', 'qth', 'state', 'grid'] as const;

export function emptyFields(): QsoFields {
  const now = new Date();
  return { call: '', date: now.toISOString().slice(0, 10), time: now.toISOString().slice(11, 16).replace(':', ''), freqKhz: '', mode: 'SSB', power: '',
    rstSent: '', rstRcvd: '', sig: '', ref: '', name: '', qth: '', state: '', grid: '', notes: '' };
}

export class QsoForm {
  readonly el: HTMLElement;
  private id = `qf${++seq}`;
  private autoFilled = new Set<string>();
  /** Fields typed into by hand since the form was last filled (they stop following the radio). */
  private typed = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lookSeq = 0;
  onChange: (() => void) | null = null;

  constructor(host: HTMLElement, private deps: QsoFormDeps, init: Partial<QsoFields> = {}) {
    const f = { ...emptyFields(), ...init };
    const i = this.id;
    host.innerHTML = `
      <div class="qform" id="${i}">
        <div class="qfrow">
          <label class="qfcall">Call <input data-f="call" class="mono" autocapitalize="characters" autocomplete="off" spellcheck="false" list="${i}-dl" value="${esc(f.call)}" /></label>
          <datalist id="${i}-dl"></datalist>
          <label>Sent <input data-f="rstSent" class="mono rst" inputmode="numeric" value="${esc(f.rstSent)}" placeholder="${esc(deps.defaultRst(f.mode))}" /></label>
          <label>Rcvd <input data-f="rstRcvd" class="mono rst" inputmode="numeric" value="${esc(f.rstRcvd)}" placeholder="${esc(deps.defaultRst(f.mode))}" /></label>
        </div>
        <div class="qfinfo hint" data-info></div>
        <div class="qfrow">
          <label>Freq kHz <input data-f="freqKhz" class="mono" inputmode="decimal" value="${esc(f.freqKhz)}" /></label>
          <label>Mode <select data-f="mode">${deps.modes.map((m) => `<option ${m === f.mode ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
          <label title="Transmit power in watts (TX_PWR in ADIF)">TX power (W) <input data-f="power" class="mono pw" inputmode="decimal" value="${esc(f.power)}" /></label>
          <label>Date <input data-f="date" type="date" value="${esc(f.date)}" /></label>
          <label>UTC <input data-f="time" class="mono t" inputmode="numeric" maxlength="4" value="${esc(f.time)}" /></label>
        </div>
        <div class="qfrow">
          <label>Their program <select data-f="sig"><option value="">—</option>${deps.programs.map((p) => `<option ${p === f.sig ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
          <label class="grow">Their ref <input data-f="ref" class="mono" autocapitalize="characters" value="${esc(f.ref)}" placeholder="US-1234, …" /></label>
        </div>
        <div class="qfrow">
          <label class="grow">Name <input data-f="name" value="${esc(f.name)}" /></label>
          <label class="grow">QTH <input data-f="qth" value="${esc(f.qth)}" /></label>
          <label class="st">State <input data-f="state" class="mono" autocapitalize="characters" maxlength="3" value="${esc(f.state)}" /></label>
          <label class="gr">Grid <input data-f="grid" class="mono" maxlength="8" value="${esc(f.grid)}" /></label>
        </div>
        <label class="qfnotes">Notes <input data-f="notes" value="${esc(f.notes)}" /></label>
      </div>`;
    this.el = host.querySelector(`#${i}`)!;
    for (const k of AUTO) if (init[k]) this.autoFilled.delete(k);
    this.el.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      const k = t.dataset.f;
      if (!k) return;
      if ((AUTO as readonly string[]).includes(k)) this.autoFilled.delete(k);
      this.typed.add(k);
      if (k === 'call') { t.value = t.value.toUpperCase(); this.callChanged(); }
      if (k === 'mode') this.rstPlaceholders();
      this.onChange?.();
    });
    this.el.addEventListener('change', (e) => { if ((e.target as HTMLElement).dataset.f === 'mode') this.rstPlaceholders(); });
    this.renderInfo('');
    if (f.call) this.callChanged(true);
  }

  private q(k: keyof QsoFields) { return this.el.querySelector<HTMLInputElement>(`[data-f="${k}"]`)!; }
  get(k: keyof QsoFields) { return this.q(k).value.trim(); }
  set(vals: Partial<QsoFields>, auto = false) {
    for (const [k, v] of Object.entries(vals)) {
      if (v === undefined) continue;
      const el = this.q(k as keyof QsoFields);
      if (!el) continue;
      el.value = v;
      if (auto) this.autoFilled.add(k); else this.autoFilled.delete(k);
    }
    if (vals.mode) this.rstPlaceholders();
    if (vals.call !== undefined) this.callChanged(true);
  }
  /** Fill fields from the radio (frequency, mode, power, time) unless they've been typed into by hand. */
  follow(vals: Partial<QsoFields>) {
    const keep = Object.fromEntries(Object.entries(vals).filter(([k]) => !this.typed.has(k)));
    this.set(keep as Partial<QsoFields>, true);
  }
  /** Start fresh: every field follows the radio again (a new QSO). */
  untouched() { this.typed.clear(); }
  focus(k: keyof QsoFields = 'call') { const el = this.q(k); el.focus(); if ('select' in el) el.select(); }

  private rstPlaceholders() {
    const d = this.deps.defaultRst(this.get('mode'));
    this.q('rstSent').placeholder = d; this.q('rstRcvd').placeholder = d;
  }

  private renderInfo(look: string) {
    const call = this.get('call');
    const wb = call.length >= 3 ? this.deps.workedBefore?.(call) ?? '' : '';
    (this.el.querySelector('[data-info]') as HTMLElement).innerHTML = [look, wb && `<span class="wbq">${esc(wb)}</span>`].filter(Boolean).join(' · ');
  }

  private callChanged(now = false) {
    const call = this.get('call');
    const dl = this.el.querySelector('datalist')!;
    dl.innerHTML = call.length >= 2 && this.deps.suggest ? this.deps.suggest(call).slice(0, 12).map((c) => `<option value="${esc(c)}">`).join('') : '';
    // A new call: clear what an earlier lookup filled in.
    for (const k of AUTO) if (this.autoFilled.has(k)) { this.q(k).value = ''; this.autoFilled.delete(k); }
    this.renderInfo('');
    if (this.timer) clearTimeout(this.timer);
    if (!this.deps.lookup || !/^[A-Z0-9/]{3,}$/.test(call)) return;
    this.timer = setTimeout(async () => {
      const n = ++this.lookSeq;
      this.renderInfo('<span class="hint">looking up…</span>');
      let r: Looked | null = null;
      try { r = await this.deps.lookup!(call); } catch { r = null; }
      if (n !== this.lookSeq || this.get('call') !== call) return;
      if (!r) { this.renderInfo('<span class="hint">not found</span>'); return; }
      for (const k of AUTO) if (r[k] && !this.get(k)) { this.q(k).value = r[k]!; this.autoFilled.add(k); }
      this.renderInfo(`${r.name ? `<b>${esc(r.name)}</b>` : ''}${r.qth ? ` ${esc(r.qth)}` : ''}${r.source ? ` <span class="hint">· ${esc(r.source)}</span>` : ''}`);
    }, now ? 50 : 500);
  }

  read(): QsoFields { return Object.fromEntries((Object.keys(emptyFields()) as (keyof QsoFields)[]).map((k) => [k, this.get(k)])) as unknown as QsoFields; }
  valid(): boolean { return /^[A-Z0-9/]{3,}$/.test(this.get('call')); }
}
