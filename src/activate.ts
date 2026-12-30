// Activate screen: keep up with a pile-up. Type the calls you hear into a queue, work them one at a time,
// log each with a click, fix or delete wrong ones.
import type { Qso } from './log/qso';
import { QsoForm, type QsoFields, type QsoFormDeps } from './ui/qsoform';
import { icon } from './ui/icons';
import { viewGet, viewSet } from './viewstate';

export interface Heard { id: string; call: string; status: 'waiting' | 'logged' | 'skipped'; qsoId?: string; at: number; note?: string }

export interface ActivateDeps {
  form: QsoFormDeps;
  /** What the screen should start each new QSO with (freq/mode from the rig, my activation). */
  base: () => Partial<QsoFields>;
  header: () => { title: string; count: number; goal: number; activating?: boolean; detail: string };
  /** Log a new QSO; returns the record (or null if cancelled, e.g. dupe declined). */
  log: (f: QsoFields) => Promise<Qso | null>;
  /** Save changes to an existing QSO. */
  update: (id: string, f: QsoFields) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  find: (id: string) => Qso | undefined;
  toFields: (q: Qso) => Partial<QsoFields>;
  /** Today's QSOs for the current activation (newest first). */
  recent: () => Qso[];
  /** The logbook table for these QSOs, and what its ✎ / ✕ / call links do. */
  logTable: (list: Qso[]) => string;
  onLogClick: (e: MouseEvent) => void;
  onBack: () => void;
  onSpotMe: () => void;
  /** Switch to the Digital page. */
  /** Back to the screen you were on before Activate. */
  onReturn?: () => void;
  isDupe: (call: string) => boolean;
}

export type AvTab = 'log' | 'near' | 'plan' | 'trip';
const AV_TABS: AvTab[] = ['log', 'near', 'plan', 'trip'];
const asTab = (v: string | undefined): AvTab => (AV_TABS.includes(v as AvTab) ? (v as AvTab) : 'log');
const TAB_BTN: Record<AvTab, string> = { log: 'avTabLog', near: 'avTabNear', plan: 'avTabPlan', trip: 'avTabTrip' };
const TAB_PANEL: Record<AvTab, string> = { log: 'avBody', near: 'avNear', plan: 'avPlanHost', trip: 'avTripHost' };
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const KEY = 'ditdahdeck.activateQueue.v1';
const CALL_RE = /^[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,4}[A-Z](\/[A-Z0-9]{1,4})?$|^[A-Z0-9]{1,4}\/[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,4}[A-Z](\/[A-Z0-9]{1,4})?$/;
/** Plausible amateur callsign (allows partials ending in ? for "K7?" notes). */
export const looksLikeCall = (s: string) => CALL_RE.test(s) || /^[A-Z0-9/]{2,}\?$/.test(s);
/** Split what was typed into calls ("w1aw k7sty, n0call" → 3 calls). */
export const splitCalls = (s: string) => s.toUpperCase().split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);

