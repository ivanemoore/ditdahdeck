// "Save map for offline" (a scheduled activation or a trip) and the list of saved areas in Settings.
import { webglOk } from '../basemap';
import { deleteArea, downloadArea, planTiles, savedAreas, splitParts, type SavedArea } from '../offlinemaps';

type LatLon = { lat: number; lon: number };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const mb = (b: number) => `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`;
/** Rough size before downloading: detailed vector tiles average about 50 kB around towns and parks. */
const estimate = (tiles: number) => mb(tiles * 50_000 + 600_000);

export interface OfflineDeps { customTiles: () => string; flash: (msg: string, err?: boolean) => void; android: boolean; /** After an area is saved. */ onSaved?: () => void }

/** Why an area can't be saved here, or '' if it can. */
export function cantSave(d: OfflineDeps): string {
  if (d.customTiles()) return 'Saving maps ahead works with the standard map (OpenFreeMap). Settings → Display → Map has a custom tile server set, and areas aren\'t downloaded from other servers.';
  if (!webglOk()) return 'This device can\'t draw the standard map (no WebGL), so areas can\'t be saved ahead. Places you view are still kept.';
  return '';
}

/** Open the save window for places (full detail around each, about 8 km each way) and an optional route. */
export function saveOffline(d: OfflineDeps, name: string, places: LatLon[], until?: Date, route: LatLon[] = []) {
  const why = cantSave(d);
  if (why) { d.flash(why, true); return; }
  if (!places.length && !route.length) { d.flash('Nothing to save: pick a place first', true); return; }
  const parts = splitParts(planTiles(places, route));
  const dlg = document.createElement('dialog');
  dlg.className = 'deskdlg offdlg';
  const n = parts.length;
  dlg.innerHTML = `<form method="dialog">
    <h3>Save map for offline: ${esc(name)}</h3>
    <p>Downloads the map in detail about 8 km around ${places.length > 1 ? `each of the ${places.length} stops` : 'this place'}, so it works without phone signal.${d.android ? ' Wi-Fi is best.' : ''}</p>
    ${n > 1 ? `<p class="hint">This trip is big, so it's in ${n} parts (OpenFreeMap allows up to 3,000 tiles or 50 MB in one download). Download each part.</p>` : ''}
    <div class="offparts">${parts.map((p, i) => `<div class="row offpart" data-i="${i}">
      <span class="grow">${n > 1 ? `Part ${i + 1} of ${n}: ` : ''}${p.length} tiles, about ${estimate(p.length)}</span>
      <progress max="1" value="0" hidden></progress>
      <button type="button" class="sm primary" data-dl="${i}">Download</button></div>`).join('')}</div>
    <p class="hint">${until ? `Kept until a week after ${until.toLocaleDateString()}, then deleted. ` : ''}Saved maps are listed in Settings → Advanced → Offline (field) use. Maps © OpenStreetMap contributors, served by OpenFreeMap.</p>
    <div class="row"><span class="grow"></span><button value="close">Close</button></div></form>`;
  document.body.append(dlg);
  let ctl: AbortController | null = null;
  dlg.addEventListener('close', () => { ctl?.abort(); dlg.remove(); }, { once: true });
  dlg.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-dl]');
    if (!b) return;
    if (b.dataset.busy) { ctl?.abort(); return; }
    if (ctl) { d.flash('One download at a time', true); return; }
    const i = Number(b.dataset.dl);
    const row = b.closest('.offpart') as HTMLElement;
    const bar = row.querySelector('progress')!;
    bar.hidden = false; b.dataset.busy = '1'; b.textContent = 'Cancel'; b.classList.remove('primary');
    ctl = new AbortController();
    try {
      const r = await downloadArea({ name, places, route, ...(until ? { until: until.getTime() } : {}), ...(n > 1 ? { part: i + 1, parts: n } : {}) }, (p) => { bar.value = p.done / p.total; }, ctl.signal);
      const label = row.querySelector('span')!;
      if (r.cancelled) { label.textContent += ' — cancelled'; b.textContent = 'Download'; b.classList.add('primary'); }
      else {
        label.textContent = `${n > 1 ? `Part ${i + 1}: ` : ''}saved, ${mb(r.bytes)}${r.failed ? ` (${r.failed} files couldn't be downloaded: try again later)` : ''}${r.tooBig ? ' — stopped at OpenFreeMap\'s 50 MB limit' : ''}`;
        b.textContent = r.failed ? 'Retry' : '✓'; b.disabled = !r.failed; if (r.failed) b.classList.add('primary');
        d.onSaved?.();
      }
    } catch (err) {
      d.flash((err as Error).message, true);
      b.textContent = 'Download'; b.classList.add('primary');
    } finally { delete b.dataset.busy; ctl = null; bar.hidden = true; }
  });
  dlg.showModal();
}

/** The Settings list of saved offline maps, with Delete. */
export function renderSavedAreas(box: HTMLElement, onChange?: () => void) {
  const list = savedAreas().sort((a, b) => b.at - a.at);
  box.innerHTML = list.length
    ? list.map((a: SavedArea) => `<div class="row offarea"><span class="grow">${esc(a.name)}${a.parts ? ` (part ${a.part} of ${a.parts})` : ''} <span class="hint">${mb(a.bytes)}${a.until ? ` · deleted after ${new Date(a.until + 7 * 86_400_000).toLocaleDateString()}` : ''}</span></span><button type="button" class="sm" data-del="${a.id}">Delete</button></div>`).join('')
    : '<p class="hint">No maps saved for offline yet. Use “Save map for offline” in a schedule or a trip.</p>';
  box.onclick = async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-del]');
    if (!b) return;
    const a = list.find((x) => x.id === b.dataset.del);
    if (!a || !confirm(`Delete the offline map “${a.name}”?`)) return;
    await deleteArea(a.id);
    renderSavedAreas(box, onChange);
    onChange?.();
  };
}
