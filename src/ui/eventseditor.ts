// Settings → Spots & alerts → Events: the editor for event station lists (special-event and series calls).
// Moved out of main.ts.
import { EVENT_TEMPLATES, isActive, newEvent, progress, type EventDef } from '../events';
import type { Qso } from '../log/qso';
import type { Settings } from '../settings';

export interface EventsEditorDeps {
  settings: () => Settings;
  save: () => void;
  allQsos: () => Qso[];
  /** After an event is removed: redraw the spots (their event badges). */
  changed: () => void;
  flash: (msg: string, bad?: boolean) => void;
}
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function initEventsEditor(d: EventsEditorDeps) {
  const flash = d.flash;
  function renderEvents(list: EventDef[]) {
    const all = d.allQsos();
    $('#evList').innerHTML = list.length ? list.map((e, i) => {
      const pr = progress(e, all);
      const live = isActive(e);
      return `<div class="evrow" data-ev="${i}" data-id="${esc(e.id)}">
        <div class="row">
          <input class="evemoji sm" value="${esc(e.emoji)}" maxlength="4" aria-label="Icon" />
          <input class="evname grow" value="${esc(e.name)}" aria-label="Event name" />
          <label class="inl">From <input type="date" class="evstart" value="${esc(e.start)}" /></label>
          <label class="inl">To <input type="date" class="evend" value="${esc(e.end)}" /></label>
          <label class="inl" title="Stations needed for the certificate (0 = all listed)">Goal <input class="evgoal secs" inputmode="numeric" value="${e.goal || ''}" placeholder="all" /></label>
          <label class="inl"><input type="checkbox" class="evon" ${e.enabled ? 'checked' : ''} /> On</label>
          <label class="inl"><input type="checkbox" class="evalert" ${e.alert ? 'checked' : ''} /> Alert</label>
          <div class="spacer"></div>
          <button type="button" class="sm evdel" data-evdel="${i}" title="Remove this event">Remove</button>
        </div>
        <textarea class="evcalls" rows="2" placeholder="Stations, comma or line separated. * matches anything (W1AW/*). List a call twice if it needs two contacts." autocapitalize="characters">${esc(e.calls.join(', '))}</textarea>
        <input class="evbonus" placeholder="Bonus stations (optional)" autocapitalize="characters" value="${esc((e.bonus ?? []).join(', '))}" />
        <p class="hint">${live ? '<b class="ok">On now</b> · ' : ''}${pr.count} of ${pr.total || '?'} worked${pr.bonus.size ? ` + ${pr.bonus.size} bonus` : ''}${pr.done ? ' — <b class="ok">complete!</b>' : ''}${pr.worked.size || pr.bonus.size ? `: ${[...pr.worked.keys(), ...pr.bonus.keys()].slice(0, 20).map(esc).join(' ')}` : ''}${e.note ? ` · ${esc(e.note)}` : ''}</p>
      </div>`;
    }).join('') : '<p class="hint">No events yet. Pick one below and add the station list from its announcement.</p>';
  }
  function readEvents(): EventDef[] {
    return [...document.querySelectorAll<HTMLElement>('#evList .evrow')].map((row) => {
      const v = (c: string) => (row.querySelector(c) as HTMLInputElement).value;
      const old = d.settings().events.find((e) => e.id === row.dataset.id);
      return {
        id: row.dataset.id!, name: v('.evname').trim() || 'Event', emoji: v('.evemoji').trim() || '⭐',
        start: v('.evstart') || new Date().toISOString().slice(0, 10), end: v('.evend') || v('.evstart') || new Date().toISOString().slice(0, 10),
        calls: v('.evcalls').toUpperCase().split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean),
        bonus: v('.evbonus').toUpperCase().split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean),
        goal: Math.max(0, Number(v('.evgoal')) || 0),
        enabled: (row.querySelector('.evon') as HTMLInputElement).checked, alert: (row.querySelector('.evalert') as HTMLInputElement).checked,
        note: old?.note ?? '',
      };
    });
  }
  $('#btnEvAdd').addEventListener('click', () => {
    const t = EVENT_TEMPLATES[Number(($('#evTemplate') as HTMLSelectElement).value)] ?? EVENT_TEMPLATES[EVENT_TEMPLATES.length - 1];
    const list = readEvents();
    const e = newEvent(t);
    list.push(e);
    // readEvents keeps notes by id from saved settings; a new event's note comes from its template
    renderEvents(list.map((x) => (x.id === e.id ? { ...x, note: t.note } : x)));
  });
  $('#evList').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-evdel]');
    if (!b) return;
    const list = readEvents();
    const ev = list[Number(b.dataset.evdel)];
    if (!ev || !confirm(`Remove "${ev.name}"? Your QSOs with its stations stay in the log.`)) return;
    list.splice(Number(b.dataset.evdel), 1);
    renderEvents(list);
    // Removed straight away (no need to press Save).
    d.settings().events = d.settings().events.filter((x) => x.id !== ev.id);
    d.save();
    d.changed();
    flash(`Removed ${ev.name}`);
  });
  return { renderEvents, readEvents };
}
