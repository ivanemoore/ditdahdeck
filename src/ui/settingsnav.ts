import { PARC_API_ENABLED } from '../net/parc';
import { icon } from './icons';
import { platform } from '../platform';
/**
 * The Settings window's layout: a list of pages down the left (each with its sections under it), a search box,
 * one-line hints with "More", account status, and a "Reset" per section. The settings themselves (fields, filling
 * them in, saving them) stay in main.ts; this only arranges the form and finds things in it.
 */

export interface SettingsPage { id: string; label: string; icon: string }

export const SETTINGS_PAGES: SettingsPage[] = [
  { id: 'station', label: 'Station', icon: 'pin' },
  { id: 'radio', label: 'Radio', icon: 'radio' },
  { id: 'spots', label: 'Spots & alerts', icon: 'antenna' },
  { id: 'digital', label: 'Digital', icon: 'wave' },
  { id: 'logging', label: 'Logging', icon: 'book' },
  { id: 'accounts', label: 'Accounts', icon: 'key' },
  { id: 'sync', label: 'Sync & backup', icon: 'sync' },
  { id: 'display', label: 'Display', icon: 'brush' },
  { id: 'advanced', label: 'Advanced', icon: 'tool' },
];

/** Which page each section goes on, by its title, and whether "Reset" is offered for it. */
/** `hideOn`: platforms where the section is left out (the desktop app has no phone settings; only it has desktop ones). */
export const SECTION_PLACES: { match: RegExp; page: string; title?: string; reset?: boolean; hideOn?: string[] }[] = [
  { match: /^My station/, page: 'station' },
  { match: /^Thunderstorm warning/, page: 'station' },
  { match: /^Radio profiles/, page: 'radio' },
  { match: /^Radio$/, page: 'radio', title: 'Connection' },
  // Radio, in the order you set a radio up: connect, audio, what changes automatically, meters, then CW and the rest.
  { match: /^Audio/, page: 'radio', reset: true },
  { match: /^Tuning and power/, page: 'radio', title: 'Automation', reset: true },
  { match: /^Meters$/, page: 'radio' },
  { match: /^Radio tuning/, page: 'radio', reset: true },
  { match: /^CW keying/, page: 'radio' },
  { match: /^CW keyer/, page: 'radio', reset: true },
  { match: /^Voice keyer/, page: 'radio' },
  { match: /^Rotator/, page: 'radio' },
  { match: /^Phone and radio$/, page: 'radio', hideOn: ['electron'] },
  { match: /^Self-spotting/, page: 'spots', reset: true },
  { match: /^Spot list/, page: 'spots', reset: true },
  { match: /^Alerts/, page: 'spots', reset: true },
  { match: /^Events/, page: 'spots' },
  { match: /^FT8/, page: 'digital', title: 'FT8 and FT4', reset: true },
  { match: /^Band activity colours/, page: 'digital' },
  { match: /^PSK, RTTY/, page: 'digital' },
  { match: /^JS8$/, page: 'digital' },
  { match: /^PSK Reporter/, page: 'digital', reset: true },
  // Logging: where QSOs go and how, then what's sent elsewhere, then other apps.
  { match: /^Logbooks$/, page: 'logging', reset: true },
  { match: /^Contest mode/, page: 'logging', reset: true },
  { match: /^QSO recordings/, page: 'logging' },
  { match: /^Uploads$/, page: 'logging' },
  { match: /^Worked references$/, page: 'logging' },
  { match: /^Logging over UDP/, page: 'logging', reset: true },
  { match: /^N1MM-style UDP/, page: 'logging' },
  { match: /^Companion apps/, page: 'logging', reset: true },
  { match: /^Sync between/, page: 'sync', title: 'Sync between devices' },
  { match: /^Log backups/, page: 'sync' },
  { match: /^Settings file/, page: 'sync' },
  { match: /^Account status/, page: 'accounts' },
  { match: /^Callsign lookup/, page: 'accounts' },
  { match: /^Online logbooks/, page: 'accounts', title: 'QRZ.com and Club Log' },
  { match: /^World Radio League/, page: 'accounts' },
  { match: /^Tiles on the Air/, page: 'accounts' },
  { match: /^eQSL/, page: 'accounts' },
  { match: /^LoTW/, page: 'accounts' },
  { match: /^Confirmations$/, page: 'accounts' },
  { match: /^HamQTH logbook/, page: 'accounts' },
  { match: /^Wavelog/, page: 'accounts' },
  { match: /^Ham365/, page: 'accounts' },
  { match: /^Spotting services/, page: 'accounts' },
  { match: /^Phone$/, page: 'display', reset: true, hideOn: ['electron'] },
  { match: /^Desktop app/, page: 'display', hideOn: ['web', 'android'] },
  { match: /^Display/, page: 'display', reset: true },
  { match: /^Map/, page: 'display', reset: true },
  { match: /^Waterfall strip/, page: 'display', reset: true },
  { match: /^Offline callsigns/, page: 'advanced' },
  { match: /^Usage statistics/, page: 'advanced' },
  { match: /^Offline \(field\)/, page: 'advanced' },
  { match: /^Diagnostics/, page: 'advanced' },
];

