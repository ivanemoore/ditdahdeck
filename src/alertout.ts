// Which output the alert sounds play on. With a radio plugged in by USB, the computer's default output can become the
// radio's sound card (macOS often switches to it): the chime then goes to the radio, silent here, or on the air with VOX.
// "Automatic" keeps them on the computer's own speakers or headphones in that case.
export interface OutDev { id: string; label: string }

const RADIO_LIKE = /usb audio codec|\bcodec\b|usb pnp|pnp sound|digirig|qmx|c-media|usb audio device|ft-?\d{3}|ic-?\d{3,4}|signalink|rigblaster|truSDX/i;

/** Is this output the radio's sound card? `radioId`/`radioLabel`: the output the digital modes use, if known. */
export function isRadioOutput(d: OutDev, radioId?: string, radioLabel?: string): boolean {
  if (radioId && d.id === radioId) return true;
  const name = d.label.replace(/^(default|communications)\s*-\s*/i, '');
  if (radioLabel && name.includes(radioLabel.replace(/^(default|communications)\s*-\s*/i, ''))) return true;
  return RADIO_LIKE.test(name);
}

/**
 * The deviceId to play alerts on (undefined = the system default). `choice`: 'auto', '' (system default) or a deviceId.
 */
export function chooseAlertOutput(outputs: OutDev[], choice: string | undefined, radioId?: string): string | undefined {
  if (choice === '') return undefined;
  // A chosen output that isn't here (unplugged, or the choice came from another device): as Automatic.
  if (choice && choice !== 'auto' && outputs.some((o) => o.id === choice)) return choice;
  const radio = outputs.find((o) => o.id === radioId);
  const def = outputs.find((o) => o.id === 'default') ?? outputs[0];
  if (!def || !isRadioOutput(def, radioId, radio?.label)) return undefined;
  const real = outputs.filter((o) => o.id !== 'default' && o.id !== 'communications' && !isRadioOutput(o, radioId, radio?.label));
  return (real.find((o) => /speaker|built-?in|headphone|macbook|imac|airpods|display audio/i.test(o.label)) ?? real[0])?.id;
}
