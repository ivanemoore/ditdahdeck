// Rig ▾ → Check controls: a guided pass over the radio's Rig controls. Each one is changed once, you say whether the
// radio followed, and it's put back. The results can be copied or sent as a radio report on GitHub.
import type { Radio, RigControl } from '../radio/types';
import { checkable, reportText, reportUrl, testValue, valueText, type CheckAnswer, type CheckResult } from '../radio/controlcheck';
import { RADIO_REPORT_URL } from './radionotice';
import { openUrl } from '../android';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface ControlCheckDeps {
  radio(): Radio | null;
  /** Current values, as the Rig panel last read them (and keeps them in step after each change). */
  values(): Record<string, number>;
  setValue(id: string, v: number): void;
  version: string;
  onDone(): void;
}

export function openControlCheck(d: ControlCheckDeps) {
  const r = d.radio();
  if (!r?.controls || !r.setControl) return;
  const name = r.state.model || 'this radio';
  const mode = r.state.mode || '?';
  const list: RigControl[] = checkable(r.controls());
  const results: CheckResult[] = [];
  let i = 0;
  let original: number | undefined;
  let tried: number | null = null;

  const dlg = document.createElement('dialog');
  dlg.id = 'dlgCtlCheck';
  document.body.append(dlg);
  const close = async () => { await putBack(); dlg.close(); dlg.remove(); d.onDone(); };
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); void close(); });

  async function putBack() {
    const c = list[i];
    if (!c || tried === null || original === undefined) return;
    try { await r!.setControl!(c.id, original); d.setValue(c.id, original); } catch { /* left as tried */ }
    tried = null;
  }

  function frame(body: string, buttons: string) {
    dlg.innerHTML = `<div class="sumhead"><h2>Check the Rig controls</h2><span class="spacer"></span><button type="button" class="sm" data-k="close">Close</button></div>
      <div class="ccbody">${body}</div><div class="row ccbtns">${buttons}</div>`;
  }

  function intro() {
    frame(`<p>DitDahDeck will change each of the ${name}'s ${list.length} Rig controls once, one at a time, and put it back. Watch the radio's display and say whether it changed.</p>
      <p class="hint">Some radios answer "OK" to a command and then ignore it; only you can see that. Nothing transmits. CW controls are only checked with the radio in CW (it's in ${esc(mode)} now).</p>`,
      `<button type="button" class="sm primary" data-k="start">Start</button>`);
  }

  async function step() {
    if (i >= list.length) return finish();
    const c = list[i];
    original = d.values()[c.id];
    const v = testValue(c, original);
    if (v === null) { results.push({ id: c.id, label: c.label, group: c.group, tried: '—', answer: 'skip', note: 'no test value' }); i++; return step(); }
    frame(`<p class="hint">${i + 1} of ${list.length} · ${esc(c.group)}</p><h3>${esc(c.label)}</h3><p>Setting it to <b>${esc(valueText(c, v))}</b> (it was ${esc(valueText(c, original))})…</p>`, '');
    try {
      await r!.setControl!(c.id, v);
      tried = v;
      d.setValue(c.id, v);
    } catch (e) {
      results.push({ id: c.id, label: c.label, group: c.group, tried: valueText(c, v), answer: 'refused', note: (e as Error).message });
      i++;
      return step();
    }
    frame(`<p class="hint">${i + 1} of ${list.length} · ${esc(c.group)}</p><h3>${esc(c.label)}</h3>
      <p>Set to <b>${esc(valueText(c, v))}</b> (was ${esc(valueText(c, original))}). Did the radio change?</p>${c.hint ? `<p class="hint">${esc(c.hint)}</p>` : ''}`,
      `<button type="button" class="sm primary" data-a="yes">Yes, it changed</button><button type="button" class="sm" data-a="no">No change</button><button type="button" class="sm" data-a="skip">Can't tell / skip</button>`);
  }

  async function answer(a: CheckAnswer) {
    const c = list[i];
    results.push({ id: c.id, label: c.label, group: c.group, tried: valueText(c, tried ?? undefined), answer: a });
    await putBack();
    i++;
    void step();
  }

  function finish() {
    const text = reportText(name, mode, results, d.version);
    const bad = results.filter((x) => x.answer === 'no' || x.answer === 'refused');
    frame(`<p>${bad.length ? `<b>${bad.length}</b> control${bad.length === 1 ? '' : 's'} didn't work on your ${esc(name)}: ${bad.map((x) => esc(x.label)).join(', ')}.` : 'Every control you checked worked.'}</p>
      <pre class="ccresult">${esc(text)}</pre><p class="hint">Sending the report opens GitHub with this filled in, so the controls can be fixed or removed for this radio.</p>`,
      `<button type="button" class="sm primary" data-k="report">Send radio report</button><button type="button" class="sm" data-k="copy">Copy</button>`);
  }

  dlg.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const k = t.closest<HTMLElement>('[data-k]')?.dataset.k, a = t.closest<HTMLElement>('[data-a]')?.dataset.a as CheckAnswer | undefined;
    if (a) { void answer(a); return; }
    if (k === 'close') void close();
    else if (k === 'start') void step();
    else if (k === 'copy') { const b = t as HTMLButtonElement; void navigator.clipboard.writeText(reportText(name, mode, results, d.version)).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Couldn\'t copy'; }); }
    else if (k === 'report') void openUrl(reportUrl(RADIO_REPORT_URL, name, reportText(name, mode, results, d.version)));
  });

  intro();
  dlg.showModal();
}
