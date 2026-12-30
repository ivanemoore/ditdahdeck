// Pinch to zoom and drag to slide, for the waterfalls on a touch screen (the mouse wheel does the same on a computer).
// A pinch past 25% in or out is one zoom step; a sideways drag slides the view. A tap still picks a frequency: the
// click that follows a pinch or drag is swallowed.
export interface TouchZoomOpts {
  /** One zoom step in (+1) or out (−1), around this screen x. */
  zoom: (dir: 1 | -1, clientX: number) => void;
  /** Slide by this share of the width (positive: the content moves right). */
  pan?: (share: number) => void;
}
export function touchZoom(el: HTMLElement, o: TouchZoomOpts): { swallowClick: () => boolean } {
  const pts = new Map<number, { x: number; y: number }>();
  let base = 0, lastX = 0, moved = false, gestureAt = 0;
  el.style.touchAction = 'pan-y'; // vertical swipes still scroll the page; pinches and sideways drags are ours
  const dist = () => { const [a, b] = [...pts.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) base = dist();
    lastX = e.clientX; moved = false;
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || !pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && base > 0) {
      const d = dist(), [a, b] = [...pts.values()];
      if (d / base > 1.25 || d / base < 0.8) { o.zoom(d > base ? 1 : -1, (a.x + b.x) / 2); base = d; gestureAt = Date.now(); }
      return;
    }
    if (pts.size === 1 && o.pan) {
      const dx = e.clientX - lastX;
      if (!moved && Math.abs(dx) < 10) return;
      moved = true; lastX = e.clientX; gestureAt = Date.now();
      o.pan(dx / Math.max(1, el.getBoundingClientRect().width));
    }
  });
  const up = (e: PointerEvent) => { pts.delete(e.pointerId); if (pts.size < 2) base = 0; };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  return { swallowClick: () => Date.now() - gestureAt < 400 };
}
