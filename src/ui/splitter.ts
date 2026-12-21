// Draggable borders between panes. Each border is a thin handle; dragging it calls `move` with the pointer
// position and `done` when released (where the size gets saved).
export interface SplitSpec {
  /** Where the handle goes (it is positioned absolutely inside this element, which becomes position: relative). */
  host: HTMLElement;
  /** Which edge of the host the handle sits on. */
  edge: 'left' | 'right' | 'top' | 'bottom' | 'var-x';
  /** For edge 'var-x': CSS left position of the handle, e.g. 'var(--f8a, 60%)'. */
  left?: string;
  title?: string;
  move: (x: number, y: number, start: { x: number; y: number }) => void;
  done: () => void;
  /** Double-click puts the default size back. */
  reset?: () => void;
}

export function addSplitter(s: SplitSpec): HTMLElement {
  const h = document.createElement('div');
  h.className = `splitter sp-${s.edge}`;
  h.title = s.title ?? 'Drag to resize (double-click to reset)';
  if (s.left) h.style.left = s.left;
  if (getComputedStyle(s.host).position === 'static') s.host.style.position = 'relative';
  s.host.append(h);
  let start: { x: number; y: number } | null = null;
  h.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (e.button !== 0) return;
    start = { x: e.clientX, y: e.clientY };
    try { h.setPointerCapture(e.pointerId); } catch { /* the window-level listeners below still end the drag */ }
    h.classList.add('drag');
    document.body.classList.add(s.edge === 'top' || s.edge === 'bottom' ? 'resizing-y' : 'resizing-x');
  });
  h.addEventListener('pointermove', (e) => {
    if (!start) return;
    // A mouse moving with no button held means the release was missed: stop following it.
    if (e.pointerType === 'mouse' && e.buttons === 0) { end(); return; }
    s.move(e.clientX, e.clientY, start);
  });
  const end = () => {
    if (!start) return;
    start = null;
    h.classList.remove('drag');
    document.body.classList.remove('resizing-x', 'resizing-y');
    s.done();
    window.dispatchEvent(new Event('resize')); // maps and canvases re-measure
  };
  h.addEventListener('pointerup', end);
  h.addEventListener('pointercancel', end);
  h.addEventListener('lostpointercapture', end);
  // Belt and braces: a release anywhere, or the window losing focus, always ends the drag.
  window.addEventListener('pointerup', end);
  window.addEventListener('blur', end);
  h.addEventListener('dblclick', (e) => { e.stopPropagation(); s.reset?.(); s.done(); window.dispatchEvent(new Event('resize')); });
  return h;
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
