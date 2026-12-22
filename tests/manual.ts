// "Other radio (no CAT)": caps from its settings, frequency/mode kept here, no PTT; VHF/UHF bands.
import { ManualRadio } from '../src/radio/manual';
import { bandOf } from '../src/bands';
import { bandName } from '../src/actfiles';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
(async () => {
  let saved = 0;
  const r = new ManualRadio({ name: 'UV-K5', bands: ['2', '70c'], modes: ['FM'], maxW: 5 }, (hz) => { saved = hz; });
  await r.connect();
  ok(r.state.connected && r.state.model === 'UV-K5' && r.state.freqHz === 146_520_000 && r.state.mode === 'FM', 'starts on 146.520 FM');
  ok(r.caps.bands!.join() === '2,70c' && r.caps.modes.join() === 'FM' && r.caps.maxPowerW === 5, 'caps from its settings');
  await r.setFrequency(446_000_000);
  ok(r.state.freqHz === 446_000_000 && saved === 446_000_000, 'frequency kept and remembered');
  let threw = false; try { await r.setPtt(true); } catch { threw = true; }
  ok(threw, 'no PTT');
  ok(bandOf(146_520_000)?.name === '2' && bandName(446_000_000) === '70cm' && bandName(223_500_000) === '1.25m', 'VHF/UHF bands with ADIF names');
  if (failed) process.exit(1);
  console.log('All generic radio tests passed');
})();
