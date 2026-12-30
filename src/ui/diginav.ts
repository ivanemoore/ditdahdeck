// Getting around the Digital screen when it's long (most of all on a phone): a jump bar at the top (Waterfall,
// Controls, Band activity, My activity, plus the log and map when they're shown beside it) with Halt always there,
// ↑ Top in the bar, and tapping the Digital tab again goes back to the top.
const $ = (id: string) => document.getElementById(id);

/** The element that scrolls the Digital screen (the screen itself, or the page). */
function scroller(view: HTMLElement): HTMLElement {
  for (let el: HTMLElement | null = view; el; el = el.parentElement) {
    const o = getComputedStyle(el).overflowY;
    if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 4) return el;
  }
  return document.scrollingElement as HTMLElement;
}

export function initDigiNav(o: { halt: () => void }) {
  const view = $('ft8View');
  if (!view) return { toTop: () => undefined };
  const bar = document.createElement('div');
  bar.className = 'diginav';
  bar.setAttribute('role', 'navigation');
  bar.setAttribute('aria-label', 'Jump to part of the Digital screen');
  const parts: [string, string, () => HTMLElement | null][] = [
    ['wf', 'Waterfall', () => view.querySelector('.f8wfwrap')],
    ['ctl', 'Controls', () => view.querySelector('.f8ctl')],
    ['band', 'Band activity', () => $('f8List')?.parentElement ?? null],
    ['mine', 'My activity', () => $('f8Mine')?.parentElement ?? null],
    ['log', 'Log', () => document.querySelector<HTMLElement>('#ft8View ~ * .logpane:not([hidden]), #ft8View .logpane:not([hidden])')],
    ['map', 'Map', () => document.querySelector<HTMLElement>('#ft8View .mappane:not([hidden]), #mapPane:not([hidden])')],
  ];
  const render = () => {
    bar.innerHTML = parts.filter(([, , el]) => { const e = el(); return !!e && e.offsetParent !== null; })
      .map(([k, l]) => `<button type="button" class="mini" data-jump="${k}">${l}</button>`).join('')
      + '<span class="spacer"></span><button type="button" class="mini digitop" data-jump="top" title="Back to the top" aria-label="Back to the top">↑ Top</button><button type="button" class="mini danger" data-jump="halt" title="Stop transmitting now (also stops CQ and hunting)">Halt</button>';
  };
  bar.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-jump]')?.dataset.jump;
    if (!k) return;
    if (k === 'halt') { o.halt(); return; }
    if (k === 'top') { toTop(); return; }
    parts.find(([key]) => key === k)?.[2]()?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  view.querySelector('.f8head')?.after(bar);
  // ↑ Top: back to the top (in the bar, which stays in view: a floating button would cover the controls).
  const toTop = () => { const sc = scroller(view); sc.scrollTo({ top: 0, behavior: 'smooth' }); view.scrollIntoView?.({ block: 'start' }); };
  const onScroll = () => { const sc = scroller(view); bar.classList.toggle('down', sc.scrollTop > Math.max(200, sc.clientHeight * 0.5)); };
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  // Keep the jump bar's buttons in step with what's shown (the log or map beside it come and go).
  new MutationObserver(() => { if (!view.hidden) render(); onScroll(); }).observe(view, { attributes: true, attributeFilter: ['hidden'] });
  setInterval(() => { if (!view.hidden) render(); }, 3000);
  render();
  return { toTop };
}
