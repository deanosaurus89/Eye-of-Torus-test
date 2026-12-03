import { describe, expect, it } from 'vitest';
import { eye, icpPointToPlane, invertRigid, kabsch, mul, pcaPrealign, transformPoint, type Mat4 } from '../src/core/align';
import { sameSurfaceIds } from '../src/core/cadjoin';
import { detectSlot, nominalFromCad, nurbsToAnalytic, type CadAnalytic, type CadCurve } from '../src/core/cadnominal';
import { circleArc } from '../src/cad/curvetype';
import type { Vec3 } from '../src/core/linalg';

function halfCylinder(z0: number, z1: number, flip = false): { p: Vec3[]; n: Vec3[] } {
  const p: Vec3[] = [], n: Vec3[] = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 8; j++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 6;
    const z = z0 + (z1 - z0) * (j / 7);
    const radial: Vec3 = [Math.cos(a), Math.sin(a), 0];
    p.push([10 * radial[0], 10 * radial[1], z]);
    n.push(flip ? [-radial[0], -radial[1], 0] : radial);
  }
  return { p, n };
}

describe('unsewn NURBS shells', () => {
  it('classifies a half cylinder and merges the other half, including a flipped axis', () => {
    const a = halfCylinder(0, 10);
    const b = halfCylinder(10, 20, true);
    const ga = nurbsToAnalytic(a.p, a.n);
    const gb = nurbsToAnalytic(b.p, b.n);
    expect(ga?.type).toBe('Zylinder');
    expect(gb?.type).toBe('Zylinder');
    expect(ga!.radius).toBeCloseTo(10, 1);
    gb!.normal = [-gb!.normal[0], -gb!.normal[1], -gb!.normal[2]];
    const seam: Vec3[] = [[10, 0, 10], [0, 10, 10], [-10, 0, 10]];
    const far = { ...ga!, origin: [80, 0, 10] as Vec3 };
    const fit = { type: 'Zylinder' as const, center: ga!.origin, normal: ga!.normal, radius: ga!.radius!, length: 10, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const ids = sameSurfaceIds([
      { id: 1, geom: ga, samples: [...seam, [10, 0, 2]] },
      { id: 2, geom: gb, samples: [...seam, [10, 0, 18]] },
      { id: 3, geom: far, samples: [[90, 0, 10], [80, 10, 10]] },
    ], 1, fit);
    expect(ids.slice().sort((x, y) => x - y)).toEqual([1, 2]);
  });

  it('classifies a half sphere and a cone patch', () => {
    const sp: Vec3[] = [], sn: Vec3[] = [];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) {
      const th = (Math.PI / 2) * (i / 5), ph = (2 * Math.PI * j) / 8;
      const nrm: Vec3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
      sp.push([8 * nrm[0], 8 * nrm[1], 8 * nrm[2]]); sn.push(nrm);
    }
    expect(nurbsToAnalytic(sp, sn)?.type).toBe('Kugel');
    const cp: Vec3[] = [], cn: Vec3[] = [];
    const ha = 0.4;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 10; j++) {
      const t = 8 + i * 2, ang = (Math.PI * j) / 9;
      const r = t * Math.tan(ha);
      const radial: Vec3 = [Math.cos(ang), Math.sin(ang), 0];
      cp.push([r * radial[0], r * radial[1], t]);
      const nrm: Vec3 = [radial[0] * Math.cos(ha), radial[1] * Math.cos(ha), -Math.sin(ha)];
      const L = Math.hypot(nrm[0], nrm[1], nrm[2]);
      cn.push([nrm[0] / L, nrm[1] / L, nrm[2] / L]);
    }
    expect(nurbsToAnalytic(cp, cn)?.type).toBe('Kegel');
  });
});

describe('circular arcs and slots', () => {
  it('keeps the sweep of a partial circle', () => {
    const arc = circleArc([0, 0, 0], [0, 0, 1], [10, 0, 0], [7.07, 7.07, 0], [0, 10, 0], Math.PI * 5, 10);
    expect(arc).toBeTruthy();
    expect(arc!.sweep).toBeGreaterThan(1.4);
    expect(arc!.sweep).toBeLessThan(1.8);
    const edge: CadCurve = { kind: 'circle', mid: [7, 7, 0], length: Math.PI * 5, center: [0, 0, 0], normal: [0, 0, 1], radius: 10, ang0: arc!.ang0, sweep: arc!.sweep };
    const face: CadAnalytic = { type: 'Ebene', origin: [0, 0, 0], normal: [0, 0, 1], edges: [edge] };
    const fit = nominalFromCad(face, [10, 0.2, 0], 'Kreis', 2)!.fit;
    expect(fit.arcSweep).toBeCloseTo(arc!.sweep, 5);
    expect(fit.radius).toBeCloseTo(10, 5);
  });

  it('Auto proposes a slot for two lines and two semicircular arcs', () => {
    const edges: CadCurve[] = [
      { kind: 'line', mid: [0, 4, 0], length: 16, a: [-8, 4, 0], b: [8, 4, 0] },
      { kind: 'line', mid: [0, -4, 0], length: 16, a: [8, -4, 0], b: [-8, -4, 0] },
      { kind: 'circle', mid: [8, 0, 0], length: Math.PI * 4, center: [8, 0, 0], normal: [0, 0, 1], radius: 4, ang0: -Math.PI / 2, sweep: Math.PI },
      { kind: 'circle', mid: [-8, 0, 0], length: Math.PI * 4, center: [-8, 0, 0], normal: [0, 0, 1], radius: 4, ang0: Math.PI / 2, sweep: Math.PI },
    ];
    const face: CadAnalytic = { type: 'Ebene', origin: [0, 0, 0], normal: [0, 0, 1], edges };
    expect(detectSlot(edges)?.width).toBeCloseTo(8, 5);
    expect(nominalFromCad(face, [8, 4, 0.1], 'auto', 2)!.fit.type).toBe('Langloch');
    expect(nominalFromCad(face, [0, 0, 0], 'auto', 2)!.fit.type).toBe('Ebene');
  });
});

