// The calendar: contests and operating events, with their usual dates worked out from each one's rules, plus your
// own Events (Settings → Spots & alerts). Summaries are written from the sponsors' rules; rules change, so every
// entry links to the official page. No DOM here.
import { cabMode, type CabCat } from './cabrillo';
import type { EventDef } from './events';
import type { Qso } from './log/qso';

export type CalKind = 'contest' | 'sprint' | 'event' | 'mine';
export type CalMode = 'CW' | 'SSB' | 'RTTY' | 'FT8/FT4' | 'Digital' | 'FM';

/** When it runs, in UTC. `day` moves the start from the Saturday (-1 Friday, 1 Sunday). */
export type CalRule =
  | { t: 'fw'; m: number | number[]; n: number | number[]; day?: number; h: number; mi?: number; dur: number }     // n-th full weekend (-1 last)
  | { t: 'wd'; m: number | number[]; wd: number; n: number; h: number; mi?: number; dur: number }       // n-th weekday of the month
  | { t: 'md'; m: number; d: number; h: number; mi?: number; dur: number }                             // a fixed date
  | { t: 'weekly'; s: [number, number, number, number][] }                                             // [UTC weekday, hour, minute, minutes]
  | { t: 'monthly'; wd: number; n: number; h: number; mi?: number; dur: number }                       // n-th weekday of every month
  | { t: 'mfw'; n: number; day?: number; h: number; mi?: number; dur: number }                         // n-th full weekend of every month
  | { t: 'dates'; s: string[]; dur: number };                                                          // start times (ISO, UTC) the sponsor lists

export interface CalDef {
  id: string;
  name: string;
  kind: CalKind;
  sponsor: string;
  modes: CalMode[];
  bands: string;
  when: CalRule;
  /** Start times (ISO, UTC) for years when the sponsor moved it off its usual weekend. */
  moved?: Record<number, string>;
  about: string;          // what it is, in a sentence or two
  exchange: string[];     // what you send
  work?: string;          // who you can work, and how often
  power?: string;
  hours?: string;         // operating-time limits and off times
  categories?: string;
  scoring?: string;
  register: string;       // do you have to sign up
  log: string;            // what to log
  submit: string;         // how, where and by when
  cabrillo?: string;      // CONTEST: name in a Cabrillo log
  /** The contest call: what goes after CQ ("PDC" for CQ PDC). Contest mode sends CQ TEST when it's not given. */
  cq?: string;
  /** Cabrillo export: the exchange you send after the report ({STATE} {SERIAL} {GRID} {NAME} {CQZ} {CALL}), for US/Canada and for DX. */
  cab?: { sent?: string; dxSent?: string; noRst?: boolean; dbRst?: boolean; modes?: CabCat[]; qsoModes?: Record<string, string> };
  url: string;            // official rules / page
  registerUrl?: string;   // where to sign up, when it's needed
  /** An Events template (events.ts) with its station list: one click adds it to your Events for spot alerts. */
  template?: string;
  /** Its special-event stations, when it has no Events template: "Add to my Events" makes an Event of just these, for just its dates. */
  calls?: string[];
  /** Part of a series with an award for working several of its events (each event counts only in its own dates). */
  series?: { name: string; goal: number };
  tips?: string;
}

const ARRL_UP = 'Upload a Cabrillo log at contest-log-submission.arrl.org within 7 days of the end.';
const CQ_UP = 'Upload a Cabrillo log on the contest\'s web site within 5 days of the end.';
const BASIC_LOG = 'Date and time (UTC), band or frequency, mode, the call worked, the exchange you sent and the one you received.';
const NO_REG = 'No. Just get on the air.';
const NAQP = (mode: CalMode, label: string, m: number[], n: number[]): CalDef[] => m.map((mm, i) => ({
  id: `naqp-${label.toLowerCase()}-${mm}`, name: `North American QSO Party, ${label}`, kind: 'contest', sponsor: 'National Contest Journal (NCJ)',
  modes: [mode], bands: '160, 80, 40, 20, 15, 10 m', when: { t: 'fw', m: mm, n: n[i], h: 18, dur: 12 },
  about: 'A friendly 12-hour contest centred on North America, limited to 100 W, with a short and easy exchange. A good first contest.',
  exchange: ['North American stations: your name + state, province or country (DXCC prefix)', 'Stations outside North America: your name only'],
  work: 'Only contacts with North American stations count; stations outside North America may only work North Americans. Each station once per band.',
  power: '100 W maximum.', hours: 'Single operators may operate 10 of the 12 hours; off times at least 30 minutes.',
  categories: 'Single operator, single operator assisted, multi-two (and team entries of up to 5 operators).',
  scoring: '1 point per contact × multipliers (US states, Canadian provinces and North American countries, counted on each band).',
  register: 'No. Team entries must be registered on the NCJ site before the contest starts.',
  log: `${BASIC_LOG} Log the name and location you received.`,
  submit: 'Upload a Cabrillo log through the NAQP log submission page on ncjweb.com (see the rules for the deadline).',
  cabrillo: `NAQP-${label === 'SSB' ? 'SSB' : label}`, cab: { sent: '{NAME} {STATE}', dxSent: '{NAME}', noRst: true }, url: 'https://ncjweb.com/naqp/',
  tips: 'Use the same name all contest long. Sending "your call + name + state" quickly is what it\'s all about.',
}));

const CORNWALLIS = { name: 'Chasing Cornwallis Challenge', goal: 5 };

