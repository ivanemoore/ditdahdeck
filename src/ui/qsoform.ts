// A clean QSO entry form, used by the Log window (@ on a spot) and the Activate screen.
import { theirActs } from '../refs/newref';

interface Their { theirSig?: string; theirRef?: string; theirActs?: { sig: string; ref: string }[] }
export interface QsoFields {
  call: string; date: string; time: string; freqKhz: string; mode: string;
  /** TX power (W), as TX_PWR in ADIF. */
  power: string;
  rstSent: string; rstRcvd: string; sig: string; ref: string;
  name: string; qth: string; state: string; grid: string; notes: string;
}
export interface Looked { name?: string; qth?: string; state?: string; grid?: string; source?: string }
/** A call's spot right now: what it's activating (each reference with its program). */
export interface OnAir { acts: { sig: string; ref: string; name?: string }[]; freqKhz?: string; mode?: string }

/**
 * Their programs and references: one row per program, its references comma-separated. In QsoFields they ride in `sig`
 * and `ref` with rows separated by ';' ("POTA;SOTA" and "US-1234, US-5678;W7A/MN-001"), so a single program reads as it
 * always did.
 */
export interface ActRow { sig: string; refs: string }
export function actRows(sig: string, ref: string): ActRow[] {
  const sigs = sig.split(';'), refs = ref.split(';');
  const rows = Array.from({ length: Math.max(sigs.length, refs.length) }, (_, i) => ({ sig: (sigs[i] ?? '').trim(), refs: (refs[i] ?? '').trim() }));
  return rows.length ? rows : [{ sig: '', refs: '' }];
}
export const rowsToFields = (rows: ActRow[]): { sig: string; ref: string } => {
  const keep = rows.filter((r, i) => r.sig || r.refs || i === 0);
  return { sig: keep.map((r) => r.sig).join(';'), ref: keep.map((r) => r.refs.replace(/;/g, ',')).join(';') };
};
/** Program/reference pairs as form rows: one row per program, in the order they first appear. */
export function actsToFields(acts: { sig: string; ref: string }[]): { sig: string; ref: string } {
  const by = new Map<string, string[]>();
  for (const a of acts) { const l = by.get(a.sig) ?? []; if (!l.includes(a.ref)) l.push(a.ref); by.set(a.sig, l); }
  return by.size ? rowsToFields([...by].map(([sig, l]) => ({ sig, refs: l.join(', ') }))) : { sig: '', ref: '' };
}
/** Each reference with its program, from the form's rows (references in a row with no program keep sig ''). */
export function fieldsToActs(sig: string, ref: string): { sig: string; ref: string }[] {
  return actRows(sig, ref).flatMap((r) => r.refs.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean).map((x) => ({ sig: r.sig, ref: x })));
}
/**
 * Their programs and references from the form: one program keeps theirSig + theirRef as before; several (a POTA + WWFF
 * two-fer) also set theirActs, each reference with its own program, and theirRef lists them all.
 */
