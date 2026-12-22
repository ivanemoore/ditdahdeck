// Undo for log changes: a short stack of snapshots taken just before each change (log a QSO, edit, delete,
// clear). QSO objects are replaced rather than changed in place, so a snapshot is a cheap copy of the array.
export interface UndoEntry<S> { label: string; at: number; before: S; note?: string }

export class UndoStack<S> {
  private items: UndoEntry<S>[] = [];
  constructor(private max = 20) {}
  push(label: string, before: S, note?: string) {
    this.items.push({ label, at: Date.now(), before, note });
    if (this.items.length > this.max) this.items.shift();
  }
  peek(): UndoEntry<S> | undefined { return this.items.at(-1); }
  pop(): UndoEntry<S> | undefined { return this.items.pop(); }
  get size() { return this.items.length; }
  clear() { this.items = []; }
}
