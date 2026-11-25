// Global undo: feature, check feature, coordinate system and mesh steps share one stack.
import { describe, expect, it } from 'vitest';
import { createHistory, historyClear, historyRecord, historyRedo, historyUndo, redoLabel, trimMeshCopies, undoLabel } from '../src/core/history';

interface World {
  features: string[];
  controls: string[];
  cs: string | null;
  mesh: Uint8Array;
}

function world(partial: Partial<World> = {}): World {
  return { features: [], controls: [], cs: null, mesh: new Uint8Array([1, 2, 3]), ...partial };
}

describe('global history', () => {
  it('undoes and redoes feature, control and coordinate-system actions, then drops redo after a new action', () => {
    const h = createHistory<World>(100);
    let now = world();
    const step = (label: string, next: World, copyMesh = false) => {
      const before: World = { ...now, features: [...now.features], controls: [...now.controls], mesh: copyMesh ? now.mesh.slice() : now.mesh };
      historyRecord(h, label, before);
      now = next;
    };
    step('Create Plane 1', world({ features: ['Plane 1'] }));
    step('Add flatness', world({ features: ['Plane 1'], controls: ['flatness'] }));
    step('Activate CS 1', world({ features: ['Plane 1'], controls: ['flatness'], cs: 'CS 1' }));
    expect(undoLabel(h)).toBe('Activate CS 1');
    now = historyUndo(h, now)!.state;
    expect(now.cs).toBeNull();
    expect(now.controls).toEqual(['flatness']);
    now = historyUndo(h, now)!.state;
    expect(now.controls).toEqual([]);
    expect(now.features).toEqual(['Plane 1']);
    now = historyUndo(h, now)!.state;
    expect(now.features).toEqual([]);
    expect(historyUndo(h, now)).toBeNull();
    now = historyRedo(h, now)!.state;
    expect(now.features).toEqual(['Plane 1']);
    now = historyRedo(h, now)!.state;
    expect(redoLabel(h)).toBe('Activate CS 1');
    step('Delete Plane 1', world());
    expect(h.redoStack).toEqual([]);
    expect(undoLabel(h)).toBe('Delete Plane 1');
    now = historyUndo(h, now)!.state;
    expect(now.features).toEqual(['Plane 1']);
  });

  it('keeps one mesh copy for ordinary steps and caps distinct mesh copies', () => {
    const h = createHistory<{ mesh: Uint8Array }>(100);
    const live = new Uint8Array([1]);
    let mesh = live;
    for (let i = 0; i < 20; i++) historyRecord(h, 'Edit feature ' + i, { mesh });
    const shared = new Set(h.undoStack.map((e) => e.state.mesh));
    expect(shared.size).toBe(1);
    expect(h.undoStack[0].state.mesh).toBe(live);
    for (let i = 0; i < 9; i++) {
      const copy = mesh.slice();
      copy[0] = i + 2;
      historyRecord(h, 'Edit mesh ' + i, { mesh: copy });
      mesh = new Uint8Array([i + 3]);
    }
    trimMeshCopies(h, (s) => s.mesh, mesh, 8);
    const copies = new Set(h.undoStack.map((e) => e.state.mesh).filter((m) => m !== mesh));
    expect(copies.size).toBeLessThanOrEqual(8);
    expect(h.undoStack.length).toBeLessThanOrEqual(100);
  });

  it('drops the oldest step past the limit and clears both stacks', () => {
    const h = createHistory<number>(3);
    historyRecord(h, 'a', 1);
    historyRecord(h, 'b', 2);
    historyRecord(h, 'c', 3);
    historyRecord(h, 'd', 4);
    expect(h.undoStack.map((e) => e.label)).toEqual(['b', 'c', 'd']);
    historyClear(h);
    expect(h.undoStack).toEqual([]);
    expect(h.redoStack).toEqual([]);
  });
});