export function theirFromFields(f: Pick<QsoFields, 'sig' | 'ref'>): Their {
  const rows = actRows(f.sig, f.ref).filter((r) => r.sig || r.refs.trim());
  if (rows.length <= 1) return { theirSig: rows[0]?.sig || undefined, theirRef: rows[0]?.refs.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean).join(',') || undefined, theirActs: undefined };
  const acts = fieldsToActs(f.sig, f.ref).flatMap((a) => (a.sig ? [a] : theirActs({ theirRef: a.ref })));
  const refs = [...new Set(acts.map((a) => a.ref))].join(',');
  return { theirSig: rows.find((r) => r.sig)?.sig || undefined, theirRef: refs || undefined, theirActs: new Set(acts.map((a) => a.sig)).size > 1 ? acts : undefined };
}
/** A logged QSO's programs and references as form rows. */
export const theirToFields = (q: Their): { sig: string; ref: string } => (q.theirActs?.length ? actsToFields(theirActs(q)) : { sig: q.theirSig ?? '', ref: (q.theirRef ?? '').split(',').map((x) => x.trim()).filter(Boolean).join(', ') });
export interface QsoFormDeps {
  programs: string[];
  modes: string[];
  defaultRst: (mode: string) => string;
  lookup?: (call: string) => Promise<Looked | null>;
  /** One line about past contacts with this call ('' = none). */
  workedBefore?: (call: string) => string;
  /** Suggestions while typing a call (offline database / check partial). */
  suggest?: (prefix: string) => string[];
  /** Is this call spotted right now, activating something? (offered as a button to fill in their references) */
  onAir?: (call: string) => OnAir | null;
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
          <label title="Transmit power in watts">TX power (W) <input data-f="power" class="mono pw" inputmode="decimal" value="${esc(f.power)}" /></label>
          <label>Date <input data-f="date" type="date" value="${esc(f.date)}" /></label>
          <label>UTC <input data-f="time" class="mono t" inputmode="numeric" maxlength="4" value="${esc(f.time)}" /></label>
        </div>
        <div class="qfrow qfacts" data-acts></div>
        <input type="hidden" data-f="sig" value="${esc(f.sig)}" /><input type="hidden" data-f="ref" value="${esc(f.ref)}" />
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
    this.renderActs();
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-actadd],[data-actrm],[data-usespot]');
      if (!b) return;
      e.preventDefault();
      const rows = this.rows();
      if (b.dataset.actadd !== undefined) {
        const used = new Set(rows.map((r) => r.sig));
        rows.push({ sig: this.deps.programs.find((p) => !used.has(p)) ?? '', refs: '' });
        this.setRows(rows); this.el.querySelector<HTMLInputElement>('[data-acts] .qfactrow:last-of-type input')?.focus();
      } else if (b.dataset.actrm !== undefined) {
        rows.splice(Number(b.dataset.actrm), 1);
        this.setRows(rows.length ? rows : [{ sig: '', refs: '' }]);
      } else if (this.air) {
        const f = actsToFields(this.air.acts.map((a) => ({ sig: a.sig, ref: a.ref.toUpperCase() }))); this.setRows(actRows(f.sig, f.ref));
        this.autoFilled.add('sig'); this.autoFilled.add('ref'); // a different call clears them again
        this.renderInfo(this.look);
      }
      this.typed.add('sig'); this.typed.add('ref');
      this.onChange?.();
    });
    this.el.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.arow !== undefined) {
        if (t.dataset.part === 'refs') { const at = t.selectionStart; t.value = t.value.toUpperCase(); if (at != null) t.setSelectionRange(at, at); }
        this.syncActs(); this.autoFilled.delete('sig'); this.autoFilled.delete('ref'); this.typed.add('sig'); this.typed.add('ref'); this.renderInfo(this.look); this.onChange?.();
        return;
      }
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
    if (vals.sig !== undefined || vals.ref !== undefined) this.renderActs();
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

  private rows(): ActRow[] { return actRows(this.q('sig').value, this.q('ref').value); }
  private setRows(rows: ActRow[]) { const f = rowsToFields(rows); this.q('sig').value = f.sig; this.q('ref').value = f.ref; this.renderActs(); }
  /** Copy the rows' selects and inputs into the hidden sig/ref fields. */
  private syncActs() {
    const rows = [...this.el.querySelectorAll<HTMLElement>('[data-acts] .qfactrow')].map((r) => ({
      sig: r.querySelector<HTMLSelectElement>('select')!.value, refs: r.querySelector<HTMLInputElement>('input')!.value }));
    const f = rowsToFields(rows); this.q('sig').value = f.sig; this.q('ref').value = f.ref;
  }
  private renderActs() {
    const rows = this.rows();
    const progs = (cur: string) => [...this.deps.programs, ...(cur && !this.deps.programs.includes(cur) ? [cur] : [])];
    (this.el.querySelector('[data-acts]') as HTMLElement).innerHTML = rows.map((r, i) => `
      <div class="qfactrow">
        <label>${i ? 'and program' : 'Their program'} <select data-arow="${i}" data-part="sig"><option value="">—</option>${progs(r.sig).map((p) => `<option ${p === r.sig ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
        <label class="grow">${i ? 'refs' : 'Their refs'} <input data-arow="${i}" data-part="refs" class="mono" autocapitalize="characters" autocomplete="off" value="${esc(r.refs)}" placeholder="US-1234, US-5678" /></label>
        ${rows.length > 1 ? `<button type="button" class="icon qfactrm" data-actrm="${i}" title="Remove this program" aria-label="Remove ${esc(r.sig || 'this program')}">✕</button>` : ''}
      </div>`).join('') + `<button type="button" class="qfactadd" data-actadd title="Another program (a two-fer with WWFF, say)">+ Program</button>`;
  }

  private rstPlaceholders() {
    const d = this.deps.defaultRst(this.get('mode'));
    this.q('rstSent').placeholder = d; this.q('rstRcvd').placeholder = d;
  }

  private look = '';
  private air: OnAir | null = null;
  private renderInfo(look: string) {
    this.look = look;
    const call = this.get('call');
    const wb = call.length >= 3 ? this.deps.workedBefore?.(call) ?? '' : '';
    const info = [look, wb && `<span class="wbq">${esc(wb)}</span>`].filter(Boolean).join(' · ');
    let air = '';
    if (this.air?.acts.length) {
      const have = new Set(fieldsToActs(this.get('sig'), this.get('ref')).map((a) => `${a.sig}|${a.ref}`));
      const done = this.air.acts.every((a) => have.has(`${a.sig}|${a.ref.toUpperCase()}`));
      const what = this.air.acts.map((a) => `<span class="mono">${esc(a.sig)} ${esc(a.ref)}</span>${a.name ? ` ${esc(a.name)}` : ''}`).join(', ');
      air = `<div class="qfonair">On the air: ${what}${[this.air.freqKhz && ` · ${esc(this.air.freqKhz)} kHz`, this.air.mode && ` ${esc(this.air.mode)}`].filter(Boolean).join('')}
        ${done ? '<span class="qfspotok">✓ in this QSO</span>' : '<button type="button" class="primary qfusespot" data-usespot title="Log their program and references from the spot">Use spot</button>'}</div>`;
    }
    (this.el.querySelector('[data-info]') as HTMLElement).innerHTML = info + air;
  }

  private callChanged(now = false) {
    const call = this.get('call');
    const dl = this.el.querySelector('datalist')!;
    dl.innerHTML = call.length >= 2 && this.deps.suggest ? this.deps.suggest(call).slice(0, 12).map((c) => `<option value="${esc(c)}">`).join('') : '';
    // A new call: clear what an earlier lookup filled in.
    for (const k of AUTO) if (this.autoFilled.has(k)) { this.q(k).value = ''; this.autoFilled.delete(k); }
    // Their programs and references go with the call: cleared when the call is, and when another call replaces one
    // whose references came from its spot.
    if ((!call || this.autoFilled.has('sig')) && (this.q('sig').value || this.q('ref').value)) this.setRows([{ sig: '', refs: '' }]);
    if (!call || this.autoFilled.has('sig')) { this.autoFilled.delete('sig'); this.autoFilled.delete('ref'); }
    this.air = /^[A-Z0-9/]{3,}$/.test(call) ? this.deps.onAir?.(call) ?? null : null;
    this.renderInfo('');
    if (this.timer) clearTimeout(this.timer);
    if (!this.deps.lookup || !/^[A-Z0-9/]{3,}$/.test(call)) return;
    this.timer = setTimeout(async () => {
      const n = ++this.lookSeq;
      this.renderInfo('<span class="hint">looking up…</span>');
      let r: Looked | null = null;
      try { r = await this.deps.lookup!(call); } catch { r = null; }
      if (n !== this.lookSeq || this.get('call') !== call) return;
      if (!r) { this.renderInfo(this.air ? '' : '<span class="hint">not found</span>'); return; }
      for (const k of AUTO) if (r[k] && !this.get(k)) { this.q(k).value = r[k]!; this.autoFilled.add(k); }
      this.renderInfo(`${r.name ? `<b>${esc(r.name)}</b>` : ''}${r.qth ? ` ${esc(r.qth)}` : ''}${r.source ? ` <span class="hint">· ${esc(r.source)}</span>` : ''}`);
    }, now ? 50 : 500);
  }

  /** Look the call up now and fill the empty fields (Edit QSO's "Look up again"). */
  lookUp(): void { this.callChanged(true); }

  read(): QsoFields { return Object.fromEntries((Object.keys(emptyFields()) as (keyof QsoFields)[]).map((k) => [k, this.get(k)])) as unknown as QsoFields; }
  valid(): boolean { return /^[A-Z0-9/]{3,}$/.test(this.get('call')); }
}
