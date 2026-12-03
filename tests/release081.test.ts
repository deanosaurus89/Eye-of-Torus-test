import { describe, expect, it } from 'vitest';
import { sameSurfaceIds } from '../src/core/cadjoin';
import { colorOf, colorStats, signedDistances } from '../src/core/colormap';
import { extractFromNominal, nominalAtPointer, nurbsToAnalytic } from '../src/core/cadnominal';
import { evaluate, type Control, type Feature } from '../src/core/features';
import type { Vec3 } from '../src/core/linalg';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };

function halfCylinder(ang0: number, radius: number): { p: Vec3[]; n: Vec3[] } {
  const p: Vec3[] = [], n: Vec3[] = [];
  // Stop 0.4 mm short of the seam so the two tessellations do not share a vertex.
  const inset = 0.4 / radius;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const a = ang0 + inset + ((Math.PI - 2 * inset) * i) / 7;
    const z = j * 2;
    const wobble = ((i * 3 + j) % 5 - 2) * 0.04;
    const r = radius + wobble;
    const radial: Vec3 = [Math.cos(a), Math.sin(a), 0];
    p.push([r * radial[0], r * radial[1], z]);
    n.push(radial);
  }
  return { p, n };
}

function halfCone(ang0: number): { p: Vec3[]; n: Vec3[] } {
  const p: Vec3[] = [], n: Vec3[] = [];
  const ha = 0.35;
  const inset = 0.03;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) {
    const a = ang0 + inset + ((Math.PI - 2 * inset) * i) / 7;
    const t = 10 + j * 2;
    const r = t * Math.tan(ha) + ((i + j) % 3 - 1) * 0.05;
    const radial: Vec3 = [Math.cos(a), Math.sin(a), 0];
    p.push([r * radial[0], r * radial[1], t]);
    const nrm: Vec3 = [radial[0] * Math.cos(ha), radial[1] * Math.cos(ha), -Math.sin(ha)];
    const L = Math.hypot(nrm[0], nrm[1], nrm[2]);
    n.push([nrm[0] / L, nrm[1] / L, nrm[2] / L]);
  }
  return { p, n };
}

describe('unsewn NURBS half-shells in Auto', () => {
  it('joins both halves of a cylinder and of a cone from one Auto click', () => {
    const a = halfCylinder(0, 10);
    const b = halfCylinder(Math.PI, 10.15);
    const ga = nurbsToAnalytic(a.p, a.n);
    expect(ga?.type).toBe('Zylinder');
    const cylFit = { type: 'Zylinder' as const, center: ga!.origin, normal: ga!.normal, radius: ga!.radius!, length: 14, ...Z };
    const faces = [
      { id: 1, geom: { type: 'NURBS' as const, origin: ga!.origin, normal: ga!.normal, edges: [] }, samples: a.p },
      { id: 2, geom: null, samples: b.p },
      { id: 3, geom: null, samples: b.p.map((p) => [p[0] + 60, p[1], p[2]] as Vec3) },
    ];
    const hit = nominalAtPointer([
      { id: 1, geom: ga! },
      { id: 2, geom: null as unknown as typeof ga },
    ].filter((f) => f.geom), 1, a.p[20], 'auto', 1.5);
    expect(hit?.pick.fit.type).toBe('Zylinder');
    expect(sameSurfaceIds(faces, 1, cylFit).slice().sort((x, y) => x - y)).toEqual([1, 2]);
    expect(sameSurfaceIds(faces, 1, cylFit, true)).toEqual([1]);

    const ca = halfCone(0);
    const cb = halfCone(Math.PI);
    const gc = nurbsToAnalytic(ca.p, ca.n);
    expect(gc?.type).toBe('Kegel');
    const coneFit = { type: 'Kegel' as const, center: ca.p[10], apex: gc!.apex ?? gc!.origin, normal: gc!.normal, radius: gc!.radius ?? 4, halfAngle: gc!.halfAngle!, length: 12, ...Z };
    const autoCone = nominalAtPointer([{ id: 4, geom: gc! }], 4, ca.p[8], 'auto', 1.5);
    expect(autoCone?.pick.fit.type).toBe('Kegel');
    const coneFaces = [
      { id: 4, geom: null, samples: ca.p },
      { id: 5, geom: null, samples: cb.p },
    ];
    expect(sameSurfaceIds(coneFaces, 4, coneFit).slice().sort((x, y) => x - y)).toEqual([4, 5]);
    expect(sameSurfaceIds(coneFaces, 4, coneFit, true)).toEqual([4]);
  });
});

