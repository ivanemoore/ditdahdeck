// Guided tours: a few steps that point at the real buttons, one at a time, with Back / Next / Skip. Started from the
// ? help window. A tour left part-way comes back where it stopped (Resume). Steps whose button isn't on screen (a
// phone layout, a radio without that control) are passed over. A tour never connects, tunes or transmits: it only
// opens screens with the radio left as it is.
import { viewGet, viewSet } from '../viewstate';

export interface TourStep { sel: string; title: string; text: string; /** Where to point when `sel` isn't on screen yet, and what to say then. */ alt?: { sel: string; text: string }; /** Open a screen first (see setTourScreens). */ screen?: TourScreen }
export type TourScreen = 'ssb' | 'cw' | 'digital' | 'activate';
export interface Tour { id: string; name: string; blurb: string; steps: TourStep[] }

export const TOURS: Tour[] = [
  { id: 'basics', name: 'Getting around', blurb: 'The rig bar, spots and the log, in a minute', steps: [
    { sel: '#btnConnect', title: 'Connect', text: 'Connects to the radio: USB, Bluetooth or the companion app. The dot turns green when it\'s talking to it. <b>Demo</b> beside it tries everything with a pretend radio.', screen: 'ssb' },
    { sel: '#freq', title: 'The frequency', text: 'Scroll, drag or click a digit to tune. A coloured mark beside it says whether you may transmit there with your licence (Settings → Station).' },
    { sel: '#opSwitch', title: 'SSB, CW or Digital', text: 'One click sets the radio\'s mode, the spot filter and the screen. Click the one you\'re on to tune again.' },
    { sel: '#progDrop', title: 'Programs', text: 'Which spots to show: POTA, SOTA, WWFF and the others, and DX.' },
    { sel: '#spotRows tr, #spotCards .card, #spotsWin', title: 'Spots', text: 'Click a spot to tune the radio to it and put the call in the log bar. Faded spots are outside your licence; a <b>split</b> tag means they listen elsewhere.' },
    { sel: '#qCall', title: 'The log bar', text: 'Type a call (it\'s looked up as you type), check the reports and press <b>Log</b>. Enter logs too.' },
    { sel: '#btnLogbook', title: 'Logbook', text: 'Your QSOs, with filters, uploads, awards and exports. More than one logbook can live here.' },
    { sel: '#btnHelp', title: 'Help any time', text: 'This ? explains every button on the screen you\'re on, and starts these tours again.' },
  ] },
  { id: 'cw', name: 'CW', blurb: 'Macros, Enter sends, contest mode and practice', steps: [
    { sel: '#opSwitch', title: 'The CW screen', text: 'CW here switches the screen (and the radio\'s mode, when you click it yourself).', screen: 'cw' },
    { sel: '#cwText', title: 'Type to send', text: 'What you type is keyed on the radio. <b>Stop</b> (or Esc) stops at once.' },
    { sel: '#macros', title: 'Macros: F1–F8', text: 'Your messages, on buttons and F1–F8. {CALL} becomes the call in the log bar, {MYCALL} yours.' },
    { sel: '#cwEsm', title: 'Enter sends', text: 'With this on, Enter sends the next thing in the exchange: CQ, then their call and report, then TU and log.' },
    { sel: '#ccOn', title: 'Contest mode', text: 'Pick the contest: the exchange with a serial number that counts up, contest keys on F1–F8, a <b>DUPE</b> warning, and the exchange logged with each QSO.' },
    { sel: '#btnCwPractice', title: 'Practice', text: 'Copy and send practice with the sidetone. It never keys the radio.' },
  ] },
  { id: 'digital', name: 'Digital (FT8)', blurb: 'Decodes, calling CQ and answering', steps: [
    { sel: '#btnFt8', title: 'The Digital screen', text: 'FT8 and FT4 decoded right here from the radio\'s audio (pick the audio in Settings → Radio). JS8, PSK, RTTY, Olivia, Hell and WSPR are under the waterfall\'s mode menu.', screen: 'digital' },
    { sel: '#wfCanvas', title: 'The waterfall', text: 'Signals over time. Click to put your transmit offset there; pinch or the + − buttons zoom.' },
    { sel: '#f8Mode, #wfMode', title: 'Other digital modes', text: 'Switch the waterfall to JS8, PSK, RTTY and the rest. JS8 has a Messages box for messages left for you, relays and messages you leave for others.' },
    { sel: '#btnHelp', title: 'Colour key', text: 'The ? on this screen also has the colour key for decodes: new countries, worked before, calling you.' },
  ] },
  { id: 'activate', name: 'Activating', blurb: 'A park or summit, start to finish', steps: [
    { sel: '#avList, #avAdd', title: 'The pile-up list', text: 'This is the Activate page (the 📣 button in the toolbar). Type the calls you hear in the box above: they line up here, and you work them one by one. <b>Nearby</b> lists the references around you.', screen: 'activate' },
    { sel: '#actEditor', title: 'What you\'re activating', text: 'One reference or several (an n-fer), in any programs. The goal (10 for POTA, 4 for SOTA, 25 for WWBOTA…) shows in the bar at the top.' },
    { sel: '#avSpot, #btnRespot, #btnSpotMe', title: 'Spot yourself', text: 'This button spots you: it opens the spot window to check the frequency, mode and comment. Once you\'re spotted, the activation bar\'s <b>Re-spot</b> glows when it\'s time to spot again (and says why); its <b>▾</b> lets you change the frequency, band or mode first.' },
    { sel: '#avAdd, #qCall', title: 'Log fast', text: 'Type the calls you hear; their programs and references fill in from the spots (park-to-park).' },
    { sel: '#btnQrt', title: 'QRT', text: 'Ends the activation: a QRT spot if you want, then the log files for each program, uploads and a summary picture.',
      alt: { sel: '#avTitle', text: '<b>QRT</b> shows up in the activation bar at the top once you\'re activating (add a reference first). It ends the activation: a QRT spot if you want, then the log files for each program, uploads and a summary picture.' } },
  ] },
];