export const activateHtml = () => `
<section class="actview" id="actView" hidden>
  <div class="avhead">
    <b class="avtitle" id="avTitle">Activate</b>
    <span class="pill" id="avCount">0/10</span>
    <span class="hint ell" id="avDetail"></span>
    <div class="spacer"></div>
    <button class="sm icob avx" id="avHelp" title="Help: what every button does" aria-label="Help">${icon('help')}</button>
    <button class="sm icob" id="avSpot" title="Spot me: spot yourself on the current frequency" aria-label="Spot me">${icon('spotme')}</button>
    <button class="sm icob avx" id="avBack" title="Spots: back to the spots" aria-label="Spots">${icon('spots')}</button>
    <button class="sm icob avx" id="avReturn" title="Return to the screen you were on before Activate" aria-label="Return">${icon('ret')}</button>
    <div class="pmenu-wrap avmorew"><button type="button" class="sm icob" id="avMore" aria-label="More" title="More">⋯</button><div class="pmenu" id="avMoreMenu" hidden></div></div>
  </div>
  <div class="avtabs" role="tablist" aria-label="Activate">
    <button type="button" role="tab" class="avtab" id="avTabLog" data-avtab="log" aria-selected="true" aria-controls="avBody">Log</button>
    <button type="button" role="tab" class="avtab" id="avTabNear" data-avtab="near" aria-selected="false" aria-controls="avNear">Nearby</button>
    <button type="button" role="tab" class="avtab" id="avTabPlan" data-avtab="plan" aria-selected="false" aria-controls="avPlanHost" title="Schedules: your planned activations (sun times, likely bands, frequencies, and scheduling them with the program)">${icon('schedule')} Schedules</button>
    <button type="button" role="tab" class="avtab" id="avTabTrip" data-avtab="trip" aria-selected="false" aria-controls="avTripHost" title="Trips: references you could activate along the way and at the destination">${icon('route')} Trips</button>
  </div>
  <div class="avpanel" id="avPlanHost" role="tabpanel" aria-labelledby="avTabPlan" hidden><p class="hint">Loading…</p></div>
  <div class="avpanel" id="avTripHost" role="tabpanel" aria-labelledby="avTabTrip" hidden><p class="hint">Loading…</p></div>
  <div class="avnear" id="avNear" role="tabpanel" aria-labelledby="avTabNear" hidden>
    <div class="avnearbar">
      <button type="button" class="sm" id="avNearGps" title="Use this device's location (GPS)">${icon('pin')} Use my location</button>
      <button type="button" class="sm" id="avNearGrid" title="Look around the middle of your grid (Settings → Station)">Near my grid</button>
      <span class="hint" id="avNearWhere"></span>
    </div>
    <div class="avnearcur" id="avNearCur" aria-live="polite"></div>
    <div class="avnearlist" id="avNearList"><p class="hint">Parks, summits and other references within about 10 km, nearest first, with your history at each. Use your location, or your grid where there's no GPS.</p></div>
  </div>
  <div class="avbody" id="avBody" role="tabpanel" aria-labelledby="avTabLog">
    <div class="avqueue">
      <div class="avsetup" id="avSetup"></div>
      <input id="avAdd" class="mono avadd" placeholder="Add a call, Enter" title="Type the calls you hear, Enter after each: they wait in the list below" aria-label="Add a call you hear" autocapitalize="characters" autocomplete="off" spellcheck="false" list="avAddDl" />
      <datalist id="avAddDl"></datalist>
      <div class="avlist" id="avList"></div>
      <div class="avqfoot">
        <button class="sm icob" id="avNext" title="Next: work the next waiting call" aria-label="Next">${icon('next')}</button>
        <button class="sm icob" id="avClearDone" title="Clear done: remove logged and skipped calls from the list" aria-label="Clear done">${icon('broom')}</button>
        <button class="sm icob" id="avClearAll" title="Clear all: empty the list" aria-label="Clear all">${icon('trash')}</button>
      </div>
    </div>
    <div class="avwork">
      <div class="avworkhead"><b id="avWorking">Pick a call from the list</b><span class="warn" id="avDupe"></span></div>
      <div id="avForm"></div>
      <div class="avbtns">
        <button class="primary" id="avLog">Log</button>
        <button id="avSkip" title="Didn't complete: mark skipped and go to the next one">Skip</button>
        <button id="avDel" title="Delete this entry (and its logged QSO, if any)">Delete</button>
        <button type="button" class="sm avmorefields" id="avMoreFields" aria-expanded="false" title="Frequency, mode, power, time, their reference, name and notes">More fields ▾</button>
      </div>
    </div>
    <div class="avlog"><div class="avloghead"><b>This activation's log</b> <span class="hint" id="avLogN"></span></div><div class="avlogtbl" id="avRecent"></div></div>
  </div>
</section>`;

export class ActivateView {
  queue: Heard[] = [];
  current: string | null = null;
  private form: QsoForm;
  private $ = (id: string) => document.getElementById(id)!;

