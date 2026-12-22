// "Still to confirm" window: per award, what you've worked but haven't had confirmed, and the QSOs to chase.
import { BANDS } from '../bands';
import type { Qso } from '../log/qso';
import { stillToConfirm, type NeedAward } from '../qslneed';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface QslNeedDeps {
  qsos: () => Qso[];
  confirmed: (q: Qso) => boolean;
  dxccName: (q: Qso) => string | null;
  loadDxcc: () => Promise<void>;
  uploadedTo: (q: Qso) => string[];
  exportAdif: (list: Qso[], name: string) => void;
  checkNow: () => Promise<string>;
}

export function initQslNeed(d: QslNeedDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgQslNeed';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead"><h2>Still to confirm</h2><span class="spacer"></span><button type="button" class="sm" id="qnCheck" title="Download new confirmations from LoTW and eQSL now">Check LoTW / eQSL now</button><button value="close" class="sm">Close</button></div>
    <div class="plform">
      <label>Award <select id="qnAward"><option value="dxcc">Countries (DXCC)</option><option value="was">US states (WAS)</option><option value="grids">Grid squares (VUCC)</option></select></label>
      <label>Band <select id="qnBand"><option value="">Any band</option>${BANDS.map((b) => `<option value="${b.name}">${b.name === '70c' ? '70 cm' : `${b.name} m`}</option>`).join('')}</select></label>
      <label>Mode <select id="qnMode"><option value="">Any mode</option><option>SSB</option><option>CW</option><option>FT8</option><option>FT4</option></select></label>
      <button type="button" class="sm" id="qnExport">Export these QSOs (ADIF)</button>
    </div>
    <p id="qnSum" class="hint"></p>
    <div id="qnList" class="qnlist"></div>
  </form>`;
  document.body.append(dlg);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => dlg.querySelector<T>(`#${id}`)!;
  let shown: Qso[] = [];

  function render() {
    const a = $<HTMLSelectElement>('qnAward').value as NeedAward;
    const f = { band: $<HTMLSelectElement>('qnBand').value || undefined, mode: $<HTMLSelectElement>('qnMode').value || undefined };
    const r = stillToConfirm(a, d.qsos(), d.confirmed, d.dxccName, f);
    shown = r.needs.flatMap((n) => n.qsos);
    $('qnSum').textContent = `${r.workedCount} worked, ${r.confirmedCount} confirmed, ${r.needs.length} still to confirm (${shown.length} QSOs). Confirmations come from LoTW and eQSL: set them up in Settings → Accounts.`;
    $('qnList').innerHTML = r.needs.length ? r.needs.slice(0, 300).map((n) => `<details class="qnrow"><summary><b>${esc(n.entity)}</b> <span class="hint">${n.worked} QSO${n.worked === 1 ? '' : 's'}</span></summary>
      <table class="sattab"><tbody>${n.qsos.slice(0, 12).map((q) => { const up = d.uploadedTo(q); return `<tr><td class="mono">${esc(q.call)}</td><td>${esc(q.timeOn.slice(0, 10))}</td><td>${esc(bandOf(q))}</td><td>${esc(q.mode)}</td><td class="hint">${up.length ? `sent to ${esc(up.join(', '))}` : 'not uploaded'}</td></tr>`; }).join('')}</tbody></table></details>`).join('')
      : `<p class="emptystate">${r.workedCount ? 'Everything you\'ve worked for this award is confirmed.' : 'Nothing worked for this award yet (with these filters).'}</p>`;
  }
  const bandOf = (q: Qso) => { const b = BANDS.find((x) => q.freqHz >= x.lo && q.freqHz <= x.hi); return b ? (b.name === '70c' ? '70cm' : `${b.name}m`) : ''; };
  for (const id of ['qnAward', 'qnBand', 'qnMode']) $(id).addEventListener('change', render);
  $('qnExport').addEventListener('click', () => { if (shown.length) d.exportAdif(shown, `still-to-confirm-${$<HTMLSelectElement>('qnAward').value}.adi`); });
  $('qnCheck').addEventListener('click', async () => { $('qnSum').textContent = 'Checking LoTW and eQSL…'; $('qnSum').textContent = await d.checkNow(); setTimeout(render, 1500); });
  return { async open() { await d.loadDxcc().catch(() => undefined); render(); dlg.showModal(); } };
}
