// "Cabrillo log" window: the header questions a contest log needs (category, power, mode, your exchange), then a
// .log file to upload to the sponsor. Your answers are remembered for next time.
import { cabCategory, cabRst, cabrillo, missingExch, type CabCat, type CabrilloOpts } from '../cabrillo';
import type { Qso } from '../log/qso';
import { CAL_DEFS, cqZoneOfState } from '../calendar';

export interface CabrilloDeps {
  me: () => { call: string; state: string; grid: string; name?: string };
  version: string;
  save: (name: string, text: string) => void | Promise<void>;
  flash: (msg: string, warn?: boolean) => void;
}
export interface CabrilloPreset {
  title: string;            // e.g. "ARRL RTTY Roundup 2027"
  contest: string;          // Cabrillo CONTEST: name ('' = ask)
  /** Sent exchange after the report: {STATE} {SERIAL} {GRID} {NAME} are filled in; anything else is typed as is. */
  sent?: string;
  /** Sent exchange for stations outside the US and Canada (no state set). */
  dxSent?: string;
  noRst?: boolean;
  dbRst?: boolean;          // keep dB reports (FT4 Field Day)
  qsoModes?: Record<string, string>; // the contest's own QSO-line mode codes
  modes?: CabCat[];         // the categories that make sense for this contest
}

const KEY = 'ditdahdeck.cab.v1';
type Saved = Partial<Pick<CabrilloOpts, 'operator' | 'assisted' | 'station' | 'name' | 'address' | 'email' | 'club' | 'location' | 'operators'>>;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const load = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };

