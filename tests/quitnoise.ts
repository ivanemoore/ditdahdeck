// Quitting isn't an error, and errors say what they're about (Dec 2026 diagnostics): inputs ending while DitDahDeck
// closes aren't reported ("Audio input ended by the system" / "Radio audio went away" were left in the error list and
// shown on the next start); a Yaesu "?;" names the command it rejected ("Radio rejected command" didn't say which).
import assert from 'node:assert/strict';

const handlers: Record<string, (() => void)[]> = {};
(globalThis as Record<string, unknown>).window = { addEventListener: (ev: string, f: () => void) => { (handlers[ev] ??= []).push(f); } };
const ar = await import('../src/audiorate');
let said = 0;
ar.afterInputEnded(() => said++);
await new Promise((r) => setTimeout(r, 600));
assert.equal(said, 1, 'an input that ends while DitDahDeck runs is reported (half a second later)');
ar.afterInputEnded(() => said++);
for (const f of handlers.beforeunload ?? []) f(); // quitting meanwhile
await new Promise((r) => setTimeout(r, 600));
ar.afterInputEnded(() => said++);
await new Promise((r) => setTimeout(r, 600));
assert.equal(said, 1, 'inputs ending while DitDahDeck quits are not reported');

const src = (await import('node:fs')).readFileSync('src/radio/yaesu-ascii.ts', 'utf8');
assert.match(src, /new Error\(`Radio rejected \$\{p\.cmd\}`\)/, 'a rejected command is named');
const main = (await import('node:fs')).readFileSync('src/main.ts', 'utf8');
assert.match(main, /\(×\$\{n\}, since/, 'the same note over and over is one line with a count');
const desk = (await import('node:fs')).readFileSync('src/desktop.ts', 'utf8');
assert.match(desk, /if \(why === 'quit'\) markAppClosing\(\)/, 'the desktop app marks quitting before the radio closes');
assert.match(main, /if \(dir === 'err' && appClosing\) dir = 'info'/, 'nothing logged while quitting counts as an error (radio connection lost, radio disconnected)');
console.log('PASS  quitting leaves no errors; rejected commands are named; repeats are folded');
process.exit(0);