export const CAL_DEFS: CalDef[] = [
  // ---- January ----
  { id: 'skn', name: 'ARRL Straight Key Night', kind: 'event', sponsor: 'ARRL', modes: ['CW'], bands: 'Any HF band (and VHF)',
    when: { t: 'md', m: 1, d: 1, h: 0, dur: 24 },
    about: 'Not a contest: a day of relaxed CW conversations using a straight key, bug or sideswiper, to celebrate hand-sent Morse.',
    exchange: ['Whatever you like: a normal ragchew (RST, name, QTH, rig, key)'],
    register: NO_REG, log: 'Note the stations you enjoyed working.', submit: 'Send ARRL a list of the stations you worked and nominate the "Best Fist" you heard (see the page for how).',
    url: 'https://www.arrl.org/straight-key-night', tips: 'Slow down and enjoy it. Operators of all speeds take part.' },
  { id: 'kids-jan', name: 'ARRL Kids Day', kind: 'event', sponsor: 'ARRL', modes: ['SSB', 'FM'], bands: 'Any band; HF phone and local repeaters',
    when: { t: 'wd', m: 1, wd: 6, n: 1, h: 18, dur: 6 },
    about: 'An event to get young people on the air: let kids talk to other kids (and adults) around the country and world.',
    exchange: ['Name, age, location and favourite colour'], register: NO_REG, log: BASIC_LOG,
    submit: 'Afterwards, share your story on the ARRL Kids Day page; kids can download a certificate.', url: 'https://www.arrl.org/kids-day' },
  { id: 'rtty-ru', name: 'ARRL RTTY Roundup', kind: 'contest', sponsor: 'ARRL', modes: ['RTTY', 'FT8/FT4', 'Digital'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 1, n: 1, h: 18, dur: 30 },
    about: 'The big digital-mode contest of the winter: RTTY plus other digital modes (FT8/FT4 and PSK included). Work everyone.',
    exchange: ['US and Canada: RST + state or province', 'Everyone else: RST + serial number (001, 002…)'],
    work: 'Everyone works everyone. Each station once per band, whatever the digital mode.',
    hours: 'Single operators: 24 of the 30 hours; off times at least 30 minutes.',
    categories: 'Single operator (high, low 150 W, QRP 5 W), single operator unlimited, multi-operator; RTTY-only and mixed digital entries.',
    scoring: '1 point per contact × states, provinces and countries (the US and Canada count only as states/provinces).',
    register: NO_REG, log: BASIC_LOG, submit: ARRL_UP, cabrillo: 'ARRL-RTTY', cq: 'RU', cab: { sent: '{STATE}', dxSent: '{SERIAL}', modes: ['RTTY', 'DIGI', 'MIXED'] }, url: 'https://www.arrl.org/rtty-roundup',
    tips: 'In FT8/FT4 the exchange is sent with the "ARRL RTTY Roundup" mode in WSJT-X (it sends state/province or serial).' },
  // FT4 Field Day (ft4fd.com/rules, read Jan 2027): first full weekend of January, July and October and the last of April,
  // Saturday 12:00 UTC for 24 hours.
  { id: 'ft4fd', name: 'FT4 Field Day', kind: 'contest', sponsor: 'FT4 Field Day (sponsored by Unicom Radio)', modes: ['FT8/FT4', 'Digital'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: [1, 4, 7, 10], n: [1, -1, 1, 1], h: 12, dur: 24 },
    about: 'A 24-hour FT4-only contest four times a year (winter, spring, summer, autumn), for single operators at up to 100 W, portable or at home.',
    exchange: ['Signal report in dB + your 4-character grid square (a normal FT4 QSO sends both)'],
    work: 'Everyone works everyone: each station once per band (a mobile station again on the same band after it moves to another grid square).',
    hours: 'Score your best 12 or 24 clock-hours (whichever category you enter); they needn\'t be in a row and you don\'t have to say which.',
    categories: 'Single operator only: portable/mobile or fixed; QRP (5 W) or low power (100 W); 12 or 24 hours.',
    scoring: '1 point per kilometre between the centres of the two grid squares (10 points in the same square); no multipliers.',
    register: NO_REG, log: BASIC_LOG,
    submit: 'Upload a Cabrillo file on ft4fd.com (its upload page) from the start until 48 hours after the end.',
    cabrillo: 'FT4-FIELD-DAY', cab: { sent: '{GRID}', dbRst: true, modes: ['DIGI'] }, url: 'https://ft4fd.com/rules/',
    tips: 'FT4 frequencies: 1.843, 3.575, 7.0475, 14.080, 21.140 and 28.180 MHz. Distance scores, so far-away grid squares count most; in the Cabrillo header set the station (portable or fixed), power (QRP or low) and time (12 or 24 hours).' },
  // PRO Radio Contest Club (YO2RR): PRO DIGI (January), PRO SSB (November), PRO CW (December); rules read Jan 2027.
  // Their rules name no Cabrillo CONTEST: value; the log goes by email with the contest and category in the subject.
  { id: 'pdc', name: 'PRO DIGI Contest (PDC)', kind: 'contest', sponsor: 'PRO Radio Contest Club (YO2RR)', modes: ['RTTY', 'FT8/FT4', 'Digital'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 1, n: 3, h: 12, dur: 24 },
    about: 'A 24-hour digital contest in three modes: PSK63, FT4 and RTTY (45 baud). Part of the PRO Radio Contest Club\'s yearly ranking (PRCC) with PRO SSB and PRO CW.',
    exchange: ['RST + serial number from 001 (599 001)'],
    work: 'Everyone works everyone: each station once per mode on each band. After changing band or mode, stay at least 5 minutes (not SO2R); each break of this costs 1% of the score.',
    categories: 'SO2R; single operator high power or low power (100 W); single mode (PSK63, FT4, RTTY45); single band (80–10 m); club & team; SWL.',
    scoring: '1 point a QSO in your own DXCC country, 2 in another × WPX prefixes per band (not your own country\'s).',
    register: NO_REG, log: BASIC_LOG,
    submit: 'Email the log (Cabrillo, named with your call only) to pdc@proradiocontestclub.com within a week (by the next Sunday, 24:00 UTC), subject "PRO DIGI Contest (your call, category)". No .zip or .adi.',
    cabrillo: 'PRO-DIGI-CONTEST', cq: 'PDC', cab: { sent: '{SERIAL}', modes: ['DIGI', 'RTTY', 'MIXED'], qsoModes: { PSK63: 'PK', FT4: 'FT4', RTTY: 'RY' } },
    url: 'https://www.proradiocontestclub.com/pdc-rules.html',
    tips: 'The contest call is CQ PDC. PSK63 and RTTY: use the contest bar (serial numbers count up). FT4: the sponsor suggests MSHV with its DX exchange (RST + serial), which DitDahDeck\'s FT8/FT4 doesn\'t send yet.' },
  { id: 'psc', name: 'PRO SSB Contest (PSC)', kind: 'contest', sponsor: 'PRO Radio Contest Club (YO2RR)', modes: ['SSB'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 11, n: 1, h: 12, dur: 24 },
    about: 'A 24-hour SSB contest. Part of the PRO Radio Contest Club\'s yearly ranking (PRCC) with PRO DIGI and PRO CW.',
    exchange: ['RS + serial number from 001 (59 001)'],
    work: 'Everyone works everyone, once per band. After changing band, stay at least 5 minutes (not SO2R); each break of this costs 1% of the score.',
    categories: 'SO2R; single operator high power or low power (100 W); single band (80–10 m); club & team; SWL.',
    scoring: '1 point a QSO in your own DXCC country, 2 in another × prefixes per band (not your own country\'s).',
    register: NO_REG, log: BASIC_LOG,
    submit: 'Email the log (Cabrillo, named with your call only) to psc@proradiocontestclub.com within a week (by the next Sunday, 24:00 UTC), subject "PRO SSB Contest (your call, category)".',
    cabrillo: 'PRO-SSB-CONTEST', cq: 'PRO CONTEST', cab: { sent: '{SERIAL}', modes: ['SSB'] }, url: 'https://www.proradiocontestclub.com/psc-rules.html',
    tips: 'The contest call is CQ PRO CONTEST.' },
  { id: 'pcc', name: 'PRO CW Contest (PCC)', kind: 'contest', sponsor: 'PRO Radio Contest Club (YO2RR)', modes: ['CW'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 12, n: 1, h: 12, dur: 24 },
    about: 'A 24-hour CW contest. Part of the PRO Radio Contest Club\'s yearly ranking (PRCC) with PRO DIGI and PRO SSB.',
    exchange: ['RST + serial number from 001 (599 001)'],
    work: 'Everyone works everyone, once per band. After changing band, stay at least 5 minutes (not SO2R); each break of this costs 1% of the score.',
    categories: 'SO2R; single operator high power or low power (100 W); single band (80–10 m); club & team; SWL.',
    scoring: '1 point a QSO in your own DXCC country, 2 in another × WPX prefixes per band (not your own country\'s).',
    register: NO_REG, log: BASIC_LOG,
    submit: 'Email the log (Cabrillo, named with your call only) to pcc@proradiocontestclub.com within a week (by the next Sunday, 24:00 UTC), subject "PRO CW Contest (your call, category)".',
    cabrillo: 'PRO-CW-CONTEST', cq: 'PCC', cab: { sent: '{SERIAL}', modes: ['CW'] }, url: 'https://www.proradiocontestclub.com/pcc-rules.html',
    tips: 'The contest call is CQ PCC.' },
  ...NAQP('CW', 'CW', [1, 8], [2, 1]),
  ...NAQP('SSB', 'SSB', [1, 8], [3, 3]),
  ...NAQP('RTTY', 'RTTY', [2, 7], [-1, 3]),
  { id: 'pota-syp', name: 'POTA Support Your Parks Weekend', kind: 'event', sponsor: 'Parks on the Air', modes: ['CW', 'SSB', 'FT8/FT4', 'Digital'], bands: 'Any band',
    when: { t: 'fw', m: [1, 4, 7, 10], n: 3, h: 0, dur: 48 },
    about: 'A seasonal activity weekend (winter, spring, summer, autumn): get out to the parks and activate, or hunt the activators. Not a contest.',
    exchange: ['The usual POTA exchange: signal report + your state/province (activators give their park reference)'],
    register: NO_REG, log: 'Normal POTA logging: activators need 10 contacts at a park in a UTC day.', submit: 'Activators upload their POTA logs as usual.',
    url: 'https://docs.pota.app/docs/events.html', tips: 'Expect lots of activators; a good weekend to fill hunter awards.' },
  { id: 'pota-ny', name: 'POTA New Year\'s Week', kind: 'event', sponsor: 'Parks on the Air', modes: ['CW', 'SSB', 'FT8/FT4', 'Digital'], bands: 'Any band',
    when: { t: 'md', m: 1, d: 1, h: 0, dur: 24 * 7 },
    about: 'The first week of January: casual park activations to ring in the new year. Not a contest.',
    exchange: ['The usual POTA exchange'], register: NO_REG, log: 'Normal POTA logging.', submit: 'Upload POTA logs as usual.', url: 'https://docs.pota.app/docs/events.html' },
  { id: 'vhf-jan', name: 'ARRL January VHF Contest', kind: 'contest', sponsor: 'ARRL', modes: ['SSB', 'CW', 'FM', 'FT8/FT4', 'Digital'], bands: '6 m and up (50 MHz, 144, 222, 432 MHz and higher)',
    when: { t: 'fw', m: 1, n: 3, h: 19, dur: 33 },
    about: 'A VHF/UHF contest where your 4-character grid square is the exchange and grids are the multipliers. Rovers move between grids.',
    exchange: ['4-character grid square (e.g. DM43)'], work: 'Each station once per band (rovers again from each new grid).',
    categories: 'Single operator (high, low, portable), limited and unlimited multi-operator, rover classes.',
    scoring: 'Points per contact rise with frequency; multiplier = grid squares worked on each band.',
    register: NO_REG, log: `${BASIC_LOG} Log the grid square received.`, submit: 'Upload a Cabrillo log at contest-log-submission.arrl.org (see the rules for the VHF deadline).',
    cabrillo: 'ARRL-VHF-JAN', cab: { sent: '{GRID}', noRst: true }, url: 'https://www.arrl.org/january-vhf' },
  { id: 'wfd', name: 'Winter Field Day', kind: 'event', sponsor: 'Winter Field Day Association (WFDA)', modes: ['CW', 'SSB', 'FM', 'Digital'],
    bands: 'HF (160–10 m, no WARC bands), 6 m, 2 m and up', when: { t: 'fw', m: 1, n: -1, h: 16, dur: 30 }, moved: { 2027: '2027-01-23T16:00:00Z' },
    about: 'A winter emergency-preparedness exercise run like a contest: set up, operate in winter conditions, and earn bonus points for operating outdoors and off commercial power.',
    exchange: ['Number of transmitters + category letter (I indoor, O outdoor, H home, M mobile) + ARRL/RAC section (outside: DX). Example: 2O AZ'],
    work: 'Each station once per band and mode (phone, CW, digital).',
    power: '100 W maximum.', categories: 'Indoor, Outdoor, Home and Mobile, by number of transmitters.',
    scoring: 'Phone contacts 1 point, CW and digital 2 points, plus bonus points (see the rules). FT8 and FT4 don\'t count.',
    register: 'Yes: register your station on the WFDA web site before the event (free).', registerUrl: 'https://winterfieldday.org/', log: `${BASIC_LOG} Log the category and section received.`,
    submit: 'Submit your log and summary on the WFDA web site after the event (see the rules for the deadline).', cabrillo: 'WFD', url: 'https://winterfieldday.org/',
    tips: 'Read the bonus list early: some bonuses need preparation (outdoor, alternative power, satellite, copying the bulletin).' },
  { id: 'cq160-cw', name: 'CQ WW 160-Meter Contest, CW', kind: 'contest', sponsor: 'CQ Magazine', modes: ['CW'], bands: '160 m only',
    when: { t: 'fw', m: 1, n: -1, day: -1, h: 22, dur: 48 },
    about: 'Two days of top-band CW from Friday evening (UTC): work as many states, provinces and countries on 160 m as you can.',
    exchange: ['US and Canada: RST + state or province', 'Everyone else: RST + CQ zone'],
    work: 'Everyone works everyone, once.', register: NO_REG, log: BASIC_LOG, submit: CQ_UP + ' (cq160.com/logcheck).',
    cabrillo: 'CQ-160-CW', cab: { sent: '{STATE}', dxSent: '{CQZ}' }, url: 'https://cq160.com/rules/' },
  // ---- February ----
  { id: 'w7p', name: 'W7P Pluto Special Event', kind: 'event', sponsor: 'Northern Arizona DX Association (NADXA)', modes: ['CW', 'SSB', 'FT8/FT4', 'Digital'], bands: 'Any band',
    when: { t: 'dates', s: ['2027-02-13', '2028-02-12', '2029-02-10', '2030-02-16'].map((d) => `${d}T00:00:00Z`), dur: 24 * 9 },
    about: 'A 10-year countdown (2021–2030) to the 100th anniversary of Clyde Tombaugh\'s discovery of Pluto at Lowell Observatory in Flagstaff. NADXA members operate W7P from Lowell Observatory and their home stations for 9 days each February; Tombaugh\'s nephew Doug, N3PDT, runs the bonus station W7P/0.',
    exchange: ['Call sign, name, signal report and your 2-letter state or province (DX: your ARRL country code)'],
    work: 'Work W7P (or W7P/0) once each year. A W7P/0 contact can fill in a missed year toward the 10-year Clean Sweep.',
    power: 'Any legal power.', register: NO_REG,
    log: 'Note the date, time (UTC), band and mode of your W7P or W7P/0 contact each year.',
    submit: 'QSL for that year\'s card (each year has its own; W7P/0 cards earn a "Wild Card" sticker). Collect all 10 years for the framed Ten-Year W7P Pluto Certificate. QSL details on qrz.com/db/W7P.',
    url: 'https://www.nadxa.com/w7p_pluto_2030.html', template: 'W7P Pluto',
    tips: 'Suggested frequencies: 7.290, 14.090, 14.290, 21.290 MHz. The operators spot themselves on DX Summit. Close to home for Arizona!' },
  { id: 'na-sprint-cw', name: 'North American Sprint, CW', kind: 'contest', sponsor: 'National Contest Journal (NCJ)', modes: ['CW'], bands: '80, 40, 20 m',
    when: { t: 'fw', m: [2, 9], n: [1, 2], day: 1, h: 0, dur: 4 },
    about: 'A fast 4-hour CW sprint (Saturday evening in North America) with a unique QSY rule that keeps everyone moving.',
    exchange: ['The other station\'s call + your call + serial number + your name + state, province or country'],
    work: 'Each station once per band. QSY rule: if you call CQ (or otherwise ask for a call) you may work only one station, then the frequency belongs to the station you worked: move at least 1 kHz.',
    register: 'No. Teams register on the NCJ site before the contest.', log: `${BASIC_LOG} Log the serial number, name and location received.`,
    submit: 'Upload your log at ncjweb.com within 7 days.', cabrillo: 'NA-SPRINT-CW', cab: { sent: '{SERIAL} {NAME} {STATE}', noRst: true }, url: 'https://ncjweb.com/Sprint-Rules.pdf',
    tips: 'The station sending its call last keeps the frequency, so send the calls in the right order.' },
  { id: 'arrl-dx-cw', name: 'ARRL International DX Contest, CW', kind: 'contest', sponsor: 'ARRL', modes: ['CW'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 2, n: 3, h: 0, dur: 48 },
    about: 'US and Canada work the rest of the world (and the world works the US and Canada) for 48 hours.',
    exchange: ['US and Canada: RST + state or province', 'Everyone else: RST + power (e.g. 100, or KW)'],
    work: 'US/Canada stations work only DX; DX stations work only US/Canada. Each station once per band.',
    scoring: '3 points per contact × multipliers (US/Canada: countries on each band; DX: states, DC and provinces on each band).',
    register: NO_REG, log: BASIC_LOG, submit: ARRL_UP, cabrillo: 'ARRL-DX-CW', cab: { sent: '{STATE}', dxSent: '100' }, url: 'https://www.arrl.org/arrl-dx' },
  { id: 'wpx-rtty', name: 'CQ WW WPX RTTY Contest', kind: 'contest', sponsor: 'CQ Magazine', modes: ['RTTY'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 2, n: 2, h: 0, dur: 48 },
    about: 'Work as many different call-sign prefixes as you can on RTTY. Everyone works everyone.',
    exchange: ['RST + serial number'], work: 'Each station once per band.',
    scoring: 'Points depend on continent and band × the number of different prefixes worked.', register: NO_REG, log: BASIC_LOG, submit: CQ_UP,
    cabrillo: 'CQ-WPX-RTTY', cab: { sent: '{SERIAL}' }, url: 'https://www.cqwpxrtty.com/' },
  { id: 'cq160-ssb', name: 'CQ WW 160-Meter Contest, SSB', kind: 'contest', sponsor: 'CQ Magazine', modes: ['SSB'], bands: '160 m only',
    when: { t: 'fw', m: 2, n: -1, day: -1, h: 22, dur: 48 },
    about: 'The phone weekend of the CQ 160 contest.', exchange: ['US and Canada: RS + state or province', 'Everyone else: RS + CQ zone'],
    work: 'Everyone works everyone, once.', register: NO_REG, log: BASIC_LOG, submit: CQ_UP + ' (cq160.com/logcheck).', cabrillo: 'CQ-160-SSB', cab: { sent: '{STATE}', dxSent: '{CQZ}' }, url: 'https://cq160.com/rules/' },
  // ---- March ----
  { id: 'arrl-dx-ssb', name: 'ARRL International DX Contest, SSB', kind: 'contest', sponsor: 'ARRL', modes: ['SSB'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 3, n: 1, h: 0, dur: 48 },
    about: 'The phone weekend of the ARRL DX contest: US and Canada work the world.',
    exchange: ['US and Canada: RS + state or province', 'Everyone else: RS + power'],
    work: 'US/Canada stations work only DX; DX stations work only US/Canada. Each station once per band.',
    scoring: '3 points per contact × multipliers (as in the CW weekend).', register: NO_REG, log: BASIC_LOG, submit: ARRL_UP, cabrillo: 'ARRL-DX-SSB', cab: { sent: '{STATE}', dxSent: '100' }, url: 'https://www.arrl.org/arrl-dx' },
  { id: 'wpx-ssb', name: 'CQ WW WPX Contest, SSB', kind: 'contest', sponsor: 'CQ Magazine', modes: ['SSB'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 3, n: -1, h: 0, dur: 48 },
    about: 'One of the biggest phone contests: work as many different prefixes as you can. Everyone works everyone.',
    exchange: ['RS + serial number (001, 002…)'], work: 'Each station once per band.', hours: 'Single operators: 36 of the 48 hours; off times at least 60 minutes.',
    scoring: 'Points depend on continent and band (more on 160/80/40) × the number of different prefixes worked.', register: NO_REG, log: BASIC_LOG, submit: CQ_UP,
    cabrillo: 'CQ-WPX-SSB', cab: { sent: '{SERIAL}' }, url: 'https://www.cqwpx.com/rules.htm' },
  // ---- April ----
  { id: 'rr-ssb', name: 'ARRL Rookie Roundup, SSB', kind: 'contest', sponsor: 'ARRL', modes: ['SSB'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 4, n: 3, day: 1, h: 18, dur: 6 },
    about: 'A short, easy contest for newer hams (licensed in the last few years). Experienced operators are encouraged to get on and work the rookies.',
    exchange: ['Name + 2-digit year first licensed + state, province or DX'], register: NO_REG, log: BASIC_LOG, submit: ARRL_UP,
    cabrillo: 'ARRL-RR-SSB', url: 'https://www.arrl.org/rookie-roundup' },
  { id: 'fqp', name: 'Florida QSO Party', kind: 'contest', sponsor: 'Florida Contest Group', modes: ['CW', 'SSB'], bands: 'HF (see rules)',
    when: { t: 'fw', m: 4, n: -1, h: 16, dur: 30 },
    about: 'Work Florida counties. Mobiles roll through many counties, so the same call can count again from each new county.',
    exchange: ['Florida stations: RS(T) + county', 'US/Canada: RS(T) + state or province', 'DX: RS(T) + DX'],
    work: 'Everyone works Florida stations. A Florida station on a county line counts once for each county.',
    register: NO_REG, log: BASIC_LOG, submit: 'See the rules for log submission and the deadline.', cabrillo: 'FL-QSO-PARTY', url: 'https://floridaqsoparty.org/' },
  // ---- May ----
  { id: '7qp', name: '7th Call Area QSO Party (7QP)', kind: 'contest', sponsor: '7QP committee', modes: ['CW', 'SSB', 'Digital'],
    bands: '160–10 m (no WARC bands)', when: { t: 'wd', m: 5, wd: 6, n: 1, h: 13, dur: 18 },
    about: 'A QSO party for the 7th call area: Arizona, Idaho, Montana, Nevada, Oregon, Utah, Washington and Wyoming counties.',
    exchange: ['7th-area stations: state + 3-letter county code (e.g. AZMAR, AZYAV)', 'Everyone else: state, province or DX'],
    work: 'Everyone works 7th-area stations. Mobiles count again from each new county.', register: NO_REG, log: BASIC_LOG,
    submit: 'See the 7QP site for log submission and the deadline.', cabrillo: '7QP', url: 'https://www.7qp.org/',
    tips: 'Arizona stations are the ones everyone wants: activate a rare county.' },
  { id: 'neqp', name: 'New England QSO Party', kind: 'contest', sponsor: 'New England QSO Party committee', modes: ['CW', 'SSB', 'Digital'], bands: 'HF (see rules)',
    when: { t: 'fw', m: 5, n: 1, h: 20, dur: 28 },
    about: 'Work the counties of the six New England states. Runs Saturday afternoon to Sunday night (UTC) with an overnight break.',
    exchange: ['New England stations: county + state', 'Everyone else: state, province or DX'], register: NO_REG, log: BASIC_LOG,
    submit: 'See the rules for log submission and the deadline.', cabrillo: 'NEQP', url: 'https://neqp.org/' },
  { id: 'wpx-cw', name: 'CQ WW WPX Contest, CW', kind: 'contest', sponsor: 'CQ Magazine', modes: ['CW'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 5, n: -1, h: 0, dur: 48 },
    about: 'The CW weekend of WPX: work as many different prefixes as you can.',
    exchange: ['RST + serial number'], work: 'Each station once per band.', hours: 'Single operators: 36 of the 48 hours; off times at least 60 minutes.',
    scoring: 'Points depend on continent and band × the number of different prefixes worked.', register: NO_REG, log: BASIC_LOG, submit: CQ_UP,
    cabrillo: 'CQ-WPX-CW', cab: { sent: '{SERIAL}' }, url: 'https://www.cqwpx.com/rules.htm' },
  // ---- June ----
  { id: 'arrl-digi', name: 'ARRL International Digital Contest', kind: 'contest', sponsor: 'ARRL', modes: ['FT8/FT4', 'Digital'], bands: '160–6 m (no WARC bands)',
    when: { t: 'fw', m: 6, n: 1, h: 18, dur: 30 },
    about: 'A worldwide contest for the digital modes, FT8 and FT4 above all. Everyone works everyone.',
    exchange: ['4-character grid square'], register: NO_REG, log: `${BASIC_LOG} Log the grid received.`,
    submit: 'Upload a Cabrillo log at contest-log-submission.arrl.org within 7 days (by 2359 UTC). Cabrillo logs only.', cabrillo: 'ARRL-DIGI', cab: { sent: '{GRID}', noRst: true }, url: 'https://www.arrl.org/arrl-digital-contest',
    tips: 'WSJT-X has an "ARRL Digi" contest mode that sends the grid exchange.' },
  { id: 'vhf-jun', name: 'ARRL June VHF Contest', kind: 'contest', sponsor: 'ARRL', modes: ['SSB', 'CW', 'FM', 'FT8/FT4', 'Digital'], bands: '6 m and up',
    when: { t: 'fw', m: 6, n: 2, h: 18, dur: 33 },
    about: 'The summer VHF contest, often with big 6 m openings. Your grid square is the exchange.', exchange: ['4-character grid square'],
    work: 'Each station once per band (rovers again from each new grid).', scoring: 'Points per contact rise with frequency × grid squares on each band.',
    register: NO_REG, log: `${BASIC_LOG} Log the grid received.`, submit: 'Upload a Cabrillo log at contest-log-submission.arrl.org (see the rules for the VHF deadline).',
    cabrillo: 'ARRL-VHF-JUN', cab: { sent: '{GRID}', noRst: true }, url: 'https://www.arrl.org/june-vhf' },
  { id: 'fd', name: 'ARRL Field Day', kind: 'event', sponsor: 'ARRL', modes: ['CW', 'SSB', 'FM', 'Digital'], bands: 'All bands except 60, 30, 17 and 12 m',
    when: { t: 'fw', m: 6, n: 4, h: 18, dur: 27 },
    about: 'The most popular operating event of the year: set up a station (often outdoors, on emergency power), make as many contacts as you can, and show off radio to the public. Not a contest, but scored like one.',
    exchange: ['Number of transmitters + class + ARRL/RAC section (outside: DX). Example: 1B AZ'],
    work: 'Each station once per band and mode (phone, CW, digital).',
    hours: 'Groups that start setting up after 1800 UTC Saturday may operate the whole 27 hours; otherwise 24.',
    categories: 'Classes: A group portable, B one or two person portable, C mobile, D home station on commercial power, E home station on emergency power, F emergency operations centre.',
    scoring: 'Phone 1 point, CW and digital 2 points, × a power multiplier, plus bonus points (public location, emergency power, messages, and more).',
    register: 'No sign-up needed. You can list your site on the ARRL Field Day locator so visitors can find you.', log: `${BASIC_LOG} Log the class and section received.`,
    submit: 'Submit your entry (summary + log) through the ARRL Field Day entry web app (see the rules for the deadline).', cabrillo: 'ARRL-FD', url: 'https://www.arrl.org/field-day',
    tips: 'Read the bonus points list: several are easy (copying the W1AW bulletin, a message to your Section Manager).' },
  { id: 'kids-jun', name: 'ARRL Kids Day (June)', kind: 'event', sponsor: 'ARRL', modes: ['SSB', 'FM'], bands: 'Any band',
    when: { t: 'wd', m: 6, wd: 6, n: 3, h: 18, dur: 6 },
    about: 'The summer running of Kids Day.', exchange: ['Name, age, location and favourite colour'], register: NO_REG, log: BASIC_LOG,
    submit: 'Share your story on the ARRL Kids Day page.', url: 'https://www.arrl.org/kids-day' },
  // ---- July ----
  { id: '13col', name: '13 Colonies Special Event', kind: 'event', sponsor: '13 Colonies Special Event', modes: ['CW', 'SSB', 'Digital'], bands: 'Any band',
    when: { t: 'md', m: 7, d: 1, h: 13, dur: 135 },
    about: 'Around Independence Day, special-event stations K2A–K2M (one for each of the 13 colonies) plus bonus stations are on the air. Work them all for a clean sweep certificate.',
    exchange: ['A normal exchange: signal report (and name/QTH if you like)'], register: NO_REG, log: 'Note each colony station worked (band and mode).',
    submit: 'Certificates are ordered from the event site afterwards.', url: 'https://www.13colonies.us/', template: '13 Colonies',
    tips: 'Add it to your Events to get alerts when its stations are spotted and to track your progress.' },
  { id: 'bigfoot', name: 'Bigfoot (Sasquatch Awareness) Special Event', kind: 'event', sponsor: 'Radio Club of Tacoma (W7DK)', modes: ['CW', 'SSB', 'Digital'], bands: 'Any band',
    when: { t: 'md', m: 10, d: 13, h: 0, dur: 24 * 9 },
    about: 'Special-event stations spell out BIGFOOT (W7B, W7I, W7G, W7F, W7O, W7O, W7T) with a bonus "Skunk Ape". The dates can shift a little each year.',
    exchange: ['A normal exchange: signal report'], register: NO_REG, log: 'Note each station worked. W7O counts twice (two contacts on a different band, mode or day).',
    submit: 'Certificates from the organisers afterwards (see the club\'s page).', url: 'https://www.w7dk.org/', template: 'Bigfoot (Sasquatch Awareness)' },
  { id: '12days', name: '12 Days of Christmas Special Event', kind: 'event', sponsor: 'K2RYD and friends', modes: ['CW', 'SSB', 'Digital'], bands: 'Any band',
    when: { t: 'md', m: 12, d: 14, h: 0, dur: 24 * 12 },
    about: 'Twelve special-event stations, from the Partridge (W2P) to the 12 Drummers (W2D), plus bonus stations. Work one for a certificate, all 12 for a Clean Sweep.',
    exchange: ['A normal exchange: signal report'], register: NO_REG, log: 'Note each station worked.',
    submit: 'Certificates after the event (see the organiser on QRZ).', url: 'https://www.qrz.com/db/K2RYD', template: '12 Days of Christmas' },
  { id: 'iaru-hf', name: 'IARU HF World Championship', kind: 'contest', sponsor: 'IARU (run by ARRL)', modes: ['CW', 'SSB'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 7, n: 2, h: 12, dur: 24 },
    about: 'A 24-hour worldwide contest; national society headquarters stations are the prized multipliers. Everyone works everyone.',
    exchange: ['RS(T) + ITU zone (Arizona is zone 6)', 'IARU society HQ stations send their society\'s abbreviation instead'],
    work: 'Each station once per band per mode.', scoring: 'Points depend on zone and continent × ITU zones + HQ stations on each band.',
    register: NO_REG, log: BASIC_LOG, submit: ARRL_UP, cabrillo: 'IARU-HF', url: 'https://www.arrl.org/iaru-hf-championship' },
  { id: 'iota', name: 'RSGB IOTA Contest', kind: 'contest', sponsor: 'RSGB', modes: ['CW', 'SSB'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 7, n: -1, h: 12, dur: 24 },
    about: 'Islands on the Air: island stations (and expeditions) against the rest of the world. Everyone works everyone.',
    exchange: ['RS(T) + serial number, plus your IOTA reference if you\'re on an island'], register: NO_REG,
    log: `${BASIC_LOG} Log the serial and any IOTA reference received.`, submit: 'Submit your log through the RSGB contest site (see the rules for the deadline).',
    cabrillo: 'RSGB-IOTA', cab: { sent: '{SERIAL}' }, url: 'https://www.rsgbcc.org/' },
  // ---- August ----
  { id: 'wae-cw', name: 'WAE DX Contest, CW', kind: 'contest', sponsor: 'DARC', modes: ['CW'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 8, n: 2, h: 0, dur: 48 },
    about: 'Worked All Europe: stations outside Europe work Europeans. Extra points come from QTCs, short lists of earlier contacts sent from one station to another.',
    exchange: ['RST + serial number'], work: 'Stations outside Europe work only European stations.', hours: 'Single operators: 36 of the 48 hours.',
    register: NO_REG, log: BASIC_LOG, submit: 'Upload your log on the DARC contest site (see the rules for the deadline).', cabrillo: 'DARC-WAEDC-CW', cab: { sent: '{SERIAL}' },
    url: 'https://www.darc.de/der-club/referate/conteste/wae-dx-contest/en/' },
  { id: 'rr-rtty', name: 'ARRL Rookie Roundup, RTTY', kind: 'contest', sponsor: 'ARRL', modes: ['RTTY'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 8, n: 3, day: 1, h: 18, dur: 6 },
    about: 'The RTTY running of the Rookie Roundup.', exchange: ['Name + 2-digit year first licensed + state, province or DX'],
    register: NO_REG, log: BASIC_LOG, submit: ARRL_UP, cabrillo: 'ARRL-RR-RTTY', url: 'https://www.arrl.org/rookie-roundup' },
  { id: 'illw', name: 'International Lighthouse Lightship Weekend', kind: 'event', sponsor: 'ILLW', modes: ['CW', 'SSB', 'Digital'], bands: 'Any band',
    when: { t: 'fw', m: 8, n: 3, h: 0, dur: 48 },
    about: 'Stations operate from lighthouses and lightships around the world. Not a contest.',
    exchange: ['A normal exchange; lighthouse stations give their lighthouse name or number'],
    register: 'Hunters don\'t. Lighthouse stations register their lighthouse on the ILLW site.', log: BASIC_LOG, submit: 'Nothing to submit.', url: 'https://illw.net/' },
  { id: 'wwdigi', name: 'World Wide Digi DX Contest', kind: 'contest', sponsor: 'World Wide Digi DX Contest (with CQ)', modes: ['FT8/FT4'],
    bands: '160–10 m (no WARC bands)', when: { t: 'fw', m: 8, n: -1, h: 12, dur: 24 },
    about: 'A 24-hour FT4/FT8 contest. Points grow with distance, so long-haul contacts count most.',
    exchange: ['4-character grid square'], scoring: 'Distance-based points × the number of 2-character grid fields on each band.',
    register: NO_REG, log: `${BASIC_LOG} Log the grid received.`, submit: CQ_UP, cabrillo: 'WW-DIGI', cab: { sent: '{GRID}', noRst: true }, url: 'https://ww-digi.com/',
    tips: 'WSJT-X has a "WW Digi" contest mode.' },
  // ---- September ----
  { id: 'vhf-sep', name: 'ARRL September VHF Contest', kind: 'contest', sponsor: 'ARRL', modes: ['SSB', 'CW', 'FM', 'FT8/FT4', 'Digital'], bands: '6 m and up',
    when: { t: 'fw', m: 9, n: 2, h: 18, dur: 33 },
    about: 'The autumn VHF contest. Your grid square is the exchange.', exchange: ['4-character grid square'],
    work: 'Each station once per band (rovers again from each new grid).', register: NO_REG, log: `${BASIC_LOG} Log the grid received.`,
    submit: 'Upload a Cabrillo log at contest-log-submission.arrl.org (see the rules for the VHF deadline).', cabrillo: 'ARRL-VHF-SEP', cab: { sent: '{GRID}', noRst: true }, url: 'https://www.arrl.org/september-vhf' },
  { id: 'wae-ssb', name: 'WAE DX Contest, SSB', kind: 'contest', sponsor: 'DARC', modes: ['SSB'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 9, n: 2, h: 0, dur: 48 },
    about: 'The phone weekend of Worked All Europe.', exchange: ['RS + serial number'], work: 'Stations outside Europe work only European stations.',
    register: NO_REG, log: BASIC_LOG, submit: 'Upload your log on the DARC contest site.', cabrillo: 'DARC-WAEDC-SSB', cab: { sent: '{SERIAL}' }, url: 'https://www.darc.de/der-club/referate/conteste/wae-dx-contest/en/' },
  { id: 'txqp', name: 'Texas QSO Party', kind: 'contest', sponsor: 'Texas QSO Party committee', modes: ['CW', 'SSB', 'Digital'], bands: 'HF (see rules)',
    when: { t: 'fw', m: 9, n: 3, h: 14, dur: 30 },
    about: 'Work Texas\'s 254 counties; mobiles travel the state all weekend. Runs Saturday and Sunday with an overnight break.',
    exchange: ['Texas stations: RS(T) + county', 'Everyone else: RS(T) + state, province or DX'], register: NO_REG, log: BASIC_LOG,
    submit: 'See the rules for log submission and the deadline.', cabrillo: 'TX-QSO-PARTY', url: 'https://www.txqp.net/' },
  { id: 'cqww-rtty', name: 'CQ WW RTTY DX Contest', kind: 'contest', sponsor: 'CQ Magazine', modes: ['RTTY'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 9, n: -1, h: 0, dur: 48 },
    about: 'The RTTY member of the CQ WW family. Everyone works everyone.',
    exchange: ['RST + CQ zone (Arizona is zone 3); US and Canadian stations add state or province'],
    scoring: 'Points by continent × CQ zones, countries and US states/Canadian provinces on each band.', register: NO_REG, log: BASIC_LOG, submit: CQ_UP,
    cabrillo: 'CQ-WW-RTTY', cab: { sent: '{CQZ} {STATE}', dxSent: '{CQZ}' }, url: 'https://www.cqwwrtty.com/' },
  { id: 'rt66', name: 'Route 66 On The Air', kind: 'event', sponsor: 'Citrus Belt Amateur Radio Club (CBARC, W6JBT)', modes: ['CW', 'SSB', 'Digital'], bands: 'HF (and some local VHF/UHF repeaters)',
    when: { t: 'dates', s: ['2027-09-11T00:01:00Z'], dur: 24 * 9 - 1 / 60 },
    about: 'Clubs along the old "Mother Road" from Santa Monica, California to Chicago, Illinois operate special-event stations with 1×1 W6 calls (W6A, W6B…), some of them rovers, to celebrate US Route 66. Northern Arizona DX Association started it; CBARC runs it now.',
    exchange: ['Usually just your call sign, plus anything the station asks for. Keep it short: no ragchews.'],
    work: 'Work as many of the stations as you can; the goal is all 22. Each station keeps its own schedule, so they come and go.',
    register: NO_REG, log: 'Note each W6 station worked (date, time, band, mode). No log is needed to ask for a certificate.',
    submit: 'Certificate and decals: work at least one station, then fill in the application on w6jbt.org (no deadline; allow about 10 weeks). Each club has its own QSL card; see the QSL guidelines on the site.',
    url: 'https://w6jbt.org/', template: 'Route 66 On The Air',
    tips: 'Stations gather around 3.866, 7.266, 14.266, 21.366 and 28.466 MHz on SSB and x.033 MHz on CW (see the site\'s frequency guidelines). Hams driving Route 66 can sign "/66". W6T has been an Arizona rover run by NADXA.' },
  // ---- October ----
  { id: 'cqp', name: 'California QSO Party', kind: 'contest', sponsor: 'Northern California Contest Club', modes: ['CW', 'SSB'], bands: 'HF (no WARC bands)',
    when: { t: 'fw', m: 10, n: 1, h: 16, dur: 30 },
    about: 'Work California\'s 58 counties; California stations work everyone.',
    exchange: ['Serial number + location: California county abbreviation, or your state, province or DX'],
    work: 'Each station once per mode (CW and phone), on any band.', scoring: 'Phone 2 points, CW 3 points × counties/states/provinces worked.',
    register: NO_REG, log: BASIC_LOG, submit: 'Upload your log on cqp.org (see the rules for the deadline).', cabrillo: 'CA-QSO-PARTY', cab: { sent: '{SERIAL} {STATE}', dxSent: '{SERIAL} DX', noRst: true }, url: 'https://www.cqp.org/' },
  { id: 'azqp', name: 'Arizona QSO Party', kind: 'contest', sponsor: 'Arizona QSO Party committee', modes: ['CW', 'SSB', 'Digital'], bands: '160–10 m, 6 m, 2 m',
    when: { t: 'wd', m: 10, wd: 6, n: 2, h: 15, dur: 14 },
    about: 'Work Arizona\'s 15 counties. A chance to put a rare county on the air from home or as a county expedition.',
    exchange: ['Arizona stations: your county; everyone else: state, province or DX (check the rules for the full exchange this year)'],
    work: 'Each station once per band and mode; mobiles again from each new county.', register: 'No. Arizona operators can announce planned operations so all counties get covered.',
    log: BASIC_LOG, submit: 'See the rules for log submission and the deadline.', cabrillo: 'AZ-QSO-PARTY', url: 'https://www.azqsoparty.org/' },
  { id: 'jota', name: 'Jamboree on the Air (JOTA)', kind: 'event', sponsor: 'World Organization of the Scout Movement', modes: ['SSB', 'FM', 'Digital'], bands: 'Any band',
    when: { t: 'fw', m: 10, n: 3, h: 0, dur: 48 },
    about: 'Scouts around the world get on the air (often with a licensed operator\'s help). Not a contest: talk to the Scouts.',
    exchange: ['A normal conversation: name, location, Scout group'], register: 'Scout stations register on the JOTA-JOTI site.', log: BASIC_LOG, submit: 'Nothing to submit.',
    url: 'https://www.jotajoti.info/' },
  { id: 'cqww-ssb', name: 'CQ WW DX Contest, SSB', kind: 'contest', sponsor: 'CQ Magazine', modes: ['SSB'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 10, n: -1, h: 0, dur: 48 },
    about: 'The world\'s largest phone contest: work as many CQ zones and countries as you can.',
    exchange: ['RS + CQ zone (Arizona is zone 3)'], work: 'Each station once per band.',
    scoring: 'Contacts with other continents 3 points, same continent 1 point (2 within North America), own country 0 × zones + countries on each band.',
    register: NO_REG, log: BASIC_LOG, submit: CQ_UP, cabrillo: 'CQ-WW-SSB', cab: { sent: '{CQZ}' }, url: 'https://cqww.com/rules.htm' },
  // ---- November ----
  { id: 'ss-cw', name: 'ARRL November Sweepstakes, CW', kind: 'contest', sponsor: 'ARRL', modes: ['CW'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 11, n: 1, h: 21, dur: 30 },
    about: 'The classic US/Canada contest with a long exchange. Work each station once, and try for a "clean sweep" of every ARRL/RAC section.',
    exchange: ['Serial number + precedence + your call + check + ARRL/RAC section. Example: 123 A K7STY 05 AZ',
      'Precedence: Q (5 W or less), A (150 W or less), B (more than 150 W), U (unlimited), M (multi-operator), S (school club)',
      'Check: the last two digits of the year you were first licensed'],
    work: 'US and Canadian stations only. Each station once, on any band.', hours: 'Single operators: 24 of the 30 hours.',
    scoring: '2 points per contact × the number of ARRL/RAC sections worked.', register: NO_REG, log: BASIC_LOG, submit: ARRL_UP,
    cabrillo: 'ARRL-SS-CW', url: 'https://www.arrl.org/sweepstakes' },
  { id: 'ss-ssb', name: 'ARRL November Sweepstakes, SSB', kind: 'contest', sponsor: 'ARRL', modes: ['SSB'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 11, n: 3, h: 21, dur: 30 },
    about: 'The phone weekend of Sweepstakes.', exchange: ['Serial number + precedence + your call + check + ARRL/RAC section (see the CW weekend)'],
    work: 'US and Canadian stations only. Each station once, on any band.', hours: 'Single operators: 24 of the 30 hours.',
    scoring: '2 points per contact × sections.', register: NO_REG, log: BASIC_LOG, submit: ARRL_UP, cabrillo: 'ARRL-SS-SSB', url: 'https://www.arrl.org/sweepstakes' },
  { id: 'wae-rtty', name: 'WAE DX Contest, RTTY', kind: 'contest', sponsor: 'DARC', modes: ['RTTY'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 11, n: 2, h: 0, dur: 48 },
    about: 'The RTTY weekend of Worked All Europe; here everyone works everyone.', exchange: ['RST + serial number'],
    register: NO_REG, log: BASIC_LOG, submit: 'Upload your log on the DARC contest site.', cabrillo: 'DARC-WAEDC-RTTY', cab: { sent: '{SERIAL}' }, url: 'https://www.darc.de/der-club/referate/conteste/wae-dx-contest/en/' },
  { id: 'cqww-cw', name: 'CQ WW DX Contest, CW', kind: 'contest', sponsor: 'CQ Magazine', modes: ['CW'], bands: '160, 80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 11, n: -1, h: 0, dur: 48 },
    about: 'The world\'s largest CW contest.', exchange: ['RST + CQ zone (Arizona is zone 3)'], work: 'Each station once per band.',
    scoring: 'As in the SSB weekend: points by continent × zones + countries on each band.', register: NO_REG, log: BASIC_LOG, submit: CQ_UP,
    cabrillo: 'CQ-WW-CW', cab: { sent: '{CQZ}' }, url: 'https://cqww.com/rules.htm' },
  // ---- December ----
  { id: 'arrl-160', name: 'ARRL 160-Meter Contest', kind: 'contest', sponsor: 'ARRL', modes: ['CW'], bands: '160 m only',
    when: { t: 'fw', m: 12, n: 1, day: -1, h: 22, dur: 42 },
    about: 'Top-band CW from Friday evening (UTC) to Sunday morning: work the ARRL/RAC sections and the DX.',
    exchange: ['US and Canada: RST + ARRL/RAC section', 'Everyone else: RST'], work: 'US/Canada work everyone; DX stations work only US/Canada.',
    register: NO_REG, log: BASIC_LOG, submit: ARRL_UP, cabrillo: 'ARRL-160', cab: { sent: '{STATE}', dxSent: '' }, url: 'https://www.arrl.org/160-meter' },
  { id: 'arrl-10', name: 'ARRL 10-Meter Contest', kind: 'contest', sponsor: 'ARRL', modes: ['CW', 'SSB'], bands: '10 m only',
    when: { t: 'fw', m: 12, n: 2, h: 0, dur: 48 },
    about: 'A weekend on 10 m, CW and phone. Everyone works everyone.',
    exchange: ['US and Canada: RS(T) + state or province', 'Mexico: RS(T) + state', 'Everyone else: RS(T) + serial number', 'Maritime/aeronautical mobile: RS(T) + ITU region'],
    work: 'Each station once per mode (CW and phone).', hours: 'Single operators: 36 of the 48 hours.',
    register: NO_REG, log: BASIC_LOG, submit: ARRL_UP, cabrillo: 'ARRL-10', cab: { sent: '{STATE}', dxSent: '{SERIAL}' }, url: 'https://www.arrl.org/10-meter' },
  { id: 'rr-cw', name: 'ARRL Rookie Roundup, CW', kind: 'contest', sponsor: 'ARRL', modes: ['CW'], bands: '80, 40, 20, 15, 10 m',
    when: { t: 'fw', m: 12, n: 3, day: 1, h: 18, dur: 6 },
    about: 'The CW running of the Rookie Roundup.', exchange: ['Name + 2-digit year first licensed + state, province or DX'],
    register: NO_REG, log: BASIC_LOG, submit: ARRL_UP, cabrillo: 'ARRL-RR-CW', url: 'https://www.arrl.org/rookie-roundup' },
  // ---- Chasing Cornwallis Challenge (history.radio): 2027 dates as announced ----
  { id: 'cc-k4c', name: 'K4C – Battle of Cowpens', kind: 'event', sponsor: 'Friends of the Overmountain Victory Trail (history.radio)', modes: [], bands: 'See the event page',
    when: { t: 'dates', s: ['2027-01-15T00:00:00Z'], dur: 24 * 3 }, calls: ['K4C'],
    about: 'Special-event station K4C commemorating the Battle of Cowpens (South Carolina, January 17, 1781). Part of the Chasing Cornwallis Challenge, which marks the battles of the Southern Campaign of the American Revolution.',
    exchange: ['A normal exchange (signal report, name, state); see the event page for the details'],
    register: 'Yes: register an account with your callsign at history.radio/register to take part in their events (one account; it covers all of them).', registerUrl: 'https://www.history.radio/register',
    log: 'Note the date, time (UTC), band and mode of your K4C contact.',
    submit: 'Commemorative QSL cards: see the QSL page on history.radio. Work 5 of the year events for the Chasing Cornwallis Challenge certificate.',
    url: 'https://www.history.radio/events', series: CORNWALLIS },
  { id: 'cc-k4b', name: 'K4B – Battle of Moores Creek Bridge', kind: 'event', sponsor: 'Friends of the Overmountain Victory Trail (history.radio)', modes: [], bands: 'See the event page',
    when: { t: 'dates', s: ['2027-02-26T00:00:00Z'], dur: 24 * 3 }, calls: ['K4B'],
    about: 'Special-event station K4B commemorating the Battle of Moores Creek Bridge (North Carolina, February 27, 1776). Part of the Chasing Cornwallis Challenge, which marks the battles of the Southern Campaign of the American Revolution.',
    exchange: ['A normal exchange (signal report, name, state); see the event page for the details'],
    register: 'Yes: register an account with your callsign at history.radio/register to take part in their events (one account; it covers all of them).', registerUrl: 'https://www.history.radio/register',
    log: 'Note the date, time (UTC), band and mode of your K4B contact.',
    submit: 'Commemorative QSL cards: see the QSL page on history.radio. Work 5 of the year events for the Chasing Cornwallis Challenge certificate.',
    url: 'https://www.history.radio/events', series: CORNWALLIS },
  { id: 'cc-k4g', name: 'K4G – Battle of Guilford Courthouse', kind: 'event', sponsor: 'Friends of the Overmountain Victory Trail (history.radio)', modes: [], bands: 'See the event page',
    when: { t: 'dates', s: ['2027-03-13T00:00:00Z'], dur: 24 * 3 }, calls: ['K4G'],
    about: 'Special-event station K4G commemorating the Battle of Guilford Courthouse (North Carolina, March 15, 1781). Part of the Chasing Cornwallis Challenge, which marks the battles of the Southern Campaign of the American Revolution.',
    exchange: ['A normal exchange (signal report, name, state); see the event page for the details'],
    register: 'Yes: register an account with your callsign at history.radio/register to take part in their events (one account; it covers all of them).', registerUrl: 'https://www.history.radio/register',
    log: 'Note the date, time (UTC), band and mode of your K4G contact.',
    submit: 'Commemorative QSL cards: see the QSL page on history.radio. Work 5 of the year events for the Chasing Cornwallis Challenge certificate.',
    url: 'https://www.history.radio/events', series: CORNWALLIS },
  { id: 'cc-k4a', name: 'K4A – Declaration of Independence', kind: 'event', sponsor: 'Friends of the Overmountain Victory Trail (history.radio)', modes: [], bands: 'See the event page',
    when: { t: 'dates', s: ['2027-06-25T00:00:00Z'], dur: 24 * 16 }, calls: ['K4A'],
    about: 'Special-event station K4A commemorating the Declaration of Independence (July 4, 1776). Part of the Chasing Cornwallis Challenge, which marks the battles of the Southern Campaign of the American Revolution.',
    exchange: ['A normal exchange (signal report, name, state); see the event page for the details'],
    register: 'Yes: register an account with your callsign at history.radio/register to take part in their events (one account; it covers all of them).', registerUrl: 'https://www.history.radio/register',
    log: 'Note the date, time (UTC), band and mode of your K4A contact.',
    submit: 'Commemorative QSL cards: see the QSL page on history.radio. Work 5 of the year events for the Chasing Cornwallis Challenge certificate.',
    url: 'https://www.history.radio/events', series: CORNWALLIS },
  { id: 'cc-k4n', name: 'K4N – Battle of Camden', kind: 'event', sponsor: 'Friends of the Overmountain Victory Trail (history.radio)', modes: [], bands: 'See the event page',
    when: { t: 'dates', s: ['2027-08-14T00:00:00Z'], dur: 24 * 3 }, calls: ['K4N'],
    about: 'Special-event station K4N commemorating the Battle of Camden (South Carolina, August 16, 1780). Part of the Chasing Cornwallis Challenge, which marks the battles of the Southern Campaign of the American Revolution.',
    exchange: ['A normal exchange (signal report, name, state); see the event page for the details'],
    register: 'Yes: register an account with your callsign at history.radio/register to take part in their events (one account; it covers all of them).', registerUrl: 'https://www.history.radio/register',
    log: 'Note the date, time (UTC), band and mode of your K4N contact.',
    submit: 'Commemorative QSL cards: see the QSL page on history.radio. Work 5 of the year events for the Chasing Cornwallis Challenge certificate.',
    url: 'https://www.history.radio/events', series: CORNWALLIS },
  { id: 'cc-k4m', name: 'K4M – Battle of Kings Mountain', kind: 'event', sponsor: 'Friends of the Overmountain Victory Trail (history.radio)', modes: [], bands: 'See the event page',
    when: { t: 'dates', s: ['2027-10-07T00:00:00Z'], dur: 24 * 4 }, calls: ['K4M'],
    about: 'Special-event station K4M commemorating the Battle of Kings Mountain (South Carolina, October 7, 1780). Part of the Chasing Cornwallis Challenge, which marks the battles of the Southern Campaign of the American Revolution.',
    exchange: ['A normal exchange (signal report, name, state); see the event page for the details'],
    register: 'Yes: register an account with your callsign at history.radio/register to take part in their events (one account; it covers all of them).', registerUrl: 'https://www.history.radio/register',
    log: 'Note the date, time (UTC), band and mode of your K4M contact.',
    submit: 'Commemorative QSL cards: see the QSL page on history.radio. Work 5 of the year events for the Chasing Cornwallis Challenge certificate.',
    url: 'https://www.history.radio/events', series: CORNWALLIS },
  { id: 'cc-k4y', name: 'K4Y – Battle of Yorktown', kind: 'event', sponsor: 'Friends of the Overmountain Victory Trail (history.radio)', modes: [], bands: 'See the event page',
    when: { t: 'dates', s: ['2027-10-16T00:00:00Z'], dur: 24 * 4 }, calls: ['K4Y'],
    about: 'Special-event station K4Y commemorating the Siege of Yorktown, where Cornwallis surrendered (Virginia, October 19, 1781). Part of the Chasing Cornwallis Challenge, which marks the battles of the Southern Campaign of the American Revolution.',
    exchange: ['A normal exchange (signal report, name, state); see the event page for the details'],
    register: 'Yes: register an account with your callsign at history.radio/register to take part in their events (one account; it covers all of them).', registerUrl: 'https://www.history.radio/register',
    log: 'Note the date, time (UTC), band and mode of your K4Y contact.',
    submit: 'Commemorative QSL cards: see the QSL page on history.radio. Work 5 of the year events for the Chasing Cornwallis Challenge certificate.',
    url: 'https://www.history.radio/events', series: CORNWALLIS },
  // ---- Weekly and monthly ----
  { id: 'cwt', name: 'CWops Test (CWT)', kind: 'sprint', sponsor: 'CWops', modes: ['CW'], bands: '160–10 m',
    when: { t: 'weekly', s: [[3, 13, 0, 60], [3, 19, 0, 60], [4, 3, 0, 60], [4, 7, 0, 60]] },
    about: 'A one-hour CW "mini-contest" four times a week (Wednesday 1300Z and 1900Z, Thursday 0300Z and 0700Z). Fast and friendly; members and non-members welcome.',
    exchange: ['Name + CWops member number', 'Non-members: name + state, province or country prefix'], work: 'Each station once per band.',
    register: NO_REG, log: BASIC_LOG, submit: 'Post your score on 3830scores.com after each session.', cabrillo: 'CWOPS-CWT', url: 'https://cwops.org/cwops-tests/',
    tips: 'Speeds are usually 25–35 wpm; the second hour and the later sessions are quieter.' },
  { id: 'sst', name: 'K1USN Slow Speed Test (SST)', kind: 'sprint', sponsor: 'K1USN Radio Club', modes: ['CW'], bands: '160–10 m (no WARC bands)',
    when: { t: 'weekly', s: [[5, 20, 0, 60], [1, 0, 0, 60]] },
    about: 'A one-hour CW test at slower speeds (20 wpm or less) every Friday 2000Z and Monday 0000Z. Great for building contest skills.',
    exchange: ['Name + state, province or DXCC prefix'], work: 'Each station once per band.', register: NO_REG, log: BASIC_LOG,
    submit: 'Post your score on 3830scores.com.', cabrillo: 'K1USN-SST', url: 'https://www.k1usn.com/sst.html',
    tips: 'Answer at the speed of the station calling CQ.' },
  { id: 'ns', name: 'NCCC Sprint (NS)', kind: 'sprint', sponsor: 'Northern California Contest Club', modes: ['CW'], bands: '160, 80, 40, 20 m',
    when: { t: 'weekly', s: [[5, 2, 30, 30]] },
    about: 'A 30-minute CW sprint every Thursday evening in North America (Friday 0230Z).',
    exchange: ['Name + state, province or country (see the NS site for the full exchange)'], register: NO_REG, log: BASIC_LOG,
    submit: 'Post your score as the NS site describes.', url: 'https://www.ncccsprint.com/' },
  { id: 'skcc-sprint', name: 'SKCC Sprint', kind: 'sprint', sponsor: 'Straight Key Century Club', modes: ['CW'], bands: 'HF (see rules)',
    when: { t: 'monthly', wd: 3, n: 4, h: 0, dur: 2 },
    about: 'A two-hour monthly sprint for hand keys: straight keys, bugs and sideswipers only (no keyers). Tuesday evening in North America.',
    exchange: ['RST + state, province or country + name + SKCC number (or "NONE")'], register: NO_REG, log: BASIC_LOG,
    submit: 'Submit your score on the SKCC site.', url: 'https://www.skccgroup.com/' },
  { id: 'skcc-wes', name: 'SKCC Weekend Sprintathon', kind: 'sprint', sponsor: 'Straight Key Century Club', modes: ['CW'], bands: 'HF (see rules)',
    when: { t: 'mfw', n: 2, h: 12, dur: 36 },
    about: 'A monthly weekend event for hand keys (straight keys, bugs, sideswipers).',
    exchange: ['RST + state, province or country + name + SKCC number (or "NONE")'], register: NO_REG, log: BASIC_LOG,
    submit: 'Submit your score on the SKCC site.', url: 'https://www.skccgroup.com/' },
];

