// The contest bar (contest / run mode, in every mode): the contest and its call, Run or S&P, what you send, the
// serial number, a box for each part of what they send (checked against the contest's rules), DUPE and NEW MULT
// as you type, the claimed score and rate, the time-on-band and operating-time rules, and the bands a call was
// worked on. It sits in the panel in use: the CW panel, the voice keyer (SSB), RTTY and the keyboard modes, or
// above the log bar.
import { CONTEST_KEYS, CONTEST_KEYS_SP, contestCq, cwContestPresets, defaultContest, exchangeFor, fmtNr, ft8ContestWord, modeKind, stxOf, type CwContest } from '../cwcontest';
import { loadDxcc, dxccReady } from '../dxcc';
import { expandMacro, save, type Settings } from '../settings';
import type { Qso } from '../log/qso';
import { bandChangeWarning, contestQsos, exchToQso, findDupe, joinExch, multKeys, newMults, opTime, qsoPoints, rate, score, stint, workedOn, type Me } from '../contest/engine';
import { checkField, fieldsFor, rulesFor, type ContestRules, type ExchField } from '../contest/rules';
import { historyFor, loadCallHistory } from '../contest/callhistory';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const inp = (sel: string) => $(sel) as HTMLInputElement;

export interface ContestDeps {
  readonly settings: Settings;
  readonly qsos: Qso[];
  readonly st: { freqHz: number; mode: string };
  readonly flash: (msg: string, bad?: boolean) => void;
  /** The CW keys changed (Run/S&P, contest on or off). */
  readonly renderMacros: () => void;
  /** Enter in an exchange box: as Enter in the log bar (ESM, or log). */
  readonly enter: () => void;
}

