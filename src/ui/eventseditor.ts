// Settings → Spots & alerts → Events: a compact list (icon, name, dates, progress, On), and a window to edit one
// event's stations, dates and goal. Changes are saved like the rest of Settings.
import { EVENT_TEMPLATES, eventClock, eventQsos, isActive, newEvent, progress, type EventDef } from '../events';
import { timeLeft, wrapLines, wrapStats } from '../wrapup';
import type { Qso } from '../log/qso';
import type { Settings } from '../settings';

export interface EventsEditorDeps {
  settings: () => Settings;
  save: () => void;
  allQsos: () => Qso[];
  /** After an event is removed: redraw the spots (their event badges). */
  changed: () => void;
  flash: (msg: string, bad?: boolean) => void;
  /** DXCC entity of a call, when known (for the countries worked). */
  countryOf?: (call: string) => number | null;
}
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const calls = (v: string) => v.toUpperCase().split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean);

/** "Dec 14 – 25, 2026", "Dec 30, 2026 – Jan 2, 2027", or one day. */
export function dateRange(start: string, end: string): string {
  const a = new Date(`${start}T12:00:00`), b = new Date(`${end || start}T12:00:00`);
  if (Number.isNaN(a.getTime())) return '';
  const md = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (Number.isNaN(b.getTime()) || start === end) return `${md(a)}, ${a.getFullYear()}`;
  if (a.getFullYear() !== b.getFullYear()) return `${md(a)}, ${a.getFullYear()} – ${md(b)}, ${b.getFullYear()}`;
  return a.getMonth() === b.getMonth() ? `${md(a)} – ${b.getDate()}, ${a.getFullYear()}` : `${md(a)} – ${md(b)}, ${a.getFullYear()}`;
}

