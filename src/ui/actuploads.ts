// Activation log files window: sending ticked Tiles on the Air activations (with their details) and uploading
// ticked PARC logs. Moved out of main.ts; main.ts passes in what it shares.
import type { ActGroup } from '../actfiles';
import type { Settings } from '../settings';
import { PARC_API_ENABLED, parcKey, parcReady, uploadParcLog } from '../net/parc';

export interface ActUploadDeps {
  settings: () => Settings;
  save: () => void;
  flash: (msg: string, bad?: boolean) => void;
  /** The activations listed in the window (index = data-pg). */
  groups: () => ActGroup[];
  version: string;
}
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const inp = (sel: string) => document.querySelector(sel) as HTMLInputElement;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const groupKey = (g: ActGroup) => `${g.sig}|${g.ref}|${g.date}`;

export function initActUploads(d: ActUploadDeps) {
  const flash = d.flash;
  const save = d.save;
  const appVersion = d.version;
  // Tiles on the Air: send tile activations (ADIF + details) with the Tiles API key.
  const tickedGroups = () => [...document.querySelectorAll<HTMLInputElement>('[data-pg]')].filter((c) => c.checked).map((c) => d.groups()[Number(c.dataset.pg)]);
  function renderTilesNote() {
    const has = d.groups().some((g) => g.sig === 'Tiles');
    ($('#potaTiles') as HTMLElement).hidden = !has;
    if (!has) return;
    const sent = d.settings().uploads.tilesSent ?? {};
    const ticked = tickedGroups().filter((g) => g.sig === 'Tiles');
    const done = ticked.filter((g) => groupKey(g) in sent).length;
    const key = d.settings().uploads.tilesKey;
    $('#potaTilesNote').textContent = !key ? 'Add your Tiles API key in Settings → Accounts → Tiles on the Air to send tile activations from here.'
      : !ticked.length ? 'Tick the tile activations to send.'
      : `${ticked.length} tile activation${ticked.length === 1 ? '' : 's'} ticked${done ? `, ${done} already sent` : ''}.`;
    ($('#btnPotaTiles') as HTMLButtonElement).disabled = !key || !ticked.length;
  }
  const dlgTiles = $('#dlgTiles') as HTMLDialogElement;
  function askTiles(g: ActGroup): Promise<'sent' | 'skip'> {
    const { tilesCounts, looksQrp, stackedWith } = tilesMod!;
    const n = tilesCounts(g.qsos);
    const st = stackedWith(g);
    const prev = d.settings().uploads.tilesSent?.[groupKey(g)];
    $('#tlHead').innerHTML = `Tile <b class="mono">${esc(g.ref)}</b> on ${g.date}: ${n.qso} contact${n.qso === 1 ? '' : 's'}${n.ft8 ? ` + ${n.ft8} FT8/FT4` : ''}.${prev !== undefined ? ' <span class="warn">Already sent once; sending again makes a second activation.</span>' : ''}`;
    $('#tlStack').textContent = st.types.length > 1 ? `Stacked with: ${st.types.filter((t) => t !== 'Tile').join(', ')}${st.pota.length ? ` (${st.pota.join(', ')})` : ''}${st.sota.length ? ` (${st.sota.join(', ')})` : ''}.` : '';
    for (const id of ['tlDist', 'tlElev', 'tlCarry', 'tlNotes']) inp(`#${id}`).value = '';
    for (const id of ['tlPets', 'tlKids', 'tlAdaptive', 'tlWinlink', 'tlAprs', 'tlVarac']) inp(`#${id}`).checked = false;
    inp('#tlQrp').checked = looksQrp(g.qsos);
    inp('#tlPublic').checked = true;
    $('#tlMsg').textContent = '';
    const btn = $('#btnTlSend') as HTMLButtonElement;
    btn.disabled = false; btn.textContent = 'Send';
    return new Promise((resolve) => {
      let sent = false;
      const num = (id: string) => { const v = parseFloat(inp(`#${id}`).value); return v > 0 ? v : undefined; };
      const send = async () => {
        btn.disabled = true; btn.textContent = 'Sending…';
        const r = await tilesMod!.sendTilesActivation(d.settings().uploads.tilesKey ?? '', g, d.settings().myCall, appVersion, {
          distance: num('tlDist'), elevation: num('tlElev'), carry: num('tlCarry'),
          qrp: inp('#tlQrp').checked, pets: inp('#tlPets').checked, kids: inp('#tlKids').checked, adaptive: inp('#tlAdaptive').checked,
          winlink: inp('#tlWinlink').checked, aprs: inp('#tlAprs').checked, varac: inp('#tlVarac').checked,
          isPublic: inp('#tlPublic').checked, notes: inp('#tlNotes').value,
        });
        if (r.ok) {
          d.settings().uploads.tilesSent = { ...(d.settings().uploads.tilesSent ?? {}), [groupKey(g)]: r.points ?? null };
          save();
          sent = true; flash(`${g.ref}: ${r.message}`); dlgTiles.close();
        } else {
          $('#tlMsg').textContent = r.network ? `Couldn't reach Tiles: ${r.message}` : r.message;
          btn.disabled = false; btn.textContent = 'Try again';
        }
      };
      btn.onclick = () => void send();
      dlgTiles.addEventListener('close', () => { btn.onclick = null; resolve(sent ? 'sent' : 'skip'); }, { once: true });
      dlgTiles.showModal();
    });
  }
  let tilesMod: typeof import('../net/tiles') | null = null;
  $('#btnPotaTiles').addEventListener('click', async () => {
    tilesMod ??= await import('../net/tiles');
    const list = tickedGroups().filter((g) => g.sig === 'Tiles');
    let n = 0;
    for (const g of list) if (await askTiles(g) === 'sent') n++;
    renderTilesNote();
    if (list.length > 1) flash(`Sent ${n} of ${list.length} tile activations to Tiles`);
  });

  // PARC Community: upload ticked PARC activations' ADIF logs.
  function renderParcNote() {
    const has = d.groups().some((g) => g.sig === 'PARC');
    ($('#potaParc') as HTMLElement).hidden = !has;
    if (!has) return;
    const ready = parcReady(d.settings().spotting.parcKey);
    const ticked = tickedGroups().filter((g) => g.sig === 'PARC');
    const sent = d.settings().uploads.parcSent ?? {};
    const done = ticked.filter((g) => groupKey(g) in sent).length;
    if (!PARC_API_ENABLED) {
      $('#potaParcNote').textContent = 'Uploading to PARC from DitDahDeck isn\'t available yet: save the PARC files above and upload them at parc-community.com.';
      ($('#btnPotaParc') as HTMLElement).hidden = true;
      return;
    }
    $('#potaParcNote').textContent = !ready ? 'Add your PARC API key in Settings → Accounts → Spotting services (PARC issues personal keys: parc-community.com/developers), or save the file and upload it on parc-community.com.'
      : !ticked.length ? 'Tick the PARC activations to upload.'
      : `${ticked.length} PARC log${ticked.length === 1 ? '' : 's'} ticked${done ? `, ${done} already uploaded` : ''}.`;
    ($('#btnPotaParc') as HTMLButtonElement).disabled = !ready || !ticked.length;
  }
  $('#btnPotaParc').addEventListener('click', async () => {
    const b = $('#btnPotaParc') as HTMLButtonElement;
    const list = tickedGroups().filter((g) => g.sig === 'PARC');
    const sent = d.settings().uploads.parcSent ?? {};
    const again = list.filter((g) => groupKey(g) in sent);
    if (again.length && !confirm(`${again.map((g) => `${g.ref} ${g.date}`).join(', ')} ${again.length === 1 ? 'was' : 'were'} already uploaded. Upload ${again.length === 1 ? 'it' : 'them'} again?`)) return;
    b.disabled = true; b.textContent = 'Uploading…';
    const msgs: string[] = [];
    for (const g of list) {
      const r = await uploadParcLog(parcKey(d.settings().spotting.parcKey), g, d.settings().myCall, appVersion);
      if (r.ok) d.settings().uploads.parcSent = { ...(d.settings().uploads.parcSent ?? {}), [groupKey(g)]: Date.now() };
      msgs.push(`${g.ref}: ${r.message}`);
    }
    save();
    b.textContent = 'Upload ticked PARC logs';
    renderParcNote();
    $('#potaParcNote').textContent = msgs.join(' · ');
    flash(msgs.join(' · '), msgs.some((m) => !/Uploaded/.test(m)));
  });
  return { renderNotes() { renderTilesNote(); renderParcNote(); } };
}