// ---- dates ----
const DAY = 86_400_000;
/** Saturday of the n-th full weekend (Saturday and Sunday both in the month), -1 = last. */
export function fullWeekendSaturday(year: number, month: number, nth: number): Date {
  const sats: Date[] = [];
  for (let d = 1; d <= 31; d++) {
    const t = new Date(Date.UTC(year, month - 1, d));
    if (t.getUTCMonth() !== month - 1) break;
    if (t.getUTCDay() === 6 && new Date(t.getTime() + DAY).getUTCMonth() === month - 1) sats.push(t);
  }
  return nth < 0 ? sats[sats.length + nth] : sats[nth - 1];
}
/** The n-th given weekday (0 = Sunday) of a month, -1 = last. */
export function nthWeekday(year: number, month: number, wd: number, nth: number): Date {
  const days: Date[] = [];
  for (let d = 1; d <= 31; d++) {
    const t = new Date(Date.UTC(year, month - 1, d));
    if (t.getUTCMonth() !== month - 1) break;
    if (t.getUTCDay() === wd) days.push(t);
  }
  return nth < 0 ? days[days.length + nth] : days[nth - 1];
}

export interface CalEntry {
  key: string;            // unique per run
  def: CalDef | null;
  event?: EventDef;       // one of your Events
  name: string;
  kind: CalKind;
  start: Date;
  end: Date;
  modes: CalMode[];
}

