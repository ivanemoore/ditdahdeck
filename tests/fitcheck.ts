// The fit checks shared by tests/macfit.ts (the desktop app at Mac sizes) and tests/androidfit.ts (phones and tablets):
// a page script returning what doesn't fit (cut-off text and menus, wrapped button labels, windows off the screen,
// controls off the edge, and with window.__fitTouch set, things too small to tap).
/** A busy logbook for the fit scenes: today's QSOs in a logbook with a long name (Jan 2027: with the filters open
 * and QSOs selected, the logbook pane grew past the window and its menu went off the edge). */
export const BUSY_BOOKS = { logbooks: [{ id: 'b1', name: '2027-01-01-POTA-US-1061-WWFF-KFF-1061-Tiles-DM43gl', basis: 'activation', date: '2027-01-01', sig: 'POTA', ref: 'US-1061' }], activeBook: 'b1' };
export const busyLog = () => Array.from({ length: 36 }, (_, i) => ({ id: `fit${i}`, call: `N${i}XYZ`, freqHz: 14077000, mode: 'FT8', rstSent: '-09', rstRcvd: '+04',
  timeOn: new Date(Date.now() - i * 60_000).toISOString(), state: 'MI', country: 'United States', name: 'A Longish Name', qth: 'Somewhere City', grid: 'EN82', mySig: 'POTA', myRef: 'US-1061', book: 'b1' }));
/** The busy scene's steps: open the filters and select two QSOs. */
export const BUSY_STEPS = ["document.getElementById('btnLogFilt')?.click()", "{ const c = document.querySelectorAll('[data-pick]'); c[0]?.click(); c[1]?.click(); }"];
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
      // Names the user typed, of any length (logbooks): the box uses its whole row and the open list shows them whole.
      if (el.hasAttribute('data-fitlong')) continue;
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
  // A dialog's page that scrolls sideways (Jan 2027: Settings → Spots and Display had a sideways scroll bar; a long
  // option kept a drop-down wider than its row). Lists and tables may scroll; a page of settings shouldn't.
  for (const d of document.querySelectorAll('dialog[open]')) {
    for (const el of [d, ...d.querySelectorAll('*')]) {
      if (el.closest('table, pre, .logtable, .loglist, .colortable, .leaflet-container, .chips, .tabs, .snav, .cathex, textarea')) continue;
      const s = getComputedStyle(el);
      if (!/(auto|scroll)/.test(s.overflowX) || el.clientWidth < 200 || el.scrollWidth <= el.clientWidth + 2) continue;
      const kids = [...el.querySelectorAll('input, select, button, label')].filter((k) => vis(k) && k.getBoundingClientRect().right > el.getBoundingClientRect().left + el.clientWidth + 2);
      if (kids.length) out.push('scrolls sideways by ' + (el.scrollWidth - el.clientWidth) + ' px: ' + kids.slice(0, 3).map(name).join(', '));
    }
  }
  // Controls cut off by a pane that hides its overflow and doesn't scroll sideways (Jan 2027: the open log filters
  // widened the logbook pane past the window; the clipping counted as "scrolls" above, so nothing was reported).
  for (const el of document.querySelectorAll('button, input:not([type=hidden]), select')) {
    if (!vis(el) || el.closest('#spotRows, .logtable, .loglist, table, .leaflet-container, .chips, .tabs, .spagebar, .snav')) continue;
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll)/.test(s.overflowX)) break; // it scrolls into view
      if (/(hidden|clip)/.test(s.overflowX)) { const pr = p.getBoundingClientRect(); if (r.right > pr.right + 2 && r.left < pr.right) out.push('cut off by its pane: ' + name(el) + ' at ' + Math.round(r.left) + '–' + Math.round(r.right) + ' (pane ends at ' + Math.round(pr.right) + ')'); break; }
    }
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
