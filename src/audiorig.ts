// Each radio remembers its own sound card. Switching from the FT-710 to the G90 (and back) moves the waterfall strip,
// the CW decoder and the Digital screen to that radio's input and output, by the device's name (ids change).
import type { AudioDevice } from './ft8/engine';

export interface RigAudio { in?: string; out?: string }
export interface RigAudioSettings {
  rig: string;
  ft8: { input: string; inputLabel?: string; output: string };
  waterfall?: { source?: string };
  audioByRig?: Record<string, RigAudio>;
}

const byLabel = (list: AudioDevice[], label?: string) => (label ? list.find((d) => d.label === label) : undefined);

/** Record the current input and output names for the current radio. */
export function rememberRigAudio(s: RigAudioSettings, inputs: AudioDevice[], outputs: AudioDevice[]): boolean {
  if (!s.rig || s.rig === 'manual') return false;
  const inL = inputs.find((d) => d.id === s.ft8.input)?.label;
  const outL = outputs.find((d) => d.id === s.ft8.output)?.label;
  if (!inL && !outL) return false;
  const was = s.audioByRig?.[s.rig];
  if (was?.in === inL && was?.out === outL) return false;
  s.audioByRig = { ...(s.audioByRig ?? {}), [s.rig]: { in: inL, out: outL } };
  return true;
}

/**
 * On connecting: use this radio's remembered sound card, or, the first time, the best guess for it (its own USB
 * sound card's name). Returns the input id when the input changed (so the open audio can move), else null.
 */
export function recallRigAudio(s: RigAudioSettings, inputs: AudioDevice[], outputs: AudioDevice[], guess: (l: AudioDevice[], rig: string) => string | undefined): { inputChanged: string | null; outputChanged: string | null } {
  const mem = s.audioByRig?.[s.rig];
  // First time with this radio: keep what's chosen, unless it's known as another radio's sound card; then guess.
  const others = Object.entries(s.audioByRig ?? {}).filter(([rig]) => rig !== s.rig).map(([, a]) => a);
  const curIn = inputs.find((d) => d.id === s.ft8.input)?.label, curOut = outputs.find((d) => d.id === s.ft8.output)?.label;
  const inIsOthers = !!curIn && others.some((a) => a.in === curIn), outIsOthers = !!curOut && others.some((a) => a.out === curOut);
  const inDev = mem?.in ? byLabel(inputs, mem.in) : inIsOthers ? inputs.find((d) => d.id === guess(inputs, s.rig) && d.label !== curIn) : undefined;
  const outDev = mem?.out ? byLabel(outputs, mem.out) : outIsOthers ? outputs.find((d) => d.id === guess(outputs, s.rig) && d.label !== curOut) : undefined;
  let inputChanged: string | null = null, outputChanged: string | null = null;
  if (inDev && inDev.id !== s.ft8.input) {
    s.ft8.input = inDev.id; s.ft8.inputLabel = inDev.label;
    if (s.waterfall) s.waterfall.source = inDev.id;
    inputChanged = inDev.id;
  }
  if (outDev && outDev.id !== s.ft8.output) { s.ft8.output = outDev.id; outputChanged = outDev.id; }
  return { inputChanged, outputChanged };
}