const at = (day: Date, h: number, mi = 0) => new Date(day.getTime() + (h * 60 + mi) * 60_000);
const months = (m: number | number[]) => (Array.isArray(m) ? m : [m]);

/** Every run of a contest or event that overlaps [from, to). */
export function runsOf(def: CalDef, from: Date, to: Date): CalEntry[] {
  const out: CalEntry[] = [];
  const push = (start: Date, mins: number) => {
    const moved = def.moved?.[start.getUTCFullYear()];
    const s = moved && Math.abs(new Date(moved).getTime() - start.getTime()) < 40 * DAY ? new Date(moved) : start;
    const end = new Date(s.getTime() + mins * 60_000);
    if (end > from && s < to) out.push({ key: `${def.id}@${s.toISOString()}`, def, name: def.name, kind: def.kind, start: s, end, modes: def.modes });
  };
  const w = def.when;
  const y0 = from.getUTCFullYear() - 1, y1 = to.getUTCFullYear();
  if (w.t === 'weekly') {
    for (let d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()) - DAY); d < to; d = new Date(d.getTime() + DAY)) {
      for (const [dow, h, mi, mins] of w.s) if (d.getUTCDay() === dow) push(at(d, h, mi), mins);
    }
    return out;
  }
  for (let y = y0; y <= y1; y++) {
    if (w.t === 'fw') months(w.m).forEach((m, i) => push(at(new Date(fullWeekendSaturday(y, m, Array.isArray(w.n) ? w.n[i] : w.n).getTime() + (w.day ?? 0) * DAY), w.h, w.mi), w.dur * 60));
    else if (w.t === 'wd') for (const m of months(w.m)) push(at(nthWeekday(y, m, w.wd, w.n), w.h, w.mi), w.dur * 60);
    else if (w.t === 'md') push(at(new Date(Date.UTC(y, w.m - 1, w.d)), w.h, w.mi), w.dur * 60);
    else if (w.t === 'monthly') for (let m = 1; m <= 12; m++) push(at(nthWeekday(y, m, w.wd, w.n), w.h, w.mi), w.dur * 60);
    else if (w.t === 'dates') { for (const t of w.s) if (new Date(t).getUTCFullYear() === y) push(new Date(t), w.dur * 60); }
    else if (w.t === 'mfw') for (let m = 1; m <= 12; m++) push(at(new Date(fullWeekendSaturday(y, m, w.n).getTime() + (w.day ?? 0) * DAY), w.h, w.mi), w.dur * 60);
  }
  return out;
}

