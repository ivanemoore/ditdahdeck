import { setAsideKeys } from './storecheck';
// Diagnostics: errors kept on this device (never sent anywhere), and a report file for bug reports that leaves
// out passwords, keys and email addresses.

const KEY = 'ditdahdeck.errors.v1';
const MAX = 200;

export interface ErrEntry { t: string; where: string; msg: string; stack?: string }

export function loadErrors(): ErrEntry[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function noteError(where: string, msg: string, stack?: string) {
  try {
    const list = loadErrors();
    // A burst of the same (a radio switched off: "No answer to IF;" between audio notes) is kept once a minute.
    if (list.slice(-6).some((e) => e.msg === msg && e.where === where && Date.now() - Date.parse(e.t) < 60_000)) return;
    list.push({ t: new Date().toISOString(), where, msg: String(msg).slice(0, 500), stack: stack?.split('\n').slice(0, 8).join('\n') });
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch { /* storage full or unavailable: nothing to do */ }
}
/** Told about each uncaught error as it happens (the error-report offer listens). */
const listeners = new Set<(e: ErrEntry) => void>();
export const onAppError = (f: (e: ErrEntry) => void) => { listeners.add(f); return () => listeners.delete(f); };
/** Errors that aren't DitDahDeck's fault: lost networks, browser noise. */
export const isNoise = (msg: string) => /ResizeObserver loop|^Script error\.?$|Failed to fetch|NetworkError|Load failed|network|AbortError|aborted|timed? ?out|offline/i.test(msg);
/** Browser notices that are not errors at all. */
export const isBrowserNotice = (msg: string) => /ResizeObserver loop/i.test(msg);
/** Paths that name the user (/Users/ivan/…, C:\Users\ivan\…) shortened to ~. */
export const scrubPaths = (s: string) => s.replace(/\/(Users|home)\/[^/\s]+/g, '~').replace(/[A-Za-z]:\\Users\\[^\\\s]+/g, '~');
/** A new GitHub issue with the error filled in: the user reads it and presses Submit there (nothing is sent by itself). */
export function issueUrl(e: ErrEntry, version: string, platform: string): string {
  const body = [
    'What were you doing when it happened?', '', '', '---',
    `DitDahDeck ${version} · ${platform}`, `Error (${e.where}) at ${e.t}:`, '```', scrubPaths(`${e.msg}${e.stack ? `\n${e.stack}` : ''}`).slice(0, 3000), '```',
  ].join('\n');
  const m = e.msg.replace(/^Uncaught\s+/, '').slice(0, 80);
  return `https://github.com/ivanemoore/ditdahdeck/issues/new?title=${encodeURIComponent(/^\w*Error\b/.test(m) ? m : `Error: ${m}`)}&body=${encodeURIComponent(body)}`;
}
export function clearErrors() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }

/** Catch what the app doesn't: uncaught errors and rejected promises. */
export function captureErrors() {
  const tell = (where: string, msg: string, stack?: string) => {
    // Chromium's "ResizeObserver loop completed with undelivered notifications" is a notice that a layout settled over
    // two frames, not a fault: it filled diagnostics reports' error lists (Jan 2027), so it isn't kept.
    if (isBrowserNotice(msg)) return;
    noteError(where, msg, stack);
    if (!isNoise(msg)) for (const f of listeners) { try { f({ t: new Date().toISOString(), where, msg: String(msg).slice(0, 500), stack: stack?.split('\n').slice(0, 8).join('\n') }); } catch { /* never throw from here */ } }
  };
  window.addEventListener('error', (e) => tell('uncaught', e.message || String(e.error), (e.error as Error | undefined)?.stack));
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as Error | string | undefined;
    tell('promise', typeof r === 'string' ? r : r?.message ?? String(r), typeof r === 'object' ? r?.stack : undefined);
  });
}

const SECRET = /(key|pass|password|pwd|pin|secret|token|api|email)$/i;
/** A copy of the settings with every secret replaced by "(set)" or "(empty)". */
export function redact<T>(v: T): T {
  if (Array.isArray(v)) return v.map(redact) as T;
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      out[k] = SECRET.test(k) && (typeof x === 'string' || typeof x === 'number') ? (x === '' ? '(empty)' : '(set)') : redact(x);
    }
    return out as T;
  }
  return v;
}

export interface DiagInput {
  version: string; build?: string; platform: string; userAgent: string;
  settings: unknown; radio: unknown; audio: { inputs: string[]; outputs: string[]; notes?: string[] };
  catLog: string[]; qsoCount: number; importedCount: number;
}
export function diagReport(d: DiagInput, errors = loadErrors()): string {
  const out = [
    `DitDahDeck diagnostics — ${new Date().toISOString()}`,
    `Version ${d.version}${d.build ? ` (${d.build})` : ''} · ${d.platform} · ${d.userAgent}`,
    `Log: ${d.qsoCount} QSOs, ${d.importedCount} imported`,
    ...(setAsideKeys().length ? [`Unreadable data kept aside (localStorage keys): ${setAsideKeys().join(', ')}`] : []),
    '',
    '== Radio ==', JSON.stringify(d.radio, null, 1),
    '',
    '== Audio devices ==', `Inputs: ${d.audio.inputs.join(' | ') || '(none or no permission)'}`, `Outputs: ${d.audio.outputs.join(' | ') || '(none or no permission)'}`, ...(d.audio.notes?.length ? ['Audio notes:', ...d.audio.notes.map((n) => `  ${n}`)] : []),
    '',
    `== Errors (${errors.length}, newest last) ==`,
    ...errors.map((e) => `${e.t} [${e.where}] ${e.msg}${e.stack ? `\n    ${e.stack.replace(/\n/g, '\n    ')}` : ''}`),
    '',
    '== CAT log (newest last) ==', ...d.catLog,
    '',
    '== Settings (passwords, keys and emails removed) ==', JSON.stringify(redact(d.settings), null, 1),
  ];
  return out.join('\n') + '\n';
}
