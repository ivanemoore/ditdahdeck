// Keyboard modes: spotting a station calling you, and the CQ / Answer / Exch / 73 texts. See docs/QA-TESTS.md.
import { CallerWatch, findCaller, kbdMacros, nearCall } from '../src/digi/caller';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };

ok(findCaller('K7STY DE KW9D K', 'K7STY')?.call === 'KW9D', 'plain caller');
ok(findCaller('k7sty k7sty de kw9d kw9d k', 'K7STY')?.call === 'KW9D', 'lower case, repeated');
ok(findCaller('K7STY DE W7RTY/P K', 'K7STY')?.call === 'W7RTY/P', 'portable call');
ok(findCaller('CQ CQ DE KW9D KW9D K', 'K7STY') === null, 'a CQ is not a call to you');
ok(findCaller('K7STY DE N0XYZ K ... K7STY DE KW9D K', 'K7STY')?.call === 'KW9D', 'the latest caller wins');
// Found in review (Dec 2026): a letter lost in the first copy put W7TY in the call box.
ok(findCaller('K7STY K7STY DE W7TY W7RTY K', 'K7STY')?.call === 'W7RTY', 'garbled first copy: the other copy wins on a tie');
ok(findCaller('W7RTY? K7STY DE W7RTY W7TY K', 'K7STY')?.call === 'W7RTY', 'garbled second copy: the copy seen most often wins');
ok(nearCall('W7TY', 'W7RTY') && !nearCall('KW9D', 'N0XYZ'), 'near calls');

{
  // Found in review (Dec 2026): after Log emptied the call box, the same caller came straight back.
  const w = new CallerWatch();
  w.add('K7STY DE KW9D KW9D K ');
  ok(w.next('K7STY', '') === 'KW9D', 'caller goes in an empty call box');
  w.add('UR 599 ');
  ok(w.next('K7STY', '') === null, 'not put back after Log empties the box');
  w.add('K7STY DE N0XYZ K ');
  ok(w.next('K7STY', '') === 'N0XYZ', 'a new caller goes in');
}
{
  const w = new CallerWatch();
  w.add('K7STY DE KW9D K ');
  ok(w.next('K7STY', 'N7BT') === null, 'a call you typed stays');
  w.add('K7STY DE KW9D K ');
  ok(w.next('K7STY', '') === 'KW9D', 'a later call from them goes in once the box is empty');
}
{
  const w = new CallerWatch();
  w.add('K7STY DE W7TY K ');
  ok(w.next('K7STY', '') === 'W7TY', 'garbled call first');
  w.add('K7STY DE W7RTY K ');
  ok(w.next('K7STY', 'W7TY') === 'W7RTY', 'a cleaner copy corrects a call we filled in');
  w.add('K7STY DE KW9D K ');
  ok(w.next('K7STY', 'W7RTY') === null, 'a different station doesn\'t replace the one being worked');
}

// Found in review (Dec 2026): with the call box empty, Answer / Exch / 73 sent "{CALL}" ("?CALL?" in RTTY and Hell).
{
  const none = kbdMacros({ myCall: 'K7STY', myName: 'Ivan Moore', myGrid: 'DM43cf', call: '' });
  ok(none.every((m) => !/[{}?]CALL/i.test(m.text)), 'no placeholder in any macro');
  ok(none.filter((m) => m.needsCall).map((m) => m.label).join() === 'Answer,Exch,73', 'Answer, Exch and 73 need their call');
  const set = kbdMacros({ myCall: 'k7sty', myName: 'Ivan Moore', myGrid: 'DM43cf', call: 'kw9d', theirName: 'Andrew' });
  ok(set.every((m) => !m.needsCall), 'with a call, all can send');
  ok(set[2].text.includes('name Ivan') && set[2].text.includes('thanks for the call Andrew') && set[2].text.startsWith('KW9D de K7STY'), 'Exch: your first name, their name, calls in capitals');
  ok(kbdMacros({ myCall: 'K7STY', call: 'KW9D' })[2].text.includes('name op'), 'no name set: "op"');
}

console.log(fail ? `${fail} FAILED` : 'All caller tests passed');
process.exit(fail ? 1 : 0);