/** Account status: each service is "set up" when these fields are filled in (all of one group). */
export const ACCOUNTS: { name: string; section: string; any: string[][] }[] = [
  { name: 'QRZ.com logbook', section: 'qrz-com-and-club-log', any: [['upQrzKey']] },
  { name: 'Club Log', section: 'qrz-com-and-club-log', any: [['upClEmail', 'upClPass']] },
  { name: 'World Radio League', section: 'world-radio-league', any: [['upWrlKey']] },
  { name: 'Tiles on the Air logs', section: 'tiles-on-the-air', any: [['upTilesKey']] },
  { name: 'eQSL.cc', section: 'eqsl-cc', any: [['upEqUser', 'upEqPass']] },
  { name: 'LoTW', section: 'lotw-logbook-of-the-world', any: [['upLotwCall'], ['upLotwUser', 'upLotwPass']] },
  { name: 'HamQTH logbook', section: 'hamqth-logbook', any: [['upHqLog']] },
  { name: 'Wavelog / Cloudlog', section: 'wavelog-cloudlog', any: [['upWlUrl', 'upWlKey']] },
  { name: 'Ham365 / HRDLOG.net', section: 'ham365-hrdlog-net', any: [['upH365Call', 'upH365Code']] },
  { name: 'QRZ.com lookups', section: 'callsign-lookup', any: [['lkQrzUser', 'lkQrzPass']] },
  { name: 'HamQTH lookups', section: 'callsign-lookup', any: [['lkHqUser', 'lkHqPass']] },
  { name: 'Spothole (spotting)', section: 'spotting-services', any: [['sSpotholeKey']] },
  { name: 'HOTA (spotting)', section: 'spotting-services', any: [['sHotaKey']] },
  { name: 'Spotted Ham', section: 'spotting-services', any: [['sShKey']] },
  { name: 'GMA (spotting)', section: 'spotting-services', any: [['sGmaPw']] },
  { name: 'Tiles (spotting)', section: 'spotting-services', any: [['sTilesPin']] },
];

export const slug = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, (m) => m).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export interface SettingsNav {
  showPage(id: string): void;
  /** Open a page and scroll to a section on it (by slug). */
  goTo(page: string, section?: string): void;
  page(): string;
  /** After the fields are filled in: account status, hints, which sections apply to the radio. */
  refresh(): void;
  /** "Saved" in the header for a moment. */
  saved(): void;
}