/** Your own Events (Settings → Spots & alerts → Events) as calendar entries. */
export function eventEntries(events: EventDef[], from: Date, to: Date): CalEntry[] {
  return events.filter((e) => e.enabled && e.start && e.end).map((e) => ({
    key: `mine:${e.id}`, def: null, event: e, name: `${e.emoji ? e.emoji + ' ' : ''}${e.name}`, kind: 'mine' as const,
    start: new Date(`${e.start}T00:00:00Z`), end: new Date(new Date(`${e.end}T00:00:00Z`).getTime() + DAY), modes: [] as CalMode[],
  })).filter((x) => x.end > from && x.start < to);
}

/** The built-in entry one of your Events was made from (same template, overlapping dates). */
const eventName = (d?: CalDef | null) => (d?.template ?? (d?.calls?.length ? d.name : '')).toLowerCase();
const sameEvent = (mine: CalEntry, run: CalEntry) => !!eventName(run.def) && !!mine.event
  && mine.event.name.toLowerCase() === eventName(run.def) && mine.start < new Date(run.end.getTime() + 7 * DAY) && run.start < new Date(mine.end.getTime() + 7 * DAY);

/** Everything on the calendar in [from, to), sorted by start. Your own Event replaces the built-in one it came from. */
export function entriesBetween(from: Date, to: Date, events: EventDef[] = [], defs = CAL_DEFS): CalEntry[] {
  let runs = defs.flatMap((d) => runsOf(d, from, to));
  const mine = eventEntries(events, from, to);
  for (const m of mine) {
    const twin = runs.find((r) => sameEvent(m, r));
    if (twin) { m.def = twin.def; m.modes = twin.modes; runs = runs.filter((r) => r !== twin); }
  }
  return [...runs, ...mine].sort((a, b) => a.start.getTime() - b.start.getTime() || a.name.localeCompare(b.name));
}
/** Is a built-in event already in your Events (for this run)? */
export const inMyEvents = (run: CalEntry, events: EventDef[]) =>
  eventEntries(events, new Date(run.start.getTime() - 30 * DAY), new Date(run.end.getTime() + 30 * DAY)).some((m) => sameEvent(m, run));