describe('alignment solve', () => {
  it('Kabsch fits 3 and 6 pairs', () => {
    const c = Math.cos(0.3), s = Math.sin(0.3);
    const T: Mat4 = [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 4, -2, 1, 1];
    const src: Vec3[] = [[0, 0, 0], [12, 0, 0], [0, 9, 0], [3, 4, 5], [8, 1, 2], [1, 7, 3]];
    for (const n of [3, 6]) {
      const M = kabsch(src.slice(0, n), src.slice(0, n).map((p) => transformPoint(T, p)));
      const q = transformPoint(M, src[0]);
      const w = transformPoint(T, src[0]);
      expect(Math.hypot(q[0] - w[0], q[1] - w[1], q[2] - w[2])).toBeLessThan(1e-5);
    }
    expect(eye()[15]).toBe(1);
    const back = transformPoint(invertRigid(T), transformPoint(T, [3, 4, 5]));
    expect(Math.hypot(back[0] - 3, back[1] - 4, back[2] - 5)).toBeLessThan(1e-6);
    expect(mul(invertRigid(T), T)[0]).toBeCloseTo(1, 5);
  });

  it('Auto PCA then ICP recovers a large rotation and a shift', () => {
    const src: Vec3[] = [];
    const faces: { o: Vec3; n: Vec3 }[] = [
      { o: [10, 0, 0], n: [1, 0, 0] }, { o: [-10, 0, 0], n: [-1, 0, 0] },
      { o: [0, 4, 0], n: [0, 1, 0] }, { o: [0, -4, 0], n: [0, -1, 0] },
      { o: [0, 0, 2], n: [0, 0, 1] }, { o: [0, 0, -2], n: [0, 0, -1] },
    ];
    for (const f of faces) {
      const u: Vec3 = Math.abs(f.n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const v: Vec3 = [f.n[1] * u[2] - f.n[2] * u[1], f.n[2] * u[0] - f.n[0] * u[2], f.n[0] * u[1] - f.n[1] * u[0]];
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) src.push([f.o[0] + u[0] * i * 1.5 + v[0] * j, f.o[1] + u[1] * i * 1.5 + v[1] * j, f.o[2] + u[2] * i * 1.5 + v[2] * j]);
    }
    const T: Mat4 = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 30, -20, 15, 1];
    const dst = src.map((p, i) => {
      const q = transformPoint(T, p);
      const noise = ((i % 5) - 2) * 0.02;
      return [q[0] + noise, q[1], q[2]] as Vec3;
    });
    const rough = pcaPrealign(src, dst);
    const tgt = dst.map((p, i) => {
      const srcP = src[i];
      let n: Vec3 = [0, 0, 1];
      if (Math.abs(Math.abs(srcP[0]) - 10) < 0.2) n = [Math.sign(srcP[0]), 0, 0];
      else if (Math.abs(Math.abs(srcP[1]) - 4) < 0.2) n = [0, Math.sign(srcP[1]), 0];
      const nn = transformPoint(T, n).map((v, k) => v - transformPoint(T, [0, 0, 0])[k]) as Vec3;
      const L = Math.hypot(nn[0], nn[1], nn[2]) || 1;
      return { p, n: [nn[0] / L, nn[1] / L, nn[2] / L] as Vec3 };
    });
    const moved = src.map((p) => transformPoint(rough, p));
    const fine = icpPointToPlane(moved, tgt, { maxDist: 12, iters: 25 });
    let sse = 0;
    for (const p of src) {
      const q = transformPoint(fine.matrix, transformPoint(rough, p));
      let bd = 1e18;
      for (const d of dst) {
        const e = (q[0] - d[0]) ** 2 + (q[1] - d[1]) ** 2 + (q[2] - d[2]) ** 2;
        if (e < bd) bd = e;
      }
      sse += bd;
    }
    expect(Math.sqrt(sse / src.length)).toBeLessThan(0.25);
    const mid = src.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]] as Vec3, [0, 0, 0] as Vec3).map((v) => v / src.length) as Vec3;
    const landed = transformPoint(fine.matrix, transformPoint(rough, mid));
    const goal = transformPoint(T, mid);
    expect(Math.hypot(landed[0] - goal[0], landed[1] - goal[1], landed[2] - goal[2])).toBeLessThan(0.4);
  });
});
