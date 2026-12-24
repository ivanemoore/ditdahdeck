// Google Drive's hidden app folder: one file holds the sync copy, another the imported-log history.
// Only this app can see these files (and the user can delete them in Drive → Settings → Manage apps).
import { capPlugin, httpRequest, platform } from '../platform';
import { DRIVE_SCOPE, GOOGLE } from './config';

export interface Token { token: string; email: string }

/** An access token for the signed-in Google account; `interactive` may open a Google sign-in. */
export async function googleToken(interactive: boolean): Promise<Token> {
  if (platform === 'electron') {
    const nat = window.ditdahdeckNative;
    if (!nat?.googleToken) throw new Error('This version of the Mac app can\'t sign in to Google yet.');
    try { return await nat.googleToken(interactive, GOOGLE.desktopClientId, GOOGLE.desktopClientSecret, DRIVE_SCOPE); }
    catch (e) { throw new Error((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
  }
  if (platform === 'android') {
    const r = (await capPlugin('RigDevice').googleAuthorize({ interactive, scope: DRIVE_SCOPE })) as { token?: string; email?: string; error?: string };
    if (!r.token) throw new Error(r.error || 'Not signed in to Google');
    return { token: r.token, email: r.email ?? '' };
  }
  throw new Error('Sync needs the DitDahDeck app (Mac or Android).');
}
export async function googleSignOut() {
  if (platform === 'electron') await window.ditdahdeckNative?.googleSignOut?.();
  if (platform === 'android') { try { await capPlugin('RigDevice').googleSignOut(); } catch { /* older app */ } }
}

const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
export interface DriveFile { id: string; version: string; modifiedTime: string }

async function call(tok: string, method: 'GET' | 'POST' | 'PATCH', url: string, body?: string, type?: string) {
  const r = await httpRequest(method, url, { Authorization: `Bearer ${tok}`, Accept: 'application/json', ...(type ? { 'Content-Type': type } : {}) }, body);
  if (r.status === 401) throw new Error('Google sign-in expired');
  if (r.status >= 400) {
    let msg = `Drive error ${r.status}`;
    try { msg = JSON.parse(r.text).error?.message ?? msg; } catch { /* not JSON */ }
    throw new Error(msg);
  }
  return r.text;
}

export async function findFile(tok: string, name: string): Promise<DriveFile | null> {
  const q = encodeURIComponent(`name='${name}' and trashed=false`);
  const r = JSON.parse(await call(tok, 'GET', `${API}/files?spaces=appDataFolder&q=${q}&fields=files(id,version,modifiedTime)&orderBy=modifiedTime desc`)) as { files: DriveFile[] };
  return r.files[0] ?? null;
}
export async function fileVersion(tok: string, id: string): Promise<string> {
  return (JSON.parse(await call(tok, 'GET', `${API}/files/${id}?fields=version`)) as { version: string }).version;
}
export const readFile = (tok: string, id: string) => call(tok, 'GET', `${API}/files/${id}?alt=media`);

/** Create (in the app folder) or replace the file's contents. */
export async function writeFile(tok: string, name: string, text: string, id?: string): Promise<DriveFile> {
  if (id) return JSON.parse(await call(tok, 'PATCH', `${UP}/files/${id}?uploadType=media&fields=id,version,modifiedTime`, text, 'application/json')) as DriveFile;
  const b = `ddd${Math.random().toString(36).slice(2)}`;
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${b}--`;
  return JSON.parse(await call(tok, 'POST', `${UP}/files?uploadType=multipart&fields=id,version,modifiedTime`, body, `multipart/related; boundary=${b}`)) as DriveFile;
}

/** Earlier versions of a file (Drive keeps them for about 30 days), newest first. */
export async function listRevisions(tok: string, id: string): Promise<{ id: string; modifiedTime: string; size?: string }[]> {
  const r = JSON.parse(await call(tok, 'GET', `${API}/files/${id}/revisions?fields=revisions(id,modifiedTime,size)&pageSize=200`)) as { revisions?: { id: string; modifiedTime: string; size?: string }[] };
  return (r.revisions ?? []).reverse();
}
export const readRevision = (tok: string, id: string, rev: string) => call(tok, 'GET', `${API}/files/${id}/revisions/${rev}?alt=media`);