/** Your QSOs made during a run. */
export function qsosDuring(e: CalEntry, list: Qso[]): Qso[] {
  const s = e.start.toISOString(), en = e.end.toISOString();
  return list.filter((q) => q.timeOn >= s && q.timeOn < en);
}

const utcDay = (t: Date) => t.toISOString().slice(0, 10);
/** An Event (for Settings → Spots & alerts → Events) made from a calendar entry with its own stations: just them, just its dates (UTC days). */
export function eventFromRun(run: CalEntry): Omit<EventDef, 'id'> | null {
  const c = run.def;
  if (!c?.calls?.length) return null;
  return { name: c.name, emoji: c.series ? '🎖️' : '📻', start: utcDay(run.start), end: utcDay(new Date(run.end.getTime() - 1)), calls: [...c.calls], bonus: [],
    goal: c.calls.length, enabled: true, alert: true, note: `${c.about} ${c.url}` };
}

export interface SeriesProgress { name: string; goal: number; runs: CalEntry[]; worked: CalEntry[] }
/** How a series is going in a year: which of its events you've worked (a station counts only inside its own event's dates). */
export function seriesProgress(def: CalDef, year: number, qsos: Qso[], defs = CAL_DEFS): SeriesProgress | null {
  if (!def.series) return null;
  const from = new Date(Date.UTC(year, 0, 1)), to = new Date(Date.UTC(year + 1, 0, 1));
  const runs = defs.filter((d) => d.series?.name === def.series!.name).flatMap((d) => runsOf(d, from, to)).sort((a, b) => a.start.getTime() - b.start.getTime());
  const worked = runs.filter((r) => qsosDuring(r, qsos).some((q) => r.def!.calls!.some((c) => q.call.toUpperCase() === c || q.call.toUpperCase().split('/').includes(c))));
  return { name: def.series.name, goal: def.series.goal, runs, worked };
}

