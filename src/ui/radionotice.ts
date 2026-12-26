// First connection to a radio that hasn't been confirmed on real hardware: say so once (per radio model), and ask
// for a report. Most drivers were written from the maker's documentation and Hamlib and tested against simulators.
import { openUrl } from '../android';

/** Radios confirmed on the air with DitDahDeck (and "Other radio", which has no CAT to get wrong). */
export const CONFIRMED_RADIOS = new Set(['ft710', 'g90', 'manual']);
export const RADIO_REPORT_URL = 'https://github.com/ivanemoore/ditdahdeck/issues/new?template=radio_report.yml';
const key = (rig: string) => `ditdahdeck.radioNotice.${rig}`;

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Whether to show the notice for this radio now (not confirmed, not shown before, not a simulator). */
export function needsRadioNotice(rig: string, transportLabel: string): boolean {
  if (CONFIRMED_RADIOS.has(rig) || /^Simulated/i.test(transportLabel)) return false;
  try { return !localStorage.getItem(key(rig)); } catch { return false; }
}

export function showRadioNotice(rig: string, name: string, checkControls?: () => void) {
  try { localStorage.setItem(key(rig), new Date().toISOString().slice(0, 10)); } catch { /* storage off */ }
  if (document.getElementById('radioNotice')) return;
  const bar = document.createElement('div');
  bar.id = 'radioNotice'; bar.className = 'updbar';
  bar.innerHTML = `<span>The ${esc(name)} hasn't been confirmed on real hardware with DitDahDeck yet (it was written from the manual and tested against a simulator). Please tell us what works and what doesn't. ${checkControls ? 'Check controls goes through the Rig ▾ controls with you (a few minutes) and fills in the report.' : ''}</span>${checkControls ? '<button type="button" class="sm primary" data-n="check">Check controls</button>' : ''}<button type="button" class="sm${checkControls ? '' : ' primary'}" data-n="report">Report how it went</button><button type="button" class="sm" data-n="ok">OK</button>`;
  bar.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-n]')?.dataset.n;
    if (!k) return;
    if (k === 'report') void openUrl(RADIO_REPORT_URL);
    if (k === 'check') checkControls?.();
    bar.remove();
  });
  document.body.append(bar);
}
