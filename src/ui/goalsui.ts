// Goals strip (under the activation bar) and the Goals window: add goals, see progress, and your streak.
import { BANDS } from '../bands';
import { GOAL_KINDS, goalProgress, isHunt, periodLabel, statesNeeded, streak, type Goal, type GoalKind, type GoalPeriod } from '../goals';
import type { Qso } from '../log/qso';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface GoalsDeps {
  goals: () => Goal[];
  setGoals: (g: Goal[]) => void;
  streakKind: () => 'hunt' | 'any';
  setStreakKind: (k: 'hunt' | 'any') => void;
  stripOn: () => boolean;
  setStripOn: (on: boolean) => void;
  qsos: () => Qso[];
  importedParks: () => Iterable<string>;
  dxccOf: (call: string) => number | null;
  flash: (msg: string) => void;
}

export function goalName(g: Goal): string {
  if (g.label) return g.label;
  const k = GOAL_KINDS.find((x) => x.kind === g.kind)!;
  const filt = [g.band ? `${g.band} m` : '', g.mode ?? ''].filter(Boolean).join(' ');
  return `${g.target} ${k.unit}${filt ? ` on ${filt}` : ''} ${periodLabel(g.period)}`;
}

export function initGoals(strip: HTMLElement, d: GoalsDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgGoals';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead"><h2>Goals</h2><span class="spacer"></span><button value="close" class="sm">Close</button></div>
    <div id="glStreak" class="glstreak"></div>
    <div id="glList" class="gllist"></div>
    <h3>Add a goal</h3>
    <div class="plform">
      <label>What <select id="glKind">${GOAL_KINDS.map((k) => `<option value="${k.kind}">${k.label}</option>`).join('')}</select></label>
      <label>How many <input id="glTarget" type="number" min="1" max="10000" style="width:90px" /></label>
      <label>When <select id="glPeriod"><option value="week">This week</option><option value="month" selected>This month</option><option value="year">This year</option><option value="ever">All time</option></select></label>
      <label>Band <select id="glBand"><option value="">Any band</option>${BANDS.map((b) => `<option value="${b.name}">${b.name === '70c' ? '70 cm' : `${b.name} m`}</option>`).join('')}</select></label>
      <label>Mode <select id="glMode"><option value="">Any mode</option><option>SSB</option><option>CW</option><option value="FT8">FT8</option><option value="DATA">Any digital</option></select></label>
      <button type="button" class="sm primary" id="glAdd">Add</button>
    </div>
    <div class="plform">
      <label><span>Streak counts days with <select id="glStreakKind"><option value="hunt">a park hunted</option><option value="any">any QSO</option></select></span></label>
      <label><span><input type="checkbox" id="glStrip" /> Show goals above the spot list</span></label>
    </div>
  </form>`;
  document.body.append(dlg);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => dlg.querySelector<T>(`#${id}`)!;
  const kindSel = $<HTMLSelectElement>('glKind');
  const setDefTarget = () => { $<HTMLInputElement>('glTarget').value = String(GOAL_KINDS.find((k) => k.kind === kindSel.value)!.defTarget); };
  kindSel.addEventListener('change', setDefTarget);
  setDefTarget();

  const pct = (have: number, target: number) => Math.min(100, Math.round((have / Math.max(1, target)) * 100));
  const curStreak = () => streak(d.qsos(), d.streakKind() === 'hunt' ? isHunt : () => true);

  function renderStrip() {
    const goals = d.goals();
    const s = curStreak();
    const show = d.stripOn() && (goals.length > 0 || s.current > 1);
    strip.hidden = !show;
    if (!show) return;
    const all = d.qsos();
    const items = goals.slice(0, 3).map((g) => {
      const p = goalProgress(g, all, d.dxccOf, d.importedParks());
      return `<span class="glitem ${p.done ? 'done' : ''}" title="${esc(goalName(g))}${p.latest ? ` · latest ${esc(p.latest)}` : ''}"><span class="glname">${esc(goalName(g))}</span> <b>${p.have}/${p.target}</b><i class="glbar"><b style="width:${pct(p.have, p.target)}%"></b></i></span>`;
    }).join('');
    const sk = s.current ? `<span class="glstreakpill ${s.today ? '' : 'pending'}" title="${s.today ? 'Today counts already.' : 'Make a contact today to keep it going.'} Best: ${s.best} days">Streak <b>${s.current}</b> day${s.current === 1 ? '' : 's'}</span>` : '';
    strip.innerHTML = `${sk}${items}${goals.length > 3 ? `<span class="hint">+${goals.length - 3} more</span>` : ''}`;
  }

  function renderDlg() {
    const all = d.qsos();
    const s = curStreak();
    $('glStreak').innerHTML = `<b>${s.current}</b> day${s.current === 1 ? '' : 's'} in a row ${d.streakKind() === 'hunt' ? 'hunting parks' : 'on the air'}${s.current && !s.today ? ' (make a contact today to keep it going)' : ''} · best <b>${s.best}</b>`;
    const goals = d.goals();
    $('glList').innerHTML = goals.length ? goals.map((g, i) => {
      const p = goalProgress(g, all, d.dxccOf, d.importedParks());
      const need = g.kind === 'states' && !p.done ? statesNeeded(g, all) : [];
      return `<div class="glrow ${p.done ? 'done' : ''}">
        <div class="glrowhead"><b>${esc(goalName(g))}</b><span class="spacer"></span><span>${p.have} of ${p.target}${p.done ? ' ✓ done' : ''}</span>
          <button type="button" class="sm" data-glup="${i}" ${i === 0 ? 'disabled' : ''} title="Move up (the first three show above the spot list)" aria-label="Move up">↑</button>
          <button type="button" class="sm" data-gldel="${i}" aria-label="Remove">✕</button></div>
        <i class="glbar big"><b style="width:${pct(p.have, p.target)}%"></b></i>
        ${need.length && need.length <= 20 ? `<p class="hint">Still needed: ${need.join(' ')}</p>` : ''}
        ${p.latest ? `<p class="hint">Latest: ${esc(p.latest)}</p>` : ''}
      </div>`;
    }).join('') : '<p class="hint emptystate">No goals yet. Add one below: new parks this month, all states on a band, countries…</p>';
    $<HTMLSelectElement>('glStreakKind').value = d.streakKind();
    $<HTMLInputElement>('glStrip').checked = d.stripOn();
  }
  const refresh = () => { renderStrip(); if (dlg.open) renderDlg(); };

  $('glAdd').addEventListener('click', () => {
    const g: Goal = {
      id: `${Date.now()}`, kind: kindSel.value as GoalKind, target: Math.max(1, Number($<HTMLInputElement>('glTarget').value) || 1),
      period: $<HTMLSelectElement>('glPeriod').value as GoalPeriod, band: $<HTMLSelectElement>('glBand').value || undefined, mode: $<HTMLSelectElement>('glMode').value || undefined,
    };
    d.setGoals([...d.goals(), g]);
    d.flash(`Goal added: ${goalName(g)}`);
    refresh();
  });
  $('glList').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const del = t.closest<HTMLElement>('[data-gldel]'), up = t.closest<HTMLElement>('[data-glup]');
    const goals = d.goals().slice();
    if (del) { goals.splice(Number(del.dataset.gldel), 1); d.setGoals(goals); refresh(); }
    if (up) { const i = Number(up.dataset.glup); if (i > 0) { [goals[i - 1], goals[i]] = [goals[i], goals[i - 1]]; d.setGoals(goals); refresh(); } }
  });
  $('glStreakKind').addEventListener('change', (e) => { d.setStreakKind((e.target as HTMLSelectElement).value as 'hunt' | 'any'); refresh(); });
  $('glStrip').addEventListener('change', (e) => { d.setStripOn((e.target as HTMLInputElement).checked); refresh(); });
  strip.addEventListener('click', () => { renderDlg(); dlg.showModal(); });

  return { open: () => { renderDlg(); dlg.showModal(); }, refresh };
}