export function openCabrillo(d: CabrilloDeps, list: Qso[], p: CabrilloPreset) {
  const me = d.me();
  const saved = load();
  const qsos = [...list].sort((a, b) => a.timeOn.localeCompare(b.timeOn));
  const maxW = Math.max(0, ...qsos.map((q) => q.powerW ?? 0));
  const power = maxW === 0 ? 'LOW' : maxW <= 5 ? 'QRP' : maxW <= 100 ? 'LOW' : 'HIGH';
  const fill = (t: string) => t.replace(/\{CQZ\}/g, cqZoneOfState(me.state) || 'ZONE').replace(/\{CALL\}/g, me.call.toUpperCase()).replace(/\{STATE\}/g, me.state.toUpperCase()).replace(/\{GRID\}/g, me.grid.slice(0, 4).toUpperCase()).replace(/\{NAME\}/g, (saved.name ?? me.name ?? '').split(' ')[0].toUpperCase());
  const sent = fill(me.state ? p.sent ?? '{STATE}' : p.dxSent ?? p.sent ?? '{SERIAL}');
  const cat = cabCategory(qsos);
  const cats: CabCat[] = p.modes?.length ? (p.modes.includes(cat) ? p.modes : [cat, ...p.modes]) : ['CW', 'SSB', 'RTTY', 'DIGI', 'FM', 'MIXED'];
  const rcvdGrid = /\{GRID\}/.test(p.sent ?? '');
  const noRpt = qsos.filter((q) => !p.noRst && (cabRst(q.rstSent, q.mode, p.dbRst).replace(/^\+/, '') !== (q.rstSent ?? '').trim().replace(/^\+/, '') || cabRst(q.rstRcvd, q.mode, p.dbRst).replace(/^\+/, '') !== (q.rstRcvd ?? '').trim().replace(/^\+/, '')));
  const noEx = missingExch(qsos, rcvdGrid);
  const opt = (v: string, cur: string, label = v) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
  const dlg = document.createElement('dialog');
  dlg.className = 'cabdlg';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead"><h2>Cabrillo log: ${esc(p.title)}</h2><span class="spacer"></span><button value="close" class="sm">Close</button></div>
    <div class="cabbody">
      <p class="hint">${qsos.length} QSO${qsos.length === 1 ? '' : 's'}${qsos.length ? `, ${qsos[0].timeOn.slice(0, 16).replace('T', ' ')}Z to ${qsos[qsos.length - 1].timeOn.slice(0, 16).replace('T', ' ')}Z` : ''}. Cabrillo is the log format contest sponsors ask for: upload the file on the contest's log page.</p>
      <div class="row">
        <label>Contest name (CONTEST:) <input id="cbContest" class="mono" list="cbNames" value="${esc(p.contest)}" placeholder="e.g. ARRL-RTTY" /><datalist id="cbNames">${[...new Set(CAL_DEFS.map((x) => x.cabrillo).filter(Boolean))].sort().map((n) => `<option value="${n}">`).join('')}</datalist></label>
        <label>Your call <input id="cbCall" class="mono" value="${esc(me.call)}" /></label>
        <label>Location (section or state) <input id="cbLoc" class="mono" value="${esc(saved.location || me.state)}" placeholder="AZ, or DX" /></label>
      </div>
      <div class="row">
        <label>What you sent after the report <input id="cbSent" class="mono" value="${esc(sent)}" /></label>
        <label class="cabchk"><input type="checkbox" id="cbNoRst" ${p.noRst ? 'checked' : ''} /> No signal report in this contest's exchange</label>
      </div>
      <p class="hint">Use {SERIAL} for a serial number (001, 002…, in time order). Their exchange comes from each QSO's received serial, else its State, else its Notes.</p>
      <div class="row">
        <label>Operators <select id="cbOp">${opt('SINGLE-OP', saved.operator ?? 'SINGLE-OP', 'Single operator')}${opt('MULTI-OP', saved.operator ?? '', 'Multi-operator')}${opt('CHECKLOG', saved.operator ?? '', 'Check log (not competing)')}</select></label>
        <label>Assisted <select id="cbAs">${opt('NON-ASSISTED', saved.assisted ?? 'NON-ASSISTED', 'Not assisted')}${opt('ASSISTED', saved.assisted ?? '', 'Assisted (spots, skimmers)')}</select></label>
        <label>Power <select id="cbPw">${opt('HIGH', power)}${opt('LOW', power)}${opt('QRP', power)}</select></label>
      </div>
      <div class="row">
        <label>Mode category <select id="cbMode">${cats.map((c) => opt(c, cat)).join('')}</select></label>
        <label>Station <select id="cbSt">${['FIXED', 'PORTABLE', 'MOBILE', 'ROVER', 'EXPEDITION'].map((s) => opt(s, saved.station ?? 'FIXED', s[0] + s.slice(1).toLowerCase())).join('')}</select></label>
        <label>Operator calls (multi-op) <input id="cbOps" class="mono" value="${esc(saved.operators ?? '')}" placeholder="${esc(me.call)}" /></label>
      </div>
      <div class="row">
        <label>Name <input id="cbName" value="${esc(saved.name ?? me.name ?? '')}" /></label>
        <label>Email <input id="cbEmail" type="email" value="${esc(saved.email ?? '')}" /></label>
        <label>Club (optional) <input id="cbClub" value="${esc(saved.club ?? '')}" /></label>
      </div>
      <label>Address (optional, one line each) <textarea id="cbAddr" rows="2">${esc(saved.address ?? '')}</textarea></label>
      <label>Soapbox (optional comments) <textarea id="cbSoap" rows="2"></textarea></label>
      ${noEx.length ? `<p class="warn">${noEx.length} QSO${noEx.length === 1 ? ' has' : 's have'} no received exchange (no serial, State or Notes): ${esc(noEx.slice(0, 8).map((q) => q.call).join(', '))}${noEx.length > 8 ? '…' : ''}. Fix them in the logbook first if you can.</p>` : ''}
      ${noRpt.length ? `<p class="hint">${noRpt.length} QSO${noRpt.length === 1 ? ' has' : 's have'} no 3-digit report (FT8 dB reports, for example): written as 599 (59 on phone).</p>` : ''}
      <pre class="cabprev" id="cbPrev"></pre>
      <div class="cabacts"><button type="button" class="primary" id="cbSave">Save the .log file</button><button type="button" class="sm" id="cbCopy">Copy</button></div>
    </div></form>`;
  document.body.append(dlg);
  const v = (id: string) => (dlg.querySelector(`#${id}`) as HTMLInputElement).value.trim();
  const opts = (): CabrilloOpts => ({
    call: v('cbCall'), contest: v('cbContest').toUpperCase(), sentExch: v('cbSent'), noRst: (dlg.querySelector('#cbNoRst') as HTMLInputElement).checked,
    location: v('cbLoc'), operator: v('cbOp') as CabrilloOpts['operator'], assisted: v('cbAs') as CabrilloOpts['assisted'], power: v('cbPw') as CabrilloOpts['power'],
    mode: v('cbMode') as CabCat, station: v('cbSt') as CabrilloOpts['station'], operators: v('cbOps'), name: v('cbName'), email: v('cbEmail'), club: v('cbClub'),
    address: (dlg.querySelector('#cbAddr') as HTMLTextAreaElement).value, soapbox: (dlg.querySelector('#cbSoap') as HTMLTextAreaElement).value,
    grid: me.grid, version: d.version, dbRst: p.dbRst, rcvdGrid, qsoModes: p.qsoModes,
  });
  const text = () => cabrillo(qsos, opts());
  const preview = () => {
    const t = text().split('\r\n');
    const head = t.filter((l) => !l.startsWith('QSO:'));
    const q = t.filter((l) => l.startsWith('QSO:'));
    (dlg.querySelector('#cbPrev') as HTMLElement).textContent = [...head.slice(0, -2), ...q.slice(0, 5), ...(q.length > 5 ? [`… ${q.length - 5} more QSO lines`] : []), 'END-OF-LOG:'].join('\n');
  };
  dlg.addEventListener('input', preview);
  dlg.addEventListener('change', preview);
  const remember = () => {
    const o = opts();
    try { localStorage.setItem(KEY, JSON.stringify({ operator: o.operator, assisted: o.assisted, station: o.station, name: o.name, address: o.address, email: o.email, club: o.club, location: o.location, operators: o.operators } satisfies Saved)); } catch { /* storage off */ }
  };
  dlg.querySelector('#cbSave')!.addEventListener('click', async () => {
    const o = opts();
    if (!o.contest) { d.flash('Type the contest name (CONTEST:) first, e.g. ARRL-RTTY.', true); return; }
    if (!o.call) { d.flash('Your call is needed.', true); return; }
    remember();
    const year = qsos[0]?.timeOn.slice(0, 4) ?? String(new Date().getUTCFullYear());
    await d.save(`${o.call.replace(/\//g, '-')}-${o.contest}-${year}.log`, text());
    d.flash('Cabrillo log saved. Upload it on the contest\'s log submission page.');
  });
  dlg.querySelector('#cbCopy')!.addEventListener('click', async () => {
    remember();
    try { await navigator.clipboard.writeText(text()); d.flash('Cabrillo log copied: paste it into the sponsor\'s web form.'); } catch { d.flash('Couldn\'t copy: use Save instead.', true); }
  });
  dlg.addEventListener('close', () => dlg.remove());
  preview();
  dlg.showModal();
}
