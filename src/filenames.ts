// Checking file names before several files are saved together.

const BAD = /[\\/:*?"<>|\u0000-\u001f]/;

/** One problem per file (empty string when the name is fine): empty, characters a Mac, Windows or Android can't
 *  save, no extension, or the same name as another file in the set (letter case ignored, as on a Mac). */
export function nameProblems(names: string[]): string[] {
  const seen = new Map<string, number>();
  names.forEach((n) => { const k = n.trim().toLowerCase(); seen.set(k, (seen.get(k) ?? 0) + 1); });
  return names.map((raw) => {
    const n = raw.trim();
    if (!n) return 'Needs a name';
    const bad = n.match(BAD);
    if (bad) return `Can't contain ${bad[0] === ' ' ? 'that character' : bad[0]}`;
    if (n.startsWith('.')) return "Can't start with a dot";
    if (!/\.[A-Za-z0-9]{1,5}$/.test(n)) return 'Needs an extension (like .adi)';
    if ((seen.get(n.toLowerCase()) ?? 0) > 1) return 'Same name as another file';
    return '';
  });
}

/** Makes repeated names unique by adding " (2)", " (3)" before the extension (so the review starts with no clashes). */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n) => {
    let out = n, k = 2;
    const dot = n.lastIndexOf('.'), stem = dot > 0 ? n.slice(0, dot) : n, ext = dot > 0 ? n.slice(dot) : '';
    while (used.has(out.toLowerCase())) out = `${stem} (${k++})${ext}`;
    used.add(out.toLowerCase());
    return out;
  });
}
