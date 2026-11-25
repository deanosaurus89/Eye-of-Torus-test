// One undo/redo stack. The app stores a snapshot of the state *before* each action.
// Mesh arrays are copied only when that action changes the mesh; other steps share the same arrays.

export interface HistEntry<S> { label: string; state: S }

export interface History<S> {
  undoStack: HistEntry<S>[];
  redoStack: HistEntry<S>[];
  limit: number;
}

export function createHistory<S>(limit = 100): History<S> {
  return { undoStack: [], redoStack: [], limit: Math.max(1, limit) };
}

export function historyRecord<S>(h: History<S>, label: string, before: S): void {
  h.undoStack.push({ label, state: before });
  if (h.undoStack.length > h.limit) h.undoStack.shift();
  h.redoStack = [];
}

export function historyUndo<S>(h: History<S>, current: S): HistEntry<S> | null {
  const item = h.undoStack.pop();
  if (!item) return null;
  h.redoStack.push({ label: item.label, state: current });
  return item;
}

export function historyRedo<S>(h: History<S>, current: S): HistEntry<S> | null {
  const item = h.redoStack.pop();
  if (!item) return null;
  h.undoStack.push({ label: item.label, state: current });
  if (h.undoStack.length > h.limit) h.undoStack.shift();
  return item;
}

export function historyClear<S>(h: History<S>): void {
  h.undoStack.length = 0;
  h.redoStack.length = 0;
}

export function undoLabel<S>(h: History<S>): string | null {
  return h.undoStack.length ? h.undoStack[h.undoStack.length - 1].label : null;
}

export function redoLabel<S>(h: History<S>): string | null {
  return h.redoStack.length ? h.redoStack[h.redoStack.length - 1].label : null;
}

/** Drop the oldest undo steps until at most `maxCopies` mesh objects differ from the live mesh. */
export function trimMeshCopies<S>(h: History<S>, meshOf: (s: S) => object | null, live: object | null, maxCopies: number): void {
  const copies = () => {
    const set = new Set<object>();
    for (const e of [...h.undoStack, ...h.redoStack]) {
      const m = meshOf(e.state);
      if (m && m !== live) set.add(m);
    }
    return set.size;
  };
  while (copies() > maxCopies && h.undoStack.length) h.undoStack.shift();
}