describe('controls follow the measured geometry', () => {
  it('updates X and the nominal-versus-actual deviation when the measured center moves', () => {
    const measured = { type: 'Punkt' as const, center: [10, 2, 3] as Vec3, normal: [0, 0, 1] as Vec3, ...Z };
    const feat = { id: 1, measured } as Feature;
    const control = { id: 7, kind: 'X', featureIds: [1], nominal: 8, tolUp: 1, tolLo: -1 } as Control;
    const map = new Map<number, Feature>([[1, feat]]);
    const before = evaluate(control, map);
    expect(before.measured).toBeCloseTo(10, 6);
    expect(before.deviation).toBeCloseTo(2, 6);
    measured.center = [15, 2, 3];
    const after = evaluate(control, map);
    expect(after.measured).toBeCloseTo(15, 6);
    expect(after.deviation).toBeCloseTo(7, 6);
  });
});

describe('extract measured from a nominal', () => {
  it('fits a plane, a cylinder and a circle inside the max distance and max angle', () => {
    const plane = { type: 'Ebene' as const, center: [0, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, ...Z };
    const pos: number[] = [], nrm: number[] = [];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      pos.push(i, j, 0.2);
      nrm.push(0, 0, 1);
    }
    pos.push(0, 0, 8); nrm.push(0, 0, 1);
    const pr = extractFromNominal(plane, [[0, 0, 0], [5, 0, 0], [0, 5, 0]], new Float32Array(pos), new Float32Array(nrm), null, null, 1);
    expect(pr.fit.type).toBe('Ebene');
    expect(pr.fit.center[2]).toBeCloseTo(0.2, 1);
    expect(pr.indices.length).toBe(36);

    const cyl = { type: 'Zylinder' as const, center: [0, 0, 5] as Vec3, normal: [0, 0, 1] as Vec3, radius: 5.2, length: 10, ...Z };
    const cp: number[] = [], cn: number[] = [];
    for (let a = 0; a < 16; a++) for (let k = 0; k < 6; k++) {
      const ang = (a / 16) * Math.PI * 2;
      cp.push(5 * Math.cos(ang), 5 * Math.sin(ang), k * 2);
      cn.push(Math.cos(ang), Math.sin(ang), 0);
    }
    const cr = extractFromNominal(cyl, [[5, 0, 0], [5, 0, 5], [5, 0, 10]], new Float32Array(cp), new Float32Array(cn), null, null, 1);
    expect(cr.fit.type).toBe('Zylinder');
    expect(cr.fit.radius).toBeGreaterThan(4.7);
    expect(cr.fit.radius).toBeLessThan(5.3);

    const circle = { type: 'Kreis' as const, center: [0, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, radius: 5.1, ...Z };
    const ip: number[] = [], inn: number[] = [];
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      ip.push(4 * Math.cos(ang), 4 * Math.sin(ang), 0);
      inn.push(Math.cos(ang), Math.sin(ang), 0);
    }
    const ir = extractFromNominal(circle, [[4, 0, 0], [-4, 0, 0], [0, 4, 0]], new Float32Array(ip), new Float32Array(inn), null, plane, 2);
    expect(ir.fit.type).toBe('Kreis');
    expect(ir.fit.radius).toBeGreaterThan(3.6);
    expect(ir.fit.radius).toBeLessThan(4.4);
  });
});

describe('scan to CAD color map', () => {
  it('signs the distance and remaps color without a new search', () => {
    const tri = { a: [0, 0, 0] as Vec3, b: [10, 0, 0] as Vec3, c: [0, 10, 0] as Vec3 };
    const dist = signedDistances([[2, 2, 1], [2, 2, -0.4], [2, 2, 9]], [tri], 2);
    expect(dist[0]).toBeCloseTo(1, 2);
    expect(dist[1]).toBeCloseTo(-0.4, 2);
    expect(Number.isFinite(dist[2])).toBe(false);
    const inside = colorOf(0.05, -2, 2, 0.1)!;
    const over = colorOf(1.2, -2, 2, 0.1)!;
    const under = colorOf(-1.2, -2, 2, 0.1)!;
    expect(inside[1]).toBeGreaterThan(inside[0]);
    expect(over[0]).toBeGreaterThan(over[2]);
    expect(under[2]).toBeGreaterThan(under[0]);
    expect(colorOf(9, -2, 2, 0.1)).toBeTruthy();
    const again = colorOf(dist[0], -1, 1, 0.05)!;
    expect(again[0]).toBeGreaterThan(again[2]);
    const stats = colorStats(dist, 0.1);
    expect(stats.n).toBe(2);
    expect(stats.max).toBeCloseTo(1, 2);
    expect(stats.min).toBeCloseTo(-0.4, 2);
  });
});
