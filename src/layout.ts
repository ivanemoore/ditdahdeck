// Layout editing: drag sections, rig-bar controls and toolbar buttons into a new order, hide the ones you
// don't use, put the side pane left or right and size it. Saved per device.
export interface LayoutSettings {
  order: Record<string, string[]>;   // container → item ids in order
  hidden: string[];                  // item ids hidden
  paneSide: 'right' | 'left';
  paneWidth: number;                 // % of the window
  ft8Swap: boolean;                  // My activity on the left
  wfHeight: number;                  // waterfall height, px
}
export const defaultLayout = (): LayoutSettings => ({ order: {}, hidden: [], paneSide: 'right', paneWidth: 36, ft8Swap: false, wfHeight: 120 });

interface Item { sel: string; id: string; label: string; locked?: boolean }
interface Container { key: string; sel: string; dir: 'row' | 'col'; items: Item[] }

/** Everything that can be moved. `locked` items can be moved but not hidden. */
export const CONTAINERS: Container[] = [
  {
    key: 'sections', sel: '#shell', dir: 'col', items: [
      { sel: '.rigbar', id: 'rigbar', label: 'Rig bar', locked: true },
      { sel: '#rigPanel', id: 'rigpanel', label: 'Rig controls' },
      { sel: '#actStrip', id: 'actstrip', label: 'Activation bar' },
      { sel: '.filters', id: 'filters', label: 'Filters & tools', locked: true },
      { sel: 'main.body', id: 'body', label: 'Spots & side pane', locked: true },
      { sel: '#ft8View', id: 'ft8', label: 'Digital (FT8/FT4)', locked: true },
      { sel: '#actView', id: 'actview', label: 'Activate', locked: true },
      { sel: '#cwStrip', id: 'cwstrip', label: 'CW keyboard' },
      { sel: '#vkStrip', id: 'vkstrip', label: 'Voice keyer' },
      { sel: '#wbStrip', id: 'wbstrip', label: 'Worked before' },
      { sel: '#wfStrip', id: 'wfstrip', label: 'Waterfall' },
      { sel: '#cwRx', id: 'cwrx', label: 'CW decoder' },
      { sel: '.logbar', id: 'logbar', label: 'Log bar' },
    ],
  },
  {
    key: 'rigbar', sel: '.rigbar', dir: 'row', items: [
      { sel: '.rigbar > .brand', id: 'brand', label: 'DitDahDeck name' },
      { sel: '.rigbar > .conn', id: 'conn', label: 'Connect', locked: true },
      { sel: '.rigbar > .freqwrap', id: 'freq', label: 'Frequency', locked: true },
      { sel: '#rigBand', id: 'band', label: 'Band' },
      { sel: '#rigMode', id: 'mode', label: 'Mode' },
      { sel: '.rigbar > .meters', id: 'meters', label: 'Meters' },
      { sel: '.rigbar > .pwr', id: 'pwr', label: 'Power' },
      { sel: '#btnVfo', id: 'vfo', label: 'A/B' },
      { sel: '#btnRigPanel', id: 'rigbtn', label: 'Rig ▾' },
      { sel: '#btnPtt', id: 'ptt', label: 'PTT' },
      { sel: '.rigbar > .spacer', id: 'spacer', label: 'Spacer' },
      { sel: '.rigbar > .clockbatt', id: 'utc', label: 'UTC clock and voltage' },
    ],
  },
  {
    key: 'tools', sel: '.filters .tools', dir: 'row', items: [
      { sel: '#btnHelp', id: 'tHelp', label: 'Help ?' },
      { sel: '#propPill', id: 'tProp', label: 'Band conditions' },
      { sel: '#tsep1', id: 'tSep1', label: 'Divider' },
      { sel: '#btnMap', id: 'tMap', label: 'Map' },
      { sel: '#btnBandMap', id: 'tBand', label: 'Band map' },
      { sel: '#btnLogbook', id: 'tLog', label: 'Logbook' },
      { sel: '#btnWf', id: 'tWf', label: 'Waterfall' },
      { sel: '#tsep2', id: 'tSep2', label: 'Divider' },
      { sel: '#btnFt8', id: 'tFt8', label: 'Digital' },
      { sel: '#btnAct', id: 'tAct', label: 'Activate' },
      { sel: '#btnCwToggle', id: 'tCw', label: 'CW keyboard' },
      { sel: '#btnVkToggle', id: 'tVk', label: 'Voice keyer' },
      { sel: '#tsep3', id: 'tSep3', label: 'Divider' },
      { sel: '#btnCal', id: 'tCal', label: 'Calendar' },
      { sel: '#btnSats', id: 'tSats', label: 'Satellites' },
      { sel: '#tsep4', id: 'tSep4', label: 'Divider' },
      { sel: '#btnField', id: 'tField', label: 'Sunlight (field mode) ☀︎' },
      { sel: '#btnSettings', id: 'tSettings', label: 'Settings', locked: true },
    ],
  },
];

