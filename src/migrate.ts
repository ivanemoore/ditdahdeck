// DitDahDeck was called RigDeck: move anything saved under the old name to the new one, once, before anything reads it.
// Imported first by main.ts. (The Mac app's data folder is moved in electron/main.cjs; the database in store.ts.)

export const OLD_PREFIX = 'rigdeck.', NEW_PREFIX = 'ditdahdeck.';

/** Copies every rigdeck.* key to ditdahdeck.* (unless that's already there), then removes the old one. Returns how many moved. */
export function migrateKeys(ls: Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>): number {
  const old: string[] = [];
  for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k?.startsWith(OLD_PREFIX)) old.push(k); }
  let moved = 0;
  for (const k of old) {
    const nk = NEW_PREFIX + k.slice(OLD_PREFIX.length);
    const v = ls.getItem(k);
    if (v == null) continue;
    try {
      if (ls.getItem(nk) == null) { ls.setItem(nk, v); moved++; }
      ls.removeItem(k);
    } catch { /* storage full: leave the old key so nothing is lost */ }
  }
  return moved;
}

try { if (typeof localStorage !== 'undefined') migrateKeys(localStorage); } catch { /* storage off */ }