  constructor(private d: ActivateDeps) {
    try { this.queue = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { this.queue = []; }
    this.form = new QsoForm(this.$('avForm'), d.form, d.base());
    this.form.onChange = () => this.formEdited();
    const add = this.$('avAdd') as HTMLInputElement;
    add.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (add.value.trim()) { this.addCalls(add.value); add.value = ''; }
        else this.next();
      } else if (e.key === ' ' && add.value.trim() && !add.value.endsWith(' ')) {
        // Space also adds, so you can keep typing call after call.
        e.preventDefault(); this.addCalls(add.value); add.value = '';
      }
    });
    add.addEventListener('input', () => {
      add.value = add.value.toUpperCase();
      const dl = this.$('avAddDl');
      const v = add.value.trim();
      dl.innerHTML = v.length >= 2 && d.form.suggest ? d.form.suggest(v).slice(0, 12).map((c) => `<option value="${esc(c)}">`).join('') : '';
    });
    this.$('avList').addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const del = t.closest<HTMLElement>('[data-avdel]');
      if (del) { void this.delete(del.dataset.avdel!); return; }
      const it = t.closest<HTMLElement>('[data-avid]');
      if (it) this.select(it.dataset.avid!);
    });
    this.$('avRecent').addEventListener('click', (e) => d.onLogClick(e));
    this.$('avNext').addEventListener('click', () => this.next());
    this.$('avLog').addEventListener('click', () => void this.logCurrent());
    this.$('avSkip').addEventListener('click', () => this.skip());
    this.$('avDel').addEventListener('click', () => { if (this.current) void this.delete(this.current); });
    this.$('avClearDone').addEventListener('click', () => { this.queue = this.queue.filter((h) => h.status === 'waiting'); if (this.current && !this.item(this.current)) this.current = null; this.persist(); this.render(); });
    this.$('avClearAll').addEventListener('click', () => { if (!this.queue.length || confirm('Empty the list of heard calls? Logged QSOs stay in your log.')) { this.queue = []; this.current = null; this.persist(); this.render(); } });
    this.$('avBack').addEventListener('click', () => d.onBack());
    this.$('avSpot').addEventListener('click', () => d.onSpotMe());
    this.$('avReturn').addEventListener('click', () => (d.onReturn ?? d.onBack)());
    // Tabs: Log (the pile-up) and Nearby (what you could activate around you). Kept per device.
    this.$('avTabLog').parentElement!.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-avtab]');
      if (t) this.showTab(asTab(t.dataset.avtab));
    });
    this.$('avTabLog').parentElement!.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const i = AV_TABS.indexOf(this.tab), next = AV_TABS[(i + (e.key === 'ArrowRight' ? 1 : AV_TABS.length - 1)) % AV_TABS.length];
      this.showTab(next); this.$(TAB_BTN[next]).focus();
    });
    this.showTab(asTab(viewGet<string>('actTab', 'log')), false);
    // On a phone the QSO form shows the call and reports; the rest folds under More fields.
    this.$('avMoreFields').addEventListener('click', () => {
      const w = this.$('avMoreFields').closest('.avwork')!;
      const open = w.classList.toggle('allfields');
      this.$('avMoreFields').setAttribute('aria-expanded', String(open));
      this.$('avMoreFields').textContent = open ? 'Fewer fields ▴' : 'More fields ▾';
    });
    this.$('avForm').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); void this.logCurrent(); } });
  }

  tab: AvTab = 'log';
  /** Called when a tab is shown (Nearby looks things up; Schedules and Trips load into their panels). */
  onTab: ((t: AvTab) => void) | null = null;
  showTab(t: AvTab, remember = true) {
    this.tab = t;
    for (const [k, id] of Object.entries(TAB_PANEL)) (this.$(id) as HTMLElement).hidden = k !== t;
    for (const b of this.$('avTabLog').parentElement!.querySelectorAll<HTMLElement>('[data-avtab]')) {
      const on = b.dataset.avtab === t;
      b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle('on', on);
    }
    this.$('actView').dataset.tab = t;
    if (remember) viewSet('actTab', t);
    this.onTab?.(t);
  }

  private item(id: string) { return this.queue.find((h) => h.id === id); }
  private persist() { try { localStorage.setItem(KEY, JSON.stringify(this.queue.slice(-200))); } catch { /* full */ } }

  addCalls(text: string) {
    let first: string | null = null;
    for (const call of splitCalls(text)) {
      if (this.queue.some((h) => h.call === call && h.status === 'waiting')) continue;
      const h: Heard = { id: Math.random().toString(36).slice(2, 9), call, status: 'waiting', at: Date.now() };
      this.queue.push(h);
      first ??= h.id;
    }
    this.persist();
    // Nothing being worked yet: start on the first one added.
    if (first && (!this.current || this.item(this.current)?.status !== 'waiting')) this.select(first);
    else this.render();
  }

  select(id: string) {
    const h = this.item(id);
    if (!h) return;
    this.current = id;
    if (h.status === 'logged' && h.qsoId) {
      const q = this.d.find(h.qsoId);
      this.form.untouched(); this.form.set({ ...this.d.base(), rstSent: '', rstRcvd: '', sig: '', ref: '', name: '', qth: '', state: '', grid: '', notes: '', ...(q ? this.d.toFields(q) : { call: h.call }) });
    } else {
      this.form.untouched(); this.form.set({ ...this.d.base(), call: h.call, rstSent: '', rstRcvd: '', sig: '', ref: '', name: '', qth: '', state: '', grid: '', notes: '' });
    }
    this.render();
    this.form.focus('rstSent');
  }

  next() {
    const i = this.queue.findIndex((h) => h.id === this.current);
    const after = this.queue.slice(i + 1).find((h) => h.status === 'waiting') ?? this.queue.find((h) => h.status === 'waiting');
    if (after) this.select(after.id);
    else { this.current = null; this.form.untouched(); this.form.set({ ...this.d.base(), call: '', rstSent: '', rstRcvd: '', sig: '', ref: '', name: '', qth: '', state: '', grid: '', notes: '' }); this.render(); (this.$('avAdd') as HTMLInputElement).focus(); }
  }

  /** Typing in the form's call box corrects the queue entry. */
  private formEdited() {
    const h = this.current ? this.item(this.current) : null;
    const call = this.form.get('call');
    if (h && call && h.call !== call && h.status !== 'logged') { h.call = call; this.persist(); this.renderList(); }
    this.renderWorking();
  }

  async logCurrent() {
    if (!this.form.valid()) { this.form.focus('call'); return; }
    const f = this.form.read();
    let h = this.current ? this.item(this.current) : undefined;
    if (h?.status === 'logged' && h.qsoId) {
      if (await this.d.update(h.qsoId, f)) { h.call = f.call; this.persist(); this.next(); }
      return;
    }
    const q = await this.d.log(f);
    if (!q) return;
    if (!h) { h = { id: Math.random().toString(36).slice(2, 9), call: f.call, status: 'waiting', at: Date.now() }; this.queue.push(h); }
    h.status = 'logged'; h.qsoId = q.id; h.call = q.call;
    this.persist();
    this.next();
  }

  skip() {
    const h = this.current ? this.item(this.current) : undefined;
    if (h && h.status === 'waiting') { h.status = 'skipped'; this.persist(); }
    this.next();
  }

  async delete(id: string) {
    const h = this.item(id);
    if (!h) return;
    if (h.status === 'logged' && h.qsoId) {
      if (!confirm(`Delete ${h.call} from the list AND remove its QSO from your log?`)) return;
      if (!(await this.d.remove(h.qsoId))) return;
    }
    this.queue = this.queue.filter((x) => x.id !== id);
    this.persist();
    if (this.current === id) this.next(); else this.render();
  }

  render() {
    const hd = this.d.header();
    // While activating, the activation strip above already shows the references and the count toward the goal.
    this.$('avTitle').textContent = hd.activating ? 'Activate' : hd.title;
    // Activating: QSOs toward the program's goal (7/10). Not activating: today's QSOs, labelled, or nothing yet.
    const cnt = this.$('avCount');
    if (hd.activating && hd.goal) { cnt.textContent = `${hd.count}/${hd.goal}${hd.count >= hd.goal ? ' ✓' : ''}`; cnt.title = `QSOs for this activation today; ${hd.goal} make it valid`; }
    else if (hd.activating) { cnt.textContent = `${hd.count} QSO${hd.count === 1 ? '' : 's'}`; cnt.title = 'QSOs for this activation today'; }
    else { cnt.textContent = `${hd.count} today`; cnt.title = 'QSOs you\'ve logged today (UTC)'; }
    cnt.hidden = hd.activating || hd.count === 0;
    cnt.classList.toggle('ok', hd.goal > 0 && hd.count >= hd.goal);
    this.$('avDetail').textContent = hd.detail;
    this.$('avDetail').classList.toggle('warn', hd.detail.startsWith('Set your'));
    this.renderList();
    this.renderWorking();
    this.renderLog();
  }

  /** The logbook, filtered to this activation (today, UTC, at the references you're activating; or today's when hunting). */
  renderLog() {
    const list = this.d.recent();
    const key = list.map((q) => q.id + q.call + q.rstSent + q.rstRcvd + q.freqHz + q.mode + (q.theirRef ?? '') + (q.powerW ?? '')).join('|');
    this.$('avLogN').textContent = list.length ? `${list.length} QSO${list.length === 1 ? '' : 's'}, newest first` : '';
    const host = this.$('avRecent');
    if (host.dataset.k === key) return;
    host.dataset.k = key;
    host.innerHTML = list.length ? this.d.logTable(list) : '<p class="hint">Nothing logged for this activation yet.</p>';
  }

  private renderList() {
    const waiting = this.queue.filter((h) => h.status === 'waiting').length;
    this.$('avList').innerHTML = this.queue.length ? this.queue.map((h) => `
      <div class="avitem ${h.status} ${h.id === this.current ? 'cur' : ''}" data-avid="${h.id}">
        <span class="avmark">${h.status === 'logged' ? '✓' : h.status === 'skipped' ? '–' : h.id === this.current ? '▶' : '•'}</span>
        <b class="mono">${esc(h.call)}</b>${h.status === 'waiting' && this.d.isDupe(h.call) ? ' <span class="warn" title="Already in your log today on this band and mode">dupe</span>' : ''}
        <button class="mini" data-avdel="${h.id}" title="Remove">✕</button>
      </div>`).join('') + `<p class="hint">${waiting} waiting</p>`
      : '<p class="hint pad">Calls you type above line up here. Click one to work it; Enter on an empty box works the next.</p>';
  }

  private renderWorking() {
    const h = this.current ? this.item(this.current) : undefined;
    const call = this.form.get('call');
    this.$('avWorking').textContent = h?.status === 'logged' ? `Editing logged QSO with ${h.call}` : call ? `Working ${call}` : 'Pick a call from the list';
    (this.$('avLog') as HTMLButtonElement).textContent = h?.status === 'logged' ? 'Save changes' : 'Log';
    this.$('avDupe').textContent = call && h?.status !== 'logged' && this.d.isDupe(call) ? ' ⚠ already logged today on this band/mode' : '';
  }

  show() { this.render(); setTimeout(() => (this.$('avAdd') as HTMLInputElement).focus(), 50); }
  /** Keep frequency/mode following the rig while nothing's been typed in them. */
  refreshBase() {
    const b = this.d.base();
    if (document.activeElement?.closest('#avForm')) return;
    const h = this.current ? this.item(this.current) : undefined;
    if (h?.status === 'logged') return;
    this.form.follow({ freqKhz: b.freqKhz, mode: b.mode, power: b.power, date: b.date, time: b.time });
  }
}
