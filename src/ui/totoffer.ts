// The radio's own transmit time-out timer: offered once after connecting, where the radio lets DitDahDeck set it over
// CAT (the FT-710 for now). With it on, the radio stops transmitting by itself even if the computer, the phone or the
// cable fails, which no software watchdog can promise. Nothing is changed without a yes.
import type { Radio } from '../radio/types';
import { save, type Settings } from '../settings';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const WEEK = 7 * 86_400_000;

export interface TotDeps { settings: Settings; radio: () => Radio | null; connected: () => boolean; model: () => string; flash: (m: string, bad?: boolean) => void; log: (k: string, m: string) => void }

/** Ask now? Not when turned off, nor within a week of "Not now". */
export function totShouldAsk(s: Pick<Settings, 'totOffer'>, now = Date.now()): boolean {
  const o = s.totOffer;
  if (o === 'never') return false;
  return !o || typeof o !== 'number' || now - o > WEEK;
}

/** Check the radio and offer to turn its time-out timer on (when it's off). `force`: from Settings, ask regardless. */
export async function checkTot(d: TotDeps, force = false): Promise<void> {
  const r = d.radio();
  if (!r || !d.connected()) { if (force) d.flash('Connect the radio first', true); return; }
  if (!r.readTxTimeout) { if (force) d.flash('This radio\'s time-out timer can\'t be set from DitDahDeck: use the radio\'s menu', true); return; }
  if (!force && !totShouldAsk(d.settings)) return;
  const min = await r.readTxTimeout().catch(() => null);
  if (min === null) { if (force) d.flash('The radio didn\'t say what its time-out timer is set to', true); return; }
  if (min > 0 && !force) return; // already on: leave it as the operator set it
  document.querySelector('.totbar')?.remove();
  const bar = document.createElement('div');
  bar.className = 'updbar totbar';
  const now = min > 0 ? `is set to ${min} min` : 'is off';
  bar.innerHTML = `<span>Your ${esc(d.model() || 'radio')}'s own transmit time-out timer ${now}. With it on, the radio stops transmitting by itself after that long, even if DitDahDeck, the computer or the cable fails.</span>
    <button type="button" class="sm primary" data-t="3">Set 3 min</button><button type="button" class="sm" data-t="5">5 min</button><button type="button" class="sm" data-t="10">10 min</button>
    <button type="button" class="sm" data-t="later">Not now</button><button type="button" class="sm" data-t="never" title="Don't ask again (Settings → Radio can still set it)">Don't ask</button>`;
  bar.addEventListener('click', async (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-t]')?.dataset.t;
    if (!k) return;
    bar.remove();
    if (k === 'later') { d.settings.totOffer = Date.now(); save(d.settings); return; }
    if (k === 'never') { d.settings.totOffer = 'never'; save(d.settings); return; }
    const m = Number(k);
    try {
      await d.radio()!.setTxTimeout!(m);
      d.settings.totOffer = 'never'; save(d.settings); // set: no need to ask again
      d.log('info', `Set the radio's TX time-out timer to ${m} min`);
      d.flash(`The radio's time-out timer is set to ${m} minutes (in its menu: OPERATION SETTING → GENERAL → TX TIME OUT TIMER)`);
    } catch (err) { d.flash(`Couldn't set the time-out timer: ${(err as Error).message}`, true); }
  });
  document.body.append(bar);
}

/** Watch for connections and check each one once, a few seconds in (after the start-up queries). */
export function watchTot(d: TotDeps) {
  if (navigator.webdriver) return; // not in automated tests, where a bar would be in the way (Settings → Radio still checks)
  let was = false, timer: ReturnType<typeof setTimeout> | null = null;
  setInterval(() => {
    const on = d.connected();
    if (on && !was) timer = setTimeout(() => void checkTot(d), 6000);
    if (!on && timer) { clearTimeout(timer); timer = null; document.querySelector('.totbar')?.remove(); }
    was = on;
  }, 1000);
}
