// What each program is: shown in the program information window (ⓘ beside a program, or a click on a program tag).
// Only the basics that rarely change, with links to each program's own rules: they're the ones that count.
import { ACT_GOALS } from './actfiles';
import { SCHEDULE_SITES } from './schedule';

export interface ProgInfo {
  name: string;
  what: string;
  refs: string;
  /** What makes a valid activation, in a line. */
  valid?: string;
  rules?: string[];
  /** How logs get to the program, and what DitDahDeck does about it. */
  logs?: string;
  awards?: string;
  site?: string;
  rulesUrl?: string;
}

export const PROG_INFO: Record<string, ProgInfo> = {
  POTA: {
    name: 'Parks on the Air', what: 'Operate from (or contact stations in) parks, trails and other protected areas.',
    refs: 'Country prefix and a number: US-4432, VE-1234, G-0012.',
    valid: '10 QSOs from the park within one UTC day.',
    rules: ['You and your station must be inside the park (for a two-fer, where the parks overlap).', 'Hunters send no logs: they get credit from the activator\'s.', 'Any band and mode your licence allows.'],
    logs: 'Activators upload an ADIF log at pota.app. DitDahDeck makes the file (Logbook ⋯ → Activation log files); spots go to pota.app straight from Spot me.',
    awards: 'Activator and hunter awards by number of parks, QSOs, bands, modes and more, on pota.app.',
    site: 'https://pota.app/', rulesUrl: 'https://docs.pota.app/docs/rules.html',
  },
  SOTA: {
    name: 'Summits on the Air', what: 'Operate portable from qualifying summits; chasers work them from anywhere.',
    refs: 'Association / region and a number: W7A/MN-001, G/LD-001.',
    valid: '4 QSOs with different stations from the summit for the activator\'s points.',
    rules: ['Operate within the activation zone near the summit (usually 25 m of height below the top).', 'The last part of the way up is on foot (no motor vehicle to the summit).', 'Portable power only; each association\'s reference manual has its own details.'],
    logs: 'Upload to the SOTA database (sotadata.org.uk). DitDahDeck makes its CSV (Activation log files).',
    awards: 'Points per summit (with winter bonuses in some associations): Mountain Goat, Shack Sloth and others.',
    site: 'https://www.sota.org.uk/',
  },
  WWFF: {
    name: 'World Wide Flora & Fauna', what: 'Operate from nature reserves and protected areas around the world.',
    refs: 'National prefix, FF and a number: KFF-1234, GFF-0012.',
    valid: '44 QSOs (they can add up over several activations of the same reference).',
    rules: ['Be inside the area, and get there lawfully.', 'Each country\'s WWFF program may add its own rules.'],
    logs: 'Logs go to WWFF (your national log manager or wwff.co\'s log upload). DitDahDeck makes the ADIF file.',
    awards: 'Activator and hunter awards, national and global.', site: 'https://wwff.co/',
  },
  WWBOTA: {
    name: 'Worldwide Bunkers on the Air', what: 'Operate from Cold War and wartime bunkers and fortifications.',
    refs: 'Country and a number, set by each national scheme (UK, US and others).',
    valid: '25 QSOs on HF (or HF and VHF together); 5 for a VHF-only activation.',
    rules: ['Up to 5 bunkers at once, from where their zones overlap.', 'National schemes add their own details: check the country\'s BOTA site.'],
    logs: 'Upload the ADIF log at wwbota.net. DitDahDeck makes the file.', site: 'https://wwbota.net/', rulesUrl: 'https://wwbota.net/awardsnew/',
  },
  LLOTA: {
    name: 'Lagos y Lagunas On The Air', what: 'Lakes and lagoons: activate one, or hunt those who do.',
    refs: 'Country and a number for each lake or lagoon.',
    logs: 'Upload the ADIF log at llota.app. DitDahDeck makes the file.', site: 'https://llota.app/',
  },
  HOTA: {
    name: 'History On The Air', what: 'Historic sites more than 200 years old: castles, mounds, museums and monuments.',
    refs: 'HOTA and a number for each site.',
    logs: 'Upload the log at cqhota.app. DitDahDeck makes the file, and spots HOTA with your cqhota.app key.', site: 'https://cqhota.app/',
  },
  GMA: {
    name: 'Global Mountain Activity', what: 'Mountains and hills (including SOTA summits), plus other natural features, run by cqgma.org.',
    refs: 'Like SOTA\'s: region and a number (DL/AL-001).',
    logs: 'Upload the ADIF log at cqgma.org. DitDahDeck makes the file.', site: 'https://www.cqgma.org/',
  },
  HEMA: {
    name: 'HuMPs Excluding Marilyns Award', what: 'Smaller hills (HuMPs) that aren\'t SOTA summits, mostly in the UK and Australia.',
    refs: 'Region and a number, much like SOTA.', site: 'http://hema.org.uk/',
  },
  Tiles: {
    name: 'Tiles on the Air', what: 'Activate Maidenhead grid squares (tiles): operate from inside one.',
    refs: 'A grid square: DM43, DM43cf.',
    logs: 'DitDahDeck sends a tile activation to Tiles on the Air with your Tiles API key (Logbook ⋯ → Activation log files).',
    site: 'https://tilesontheair.com/',
  },
  PARC: {
    name: 'Protected Area Radio Community', what: 'Protected areas of every size, from local gardens to national parks.',
    refs: 'Country (and region) and a number: US-0001, MD-CU-0024.',
    valid: '10 QSOs from the area.',
    rules: ['Portable station, inside the area.', 'Points: 1 for a domestic contact, 2 continental, 3 DX.'],
    logs: 'Upload the ADIF log at parc-community.com for checking. DitDahDeck makes the file.', site: 'https://parc-community.com/',
  },
  JCC: { name: 'Japan Century Cities', what: 'Japanese cities, each with a number; spotted on DX clusters with the number in the comment.', refs: 'A city number: JCC 1001.' },
  DFCF: { name: 'Diplôme des Châteaux de France', what: 'French castles; spotted on DX clusters with the reference in the comment.', refs: 'Department and a number: DFCF 75-001.' },
  IIA: { name: 'Italian Islands Award', what: 'Italian islands; spotted on DX clusters with the reference in the comment.', refs: 'Province and a number: IIA NA-001.' },
  USI: {
    name: 'US Islands Awards Program', what: 'Islands in the 50 states, territories and protectorates: in the sea, lakes and rivers. On the honor system.',
    refs: 'State and a number: ME015 (shown with S, L or R for shore, lake or river once qualified: ME015S).',
    valid: 'Any QSO from a qualified island. The first operation from a new island qualifies it: 15 QSOs, one call, numbered in advance by the qualifications manager.',
    rules: ['Part of the station (radio, antenna, feed line or power) must be on the island; operating from a boat is fine that way.', 'Activations aren\'t reported; a qualification is (the form on usislands.org).', 'Usual frequencies: 14.250–14.260 (the island corridor), 7.250, 21.350, 28.450 MHz on phone.'],
    logs: 'No logs to send for activations. Report a qualification on usislands.org (Report an Island Qualification). Spot it on a DX cluster or Spothole with "USI ME015" in the comment.',
    awards: 'Chaser and activator awards by number of islands and states (Worked All States\' Islands, Honor Roll…), on the honor system.',
    site: 'https://usislands.org/', rulesUrl: 'https://usislands.org/rules-and-program-information/',
  },
  Towers: {
    name: 'Towers On The Air (TOTA)', what: 'Lookout towers and viewpoints, started in the Czech Republic and now in about 25 countries, mostly in Europe.',
    refs: 'Country prefix with R and a number: OKR-1320 (Czech Republic), DLR-0123 (Germany), OMR-0045 (Slovakia).',
    valid: '13 QSOs on HF (3 on VHF) for the activator awards.',
    rules: ['Operate from the tower or within 200 m of it.', 'Exchange call, report, name and QTH (and the tower\'s reference); no repeater QSOs, satellites are fine.', 'Calling: "CQ TOTA" on CW, "TOTA call" on phone; 7.032 / 7.118 MHz and 145.525 MHz.'],
    logs: 'Upload the ADIF log at wwtota.com (register first). DitDahDeck makes the file with MY_SIG TOTA and your tower in MY_SIG_INFO, as it asks.',
    awards: 'Points for activators and hunters (3 for tower-to-tower), shown at wwtota.com once the activator uploads.',
    site: 'https://wwtota.com/', rulesUrl: 'https://wwtota.com/rules/',
  },
  WLOTA: {
    name: 'World Lighthouses On The Air', what: 'Lighthouses around the world, run by Phil F5OGG; new references are added most weeks.',
    refs: 'LH and four digits: LH-1087 (spotted as LH-1087, LH 1087 or 1087).',
    logs: 'Check wlota.com for how activations are validated (documents and logs go to the WLOTA team).', site: 'https://www.wlota.com/',
  },
  ARLHS: {
    name: 'Amateur Radio Lighthouse Society', what: 'Lighthouses, lightships and beacons in its World List of Lights (about 15,000).',
    refs: 'An ARLHS prefix and a number: USA 509, NTI 004 (also written USA-509).',
    rules: ['Announce the activation on the World List of Lights (wlol.arlhs.com) so it shows there.', 'QSLs for awards must name the light or its ARLHS number.'],
    awards: 'Awards on QSL confirmations (Worked All Call Areas – Lighthouse and others), on arlhs.com.', site: 'https://arlhs.com/', rulesUrl: 'https://arlhs.com/awards/general-rules/',
  },
  WCA: {
    name: 'World Castles Award', what: 'Castles, fortresses and forts worldwide, started in 2009 by a group of Russian amateurs (COTA).',
    refs: 'A country prefix and five digits: ON-00040, DL-03848, HB-00568.',
    valid: 'The activator award asks 50 QSOs from each of 5 castles (1000 for one within 1 km of your home).',
    logs: 'Send the log to the WCA group (wcagroup.org); DitDahDeck makes an ADIF file.', site: 'https://wcagroup.org/',
  },
  BOTA: {
    name: 'Beaches On The Air', what: 'Operate from beaches anywhere (the beach, not across the road from it). Over 30,000 beaches listed.',
    refs: 'No reference to give out: the site makes a 4-digit activation code that chasers enter there (within a month). Put the beach\'s name as the reference here.',
    rules: ['Portable or from a vehicle, on the beach.', 'Give the code only during a QSO; no repeater contacts.', 'Calling: "CQ Beaches On The Air" on phone, CQ BOTA on CW (on FT8, CQ BOTA is read as WWBOTA bunkers).'],
    logs: 'Activators enter the activation at beachesontheair.com; chasers enter the codes they were given.', site: 'https://www.beachesontheair.com/',
  },
  PPOTA: {
    name: 'Pueblos y Parajes On The Air', what: 'Towns, villages and places, mostly in Spain and Argentina (also Chile and Uruguay).',
    refs: 'PP, a country code and a number: PPAR-0319.',
    valid: '5 QSOs with 5 different calls in a UTC day.',
    logs: 'Send the ADIF log the PPOTA way (one file per UTC day); DitDahDeck makes the file.',
  },
  DTMBA: { name: 'DTMBA', what: 'An Italian heritage-site award; spotted on DX clusters with the reference in the comment.', refs: 'As spotted: DTMBA I-1616 RM.' },
  PGA: {
    name: 'Polish Gmina Award', what: 'Poland\'s gminas (municipalities, about 2,500 of them): work stations in as many as you can. Polish stations often give their gmina, and the monthly PGA-TEST contest on 80 m is built around them.',
    refs: 'A gmina\'s PGA abbreviation, as spotted (TS06).',
    rules: ['PGA-TEST: on 80 m (CW 3510–3560 kHz, SSB 3700–3775 kHz) on Saturday mornings, with RS(T), a serial number and the PGA abbreviation.'],
    site: 'https://pga-zawody.pzk.pl/articles.php?article_id=26',
  },
  DXpedition: {
    name: 'DXpedition', what: 'An expedition to a place hams rarely hear from, because it\'s remote, hard to get permission for, or has few active hams (an island, a country, a grid square). Many are for the ARRL\'s DXCC award (340 entities), others for IOTA islands or VHF grid squares.',
    refs: 'The DXCC entity (or island or grid) they\'re in; the callsign is often a special one.',
    rules: [
      'Expect pile-ups, with hundreds of stations calling at once: listen first, and call only when you can hear them.',
      'Many work split: they transmit on one frequency and listen on another (usually up). Check the spot\'s comment and call where they\'re listening.',
      'Big ones run round the clock, on many bands with several stations, often around contests. On FT8 many use Fox/Hound mode (Hound in DitDahDeck\'s Digital screen).',
      'Logs and QSLs are usually online: check their website for Club Log, LoTW or a QSL manager.',
    ],
    awards: 'DXCC (ARRL), IOTA (RSGB). Club Log\'s DXCC Most Wanted list shows which entities are rarest.',
    site: 'https://clublog.org/mostwanted.php',
  },
  QRP: { name: 'QRP (low power)', what: 'A station on low power: 5 W or less on CW and digital modes, 10 W on SSB, by the usual definition. Signals can be weak: listen carefully and keep it short.', refs: 'None: a tag on the spot.' },
  Satellite: { name: 'Satellite', what: 'A contact through an amateur satellite (or the ISS). Passes are short, so QSOs are quick: calls, grid and 73. DitDahDeck\'s Satellites window lists passes over you with the Doppler-corrected frequencies.', refs: 'Usually a grid square.' },
  Contest: { name: 'Contest', what: 'A station in a contest: they want a quick exchange (a report and the contest\'s exchange, such as a serial number or a state). DitDahDeck\'s Calendar has the contests coming up, with their exchange, and contest mode (🏆 in the log bar) logs them.', refs: 'None: a tag on the spot.' },
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** The window's HTML for a program (unknown programs get a short note). */
export function progInfoHtml(sig: string): string {
  const p = PROG_INFO[sig];
  if (!p) return `<h2>${esc(sig)}</h2><p class="hint">No details for this program yet.</p>`;
  const goal = ACT_GOALS[sig];
  const sched = SCHEDULE_SITES[sig];
  const row = (k: string, v?: string) => (v ? `<div class="pi-row"><b>${k}</b><span>${esc(v)}</span></div>` : '');
  return `<h2>${esc(sig)} <span class="hint">${esc(p.name)}</span></h2>
    <p>${esc(p.what)}</p>
    ${row('References', p.refs)}
    ${row('A valid activation', p.valid ?? (goal ? `${goal} QSOs (DitDahDeck counts toward this)` : undefined))}
    ${p.rules?.length ? `<div class="pi-row"><b>Worth knowing</b><ul>${p.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
    ${row('Logs', p.logs)}
    ${row('Awards', p.awards)}
    ${sched ? row('Scheduling', `${sched.how}.`) : ''}
    <p class="pi-links">${p.site ? `<a href="${esc(p.site)}" target="_blank" rel="noopener">${esc(new URL(p.site).hostname)}</a>` : ''}${p.rulesUrl ? ` · <a href="${esc(p.rulesUrl)}" target="_blank" rel="noopener">The rules</a>` : ''}</p>
    <p class="hint">A summary: the program's own rules are the ones that count, and they change.</p>`;
}

/** Open the window for a program (one shared dialog). */
export function openProgInfo(sig: string) {
  let dlg = document.getElementById('dlgProgInfo') as HTMLDialogElement | null;
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'dlgProgInfo';
    dlg.className = 'proginfo';
    dlg.addEventListener('click', (e) => { if (e.target === dlg || (e.target as HTMLElement).closest('[data-close]')) dlg!.close(); });
    document.body.append(dlg);
  }
  dlg.innerHTML = `<div class="pi-body">${progInfoHtml(sig)}</div><div class="row" style="justify-content:flex-end"><button type="button" class="primary" data-close>OK</button></div>`;
  dlg.showModal();
}
/** Anything marked data-proginfo="POTA" opens its program's window (program tags in the spot list, the ⓘ buttons). */
export function wireProgInfo() {
  document.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-proginfo]');
    if (!el) return;
    e.preventDefault(); e.stopPropagation();
    openProgInfo(el.dataset.proginfo!);
  }, true);
}