/** Events added as one year-long Event for a whole series (0.47.1) become one Event per station, each in its own dates. */
export function splitSeriesEvents(events: EventDef[], defs = CAL_DEFS): Omit<EventDef, 'id'>[] | null {
  const names = new Set(defs.filter((d) => d.series).map((d) => d.series!.name.toLowerCase()));
  if (!events.some((e) => names.has(e.name.toLowerCase()))) return null;
  const out: Omit<EventDef, 'id'>[] = [];
  for (const e of events) {
    if (!names.has(e.name.toLowerCase())) { out.push(e); continue; }
    const from = new Date(`${e.start}T00:00:00Z`), to = new Date(new Date(`${e.end}T00:00:00Z`).getTime() + 86_400_000);
    for (const d of defs.filter((x) => x.series?.name.toLowerCase() === e.name.toLowerCase())) {
      for (const r of runsOf(d, from, to)) {
        const ev = eventFromRun(r);
        if (ev && !events.some((x) => x.name.toLowerCase() === ev.name.toLowerCase() && x.start === ev.start)) out.push({ ...ev, enabled: e.enabled, alert: e.alert });
      }
    }
  }
  return out;
}

const CAB_OF: Record<CalMode, string[]> = { CW: ['CW'], SSB: ['PH'], FM: ['FM'], RTTY: ['RY'], 'FT8/FT4': ['DG'], Digital: ['DG'] };
/** Your QSOs that count for a contest run: inside its window and in its modes. */
export function contestQsos(e: CalEntry, list: Qso[]): Qso[] {
  const ok = new Set(e.modes.flatMap((m) => CAB_OF[m]));
  return qsosDuring(e, list).filter((q) => !ok.size || ok.has(cabMode(q.mode)));
}
/** CQ zone of a US state (for the CQ WW exchange). */
export function cqZoneOfState(st: string): string {
  const s = st.toUpperCase();
  if (['WA', 'OR', 'CA', 'NV', 'ID', 'UT', 'AZ'].includes(s)) return '3';
  if (['ME', 'NH', 'VT', 'MA', 'RI', 'CT', 'NY', 'NJ', 'PA', 'DE', 'MD', 'DC', 'VA', 'WV', 'NC', 'SC', 'GA', 'FL'].includes(s)) return '5';
  if (s === 'AK') return '1';
  if (s === 'HI') return '31';
  return /^[A-Z]{2}$/.test(s) ? '4' : '';
}
