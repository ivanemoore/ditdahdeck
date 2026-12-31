// The ★ menu beside the frequency: save the frequency you're on with a name, recall one with a click, delete.
import { addMemory, memoriesByBand, suggestMemName, type FreqMemory } from '../memories';
import type { Mode, Radio, RadioState } from '../radio/types';
import { save, type Settings } from '../settings';
import { placeMenu } from '../wfview';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const $ = (s: string) => document.querySelector(s) as HTMLElement;

export interface MemDeps { settings: Settings; radio: () => Radio | null; st: () => RadioState; flash: (m: string, bad?: boolean) => void; log: (m: string) => void }

export function initMemMenu(d: MemDeps) {
  const menu = $('#memMenu'), btn = $('#btnMem');
  document.body.append(menu);
  const list = (): FreqMemory[] => (d.settings.memories ??= []);
  const fmt = (hz: number) => (hz / 1e6).toFixed(hz % 1000 ? 4 : 3);

  function render() {
    const st = d.st(), on = !!d.radio() && st.connected;
    const groups = memoriesByBand(list());
    menu.innerHTML = `<div class="memsave">${on
      ? `<input class="sm" id="memName" value="${esc(suggestMemName(st.freqHz, st.mode))}" aria-label="Name" maxlength="40" /><button type="button" class="sm primary" data-msave title="Save ${fmt(st.freqHz)} MHz ${esc(st.mode)} with this name">☆ Save</button>`
      : '<span class="hint">Connect the radio to save its frequency.</span>'}</div>
      ${groups.length ? groups.map((g) => `<div class="memband">${esc(g.band)}</div>${g.items.map((m) => {
        const here = on && Math.abs(st.freqHz - m.hz) < 50;
        return `<div class="memrow${here ? ' here' : ''}"><button type="button" class="menuitem" data-mgo="${m.id}" title="Tune to ${fmt(m.hz)} MHz${m.mode ? ` ${esc(m.mode)}` : ''}"><b>${esc(m.name)}</b><span class="hint mono">${fmt(m.hz)}${m.mode ? ` ${esc(m.mode)}` : ''}</span></button><button type="button" class="mini" data-mdel="${m.id}" title="Delete" aria-label="Delete">✕</button></div>`;
      }).join('')}`).join('') : '<p class="hint" style="padding:4px 8px">No memories yet: tune somewhere and press Save.</p>'}`;
  }
  const close = () => { menu.hidden = true; };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    if (!menu.hidden) { render(); placeMenu(menu, btn.getBoundingClientRect(), menu.offsetWidth || 300); (menu.querySelector('#memName') as HTMLInputElement | null)?.select(); }
  });
  document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target as Node) && e.target !== btn) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) close(); });
  const saveHere = () => {
    const st = d.st();
    const name = ((menu.querySelector('#memName') as HTMLInputElement | null)?.value ?? '').trim() || suggestMemName(st.freqHz, st.mode);
    d.settings.memories = addMemory(list(), { name, hz: st.freqHz, mode: st.mode });
    save(d.settings); render();
    d.flash(`Saved ${name} (${fmt(st.freqHz)} MHz)`);
  };
  menu.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target as HTMLElement).id === 'memName') { e.preventDefault(); saveHere(); } });
  menu.addEventListener('click', async (e) => {
    e.stopPropagation();
    const t = e.target as HTMLElement;
    if (t.closest('[data-msave]')) { saveHere(); return; }
    const del = t.closest<HTMLElement>('[data-mdel]')?.dataset.mdel;
    if (del) {
      const m = list().find((x) => x.id === del);
      if (!m || !confirm(`Delete the memory "${m.name}" (${fmt(m.hz)} MHz)?`)) return;
      d.settings.memories = list().filter((x) => x.id !== del); save(d.settings); render(); return;
    }
    const go = t.closest<HTMLElement>('[data-mgo]')?.dataset.mgo;
    const m = go ? list().find((x) => x.id === go) : undefined;
    if (!m) return;
    const r = d.radio();
    if (!r || !d.st().connected) { d.flash('Connect the radio to tune to a memory', true); return; }
    close();
    try {
      await r.setFrequency(m.hz);
      if (m.mode && r.caps.modes.includes(m.mode as Mode) && d.st().mode !== m.mode) await r.setMode(m.mode as Mode);
      d.flash(`${m.name}: ${fmt(m.hz)} MHz${m.mode ? ` ${m.mode}` : ''}`);
    } catch (err) { d.log((err as Error).message); }
  });
  return { render };
}
