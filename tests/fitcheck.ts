// The fit checks shared by tests/macfit.ts (the desktop app at Mac sizes) and tests/androidfit.ts (phones and tablets):
// a page script returning what doesn't fit (cut-off text and menus, wrapped button labels, windows off the screen,
// controls off the edge, and with window.__fitTouch set, things too small to tap).
/** In the page: what doesn't fit. */
export const CHECK = `(() => {
  const out = [];
  const W = innerWidth, H = innerHeight;
  const vis = (el) => el.offsetParent && !el.closest('[hidden], dialog:not([open]), .leaflet-container, .tourtip');
  const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/)[0] : '')) + ' "' + (el.innerText || el.value || '').trim().replace(/\\s+/g, ' ').slice(0, 40) + '"';
  // Text cut off by its own box (hidden overflow or an ellipsis), on things that are meant to show all their words.
  for (const el of document.querySelectorAll('button, label, th, h2, h3, h4, b, .pill, .hint, summary, a, span, td, select')) {
    if (!vis(el) || el.clientWidth < 10) continue;
    // The spot list's columns are cut short on purpose (the whole text is in a tooltip).
    if (el.closest('#spotRows, #logRows, .logtable tbody, .calent')) continue;
    const cs = getComputedStyle(el);
    if (el.tagName === 'SELECT') {
      // A menu narrower than the option it shows: the words are cut off on the Mac.
      const o = el.options[el.selectedIndex]; if (!o) continue;
      const c = document.createElement('canvas').getContext('2d'); c.font = cs.font;
      const need = c.measureText(o.text).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 22; // the words, padding and the arrow
      if (el.clientWidth && need > el.clientWidth + 6) out.push('menu too narrow: ' + name(el) + ' needs ' + Math.round(need) + ' px, has ' + el.clientWidth);
      continue;
    }
    if (!/(hidden|clip)/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis') continue;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && (el.innerText || '').trim()) out.push('cut off: ' + name(el) + ' (' + el.scrollWidth + ' > ' + el.clientWidth + ')');
  }
  // Button labels that wrap onto a second line.
  for (const el of document.querySelectorAll('button')) {
    if (!vis(el) || el.querySelector('svg:only-child')) continue;
    const t = (el.innerText || '').trim(); if (!t || t.includes('\\n')) continue;
    const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.35;
    // Lines of its words (not icons or colour swatches beside them).
    const tops = []; const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) { if (!n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 1) tops.push(q.top); }
    tops.sort((a, b) => a - b);
    const lines = tops.length ? 1 + tops.slice(1).filter((t, i) => t - tops[i] > 6).length : 0;
    const r = el.getBoundingClientRect();
    if (lines > 1 && t.length > 3) out.push('label wraps: ' + name(el) + ' (' + Math.round(r.width) + ' px wide)');
  }
  // Windows bigger than the screen with no way to scroll to the rest.
  for (const d of document.querySelectorAll('dialog[open], .pmenu, .rigpanel:not([hidden])')) {
    if (!d.offsetParent && d.tagName !== 'DIALOG') continue;
    const r = d.getBoundingClientRect();
    if (r.right > W + 1 || r.left < -1) out.push('window off the side: ' + name(d) + ' ' + Math.round(r.left) + '–' + Math.round(r.right));
    let inScroller = false;
    for (let p = d.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) { inScroller = true; break; }
    if (!inScroller && (r.bottom > H + 1 || r.top < -1)) {
      const cs = getComputedStyle(d);
      if (!/(auto|scroll)/.test(cs.overflowY)) out.push('window off the bottom: ' + name(d) + ' ' + Math.round(r.top) + '–' + Math.round(r.bottom));
    }
  }
  // Controls past the right edge of the window that nothing scrolls into view.
  for (const el of document.querySelectorAll('button, input:not([type=hidden]), select')) {
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    if (r.right <= W + 2) continue;
    let sc = false;
    for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowX) && p.getBoundingClientRect().right <= W + 2) { sc = true; break; } }
    if (!sc) out.push('off the edge: ' + name(el) + ' at ' + Math.round(r.left));
  }
  // Controls hanging out of the side of their window (dialog), cut off by it, unless they sit in a row that scrolls
  // sideways on purpose. Help's Close button was past the right edge of the window on a phone.
  for (const d of document.querySelectorAll('dialog[open]')) {
    const dr = d.getBoundingClientRect();
    for (const el of d.querySelectorAll('button, input:not([type=hidden]), select')) {
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect(); if (!r.width || (r.right <= dr.right + 1 && r.left >= dr.left - 1)) continue;
      let sc = false;
      for (let p = el.parentElement; p && p !== d; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) { sc = true; break; } }
      if (!sc) out.push('out of its window: ' + name(el) + ' at ' + Math.round(r.left) + '–' + Math.round(r.right) + ' (window ' + Math.round(dr.left) + '–' + Math.round(dr.right) + ')');
    }
  }
  // On a phone: buttons and boxes too small to tap (under 28 px either way; Android asks for 48 dp, 28 is the floor
  // here). Links inside a sentence are left out, as WCAG's target-size rule does.
  if (window.__fitTouch) {
    for (const el of document.querySelectorAll('button, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, a[href]')) {
      if (!vis(el) || el.closest('.leaflet-control, .leaflet-container, table.spots, .logtbl, .calent')) continue;
      if (el.tagName === 'A' && el.closest('p, li, .hint, small, label, dd')) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height && (r.height < 28 || r.width < 28)) out.push('small to tap: ' + name(el) + ' (' + Math.round(r.width) + ' × ' + Math.round(r.height) + ')');
    }
  }
  return [...new Set(out)];
})()`;
