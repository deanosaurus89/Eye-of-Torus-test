// One undo restores the previous step with its measured geometry still attached.
import { describe, expect, it } from 'vitest';
import { asNode } from '../src/core/featuremodel';
import { createHistory, historyRecord, historyRedo, historyUndo } from '../src/core/history';

interface Doc { features: any[]; controls: string[] }

function feature(id: number, name: string, z: number) {
  return asNode({
    id, name, type: 'Ebene', color: 1,
    measured: { type: 'Ebene', center: [0, 0, z], normal: [0, 0, 1], rms: 0, form: 0.01, maxPos: 0.01, maxNeg: -0.01, n: 3 },
    pointCount: 3, method: 'Klick', indices: new Uint32Array([id, id + 1, id + 2]),
    fp: { k: 0, nf: { on: false, angleDeg: 20, maxPct: 100 }, maxAngleDeg: 20, radius: 0, aux: 'auto' },
  });
}

/** Same path as a history snapshot: structured clone drops the non-enumerable accessors. */
function capture(doc: Doc): Doc {
  return structuredClone(doc);
}

function revive(doc: Doc): Doc {
  doc.features = doc.features.map((f) => asNode(f));
  return doc;
}

describe('undo restores one step', () => {
  it('keeps measured geometry on earlier features after a structured clone', () => {
    const live = feature(1, 'Plane 1', 4);
    const snap = capture({ features: [live], controls: [] });
    expect(snap.features[0].measured).toBeUndefined();
    expect(snap.features[0].ist.fit.center[2]).toBe(4);
    const back = revive(snap).features[0];
    expect(back.measured.center[2]).toBe(4);
    expect(back.indices.length).toBe(3);
    expect(back.pointCount).toBe(3);
    back.name = 'changed';
    back.measured.center[2] = 99;
    expect(live.name).toBe('Plane 1');
    expect(live.measured.center[2]).toBe(4);
  });

  it('undo and redo walk one user action at a time', () => {
    const h = createHistory<Doc>(100);
    let now: Doc = { features: [], controls: [] };
    const step = (label: string, apply: () => void) => {
      historyRecord(h, label, capture(now));
      apply();
    };
    step('Create Plane 1', () => { now = { features: [feature(1, 'Plane 1', 1)], controls: [] }; });
    step('Create Plane 2', () => { now = { features: [feature(1, 'Plane 1', 1), feature(2, 'Plane 2', 2)], controls: [] }; });
    step('Add Form', () => { now = { ...now, controls: ['Form'] }; });
    step('Rename Plane 2', () => { now = { features: [feature(1, 'Plane 1', 1), feature(2, 'Side', 2)], controls: ['Form'] }; });
    const seen: string[][] = [];
    while (h.undoStack.length) {
      now = revive(historyUndo(h, capture(now))!.state);
      seen.push(now.features.map((f) => `${f.name}:${f.measured.center[2]}`) .concat(now.controls));
      now.features.forEach((f) => { f.measured.center[0] = 50; });
    }
    expect(seen).toEqual([
      ['Plane 1:1', 'Plane 2:2', 'Form'],
      ['Plane 1:1', 'Plane 2:2'],
      ['Plane 1:1'],
      [],
    ]);
    expect(h.undoStack).toEqual([]);
    const redone: string[][] = [];
    while (h.redoStack.length) {
      now = revive(historyRedo(h, capture(now))!.state);
      redone.push(now.features.map((f) => `${f.name}:${f.measured.center[2]}`).concat(now.controls));
    }
    expect(redone).toEqual([
      ['Plane 1:1'],
      ['Plane 1:1', 'Plane 2:2'],
      ['Plane 1:1', 'Plane 2:2', 'Form'],
      ['Plane 1:1', 'Side:2', 'Form'],
    ]);
  });
});
