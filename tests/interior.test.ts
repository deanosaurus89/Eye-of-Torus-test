import { describe, expect, it } from 'vitest';
import { fitType } from '../src/core/fit';
import { evaluate, type Control, type Feature } from '../src/core/features';
import {
  acceptHit, axisSection, boxSection, frontFacing, keepPoint, sectionPlanes, viewSection,
} from '../src/core/section';
import type { Vec3 as V } from '../src/core/linalg';

const box = { min: [-10, -10, -10] as V, max: [10, 10, 10] as V };
const down: V = [0, 0, -1];

describe('2026.0.69 interior view', () => {
  it('A1 hides the near wall of an inward room and restores it', () => {
    // Camera on +Z, looking toward −Z. Inward normals: the near cap points away from the camera.
    const nearN: V = [0, 0, -1], farN: V = [0, 0, 1];
    const near: V = [0, 0, 10], far: V = [0, 0, -10];
    expect(frontFacing(nearN, down)).toBe(false);
    expect(frontFacing(farN, down)).toBe(true);
    const hits = [
      { normal: nearN, point: near },
      { normal: farN, point: far },
    ];
    const first = (hide: boolean) => hits.find((h) => acceptHit(h.normal, down, h.point, [], hide));
    expect(first(true)?.point).toEqual(far);
    expect(first(false)?.point).toEqual(near);
  });

  it('A2 clips a closed mesh from either normal direction, and flip and reset swap the kept side', () => {
    const neg = axisSection(box, 2, 0.5, true);
    const pos = axisSection(box, 2, 0.5, false);
    // The test point is the same whether the triangle normal points in or out.
    for (const normal of [[0, 0, 1], [0, 0, -1]] as V[]) {
      expect(acceptHit(normal, down, [0, 0, 5], [neg], false)).toBe(false);
      expect(acceptHit(normal, down, [0, 0, -5], [neg], false)).toBe(true);
      expect(acceptHit(normal, down, [0, 0, 5], [pos], false)).toBe(true);
    }
    const planes = boxSection(box, [0.25, 0.25, 0.25], [0.75, 0.75, 0.75]);
    expect(planes).toHaveLength(6);
    expect(keepPoint([0, 0, 0], planes)).toBe(true);
    expect(keepPoint([0, 0, 9], planes)).toBe(false);
    expect(keepPoint([9, 0, 0], planes)).toBe(false);
    const off = sectionPlanes({ mode: 'off', axis: 'Z', flip: true, t: 0.5, viewDir: null, box: [0, 0, 0, 1, 1, 0.5] }, box);
    expect(off).toEqual([]);
    expect(keepPoint([0, 0, 9], off)).toBe(true);
    // Blick from +Z keeps the far half at the middle of the bounds.
    const view = viewSection(box, down, 0.5, false);
    expect(keepPoint([0, 0, -5], [view])).toBe(true);
    expect(keepPoint([0, 0, 5], [view])).toBe(false);
    const flipped = viewSection(box, down, 0.5, true);
    expect(keepPoint([0, 0, 5], [flipped])).toBe(true);
    expect(keepPoint([0, 0, -5], [flipped])).toBe(false);
  });

  it('A4 toggling the section does not change a fit or a Prüfmerkmal', () => {
    const pts: V[] = [[0, 0, 0], [1, 0, 0.01], [0, 1, -0.02], [1, 1, 0.015], [0.5, 0.4, 0.005]];
    const ns = pts.map(() => [0, 0, 1] as V);
    const fit = fitType('Ebene', pts, ns);
    const snap = { center: [...fit.center], normal: [...fit.normal], form: fit.form, rms: fit.rms, n: fit.n };
    const feat = { id: 1, name: 'Ebene 1', type: 'Ebene', measured: fit, pointCount: pts.length, method: 'Klick' } as Feature;
    const form: Control = { id: 1, kind: 'Form', featureIds: [1], nominal: 0, tolUp: 0.05, tolLo: 0 };
    const height: Control = { id: 2, kind: 'Z', featureIds: [1], nominal: 0, tolUp: 1, tolLo: -1 };
    const feats = new Map([[1, feat]]);
    const before = [evaluate(form, feats), evaluate(height, feats)];
    const state = { mode: 'plane' as const, axis: 'Z' as const, flip: true, t: 0.4, viewDir: null, box: [0, 0, 0, 1, 1, 1] as [number, number, number, number, number, number] };
    sectionPlanes(state, { min: [-1, -1, -1], max: [2, 2, 2] });
    sectionPlanes({ ...state, mode: 'box', box: [0.2, 0.2, 0.2, 0.8, 0.8, 0.8] }, box);
    acceptHit(fit.normal, down, fit.center, sectionPlanes({ ...state, mode: 'off' }, box), true);
    const again = fitType('Ebene', pts, ns);
    expect({ center: [...again.center], normal: [...again.normal], form: again.form, rms: again.rms, n: again.n }).toEqual(snap);
    expect(evaluate(form, feats)).toEqual(before[0]);
    expect(evaluate(height, feats)).toEqual(before[1]);
    expect(pts[0]).toEqual([0, 0, 0]);
    expect(fit.form).toBe(snap.form);
  });
});
