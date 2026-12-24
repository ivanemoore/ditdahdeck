// Logbook ⋯ → Download from QRZ, LoTW, Club Log: bring your online logbooks in as imported logs (src/net/logbooks.ts).
import { downloadClublog, downloadLotw, downloadQrz, LOGBOOK_NAMES, logbookReady, type Logbook } from '../net/logbooks';
import { addToHistory, qsoKey, type History } from '../log/history';
import type { Qso } from '../log/qso';
import type { Settings } from '../settings';

export interface PullBooksDeps {
  settings: () => Settings;
  platform: () => string;
  /** Your DitDahDeck log (QSOs already in it aren't added twice). */
  qsos: () => Qso[];
  history: () => History;
  /** After QSOs were added: redraw the logbook. */
  changed: () => void;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function openPullBooks(d: PullBooksDeps) {
  const settings = d.settings();
  const platform = d.platform();
  const qsos = d.qsos();
  const history = d.history();
  let dlg = document.getElementById('dlgPullBooks') as HTMLDialogElement | null;
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlgPullBooks'; dlg.className = 'deskdlg'; document.body.append(dlg); }
  const ready = logbookReady(settings.uploads);
  const books = Object.keys(LOGBOOK_NAMES) as Logbook[];
  dlg.innerHTML = `<form method="dialog"><h3>Download from online logbooks</h3>
    <p class="hint">Brings in the QSOs you have in these logbooks (from any app) as imported logs: they count for worked-before,
      hunting and awards, and${settings.sync.on ? ' sync to your other devices' : ' go to your other devices if you turn on sync'}. QSOs already in your DitDahDeck log or imported before aren't added twice.
      eQSL and World Radio League don't let apps download your log.</p>
    <div class="pblist">${books.map((b) => `<label class="pbrow"><span><input type="checkbox" data-book="${b}" ${ready[b] ? 'disabled' : 'checked'} /> <b>${LOGBOOK_NAMES[b]}</b></span><span class="hint" data-st="${b}">${esc(ready[b] || (b === 'qrz' ? 'Needs a QRZ subscription to download.' : ''))}</span></label>`).join('')}</div>
    <div class="row"><span class="grow hint" id="pbSum"></span><button value="cancel">Close</button><button type="button" class="primary" id="pbGo">Download</button></div></form>`;
  const go = dlg.querySelector('#pbGo') as HTMLButtonElement;
  if (platform === 'web') { go.disabled = true; (dlg.querySelector('#pbSum') as HTMLElement).textContent = 'Needs the desktop or Android app.'; }
  go.addEventListener('click', async () => {
    go.disabled = true;
    const st = (b: string, t: string) => { (dlg!.querySelector(`[data-st="${b}"]`) as HTMLElement).textContent = t; };
    const mine = new Set(qsos.map(qsoKey));
    let total = 0;
    for (const cb of dlg!.querySelectorAll<HTMLInputElement>('[data-book]:checked')) {
      const b = cb.dataset.book as Logbook;
      st(b, 'Downloading…');
      try {
        const list = b === 'qrz' ? await downloadQrz(settings.uploads.qrzKey, (n) => st(b, `Downloading… ${n} QSOs`))
          : b === 'lotw' ? await downloadLotw(settings.uploads.lotwUser, settings.uploads.lotwPassword)
            : await downloadClublog(settings.uploads, settings.myCall);
        const fresh = list.filter((q) => !mine.has(qsoKey(q)));
        const added = fresh.length ? await addToHistory(history, fresh, `${LOGBOOK_NAMES[b]} download ${new Date().toISOString().slice(0, 10)}`) : 0;
        total += added;
        st(b, `${list.length} QSOs in ${LOGBOOK_NAMES[b]}: ${added} new`);
      } catch (e) { st(b, (e as Error).message); }
    }
    d.changed();
    (dlg!.querySelector('#pbSum') as HTMLElement).textContent = `${total} new imported QSO${total === 1 ? '' : 's'}.`;
    go.disabled = false;
  });
  dlg.showModal();
}
