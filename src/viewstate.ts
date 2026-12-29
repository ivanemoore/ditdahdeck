// What you were looking at, kept on this device so DitDahDeck comes back as you left it: the logbook's filters, the
// spot list's sort, band and search, where the map was. Saved as it changes (a crash, a forced quit or Android closing
// the app never gets to "quit"). Not synced: a phone and a computer keep their own (sync/state.ts lists what syncs).
// Settings → Display → Edit layout → Reset clears it along with the layout.
const KEY = 'ditdahdeck.view.v1';

type View = Record<string, unknown>;
let view: View = read();
function read(): View {
  try { const j = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; }
}
let timer: ReturnType<typeof setTimeout> | null = null;
function write() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; try { localStorage.setItem(KEY, JSON.stringify(view)); } catch { /* storage full or off */ } }, 300);
}
/** Save right away (the app is closing). */
export function flushView() {
  if (!timer) return;
  clearTimeout(timer); timer = null;
  try { localStorage.setItem(KEY, JSON.stringify(view)); } catch { /* storage full or off */ }
}
if (typeof window !== 'undefined') { window.addEventListener?.('pagehide', flushView); window.addEventListener?.('beforeunload', flushView); }

export function viewGet<T>(key: string, fallback: T): T {
  const v = view[key];
  return v === undefined ? fallback : (v as T);
}
export function viewSet(key: string, value: unknown) {
  if (value === undefined || value === null || value === '' || (typeof value === 'object' && !Array.isArray(value) && !Object.keys(value as object).length)) delete view[key];
  else view[key] = value;
  write();
}
/** Back to nothing remembered (Reset layout). */
export function viewReset() {
  view = {};
  if (timer) { clearTimeout(timer); timer = null; }
  try { localStorage.removeItem(KEY); } catch { /* storage off */ }
}

/**
 * Remember the inputs and selects (by id) inside `root` under `key`, and put them back now. A select whose options
 * are filled in later keeps the wanted value in data-want until an option for it appears (see takeWanted).
 */
export function keepFields(root: Element, key: string, skip: string[] = []) {
  const els = () => [...root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[id], select[id]')]
    .filter((e) => !skip.includes(e.id) && (e as HTMLInputElement).type !== 'file' && (e as HTMLInputElement).type !== 'button');
  const saved = viewGet<Record<string, string>>(key, {});
  for (const e of els()) {
    const v = saved[e.id];
    if (v === undefined) continue;
    if ((e as HTMLInputElement).type === 'checkbox') { (e as HTMLInputElement).checked = v === '1'; continue; }
    e.value = v;
    if (e instanceof HTMLSelectElement && e.value !== v) e.dataset.want = v;
  }
  const store = () => {
    const out: Record<string, string> = {};
    for (const e of els()) {
      const v = (e as HTMLInputElement).type === 'checkbox' ? ((e as HTMLInputElement).checked ? '1' : '') : e.value;
      if (v) out[e.id] = v;
    }
    viewSet(key, out);
  };
  root.addEventListener('change', store);
  root.addEventListener('input', store);
  return store;
}
/** For a select whose options were just filled in: the remembered value if it's now there, else what it had. */
export function takeWanted(sel: HTMLSelectElement, fallback: string): string {
  const w = sel.dataset.want;
  if (w !== undefined && [...sel.options].some((o) => o.value === w)) { delete sel.dataset.want; return w; }
  return fallback;
}