export function initEventsEditor(d: EventsEditorDeps) {
  let list: EventDef[] = [];
  /** Tell Settings something changed, so it's saved like any other field. */
  const touched = () => $('#evList').dispatchEvent(new Event('change', { bubbles: true }));

  function renderEvents(l: EventDef[]) {
    list = l.map((e) => ({ ...e, calls: [...e.calls], bonus: [...(e.bonus ?? [])] }));
    const all = d.allQsos();
    const today = new Date().toISOString().slice(0, 10);
    $('#evList').innerHTML = list.length ? list.map((e, i) => {
      const pr = progress(e, all);
      const state = isActive(e) ? '<span class="evlive">On now</span>' : e.end < today ? '<span class="hint">Over</span>' : '';
      return `<div class="evitem${e.enabled ? '' : ' evoff'}" data-ev="${i}" role="button" tabindex="0" title="Edit ${esc(e.name)}">
        <span class="evico">${esc(e.emoji)}</span>
        <span class="evtitle"><b>${esc(e.name)}</b><span class="hint">${esc(dateRange(e.start, e.end))}</span></span>
        <span class="evprog">${state}<span class="hint">${pr.count} of ${pr.total || '?'}${pr.done ? ' ✓' : ''}</span></span>
        <label class="evonl" title="Turn this event on or off"><input type="checkbox" class="evon" data-on="${i}" ${e.enabled ? 'checked' : ''} /> On</label>
      </div>`;
    }).join('') : '<p class="hint">No events yet. Pick one below and add the station list from its announcement.</p>';
  }
  const readEvents = (): EventDef[] => list.map((e) => ({ ...e }));
  /** How it's going: goal, time left, and the figures for your QSOs with its stations (as the wrap-up shows them). */
  function progressBlock(e: EventDef, pr: ReturnType<typeof progress>, all: Qso[]): string {
    const clock = eventClock(e);
    const when = clock.phase === 'on' ? `On now: ${timeLeft(clock.ms)} left` : clock.phase === 'before' ? `Starts in ${timeLeft(clock.ms)}` : 'Over';
    const goal = pr.total ? `${pr.count} of ${pr.total}${pr.done ? ' ✓ goal reached' : ` (${pr.needed} to go)`}` : `${pr.count} worked`;
    const mine = eventQsos(e, all);
    return `<div class="evprogress"><b>How it's going</b> <span class="hint">${esc(when)}</span>
      <div class="evbar" role="progressbar" aria-valuemin="0" aria-valuemax="${pr.total || 1}" aria-valuenow="${pr.count}"><i style="width:${pr.total ? Math.min(100, Math.round(pr.count / pr.total * 100)) : 0}%"></i></div>
      <p class="hint">Goal: ${esc(goal)}${mine.length ? `<br>${wrapLines(wrapStats(mine, d.countryOf)).map(esc).join('<br>')}` : ''}</p></div>`;
  }

  function edit(i: number, isNew = false) {
    const e = list[i];
    if (!e) return;
    const all = d.allQsos();
    const pr = progress(e, all);
    const dlg = document.createElement('dialog');
    dlg.className = 'deskdlg evdlg';
    dlg.innerHTML = `<form method="dialog">
      <div class="row"><input class="evemoji" value="${esc(e.emoji)}" maxlength="4" aria-label="Icon" />
        <input class="evname grow" value="${esc(e.name)}" aria-label="Event name" /></div>
      <div class="row">
        <label>From <input type="date" class="evstart" value="${esc(e.start)}" /></label>
        <label>To <input type="date" class="evend" value="${esc(e.end)}" /></label>
        <label title="Stations needed for the certificate (0 = all listed)">Goal <input class="evgoal" inputmode="numeric" value="${e.goal || ''}" placeholder="all" size="4" /></label>
      </div>
      <div class="row"><label class="ck"><input type="checkbox" class="evon2" ${e.enabled ? 'checked' : ''} /> On</label>
        <label class="ck" title="Alert (sound, voice, notification) when one of its stations is spotted"><input type="checkbox" class="evalert" ${e.alert ? 'checked' : ''} /> Alert when spotted</label></div>
      <label>Stations <textarea class="evcalls" rows="4" placeholder="Comma or line separated. * matches anything (W1AW/*). List a call twice if it needs two contacts." autocapitalize="characters">${esc(e.calls.join(', '))}</textarea></label>
      <label>Bonus stations <input class="evbonus" placeholder="Optional" autocapitalize="characters" value="${esc((e.bonus ?? []).join(', '))}" /></label>
      <p class="hint">${pr.count} of ${pr.total || '?'} worked${pr.bonus.size ? ` + ${pr.bonus.size} bonus` : ''}${pr.done ? ' — <b class="ok">complete!</b>' : ''}${pr.worked.size || pr.bonus.size ? `: ${[...pr.worked.keys(), ...pr.bonus.keys()].slice(0, 30).map(esc).join(' ')}` : ''}${e.note ? `<br>${esc(e.note)}` : ''}</p>
      ${progressBlock(e, pr, all)}
      <div class="row"><button type="button" class="sm evdel">Remove</button><span class="grow"></span>
        <button value="cancel">Cancel</button><button value="ok" class="primary">${isNew ? 'Add' : 'Save'}</button></div></form>`;
    document.body.append(dlg);
    const v = (c: string) => (dlg.querySelector(c) as HTMLInputElement).value;
    const ck = (c: string) => (dlg.querySelector(c) as HTMLInputElement).checked;
    dlg.querySelector('.evdel')!.addEventListener('click', () => {
      if (!isNew && !confirm(`Remove "${e.name}"? Your QSOs with its stations stay in the log.`)) return;
      list.splice(i, 1);
      renderEvents(list);
      if (!isNew) {
        // Removed straight away.
        d.settings().events = d.settings().events.filter((x) => x.id !== e.id);
        d.save();
        d.changed();
        d.flash(`Removed ${e.name}`);
      }
      dlg.close('removed');
    });
    dlg.addEventListener('close', () => {
      if (dlg.returnValue === 'ok') {
        const today = new Date().toISOString().slice(0, 10);
        list[i] = {
          ...e, name: v('.evname').trim() || 'Event', emoji: v('.evemoji').trim() || '⭐',
          start: v('.evstart') || today, end: v('.evend') || v('.evstart') || today,
          calls: calls(v('.evcalls')), bonus: calls(v('.evbonus')), goal: Math.max(0, Number(v('.evgoal')) || 0),
          enabled: ck('.evon2'), alert: ck('.evalert'),
        };
        renderEvents(list);
        touched();
      } else if (isNew && dlg.returnValue !== 'removed') { list.splice(i, 1); renderEvents(list); }
      dlg.remove();
    }, { once: true });
    dlg.showModal();
  }

  $('#btnEvAdd').addEventListener('click', () => {
    const t = EVENT_TEMPLATES[Number(($('#evTemplate') as HTMLSelectElement).value)] ?? EVENT_TEMPLATES[EVENT_TEMPLATES.length - 1];
    list.push({ ...newEvent(t), note: t.note ?? '' });
    renderEvents(list);
    edit(list.length - 1, true);
  });
  $('#evList').addEventListener('change', (ev) => {
    const box = (ev.target as HTMLElement).closest<HTMLInputElement>('[data-on]');
    if (!box) return;
    const e = list[Number(box.dataset.on)];
    if (e) { e.enabled = box.checked; box.closest('.evitem')?.classList.toggle('evoff', !box.checked); }
  });
  const open = (ev: Event) => {
    if ((ev.target as HTMLElement).closest('.evonl')) return;
    const row = (ev.target as HTMLElement).closest<HTMLElement>('.evitem');
    if (row) edit(Number(row.dataset.ev));
  };
  $('#evList').addEventListener('click', open);
  $('#evList').addEventListener('keydown', (ev) => { if ((ev as KeyboardEvent).key === 'Enter' || (ev as KeyboardEvent).key === ' ') { ev.preventDefault(); open(ev); } });

  return { renderEvents, readEvents };
}