export function buildSettingsNav(dlg: HTMLDialogElement, opts: { onPage(id: string): void; onReset(sec: HTMLElement): void }): SettingsNav {
  const form = dlg.querySelector('form') as HTMLFormElement;
  const kids = [...form.children] as HTMLElement[];
  const h2 = kids.shift()!;
  const about = kids.find((k) => k.matches('.about'));
  const okRow = kids.find((k) => k.matches('.row') && !!k.querySelector('button[value=ok]'));

  // ---- 1. Cut the flat form into sections: a heading and what follows it ----
  interface Sec { title: string; els: HTMLElement[]; head?: HTMLElement; off?: boolean }
  const secs: Sec[] = [{ title: 'My station', els: [] }];
  const details: HTMLElement[] = [];
  for (const el of kids) {
    if (el === about || el === okRow) continue;
    const innerH3 = el.tagName === 'DIV' && el.firstElementChild?.tagName === 'H3' ? el.firstElementChild as HTMLElement : null;
    if (el.tagName === 'H3' || innerH3) {
      const h = innerH3 ?? el;
      const title = (h.childNodes[0]?.textContent ?? h.textContent ?? '').trim();
      secs.push({ title, els: innerH3 ? [el] : [], head: innerH3 ? undefined : el });
      // A box that draws its own heading (Tuning and power): the section heading replaces it.
      if (innerH3) el.classList.add('innerhead');
      continue;
    }
    // The CAT traffic log goes with Diagnostics, which is added to the form after it (so it's placed below).
    if (el.tagName === 'DETAILS') { details.push(el); continue; }
    secs.at(-1)!.els.push(el);
  }
  const diag = secs.find((s) => s.title === 'Diagnostics');
  (diag ?? secs.at(-1)!).els.push(...details);
  const byTitle = (re: RegExp) => secs.find((s) => re.test(s.title));
  const take = (id: string, sel = '.row', withHint = false): HTMLElement[] => {
    const el = form.ownerDocument.getElementById(id)?.closest<HTMLElement>(sel);
    if (!el) return [];
    for (const s of secs) { const i = s.els.indexOf(el); if (i >= 0) { const out = [el]; s.els.splice(i, 1); if (withHint && s.els[i]?.matches('p.hint')) out.push(...s.els.splice(i, 1)); return out; } }
    return [el];
  };
  const add = (title: string, els: HTMLElement[], after?: Sec) => {
    const s: Sec = { title, els };
    const i = after ? secs.indexOf(after) + 1 : secs.length;
    secs.splice(i, 0, s);
    return s;
  };
  // Radio: audio and CW keying get sections of their own.
  const radioSec = byTitle(/^Radio$/)!;
  // Radio: profiles come first on the Radio page (they save the connection, audio and keying below them).
  const prof = take('sProfName', '.row', true);
  secs.splice(secs.indexOf(radioSec), 0, { title: 'Radio profiles', els: prof });
  const audio = add('Audio', take('sF8In', '.row', true), radioSec);
  const slot = form.ownerDocument.getElementById('sSlotWrap') as HTMLElement | null;
  const cwRow = take('sCwKey', '.row', true);
  const macros = take('sMacros', 'label');
  const cw = add('CW keying', [...cwRow, ...macros], audio);
  if (slot) cwRow[0]?.prepend(slot);
  void cw;
  // Self-spotting: the keys and passwords move to Accounts.
  const keyRow = document.createElement('div');
  keyRow.className = 'row keyrow';
  for (const id of ['sSpotholeKey', 'sHotaKey', 'sShKey', 'sGmaPw', 'sTilesPin', 'sParcKey']) {
    const l = form.ownerDocument.getElementById(id)?.closest('label');
    if (l) keyRow.append(l);
    // PARC's API is switched off for now (src/net/parc.ts): its key box stays out of sight.
    if (l && id === 'sParcKey' && !PARC_API_ENABLED) l.classList.add('gone');
  }
  const spotSec = byTitle(/^Self-spotting/);
  const keyHint = spotSec?.els.find((e) => e.matches('p.hint'));
  if (spotSec && keyHint) spotSec.els.splice(spotSec.els.indexOf(keyHint), 1);
  // Logging: uploads (the hold applies to every online logbook) and the parks you've hunted or activated.
  const logUdp = byTitle(/^Logging over UDP/);
  const hold = take('upHold', 'label', true);
  const uploads = add('Uploads', hold, logUdp);
  // Every program's worked-references import together (the other programs' one was under Alerts, with a POTA note).
  const refs = [...take('btnHunted'), ...take('btnHuntRefs'), ...take('btnActivated', '.row', true)];
  add('Worked references', refs, uploads);
  // Radio: the meters (PO scale, watts or percent, supply voltage warning) out of Display.
  const meterRow = document.createElement('div');
  meterRow.className = 'row';
  for (const id of ['dPoUnit', 'dPoFull', 'dLowV']) { const l = form.ownerDocument.getElementById(id)?.closest('label'); if (l) meterRow.append(l); }
  add('Meters', [meterRow], byTitle(/^Tuning and power/) ?? radioSec);
  // Phone: what's about the radio (Bluetooth, USB, buttons for PTT, un-key in the background) goes to Radio; the
  // nearby-parks suggestion goes with My station. Display → Phone keeps the app itself (tabs, vibrate, colours…).
  const phoneRadio = [
    ...take('phUnkey', 'label'), ...take('phBt', 'label'), ...take('phBtPick'), ...take('phUsb', 'label'),
    ...take('phVol', '.row', true),
  ];
  add('Phone and radio', phoneRadio, byTitle(/^Meters/));
  const near = take('phNear', 'label');
  secs[0].els.push(...near);
  // "Show Spotted Ham spots" is about what the spot list shows, not about spotting yourself.
  const shFeed = form.ownerDocument.getElementById('sShFeed')?.closest('label');
  const spotList = byTitle(/^Spot list/);
  if (shFeed && spotList) { const row = document.createElement('div'); row.className = 'row'; row.append(shFeed); spotList.els.push(row); }
  // Empty rows left behind are dropped.
  for (const s of secs) s.els = s.els.filter((e) => !(e.matches('.row') && !e.children.length));
  add('Spotting services', keyHint ? [keyRow, keyHint] : [keyRow]);
  // Accounts overview, filled in by refresh().
  const overview = document.createElement('div');
  overview.className = 'acctlist';
  add('Account status', [overview]);

  // ---- 2. Build the window: header (search, saved), nav, content ----
  const head = document.createElement('div');
  head.className = 'shead';
  head.innerHTML = `<input type="search" class="ssearch" placeholder="Search settings (e.g. baud, LoTW, power)" aria-label="Search settings" />
    <span class="ssaved" aria-live="polite"></span><button type="button" class="primary sdone">Done</button>`;
  const nav = document.createElement('nav');
  nav.className = 'snav';
  const content = document.createElement('div');
  content.className = 'scontent';
  const empty = document.createElement('p');
  empty.className = 'hint snone';
  empty.hidden = true;
  empty.textContent = 'Nothing matches. Try another word.';

  const sections: HTMLElement[] = [];
  for (const s of secs) {
    const place = SECTION_PLACES.find((p) => p.match.test(s.title));
    const title = place?.title ?? s.title;
    const sec = document.createElement('section');
    sec.className = 'ssec';
    sec.id = `ss-${slug(title)}`;
    sec.dataset.page = place?.page ?? 'advanced';
    sec.dataset.title = title;
    sec.dataset.src = s.title;
    const h = document.createElement('div');
    h.className = 'ssec-head';
    const h3 = s.head ?? document.createElement('h3');
    if (!s.head) h3.textContent = title;
    else if (place?.title) h3.firstChild!.textContent = title + ' ';
    if (h3.hidden || s.off || place?.hideOn?.includes(platform)) sec.hidden = true, sec.dataset.off = '1';
    h3.hidden = false;
    h.append(h3);
    const badges = document.createElement('span');
    badges.className = 'sbadges';
    h.append(badges);
    if (place?.reset) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'linkbtn sreset'; b.textContent = 'Reset';
      b.title = `Put the ${title} settings back to how they start`;
      b.addEventListener('click', () => { if (confirm(`Reset the ${title} settings to their defaults?`)) opts.onReset(sec); });
      h.append(b);
    }
    sec.append(h, ...s.els);
    sections.push(sec);
  }
  const order = new Map(SETTINGS_PAGES.map((p, i) => [p.id, i]));
  // Account status first on its page; otherwise the form's order.
  const rank = (el: HTMLElement) => { const i = SECTION_PLACES.findIndex((p) => p.match.test(el.dataset.src!)); return i < 0 ? 99 : i; };
  sections.sort((a, b) => (order.get(a.dataset.page!)! - order.get(b.dataset.page!)!) || rank(a) - rank(b));
  content.append(empty, ...sections);
  if (about) content.append(about);
  okRow?.remove();

  const body = document.createElement('div');
  body.className = 'sbody';
  body.append(nav, content);
  form.replaceChildren(h2, head, body);
  h2.classList.add('stitle');

  // ---- 3. Behaviour ----
  let cur = 'station';
  const search = head.querySelector('.ssearch') as HTMLInputElement;
  const renderNav = () => {
    nav.innerHTML = SETTINGS_PAGES.map((p) => {
      const subs = cur === p.id && !search.value
        ? sections.filter((s) => s.dataset.page === p.id && !s.dataset.off).map((s) => `<button type="button" class="ssub" data-sec="${s.id}">${s.dataset.title}</button>`).join('')
        : '';
      return `<button type="button" class="spage ${cur === p.id && !search.value ? 'on' : ''}" data-page="${p.id}">${icon(p.icon)} ${p.label}</button>${subs}`;
    }).join('');
  };
  const show = () => {
    const q = search.value.trim().toLowerCase();
    let n = 0;
    for (const s of sections) {
      const vis = !s.dataset.off && !s.dataset.rigoff && (q ? (s.textContent ?? '').toLowerCase().includes(q) : s.dataset.page === cur);
      s.hidden = !vis;
      s.classList.toggle('found', !!q && vis);
      s.querySelector('.ssec-head')!.setAttribute('data-pagename', q ? SETTINGS_PAGES.find((p) => p.id === s.dataset.page)?.label ?? '' : '');
      if (vis) n++;
    }
    empty.hidden = n > 0;
    if (about) about.hidden = !!q;
    renderNav();
    clampHints();
  };
  const clampHints = () => {
    for (const p of content.querySelectorAll<HTMLElement>('p.hint:not(.about):not(.snone)')) {
      if (p.closest('[hidden]')) continue;
      p.classList.add('clamp');
      const open = p.classList.contains('open');
      let more = p.nextElementSibling?.matches('.smore') ? p.nextElementSibling as HTMLButtonElement : null;
      const over = open || p.scrollHeight > p.clientHeight + 2;
      if (over && !more) {
        more = document.createElement('button');
        more.type = 'button'; more.className = 'linkbtn smore';
        more.addEventListener('click', () => { p.classList.toggle('open'); more!.textContent = p.classList.contains('open') ? 'Less' : 'More'; });
        p.after(more);
      }
      if (more) { more.hidden = !over; more.textContent = open ? 'Less' : 'More'; }
    }
  };
  nav.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const pb = t.closest<HTMLElement>('[data-page]');
    const sb = t.closest<HTMLElement>('[data-sec]');
    if (pb) { search.value = ''; api.showPage(pb.dataset.page!); }
    else if (sb) document.getElementById(sb.dataset.sec!)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  search.addEventListener('input', show);
  // Hints get their "More" again when the window changes width.
  new ResizeObserver(() => { if (dlg.open) clampHints(); }).observe(content);
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape' && search.value) { e.preventDefault(); search.value = ''; show(); } });
  head.querySelector('.sdone')!.addEventListener('click', () => dlg.close('ok'));
  overview.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go]');
    if (b) document.getElementById(`ss-${b.dataset.go}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  form.addEventListener('input', (e) => { if ((e.target as HTMLElement).closest('.ssec')) renderAccounts(); });

  const val = (id: string) => { const el = form.ownerDocument.getElementById(id) as HTMLInputElement | null; return el?.type === 'checkbox' ? (el.checked ? 'on' : '') : (el?.value ?? '').trim(); };
  const renderAccounts = () => {
    overview.innerHTML = ACCOUNTS.map((a) => {
      const set = a.any.some((g) => g.every((id) => val(id)));
      return `<div class="acct"><span>${a.name}</span><span class="achip ${set ? 'ok' : ''}">${set ? '✓ Set up' : 'Not set'}</span><button type="button" class="linkbtn" data-go="${a.section}">${set ? 'Change' : 'Set up'}</button></div>`;
    }).join('');
    for (const s of sections) {
      const list = ACCOUNTS.filter((a) => a.section === s.id.slice(3) && s.id !== 'ss-account-status');
      const b = s.querySelector('.sbadges')!;
      b.innerHTML = list.map((a) => { const set = a.any.some((g) => g.every((id) => val(id))); return `<span class="achip ${set ? 'ok' : ''}" title="${a.name}">${list.length > 1 ? `${a.name.replace(/ \(.*\)|(\.com)? lookups| logbook/g, '')}: ` : ''}${set ? '✓' : 'not set'}</span>`; }).join('');
    }
  };

  let savedT: ReturnType<typeof setTimeout> | undefined;
  const api: SettingsNav = {
    showPage(id) {
      if (!SETTINGS_PAGES.some((p) => p.id === id)) id = 'station';
      cur = id; opts.onPage(id); show();
      content.scrollTop = 0;
      // On a phone the page tabs scroll sideways: bring this page's tab into view (Display opened from a link sat off
      // the right edge, so nothing showed which page this was).
      const tb = nav.querySelector<HTMLElement>(`[data-page="${id}"]`);
      if (tb && nav.scrollWidth > nav.clientWidth + 1) {
        const nr = nav.getBoundingClientRect(), tr = tb.getBoundingClientRect();
        nav.scrollLeft += tr.left - nr.left - (nr.width - tr.width) / 2;
      }
    },
    goTo(page, section) {
      search.value = '';
      api.showPage(page);
      if (section) requestAnimationFrame(() => document.getElementById(`ss-${section}`)?.scrollIntoView({ block: 'start' }));
    },
    page: () => cur,
    refresh() { renderAccounts(); show(); },
    saved() {
      const s = head.querySelector('.ssaved') as HTMLElement;
      s.textContent = '✓ Saved';
      s.classList.add('on');
      clearTimeout(savedT);
      savedT = setTimeout(() => s.classList.remove('on'), 1500);
    },
  };
  return api;
}
