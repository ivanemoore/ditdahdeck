// Rig ▾ → Check controls (radio/controlcheck.ts) and each radio's own sound card (audiorig.ts).
import { checkable, reportText, reportUrl, testValue, valueText } from '../src/radio/controlcheck';
import { recallRigAudio, rememberRigAudio, type RigAudioSettings } from '../src/audiorig';
import { guessRadioDevice } from '../src/ft8/engine';
import type { RigControl } from '../src/radio/types';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };

const tog: RigControl = { id: 'nb', label: 'NB', kind: 'toggle', group: 'Noise' };
const sel: RigControl = { id: 'sql', label: 'Squelch', kind: 'select', group: 'Receive', options: [{ v: 0, label: 'Off' }, { v: 1, label: 'S1' }, { v: 2, label: 'S2' }] };
const rng: RigControl = { id: 'pitch', label: 'Tone', kind: 'range', group: 'CW', min: 500, max: 1100, step: 10, unit: 'Hz' };
const btn: RigControl = { id: 'clarclr', label: 'Clear', kind: 'button', group: 'Transmit' };
ok(testValue(tog, 0) === 1 && testValue(tog, 1) === 0 && testValue(tog, undefined) === 1, 'toggle: the other state');
ok(testValue(sel, 0) === 1 && testValue(sel, 2) === 0 && testValue(sel, undefined) === 1, 'select: the next option');
ok(testValue(rng, 600) === 950 && testValue(rng, 1000) === 650, 'range: well away from where it is');
ok(checkable([tog, btn, sel]).length === 2, 'one-shot buttons are not checked');
ok(valueText(tog, 1) === 'on' && valueText(sel, 2) === 'S2' && valueText(rng, 750) === '750 Hz' && valueText(rng, undefined) === 'unknown', 'value text');
const text = reportText('Xiegu G90', 'USB', [
  { id: 'nb', label: 'NB', group: 'Noise', tried: 'on', answer: 'yes' },
  { id: 'split', label: 'Split', group: 'Transmit', tried: 'on', answer: 'no' },
  { id: 'x', label: 'Notch', group: 'Filter', tried: 'on', answer: 'refused', note: 'Radio refused CI-V 16 41' },
], '1.0.0-beta.4');
ok(text.includes('Split (set on): radio said OK but did not change') && text.includes('Notch (set on): radio refused (Radio refused') && text.includes("2 controls didn't work"), 'report text');
const url = new URL(reportUrl('https://github.com/x/y/issues/new?template=radio_report.yml', 'Xiegu G90', text));
ok(url.searchParams.get('template') === 'radio_report.yml' && url.searchParams.get('radio') === 'Xiegu G90' && url.searchParams.get('notes') === text, 'report form filled in');

// ---- Each radio's own sound card ----
const ins = [{ id: 'mac', label: 'MacBook Air Microphone' }, { id: 'dr', label: 'USB Audio Device' }, { id: 'cod', label: 'USB Audio CODEC' }];
const outs = [{ id: 'spk', label: 'MacBook Air Speakers' }, { id: 'dro', label: 'USB Audio Device' }, { id: 'codo', label: 'USB Audio CODEC' }];
const s: RigAudioSettings = { rig: 'g90', ft8: { input: 'dr', output: 'dro' }, waterfall: { source: 'dr' } };
let r = recallRigAudio(s, ins, outs, guessRadioDevice);
ok(!r.inputChanged && !r.outputChanged, 'first radio, first time: keeps what is chosen');
ok(rememberRigAudio(s, ins, outs) && s.audioByRig!.g90.in === 'USB Audio Device', 'G90 remembers the Digirig');
s.rig = 'ft710';
r = recallRigAudio(s, ins, outs, guessRadioDevice);
ok(r.inputChanged === 'cod' && s.ft8.input === 'cod' && s.ft8.output === 'codo' && s.waterfall!.source === 'cod', 'FT-710 first time: the G90\'s card is known, so it guesses its own CODEC');
rememberRigAudio(s, ins, outs);
s.rig = 'g90';
r = recallRigAudio(s, ins, outs, guessRadioDevice);
ok(r.inputChanged === 'dr' && s.ft8.input === 'dr' && s.ft8.output === 'dro', 'back to the G90: its remembered card');
s.rig = 'ft710';
r = recallRigAudio(s, [ins[0], ins[1]], outs, guessRadioDevice);
ok(!r.inputChanged && s.ft8.input === 'dr', 'FT-710 card unplugged: nothing changes');
const t: RigAudioSettings = { rig: 'ft710', ft8: { input: 'mac', output: 'spk' }, audioByRig: {} };
r = recallRigAudio(t, ins, outs, guessRadioDevice);
ok(!r.inputChanged, 'first time, chosen card not another radio\'s: left alone (a SignaLink or similar stays)');

console.log(fail ? `\n${fail} failed` : '\nAll control check / radio sound card tests passed');
process.exit(fail ? 1 : 0);