const KEY = 'tourAt';
let screens: Partial<Record<TourScreen, () => void>> = {};
/** How a tour opens each screen (main.ts: the screen only, the radio left as it is). */
export function setTourScreens(s: Partial<Record<TourScreen, () => void>>) { screens = s; }

/** A tour left part-way: which and at what step. */
export const tourLeft = (): { id: string; step: number } | null => viewGet<{ id: string; step: number } | null>(KEY, null);

/** The first element on screen for a selector list ("a, b"), or null. */
export function firstVisible(sel: string): HTMLElement | null {
  for (const one of sel.split(',')) { const el = [...document.querySelectorAll(one.trim())].find((e) => visible(e)); if (el) return el as HTMLElement; }
  return null;
}
/** Is an element on screen to point at? */
export function visible(el: Element | null): el is HTMLElement {
  if (!el) return false;
  const r = (el as HTMLElement).getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}

let box: HTMLElement | null = null, ring: HTMLElement | null = null;
function end(done: boolean) {
  box?.remove(); ring?.remove(); box = ring = null;
  window.removeEventListener('resize', place);
  document.removeEventListener('keydown', onKey, true);
  if (done) viewSet(KEY, null);
}
let cur: { tour: Tour; i: number } | null = null;
function onKey(e: KeyboardEvent) {
  if (!cur) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); quit(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); void go(cur.i + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); void go(cur.i - 1); }
}
/** Stopped part-way: keep the place for Resume. */
function quit() { if (cur) viewSet(KEY, { id: cur.tour.id, step: cur.i }); cur = null; end(false); }