export function initContestBar(D: ContestDeps) {
  // The call box (read from the page: main.ts hands the log bar over after this starts).
  const qCall = () => document.getElementById('qCall') as HTMLInputElement;
  const cc = (): CwContest => (D.settings.cwContest ??= defaultContest());
  const rules = (): ContestRules => rulesFor(cc().contestId, cc().sent);
  const fields = (): ExchField[] => fieldsFor(rules(), D.settings.myState);
  const me = (): Me => ({ call: D.settings.myCall || '', grid: D.settings.myGrid || '', state: D.settings.myState || '' });
  // The contest's QSOs and the multipliers worked, kept until the log or the contest changes (the spot list asks for
  // every row, and a log can have thousands of QSOs).
  let listKey = '', listVal: Qso[] = [], haveKey = '', haveVal = new Set<string>();
  const lastId = () => D.qsos.length ? D.qsos[D.qsos.length - 1].id : '';
  const list = () => {
    const k = `${D.qsos.length}|${lastId()}|${cc().contestId}|${cc().since}`;
    if (k !== listKey) { listKey = k; listVal = contestQsos(D.qsos, cc().contestId, cc().since); }
    return listVal;
  };
  const worked = () => {
    const l = list(), k = `${listKey}|${D.settings.myState}|${dxccReady() ? 1 : 0}`;
    if (k !== haveKey) { haveKey = k; haveVal = new Set(l.flatMap((q) => multKeys(rules(), q, me()).map((x) => x.key))); }
    return haveVal;
  };
  /** The mode QSOs are being logged in (the log bar's). */
  const logMode = () => (document.querySelector('#qMode') as HTMLSelectElement | null)?.value || D.st.mode || 'CW';
  const logFreq = () => {
    const khz = parseFloat(((document.querySelector('#qFreq') as HTMLInputElement | null)?.value ?? '').replace(',', '.'));
    return Number.isFinite(khz) && khz > 0 ? (khz < 100 ? khz * 1e6 : khz * 1000) : D.st.freqHz;
  };

  /** Our exchange in the RTTY Roundup message: the serial, or the state (RTTY Roundup in the US and Canada). */
  function ft8Exch(): string {
    const ex = stxOf(exchangeFor(expandMacro(cc().sent, D.settings, { NR: fmtNr(cc().nr) }), 'digi')).split(/\s+/)[0] ?? '';
    return /^\d{1,4}$/.test(ex) || /^[A-Z]{2,3}$/.test(ex) ? ex : fmtNr(cc().nr);
  }
  /** {NR}, {CQ} and {EXCH} in what's sent. */
  function contestVars(mode = logMode()): Record<string, string> {
    if (!cc().on) return {};
    const nr = fmtNr(cc().nr);
    return { NR: nr, CQ: contestCq(cc()), EXCH: exchangeFor(expandMacro(cc().sent, D.settings, { NR: nr }), modeKind(mode)) };
  }
  /** The CW contest keys: Run or S&P. */
  const keys = () => (cc().sp ? CONTEST_KEYS_SP : CONTEST_KEYS);

  // ---- Where the bar sits ----
  function placeContest() {
    const bar = $('#cwContest');
    const vis = (sel: string) => { const el = document.querySelector<HTMLElement>(sel); return el && !el.hidden && el.offsetParent !== null ? el : null; };
    // SSB (no panel of its own): above the log bar, while contest mode is on.
    // The Digital screen in FT8/FT4 (not a keyboard mode): under its controls.
    const ft8 = D.settings.ft8Mode && cc().on && !document.querySelector('#wfStrip.indigi') ? vis('#f8ContestHost') ?? (vis('#ft8View') ? $('#f8ContestHost') : null) : null;
    const host = vis('#cwStrip') ?? vis('#vkStrip') ?? (document.querySelector('#wfStrip.indigi .kbdwho:not([hidden])') ? vis('#wfStrip') : null)
      ?? ft8 ?? (cc().on && !D.settings.ft8Mode ? $('#contestHost') : $('#cwStrip'));
    const at = host.id === 'wfStrip' ? host.querySelector('.kbdwho') : null;
    let moved = false;
    if (at) { if (bar.nextElementSibling !== at) { at.before(bar); moved = true; } }
    else if (bar.parentElement !== host) { host.append(bar); moved = true; }
    if (moved) renderContest();
  }
  { // Follow the panels as they open and close (their hidden attribute and the Digital screen's class).
    const mo = new MutationObserver(() => placeContest());
    for (const sel of ['#cwStrip', '#vkStrip', '#wfStrip', '#wfStrip .kbdwho', '#ft8View', '#shell']) { const el = document.querySelector(sel); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden', 'class'] }); }
  }

  // ---- The exchange boxes ----
  const boxes = () => [...document.querySelectorAll<HTMLInputElement>('#ccFields .ccf')];
  const vals = () => boxes().map((b) => b.value.trim().toUpperCase());
  function renderFields() {
    const host = $('#ccFields');
    const fl = fields();
    const sig = fl.map((f) => `${f.kind}:${f.label}`).join('|');
    if (host.dataset.sig === sig) return;
    host.dataset.sig = sig;
    const size = (f: ExchField) => (['nr', 'zone', 'check', 'prec', 'stateprov', 'state'].includes(f.kind) ? 5 : f.kind === 'name' ? 8 : 7);
    host.innerHTML = fl.map((f, i) => `<input class="sm mono ccf" data-i="${i}" size="${size(f)}" placeholder="${esc(f.label)}${f.optional ? '?' : ''}" aria-label="${esc(f.label)} received" autocapitalize="characters" autocomplete="off" spellcheck="false" />`).join('');
    boxes().forEach((b, i) => {
      b.addEventListener('input', () => { b.classList.remove('hist'); checkBox(b, i); renderLive(); });
      b.addEventListener('keydown', (e) => {
        if (e.key === ' ') { e.preventDefault(); nextBox(i); }
        else if (e.key === 'Enter') { e.preventDefault(); D.enter(); }
        else if (e.key === 'Escape') { clearBoxes(); qCall().focus(); }
      });
    });
  }
  function checkBox(b: HTMLInputElement, i: number) {
    const f = fields()[i];
    const why = f && b.value.trim() ? checkField(f, b.value) : '';
    b.classList.toggle('bad', !!why);
    b.title = why || `${f?.label ?? ''}: what they sent`;
  }
  function nextBox(i: number) {
    const bs = boxes();
    if (i + 1 < bs.length) { bs[i + 1].focus(); bs[i + 1].select(); } else qCall().focus();
  }
  function clearBoxes() { for (const b of boxes()) { b.value = ''; b.classList.remove('bad', 'hist'); b.title = ''; } }
  /** Space in the call box: the expected reports go in, and on to the first exchange box (N1MM). */
  function spaceFromCall(): boolean {
    if (!cc().on || !boxes().length) return false;
    const rst = modeKind(logMode()) === 'phone' ? '59' : modeKind(logMode()) === 'cw' ? '599' : '599';
    for (const id of ['#qSent', '#qRcvd']) { const el = document.querySelector<HTMLInputElement>(id); if (el && !el.value.trim() && !cc().sent.trim().startsWith('{')) el.value = rst; }
    const b = boxes().find((x) => !x.value.trim()) ?? boxes()[0];
    b.focus(); b.select();
    return true;
  }
  /** Fill empty boxes from the call history (or the call's earlier QSOs in this contest), shown in grey. */
  function fillHistory() {
    const call = qCall().value.trim().toUpperCase();
    if (!cc().on || call.length < 3) return;
    const h = historyFor(call, fields(), cc().contestId, D.qsos);
    boxes().forEach((b, i) => {
      if (b.value.trim() && !b.classList.contains('hist')) return;
      b.value = h[i] ?? ''; b.classList.toggle('hist', !!h[i]); checkBox(b, i);
    });
  }

  // ---- What the log gets ----
  /** A QSO as it would be logged now (for DUPE and NEW MULT before it's logged). */
  const candidate = (): Qso => ({ id: 'cand', call: qCall().value.trim().toUpperCase(), timeOn: new Date().toISOString(), freqHz: logFreq(), mode: logMode(), rstSent: '', rstRcvd: '', myCall: D.settings.myCall, srx: joinExch(vals()), contestId: cc().contestId });
  function contestFields(): Partial<Qso> | null {
    if (!cc().on) return null;
    const v = contestVars();
    return { stx: stxOf(v.EXCH), srx: joinExch(vals()) || undefined, contestId: cc().contestId || undefined, ...exchToQso(fields(), vals()) };
  }
  /** Before logging: what doesn't fit the contest's rules ('' = fine). The log bar asks whether to log anyway. */
  function contestCheck(freqHz: number, mode: string): string {
    if (!cc().on) return '';
    const bad = fields().map((f, i) => checkField(f, vals()[i] ?? '')).filter(Boolean);
    const warn = bandChangeWarning(rules(), list(), freqHz, mode, Date.now());
    return [...bad, warn].filter(Boolean).join('\n');
  }
  function contestLogged() {
    if (!cc().on) return;
    cc().nr++; clearBoxes(); save(D.settings); renderContest();
    document.dispatchEvent(new CustomEvent('ddd-contest'));
  }
  /** For N1MM's UDP message: the logged QSO's points and whether it was a new multiplier. */
  function scoreOf(q: Qso): { points?: number; isMult: boolean } {
    if (!cc().on || q.contestId !== (cc().contestId || undefined)) return { isMult: false };
    const earlier = list().filter((x) => x.id !== q.id);
    const r = rules();
    return { points: r.points ? qsoPoints(r.points, q, fields(), me()) ?? undefined : undefined, isMult: newMults(r, earlier, q, me()).length > 0 };
  }

  // ---- Spots: dupes faded, new multipliers marked ----
  function spotClass(call: string, freqHz: number, mode: string): '' | 'cdupe' | 'cmult' {
    if (!cc().on || !call) return '';
    const l = list();
    if (findDupe(rules().dupe, l, call, freqHz, mode)) return 'cdupe';
    const q: Qso = { id: 'spot', call, timeOn: new Date().toISOString(), freqHz, mode, rstSent: '', rstRcvd: '', myCall: D.settings.myCall };
    const have = worked();
    return multKeys(rules(), q, me()).some((x) => !have.has(x.key)) ? 'cmult' : '';
  }

  // ---- Showing it ----
  /** What changes as you type: DUPE, NEW MULT, the bands the call was worked on, the band-rule warning. */
  function renderLive() {
    const c = cc();
    const call = qCall().value.trim().toUpperCase();
    const l = list();
    const dupe = c.on && call.length >= 3 ? findDupe(rules().dupe, l, call, logFreq(), logMode()) : undefined;
    $('#ccDupe').hidden = !dupe;
    if (dupe) $('#ccDupe').title = `Worked ${dupe.timeOn.slice(11, 16)}z${dupe.stx ? `, sent ${dupe.stx}` : ''}${dupe.srx ? `, received ${dupe.srx}` : ''}`;
    const nm = c.on && call.length >= 3 && !dupe ? newMults(rules(), l, candidate(), me()) : [];
    $('#ccMult').hidden = !nm.length;
    $('#ccMult').textContent = nm.length ? `NEW ${nm.map((m) => m.value).join(' + ')}` : '';
    $('#ccMult').title = nm.map((m) => `New multiplier: ${m.value} (${m.label})`).join('\n');
    const parts: string[] = [];
    if (c.on && call.length >= 3) { const w = workedOn(l, call); if (w.length) parts.push(`Worked: ${w.join(', ')}`); }
    const r = rules();
    if (c.on && r.minOnBand) { const s = stint(l, r.minOnBand.scope); if (s) parts.push(`On ${s.at.replace(/^(\S+)/, '$1 m')} ${Math.floor((Date.now() - s.since) / 60_000)} min`); }
    if (c.on && r.opTime && l.length) { const o = opTime(l, r.opTime.minOff); parts.push(`On the air ${Math.floor(o.onMin / 60)} h ${String(o.onMin % 60).padStart(2, '0')} of ${r.opTime.hours} h (off times ≥ ${r.opTime.minOff} min)`); }
    const n = l.length;
    if (c.on && !parts.length) parts.push(`${n} QSO${n === 1 ? '' : 's'} since ${c.since.slice(0, 16).replace('T', ' ')}z`);
    $('#ccInfo').textContent = c.on ? parts.join(' · ') : '';
    const warn = c.on && call ? bandChangeWarning(r, l, logFreq(), logMode(), Date.now()) : '';
    $('#ccWarn').hidden = !warn; $('#ccWarn').textContent = warn;
  }
  function renderScore() {
    const c = cc();
    if (!c.on) { $('#ccScore').textContent = ''; return; }
    const l = list(), r = rules(), s = score(r, l, me()), now = Date.now();
    const bits = [`${s.qsos} QSO${s.qsos === 1 ? '' : 's'}`];
    if (s.dupes) bits.push(`${s.dupes} dupe${s.dupes === 1 ? '' : 's'}`);
    if (s.mults || fieldsFor(r, me().state).length && r.mults.length) bits.push(`${s.mults} mult${s.mults === 1 ? '' : 's'}`);
    if (s.score !== null) bits.push(`${s.score.toLocaleString()} pts${r.approx || s.unknown ? ' (about)' : ''}`);
    bits.push(`rate ${rate(l, now, 10)}/h (10 min), ${rate(l, now, 60)}/h (60)`);
    $('#ccScore').textContent = bits.join(' · ');
    $('#ccScore').title = [
      s.multsBy.map((m) => `${m.label}: ${m.n}`).join(', '),
      s.score !== null ? `Claimed score: ${s.points} QSO points${s.mults ? ` × ${s.mults} multipliers` : ''}.` : 'This contest has no score worked out here: see its rules.',
      r.approx ? `An estimate: ${r.approx}.` : '', s.unknown ? `${s.unknown} QSO${s.unknown === 1 ? '' : 's'} not scored yet (country data loading, or no grid).` : '',
    ].filter(Boolean).join('\n');
  }
  function renderContest() {
    listKey = ''; // an edited QSO (its exchange, band) counts from here
    const c = cc();
    $('#cwContest').classList.toggle('on', c.on);
    document.getElementById('btnContest')?.classList.toggle('on', c.on);
    document.getElementById('f8Contest')?.classList.toggle('on', c.on);
    inp('#ccOn').checked = c.on;
    { const sc = document.querySelector<HTMLInputElement>('#sContest'); if (sc) sc.checked = c.on; }
    // Only the contests for the mode in use (CW panel: CW contests; SSB: phone; RTTY and the keyboard modes: digital),
    // plus the one picked (so it never vanishes when you change mode mid-contest).
    const host = $('#cwContest').parentElement?.closest('#cwStrip, #vkStrip, #wfStrip, #contestHost, #f8ContestHost')?.id;
    const kind = host === 'cwStrip' ? 'cw' : host === 'vkStrip' || host === 'contestHost' ? 'phone' : host === 'wfStrip' ? 'digi' : host === 'f8ContestHost' ? 'ft8' : modeKind(logMode());
    // Only this mode's contests. One picked for another mode isn't listed: the list says so, and the contest stays
    // as it is (its serials and dupes) until another is picked.
    const presets = cwContestPresets(D.settings.myState, kind);
    const pick = $('#ccPick') as HTMLSelectElement;
    const elsewhere = c.contestId && !presets.some((p) => p.id === c.contestId) ? (c.name || c.contestId) : '';
    const modeName = kind === 'cw' ? 'CW' : kind === 'phone' ? 'SSB' : kind === 'ft8' ? 'FT8/FT4' : 'RTTY/PSK';
    const key = `${kind}|${c.contestId}`;
    if (pick.dataset.key !== key) {
      pick.innerHTML = `${elsewhere ? `<option value="__other" disabled title="${esc(elsewhere)} is for another mode">Pick a ${modeName} contest…</option>` : ''}<option value="">My own contest</option>${presets.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}`;
      pick.dataset.key = key;
    }
    pick.value = elsewhere ? '__other' : presets.some((p) => p.id === c.contestId) ? c.contestId : '';
    if (document.activeElement !== inp('#ccSent')) inp('#ccSent').value = c.sent;
    if (document.activeElement !== inp('#ccNr')) inp('#ccNr').value = fmtNr(c.nr);
    if (document.activeElement !== inp('#ccCq')) inp('#ccCq').value = contestCq(c);
    ($('#ccRun') as HTMLSelectElement).value = c.sp ? 'sp' : 'run';
    renderFields();
    // The Digital screen (FT8/FT4): the sequencer sends the exchange and the CQ Program box carries the CQ, so only
    // the serial (RTTY Roundup message) is shown, with what will be sent.
    const ft8 = kind === 'ft8';
    const style = ft8 ? rules().ft8 : undefined;
    for (const [id, show] of [['ccCq', !ft8], ['ccSent', !ft8], ['ccNr', !ft8 || style === 'ru']] as const) {
      const l = document.getElementById(id)?.closest('label') as HTMLElement | null; if (l) l.hidden = !show;
    }
    const call = (D.settings.myCall || '').toUpperCase(), grid = (D.settings.myGrid || '').slice(0, 4).toUpperCase();
    const w = ft8ContestWord(c);
    const now = $('#ccNow');
    if (now) now.textContent = !c.on ? ''
      : ft8 ? (style === 'ru' ? `CQ ${w ? `${w} ` : ''}${call} ${grid} · sends 5x9 ${ft8Exch()}`
        : style === 'grid' ? `CQ ${w ? `${w} ` : ''}${call} ${grid} · sends your grid and a dB report`
        : c.contestId ? 'Not an FT8/FT4 contest: pick one here' : 'Pick the contest')
      : kind === 'phone' ? `${c.sp ? '' : `Call: CQ ${contestCq(c)} ${call} · `}Say: ${contestVars('SSB').EXCH}`
      : `Send: ${contestVars(kind === 'cw' ? 'CW' : kind === 'digi' ? 'RTTY' : logMode()).EXCH}`;
    if (now && c.on && elsewhere && !ft8) now.textContent = `${elsewhere} is for another mode: pick a ${modeName} contest here`;
    document.dispatchEvent(new CustomEvent('ddd-contest-cq'));
    renderLive(); renderScore();
    D.renderMacros();
  }

  // ---- Controls ----
  inp('#ccOn').addEventListener('change', () => {
    const c = cc();
    c.on = inp('#ccOn').checked;
    if (c.on) { void loadDxcc().then(() => renderContest()); void loadCallHistory(); }
    const esm = document.querySelector<HTMLInputElement>('#cwEsm');
    if (c.on && esm && !esm.checked) { esm.checked = true; D.settings.esm = true; } // contest = Enter sends
    save(D.settings); placeContest(); renderContest();
    document.dispatchEvent(new CustomEvent('ddd-contest'));
    const k = modeKind(logMode());
    D.flash(c.on ? (k === 'cw' ? `Contest mode: F1 ${c.sp ? 'your call' : 'CQ'}, F2 exchange (${contestVars().EXCH}); Space moves to the exchange boxes; Enter sends and logs` : k === 'phone' ? `Contest mode: say ${contestVars().EXCH} (shown above the log bar); Space moves to the exchange boxes; Enter logs` : `Contest mode: contest macros (Exch ${contestVars().EXCH}); Enter logs`) : 'Contest mode off');
  });
  // The log bar's button and the Digital screen's (built later: listened for on the page).
  document.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest?.('#btnContest, #f8Contest')) return;
    inp('#ccOn').checked = !cc().on; inp('#ccOn').dispatchEvent(new Event('change'));
  });
  document.querySelector('#sContest')?.addEventListener('change', (e) => { inp('#ccOn').checked = (e.target as HTMLInputElement).checked; inp('#ccOn').dispatchEvent(new Event('change')); });
  $('#ccPick').addEventListener('change', () => {
    const id = ($('#ccPick') as HTMLSelectElement).value, p = cwContestPresets(D.settings.myState).find((x) => x.id === id);
    const c = cc();
    c.contestId = id; c.name = p?.name ?? ''; if (p) { c.sent = p.sent; c.cq = p.cq; }
    save(D.settings); renderContest();
    document.dispatchEvent(new CustomEvent('ddd-contest'));
  });
  $('#ccRun').addEventListener('change', () => { cc().sp = ($('#ccRun') as HTMLSelectElement).value === 'sp'; save(D.settings); renderContest(); document.dispatchEvent(new CustomEvent('ddd-contest')); });
  inp('#ccSent').addEventListener('change', () => { cc().sent = inp('#ccSent').value.trim() || '5NN {NR}'; save(D.settings); renderContest(); });
  inp('#ccCq').addEventListener('change', () => { cc().cq = inp('#ccCq').value.trim().toUpperCase().replace(/^CQ\s+/, '') || 'TEST'; save(D.settings); renderContest(); });
  inp('#ccNr').addEventListener('change', () => { cc().nr = Math.max(1, parseInt(inp('#ccNr').value, 10) || 1); save(D.settings); renderContest(); });
  $('#ccRestart').addEventListener('click', () => {
    if (!confirm('Start again: serial numbers from 001, and dupes counted from now?')) return;
    Object.assign(cc(), { nr: 1, since: new Date().toISOString() }); save(D.settings); renderContest();
  });
  // The call box: DUPE / NEW MULT / call history as you type; Space to the exchange.
  qCall().addEventListener('input', () => { if (!cc().on) return; if (!qCall().value.trim()) clearBoxes(); else fillHistory(); renderLive(); });
  qCall().addEventListener('keydown', (e) => { if (e.key === ' ' && spaceFromCall()) e.preventDefault(); });
  (document.querySelector('#qMode') as HTMLSelectElement).addEventListener('change', () => { if (cc().on) renderContest(); });
  // Rate and the time on a band move on by themselves.
  setInterval(() => { if (cc().on && !document.hidden) { listKey = ''; renderLive(); renderScore(); } }, 30_000);
  if (cc().on) { void loadDxcc().then(() => renderContest()); void loadCallHistory(); }
  setTimeout(placeContest, 0); // after main.ts has its QSOs and radio state

  return {
    cc, rules, fields, contestVars, keys, placeContest, renderContest, renderLive, contestFields, contestCheck, contestLogged, scoreOf, spotClass,
    spaceFromCall, clearBoxes, dxccReady, multKeys,
    get on() { return cc().on; },
  };
}
export type ContestBar = ReturnType<typeof initContestBar>;
