// Help pages: what every button and icon on a screen does. One window, used by the ? buttons: SSB and CW (the main
// screen and the Activate page) and Digital (built by the Digital screen, which adds its colour key).
import { icon } from './icons';
import { startTour, toursHtml } from './tour';
import { openWhatsNew } from './updatebar';
const MOD = /Mac|iPhone|iPad/.test(navigator.platform) || /Mac OS/.test(navigator.userAgent) ? '⌘' : 'Ctrl+';

export interface HelpRow { ico: string; text: string }
export interface HelpSection { id: string; title: string; rows?: HelpRow[]; html?: string; note?: string }

/** An icon button as it looks on screen. */
export const ib = (name: string) => `<span class="hbtn">${icon(name)}</span>`;
/** A text button as it looks on screen. */
export const tb = (text: string) => `<span class="hbtn">${text}</span>`;

let dlg: HTMLDialogElement | null = null;
/** Show a help page, scrolled to a section if one is given. */
export function showHelp(title: string, sections: HelpSection[], at?: string) {
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'dlgHelp';
    document.body.append(dlg);
    dlg.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-hgo]');
      if (a) { e.preventDefault(); dlg!.querySelector(`#help-${a.dataset.hgo}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      if ((e.target as HTMLElement).closest('[data-keys]')) { e.preventDefault(); dlg!.close(); document.dispatchEvent(new CustomEvent('ddd-shortcuts')); return; }
      if ((e.target as HTMLElement).closest('[data-whatsnew]')) { e.preventDefault(); dlg!.close(); openWhatsNew(__APP_VERSION__); return; }
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tourgo]');
      if (t) { e.preventDefault(); startTour(t.dataset.tourgo!, Number(t.dataset.tourstep ?? 0)); }
    });
  }
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead"><h2>${icon('help')} ${title}</h2><span class="spacer"></span><button type="button" class="sm" data-keys title="Every keyboard shortcut, and changing some of them">Keyboard shortcuts</button><button type="button" class="sm" data-whatsnew title="What changed in this version">What's new</button><button value="close" class="sm">Close</button></div>
    ${toursHtml()}
    <nav class="helpnav">${sections.map((s) => `<a href="#" data-hgo="${s.id}">${s.title}</a>`).join('')}</nav>
    <div class="helpbody">${sections.map((s) => `<section id="help-${s.id}"><h3>${s.title}</h3>
      ${s.rows ? `<table class="helptab"><tbody>${s.rows.map((r) => `<tr><td>${r.ico}</td><td>${r.text}</td></tr>`).join('')}</tbody></table>` : ''}
      ${s.html ?? ''}${s.note ? `<p class="hint">${s.note}</p>` : ''}</section>`).join('')}
      <p class="hint">Pointing at any button also says what it does. The full guide is docs/HOWTO.md on GitHub.</p></div>
  </form>`;
  if (!dlg.open) dlg.showModal();
  const go = at ? dlg.querySelector(`#help-${at}`) : null;
  (dlg.querySelector('.helpbody') as HTMLElement).scrollTop = 0;
  if (go) setTimeout(() => go.scrollIntoView({ block: 'start' }), 30);
}

/** The bars at the top, shared by the SSB and CW pages. */
function topSections(mode: 'ssb' | 'cw'): HelpSection[] {
  return [
    { id: 'rig', title: 'Rig bar', rows: [
      { ico: tb('Connect'), text: 'Connect to the radio (USB, Bluetooth or the companion app). The dot is green when connected.' },
      { ico: tb('14.074.00'), text: 'The frequency: scroll, drag or click a digit. ↑ ↓ tune, ← → change the step (Mac).' },
      { ico: ib('up') + ib('down'), text: 'Tune up or down one step.' },
      { ico: tb(`${icon('back')} Back`), text: 'Shows after you click spots: back to the frequency, mode and screen you were on.' },
      { ico: tb('○ SSB · ○ CW · ○ Digital'), text: 'SSB, CW or Digital (one click; on a phone, a menu): sets the radio\'s mode and frequency, the spot filter and the screen. Click the one you\'re on to tune again.' },
      { ico: tb('20m ▾') + tb('USB ▾'), text: 'The radio\'s band and mode.' },
      { ico: tb('S · PO · SWR'), text: 'S-meter on receive; power and SWR on transmit.' },
      { ico: tb('— W'), text: 'Transmit power.' },
      { ico: tb('Rig ▾'), text: 'More rig controls: VFO A/B, <b>Tune</b> (the radio\'s antenna tuner, at low power), filters, noise blanker and reduction, AGC, split, RIT and the rest your radio has.' },
      ...(mode === 'ssb' ? [{ ico: tb('PTT'), text: 'Push to talk: click to transmit, click again to stop. Only on SSB.' }] : []),
      { ico: tb('12:34:56z'), text: 'UTC time, and the radio\'s supply voltage where it reports it.' },
    ] },
    { id: 'act', title: 'Activation bar', rows: [
      { ico: tb('US-1234'), text: 'What you\'re activating (on the Activate page), with the QSOs toward the goal, per-band counts, time on the air and since your last QSO.' },
      { ico: tb('P2P 3'), text: 'Other activators on the air you haven\'t worked on that band today: click to show only them.' },
      { ico: tb('Spot me') + tb('Re-spot'), text: '<b>Spot me</b> until this activation has been spotted: it opens the spot window to check the frequency, mode and comment. Then <b>Re-spot</b> spots you again at once (it glows after 10 quiet minutes); its <b>▾</b> opens the window to change the frequency, band, mode or comment first.' },
      { ico: tb('Summary'), text: 'The activation so far as a picture: QSOs, a map or compass of your contacts, bands and modes.' },
      { ico: tb('QRT'), text: 'End the activation, with a QRT spot if you tick it (then log files, uploads and the summary). It always ends, even with no radio or no QSOs.' },
    ] },
    { id: 'spotsbar', title: 'Spots bar', rows: [
      { ico: tb('All programs ▾'), text: 'Which programs to show: POTA, SOTA, WWFF, LLOTA, HOTA… and DX.' },
      { ico: tb('Spot Filters ▾'), text: 'How old a spot can be, modes, DX cluster / RBN spots, what to hide (worked stations, parks, grids) and what to show only. The number counts the filters that are on; <b>Reset</b> turns them all off.' },
      { ico: tb('All ▾'), text: 'Band: all bands, <b>Rig\'s</b> (the band the radio is on) or one band.' },
      { ico: tb('Find call / ref'), text: 'Show only spots matching a call or reference.' },
      { ico: ib('refresh'), text: 'Refresh the spots now (they refresh by themselves). Point at it for how many there are and how fresh.' },
    ] },
    { id: 'tools', title: 'Toolbar icons', rows: [
      { ico: ib('help'), text: 'This help.' },
      { ico: ib('prop'), text: 'Band conditions: solar flux and K-index; the dot shows how the radio\'s band is doing now. Click for day and night conditions and the greyline.' },
      { ico: tb('Sats'), text: 'FM satellite passes (with a 2 m / 70 cm radio).' },
      { ico: ib('map'), text: 'Map: spots, your location and the band × continent activity grid. Click again to hide.' },
      { ico: ib('bandmap'), text: 'Band map: spots on a frequency scale. Click again to hide.' },
      { ico: ib('megaphone'), text: 'Activate: the pile-up page, for noting calls you hear and logging them in turn.' },
      { ico: ib('calendar'), text: 'Calendar: contests and operating events coming up (month, week, day, next few days or a list). Click one for its exchange, bands, modes, sign-up, logging and the official rules.' },
      { ico: ib('waterfall'), text: 'Waterfall across the bottom: click a signal to tune to it. Its palette button sets the look: a spectrum above it, colours, speed, smoothing.' },
      { ico: `${ib('book')}`, text: 'Logbook on the right (the number is how many QSOs). Click again to hide.' },
      { ico: ib('sun'), text: 'Sunlight (field mode): bigger text and higher contrast for using it outdoors. Click again for normal.' },
      { ico: ib('gear'), text: 'Settings.' },
    ], note: 'Settings → Display → Menus sets the size of the text in these bars. Settings → Display → Edit layout… moves or hides buttons and the dividers between them.' },
    { id: 'spots', title: 'Spots', rows: [
      { ico: tb('Click'), text: 'Tune the radio to it and fill in the log bar.' },
      { ico: tb('@'), text: 'Open the full Log QSO window filled in from the spot.' },
      { ico: tb('✕'), text: 'Hide that station for the session.' },
      { ico: tb('✓') + tb('★'), text: '✓ worked today; ★ a park you haven\'t hunted, or an alert.' },
      { ico: tb('NEW') + tb('×2'), text: 'A spot that just appeared (three minutes); ×2 = spotted twice (bold when busy).' },
    ] },
    { id: 'logbar', title: 'Log bar', rows: [
      { ico: tb('Enter') + tb('Log'), text: 'Log the QSO. <b>Esc</b> clears; <b>/</b> or <b>c</b> jumps to the call.' },
      { ico: ib('trophy'), text: 'Contest mode (CW, SSB and the digital modes): pick the contest, and its exchange, serial numbers, dupe check, multipliers, score and rate appear above the log bar (or in the CW or RTTY panel).' },
      { ico: tb('Undo'), text: `For 15 seconds after logging, editing or deleting (${MOD}Z too).` },
    ] },
    { id: 'activate', title: 'Activate page', rows: [
      { ico: ib('help'), text: 'This help.' },
      { ico: ib('spotme'), text: 'Spot me: spot yourself on the current frequency.' },
      { ico: ib('spots'), text: 'Spots: back to the spots.' },
      { ico: ib('ret'), text: 'Return: back to the screen you were on before Activate (the Digital screen or the spots).' },
      { ico: ib('lock') + tb('⋯'), text: 'On a phone: Pocket lock (ignores touches until you press and hold), and ⋯ for Help, Spots and Return.' },
      { ico: tb('Log') + tb('Nearby') + tb('Schedules') + tb('Trips'), text: 'Tabs: Log (the calls waiting and the QSO you\'re logging); Nearby (references around you, nearest first, with your history at each: Activate, + Add for an n-fer, Remove, or Plan for later; what you\'re activating is listed at the top); Schedules (your planned activations: sun times, bands, frequencies, posting them); Trips (references along a drive and at the destination).' },
      { ico: tb('More fields ▾'), text: 'On a phone: frequency, mode, power, time, their reference, name and notes (folded away so Log stays on screen).' },
      { ico: tb(`${icon('map')} Save map here`), text: 'Downloads the map about 8 km around you, so it works if the signal goes.' },
      { ico: tb('Add a call, Enter'), text: 'Type the calls you hear; Enter adds them to the list.' },
      { ico: ib('next'), text: 'Next: work the next call in the list.' },
      { ico: ib('broom') + ib('trash'), text: 'Clear done (logged and skipped calls) or clear the whole list.' },
      { ico: tb('Log') + tb('Skip') + tb('Delete'), text: 'Log the QSO, mark it skipped (didn\'t complete), or delete the entry and its QSO.' },
    ] },
  ];
}

export function ssbHelp(): HelpSection[] { return topSections('ssb'); }

export function cwHelp(): HelpSection[] {
  const s = topSections('cw');
  s.splice(s.findIndex((x) => x.id === 'logbar') + 1, 0,
    { id: 'cwkey', title: 'CW keyboard', rows: [
      { ico: tb('Type CW'), text: 'Type and press Enter to send.' },
      { ico: tb('CQ') + tb('Exch') + tb('TU'), text: 'Macros (also AGN, ?, Call; F1–F8 on a computer).' },
      { ico: tb('−') + tb('+'), text: 'Sending speed. <b>Stop</b> stops sending.' },
      { ico: tb('Practice'), text: 'CW practice: copy recorded or made-up QSOs, or send one side with your key. Nothing is transmitted.' },
      { ico: ib('gear'), text: 'CW keying and macro settings.' },
      { ico: tb('ESM'), text: 'Enter Sends Message: Enter sends CQ with no call, your exchange with a call, then TU and logs.' },
      { ico: tb('Repeat CQ'), text: 'Keep calling CQ every so many seconds until you type a call.' },
    ] },
    { id: 'cwrx', title: 'CW decoder', rows: [
      { ico: tb('— wpm') + tb('— Hz'), text: 'The speed and tone being decoded (click a signal in the waterfall to tune to it).' },
      { ico: tb('AFC'), text: 'Follow the strongest signal near your CW pitch.' },
      { ico: tb('Squelch'), text: 'Stop it printing noise: slide right for less.' },
      { ico: tb(`${icon('rec')} Rec`), text: 'Record what you hear (audio and text) for CW practice.' },
      { ico: tb('Pause') + tb('Clear'), text: 'Pause or clear the decoded text.' },
    ] });
  return s;
}