function place() {
  if (!cur || !box || !ring) return;
  const st = cur.tour.steps[cur.i];
  const el = firstVisible(st.sel) ?? (st.alt ? firstVisible(st.alt.sel) : null);
  const bw = Math.min(340, innerWidth - 16), bh = box.offsetHeight || 160;
  if (!el) { // not on screen (not activating yet, a phone layout…): the step in the middle, nothing pointed at
    ring.style.display = 'none';
    Object.assign(box.style, { left: `${(innerWidth - bw) / 2}px`, top: `${Math.max(8, (innerHeight - bh) / 2)}px`, width: `${bw}px` });
    return;
  }
  ring.style.display = '';
  const r = el.getBoundingClientRect(), pad = 4;
  Object.assign(ring.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
  let top = r.bottom + 12; if (top + bh > innerHeight - 8) top = Math.max(8, r.top - bh - 12);
  const left = Math.max(8, Math.min(innerWidth - bw - 8, r.left + r.width / 2 - bw / 2));
  Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${bw}px` });
}

/** Show step i. Its screen opens first (given a moment to draw); a button that isn't on screen gets the step in the
 * middle instead, so no step is ever passed over. */
let goSeq = 0;
async function go(i: number) {
  if (!cur) return;
  const steps = cur.tour.steps;
  if (i < 0) i = 0;
  if (i >= steps.length) { cur = null; end(true); return; }
  const seq = ++goSeq, s = steps[i];
  if (s.screen) { try { screens[s.screen]?.(); } catch { /* stay */ } await new Promise((r) => setTimeout(r, 450)); }
  if (!cur || seq !== goSeq) return;
  cur.i = i;
  const main = firstVisible(s.sel);
  const el = main ?? (s.alt ? firstVisible(s.alt.sel) : null);
  const text = !main && s.alt ? s.alt.text : s.text;
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  box!.innerHTML = `<div class="tourhd"><b>${s.title}</b><span class="hint">${cur.tour.name} · ${i + 1} of ${steps.length}</span></div>
    <p>${text}</p>
    <div class="row"><button type="button" class="sm" data-tour="skip">Skip tour</button><span class="spacer"></span>
    ${i > 0 ? '<button type="button" class="sm" data-tour="back">Back</button>' : ''}
    <button type="button" class="sm primary" data-tour="next">${i >= steps.length - 1 ? 'Done' : 'Next'}</button></div>`;
  place(); requestAnimationFrame(place);
  (box!.querySelector('[data-tour="next"]') as HTMLElement).focus();
  viewSet(KEY, { id: cur.tour.id, step: i });
}

/** Start a tour, at a step (Resume) or the beginning. */
export function startTour(id: string, step = 0) {
  const tour = TOURS.find((t) => t.id === id);
  if (!tour) return;
  end(false);
  (document.querySelector('#dlgHelp') as HTMLDialogElement | null)?.close();
  ring = document.createElement('div'); ring.className = 'tourring';
  box = document.createElement('div'); box.className = 'tourbox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', `${tour.name} tour`);
  box.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-tour]')?.dataset.tour;
    if (!cur || !a) return;
    if (a === 'skip') { cur = null; end(true); } else if (a === 'back') void go(cur.i - 1); else void go(cur.i + 1);
  });
  document.body.append(ring, box);
  window.addEventListener('resize', place);
  document.addEventListener('keydown', onKey, true);
  cur = { tour, i: 0 };
  void go(Math.max(0, Math.min(step, tour.steps.length - 1)));
}

/** The tours bar at the top of the help window. */
export function toursHtml(): string {
  const left = tourLeft(), lt = left && TOURS.find((t) => t.id === left.id);
  return `<div class="tourbar"><b>Guided tours</b>${lt ? `<button type="button" class="sm primary" data-tourgo="${lt.id}" data-tourstep="${left!.step}" title="Carry on where you stopped">Resume ${lt.name} (${left!.step + 1} of ${lt.steps.length})</button>` : ''}
    ${TOURS.map((t) => `<button type="button" class="sm" data-tourgo="${t.id}" title="${t.blurb}">${t.name}</button>`).join('')}</div>`;
}