/** Tag every movable element with data-lid / data-llabel (once, after the page is built). */
export function tagLayout() {
  for (const c of CONTAINERS) for (const it of c.items) {
    const el = document.querySelector<HTMLElement>(it.sel);
    if (!el) continue;
    el.dataset.lid = it.id;
    el.dataset.llabel = it.label;
    el.dataset.lc = c.key;
    if (it.locked) el.dataset.locked = '1';
  }
}

export function applyLayout(l: LayoutSettings) {
  for (const c of CONTAINERS) {
    const saved = l.order[c.key] ?? [];
    // Items added in newer versions go next to where they are by default, not at the end.
    const ids = saved.filter((id) => c.items.some((i) => i.id === id));
    c.items.forEach((it, k) => {
      if (ids.includes(it.id)) return;
      const prev = c.items.slice(0, k).reverse().find((x) => ids.includes(x.id));
      ids.splice(prev ? ids.indexOf(prev.id) + 1 : 0, 0, it.id);
    });
    ids.forEach((id, n) => {
      const el = document.querySelector<HTMLElement>(`[data-lid="${id}"]`);
      if (!el) return;
      // Moved out of its bar for now (the Digital screen's header): keep its place for when it goes back.
      if (el.closest(c.sel)) el.style.order = String(n); else el.dataset.lorder = String(n);
      el.classList.toggle('lhidden', l.hidden.includes(id) && !el.dataset.locked);
    });
  }
  const shell = document.getElementById('shell');
  shell?.style.setProperty('--pane-w', `${l.paneWidth}%`);
  shell?.style.setProperty('--wf-h', `${l.wfHeight}px`);
  shell?.classList.toggle('paneleft', l.paneSide === 'left');
  document.querySelector('.f8cols')?.classList.toggle('swap', l.ft8Swap);
}

const currentOrder = (key: string) => {
  const c = CONTAINERS.find((x) => x.key === key)!;
  return c.items.map((i) => document.querySelector<HTMLElement>(`[data-lid="${i.id}"]`))
    .filter((e): e is HTMLElement => !!e)
    .sort((a, b) => Number(a.style.order || 0) - Number(b.style.order || 0))
    .map((e) => e.dataset.lid!);
};

/**
 * Edit mode: pointer-drag (mouse or touch) to reorder within a container; tap to hide/show.
 * Clicks don't reach the app's buttons while editing.
 */
export function enableEditing(get: () => LayoutSettings, save: () => void) {
  const shell = document.getElementById('shell')!;
  let drag: { el: HTMLElement; key: string; x: number; y: number; moved: boolean; pid: number } | null = null;
  const editable = (t: EventTarget | null): HTMLElement | null => {
    let el = (t as HTMLElement | null)?.closest<HTMLElement>('[data-lid]') ?? null;
    // Prefer the innermost item (a rig-bar button inside the rig bar section).
    return el;
  };
  shell.addEventListener('pointerdown', (e) => {
    if (!shell.classList.contains('editing')) return;
    if ((e.target as HTMLElement).closest('#layoutBar')) return;
    const el = editable(e.target);
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    drag = { el, key: el.dataset.lc!, x: e.clientX, y: e.clientY, moved: false, pid: e.pointerId };
    el.setPointerCapture?.(e.pointerId);
  }, true);
  shell.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    drag.moved = true;
    drag.el.classList.add('ldragging');
    const under = document.elementsFromPoint(e.clientX, e.clientY)
      .map((n) => (n as HTMLElement).closest?.<HTMLElement>(`[data-lc="${drag!.key}"]`))
      .find((n) => n && n !== drag!.el);
    if (!under) return;
    const order = currentOrder(drag.key).filter((id) => id !== drag!.el.dataset.lid);
    const r = under.getBoundingClientRect();
    const c = CONTAINERS.find((x) => x.key === drag!.key)!;
    const after = c.dir === 'row' ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    const at = order.indexOf(under.dataset.lid!) + (after ? 1 : 0);
    order.splice(at, 0, drag.el.dataset.lid!);
    get().order[drag.key] = order;
    applyLayout(get());
  }, true);
  const end = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pid) return;
    e.stopPropagation();
    const d = drag;
    drag = null;
    d.el.classList.remove('ldragging');
    if (!d.moved) {
      if (d.el.dataset.locked) return;
      const l = get();
      const id = d.el.dataset.lid!;
      l.hidden = l.hidden.includes(id) ? l.hidden.filter((x) => x !== id) : [...l.hidden, id];
      applyLayout(l);
    }
    save();
  };
  shell.addEventListener('pointerup', end, true);
  shell.addEventListener('pointercancel', end, true);
  // Swallow clicks, inputs and keyboard on the app while editing.
  for (const ev of ['click', 'dblclick', 'change', 'input', 'focusin', 'mousedown', 'touchstart', 'keydown']) {
    shell.addEventListener(ev, (e) => {
      if (!shell.classList.contains('editing') || (e.target as HTMLElement).closest('#layoutBar')) return;
      e.stopPropagation();
      if (ev === 'click') e.preventDefault();
      if (ev === 'focusin') (e.target as HTMLElement).blur?.();
    }, true);
  }
}
