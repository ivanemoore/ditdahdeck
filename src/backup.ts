// Automatic log backups: what to write and when. The writing itself is in ui/backup.ts (folder on the Mac,
// share sheet / download elsewhere).
import { toAdifFile, type Qso } from './log/qso';

export interface BackupSettings {
  /** Back up automatically (once a day when the log has changed, and when you press QRT). */
  auto: boolean;
  /** Folder (Mac app); '' = Documents/DitDahDeck Backups. */
  folder: string;
  /** Mac app: a second copy, e.g. in iCloud Drive, Google Drive or Dropbox ('' = off). */
  cloudFolder?: string;
  /** How many daily backups to keep. */
  keep: number;
  /** When the last backup was made (ISO), and a fingerprint of the log it saved. */
  last: string;
  lastHash: string;
  /** Remind me when the log has gone two weeks without a backup or a sync (default on). */
  remind?: boolean;
  /** "Remind me later": not before this (ISO). */
  snooze?: string;
}
export const defaultBackup = (): BackupSettings => ({ auto: true, folder: '', keep: 30, last: '', lastHash: '' });

const DAY = 24 * 3600_000;

/** A short fingerprint of the log, so an unchanged log isn't backed up again. */
export function logHash(qsos: Qso[], history: Qso[] = []): string {
  let h = 0x811c9dc5;
  const feed = (s: string) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } };
  for (const q of qsos) feed(JSON.stringify(q));
  feed('|');
  for (const q of history) feed(JSON.stringify(q));
  return `${qsos.length}.${history.length}.${(h >>> 0).toString(36)}`;
}

/** Is an automatic backup due? Once a day, and only when the log changed since the last one. */
export function backupDue(b: BackupSettings, hash: string, now = Date.now(), force = false): boolean {
  if (!b.auto) return false;
  if (hash === b.lastHash) return false;
  if (hash.startsWith('0.0.')) return false; // nothing to back up
  if (force || !b.last) return true;
  return now - Date.parse(b.last) >= DAY;
}

export const NUDGE_DAYS = 14;
/**
 * Should DitDahDeck say the log isn't safe anywhere else? When it has QSOs that changed since the last backup, and
 * neither a backup nor a sync has happened for two weeks. Returns how many days (Infinity: never), or null.
 */
export function backupNudge(b: Pick<BackupSettings, 'last' | 'lastHash' | 'remind' | 'snooze'>, hash: string, qsos: number, sync: { on: boolean; lastAt: number }, now = Date.now()): number | null {
  if (b.remind === false || !qsos || hash === b.lastHash) return null;
  if (b.snooze && now < Date.parse(b.snooze)) return null;
  const safe = Math.max(b.last ? Date.parse(b.last) : 0, sync.on ? sync.lastAt || 0 : 0);
  const days = safe ? (now - safe) / DAY : Infinity;
  return days >= NUDGE_DAYS ? days : null;
}

/** The backup files: your DitDahDeck log, and the imported QSOs (if any) as their own file. */
export function backupFiles(qsos: Qso[], history: Qso[], when = new Date()): { name: string; text: string }[] {
  const stamp = when.toISOString().slice(0, 16).replace('T', '_').replace(':', '');
  const out = [{ name: `ditdahdeck-log-${stamp}.adi`, text: toAdifFile(qsos) }];
  if (history.length) out.push({ name: `ditdahdeck-imported-${stamp}.adi`, text: toAdifFile(history) });
  return out;
}

/** How long ago, in words ("3 hours ago"). */
export function agoText(iso: string, now = Date.now()): string {
  if (!iso) return 'never';
  const m = Math.round((now - Date.parse(iso)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
  return `${Math.round(h / 24)} days ago`;
}
