// One command at a time on a radio link, with a priority lane: urgent commands (PTT, and the mode/frequency writes
// around a transmission) go ahead of every waiting read. The command already on the wire always finishes first, so an
// urgent one waits for at most one command, never for a batch of reads (the Rig panel's refresh, a control check…).

type Item = { fn: () => Promise<unknown>; resolve: (v: unknown) => void; reject: (e: unknown) => void; urgent: boolean };

export class CmdQueue {
  private q: Item[] = [];
  private running = false;

  run<T>(fn: () => Promise<T>, urgent = false): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const item: Item = { fn, resolve: resolve as (v: unknown) => void, reject, urgent };
      if (urgent) {
        // After urgent ones already waiting (they keep their order), before every ordinary one.
        const i = this.q.findIndex((x) => !x.urgent);
        if (i < 0) this.q.push(item); else this.q.splice(i, 0, item);
      } else this.q.push(item);
      void this.pump();
    });
  }

  /** Commands waiting (not counting the one on the wire). */
  get waiting() { return this.q.length; }

  private async pump() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.q.length) {
        const it = this.q.shift()!;
        try { it.resolve(await it.fn()); } catch (e) { it.reject(e); }
      }
    } finally { this.running = false; }
  }
}
