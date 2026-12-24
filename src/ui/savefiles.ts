// Saving files: one goes straight out; several get a window to check their names first, then (Mac) one folder for all.
import { isAndroid, shareFiles } from '../android';
import { nameProblems, uniqueNames } from '../filenames';
import { platform } from '../platform';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Before saving several files at once: one row per file with its name to check or change. Names that clash, are
 *  empty or have characters the phone or computer can't save are shown in red, and Save waits until they're fixed. */
/** What a file is, shown above its name in the review (an activation's programme, reference, park, day and QSOs). */
export interface FileAbout { sig: string; ref: string; name?: string; date?: string; qsos?: number; how?: string }
export type SaveFile = { name: string; text: string; about?: FileAbout };
export function reviewFileNames(files: SaveFile[]): Promise<SaveFile[] | null> {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'fnreview';
    const start = uniqueNames(files.map((f) => f.name));
    const changed = start.some((n, i) => n !== files[i].name);
    dlg.innerHTML = `<form method="dialog">
      <h3>Save ${files.length} files</h3>
      <p class="hint">Check the file names${changed ? ' (two had the same name, so one got a number added)' : ''}. ${platform === 'electron' ? 'Next you choose the folder they all go in.' : isAndroid() ? 'Next the share sheet opens.' : 'They go to your downloads.'}</p>
      <div class="fnlist">${start.map((n, i) => { const a = files[i].about; return `<label class="fnrow">${a ? `<span class="fnabout"><b class="pill">${esc(a.sig)}</b> <b class="mono">${esc(a.ref)}</b>${a.name ? ` <span>${esc(a.name)}</span>` : ''}${a.date ? ` <span class="mono dim">${esc(a.date)}</span>` : ''}${a.qsos != null ? ` <span class="dim">${a.qsos} QSO${a.qsos === 1 ? '' : 's'}</span>` : ''}${a.how ? `<span class="hint fnhow">Upload: ${esc(a.how)}</span>` : ''}</span>` : ''}<input data-i="${i}" value="${esc(n)}" spellcheck="false" autocomplete="off" aria-label="File name${a ? ` for ${esc(a.sig)} ${esc(a.ref)}` : ''}" /><span class="fnerr" data-e="${i}"></span></label>`; }).join('')}</div>
      <div class="row"><span class="grow hint" id="fnSum"></span><button value="cancel">Cancel</button><button type="button" class="primary" id="fnSave">Save</button></div>
    </form>`;
    document.body.append(dlg);
    const inputs = [...dlg.querySelectorAll<HTMLInputElement>('input[data-i]')];
    const check = () => {
      const probs = nameProblems(inputs.map((x) => x.value));
      probs.forEach((p, i) => { inputs[i].classList.toggle('bad', !!p); (dlg.querySelector(`[data-e="${i}"]`) as HTMLElement).textContent = p; });
      const n = probs.filter(Boolean).length;
      (dlg.querySelector('#fnSave') as HTMLButtonElement).disabled = n > 0;
      (dlg.querySelector('#fnSum') as HTMLElement).textContent = n ? `${n} name${n > 1 ? 's' : ''} to fix` : '';
      return n === 0;
    };
    inputs.forEach((x) => x.addEventListener('input', check));
    let done = false;
    const finish = (v: SaveFile[] | null) => { if (done) return; done = true; dlg.close(); dlg.remove(); resolve(v); };
    dlg.querySelector('#fnSave')!.addEventListener('click', () => { if (check()) finish(files.map((f, i) => ({ name: inputs[i].value.trim(), text: f.text }))); });
    dlg.addEventListener('close', () => finish(null));
    dlg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); (dlg.querySelector('#fnSave') as HTMLButtonElement).click(); } });
    check();
    dlg.showModal();
  });
}

export async function saveFiles(files: SaveFile[], flash: (msg: string, warn?: boolean) => void) {
  if (files.length > 1) {
    const ok = await reviewFileNames(files);
    if (!ok) return;
    files = ok;
  }
  files = files.map((f) => ({ name: f.name, text: f.text }));
  if (isAndroid()) { try { await shareFiles(files); } catch (e) { flash((e as Error).message, true); } return; }
  const nat = window.ditdahdeckNative;
  if (files.length > 1 && nat?.saveFilesTo) {
    try {
      const r = await nat.saveFilesTo(files);
      if (r.dir) flash(`Saved ${r.written.length} files in ${r.dir}`);
    } catch (e) { flash(`Couldn't save the files: ${(e as Error).message}`, true); }
    return;
  }
  const objs = files.map((f) => new File([f.text], f.name, { type: 'text/plain' }));
  try { if (navigator.canShare?.({ files: objs })) { await navigator.share({ files: objs, title: files.length === 1 ? files[0].name : `${files.length} files` }); return; } } catch { /* fall back */ }
  for (const f of objs) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    await new Promise((r) => setTimeout(r, 300));
  }
}
