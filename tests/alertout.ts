// Alert sounds stay off the radio's USB sound card when it has become the computer's default output.
import assert from 'node:assert/strict';
import { chooseAlertOutput, isRadioOutput } from '../src/alertout';

let fails = 0;
const t = (n: string, f: () => void) => { try { f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };

const mac = [
  { id: 'default', label: 'Default - USB Audio CODEC' },
  { id: 'codec1', label: 'USB Audio CODEC' },
  { id: 'spk', label: 'MacBook Air Speakers' },
];
t('the FT-710 codec is the radio', () => { assert.ok(isRadioOutput(mac[1])); assert.ok(isRadioOutput(mac[0])); assert.ok(!isRadioOutput(mac[2])); });
t('radio as the default output: alerts go to the MacBook speakers', () => assert.equal(chooseAlertOutput(mac, 'auto', undefined), 'spk'));
t('the same when Automatic was never chosen (older settings)', () => assert.equal(chooseAlertOutput(mac, undefined), 'spk'));
t('speakers as the default output: the system default is used', () => {
  assert.equal(chooseAlertOutput([{ id: 'default', label: 'Default - MacBook Air Speakers' }, ...mac.slice(1)], 'auto'), undefined);
});
t('the digital modes\' chosen output counts as the radio even with a plain name', () => {
  const l = [{ id: 'default', label: 'Default - Speakers (2- Audio)' }, { id: 'x', label: 'Speakers (2- Audio)' }, { id: 'hp', label: 'Headphones' }];
  assert.equal(chooseAlertOutput(l, 'auto', 'x'), 'hp');
});
t('"System default" and a chosen output are kept', () => {
  assert.equal(chooseAlertOutput(mac, ''), undefined);
  assert.equal(chooseAlertOutput(mac, 'codec1'), 'codec1');
});
t('a chosen output that isn\'t here (unplugged, or from another device) works like Automatic', () => assert.equal(chooseAlertOutput(mac, 'gone'), 'spk'));
t('only the radio plugged in: nothing better, system default', () => assert.equal(chooseAlertOutput(mac.slice(0, 2), 'auto'), undefined));
console.log(fails ? `${fails} FAILED` : 'All alert output tests passed');
process.exit(fails ? 1 : 0);
