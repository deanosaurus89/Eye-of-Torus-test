// 2026.0.71: Auto Detect puts a circle in the selected auxiliary plane, either click order.
import { describe, expect, it } from 'vitest';
import { computeNormals, type MeshData } from '../src/core/mesh';
import { MeshTopology } from '../src/core/region';
import { autoExtract, curveFromPlaneAndWall } from '../src/core/aux';
import type { Vec3 } from '../src/core/linalg';

function bore(): MeshData {
  const pos: number[] = [], idx: number[] = [];
  const N = 24, R = 8, Ro = 22, zTop = 0, zBot = -16, nz = 8;
  const add = (x: number, y: number, z: number) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  const ring = (z: number, up: boolean) => {
    const inner: number[] = [], outer: number[] = [];
    for (let i = 0; i <= N; i++) {
      const a = 2 * Math.PI * (i % N) / N;
      inner.push(add(R * Math.cos(a), R * Math.sin(a), z));
      outer.push(add(Ro * Math.cos(a), Ro * Math.sin(a), z));
    }
    for (let i = 0; i < N; i++) quad(inner[i], inner[i + 1], outer[i + 1], outer[i], up);
  };
  ring(zTop, true);
  ring(zBot, false);
  const Rw = R - 1e-3;
  const col: number[][] = [];
  for (let j = 0; j <= nz; j++) {
    const z = zTop + (zBot - zTop) * j / nz, row: number[] = [];
    for (let i = 0; i <= N; i++) { const a = 2 * Math.PI * (i % N) / N; row.push(add(Rw * Math.cos(a), Rw * Math.sin(a), z)); }
    col.push(row);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < N; i++) quad(col[j][i], col[j][i + 1], col[j + 1][i + 1], col[j + 1][i], true);
  const m: MeshData = { name: 'bore', positions: new Float32Array(pos), indices: new Uint32Array(idx) };
  computeNormals(m);
  return m;
}

function face(mesh: MeshData, pred: (c: Vec3, n: Vec3) => boolean): { tri: number; p: Vec3; n: Vec3 } {
  const P = mesh.positions, F = mesh.indices, fn = mesh.faceNormals!;
  let best = -1, bd = Infinity, bp: Vec3 = [0, 0, 0], bn: Vec3 = [0, 0, 1];
  for (let t = 0; t < F.length / 3; t++) {
    const c: Vec3 = [0, 1, 2].map((k) => (P[3 * F[3 * t] + k] + P[3 * F[3 * t + 1] + k] + P[3 * F[3 * t + 2] + k]) / 3) as Vec3;
    const n: Vec3 = [fn[3 * t], fn[3 * t + 1], fn[3 * t + 2]];
    if (!pred(c, n)) continue;
    const d = (c[0] - 16) ** 2 + c[1] ** 2 + c[2] ** 2;
    if (d < bd) { bd = d; best = t; bp = c; bn = n; }
  }
  return { tri: best, p: bp, n: bn };
}

describe('circle in the selected auxiliary plane', () => {
  const mesh = bore();
  const topo = new MeshTopology(mesh);
  const top = face(mesh, (c, n) => n[2] > 0.9 && c[2] > -1 && Math.hypot(c[0], c[1]) > 14);
  const wall = face(mesh, (c, n) => Math.abs(n[2]) < 0.2 && c[2] < -2 && c[2] > -14);
  const o = { maxAngleDeg: 20, radius: 0, seedR: 1.5 };

  it('finds the top face and the bore wall', () => {
    expect(top.tri).toBeGreaterThanOrEqual(0);
    expect(wall.tri).toBeGreaterThanOrEqual(0);
  });

  it('a click on the top face alone is a plane, and the label is that type', () => {
    const r = autoExtract(mesh, topo, top.tri, top.p, o, 40);
    expect(r.fit.type).toBe('Ebene');
    expect(r.aux).toBeUndefined();
  });

  it('plane then wall, and wall then plane, both sit in the top face with the normal upward', () => {
    for (const order of ['plane-first', 'wall-first'] as const) {
      const r = curveFromPlaneAndWall(mesh, topo, top.tri, top.p, wall.tri, wall.p, o);
      expect(r, order).not.toBeNull();
      expect(r!.fit.type).toBe('Kreis');
      expect(Math.abs(r!.fit.center[2])).toBeLessThan(0.5);
      expect(r!.fit.normal[2]).toBeGreaterThan(0.9);
      expect(Math.abs((r!.fit.radius ?? 0) - 8)).toBeLessThan(0.5);
      expect(Math.abs(r!.plane.center[2])).toBeLessThan(0.5);
    }
  });
});

function step(): MeshData {
  const pos: number[] = [], idx: number[] = [];
  const add = (x: number, y: number, z: number) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  const grid = (o: Vec3, u: Vec3, v: Vec3, nu: number, nv: number) => {
    const id: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) id.push(add(o[0] + u[0] * i / nu + v[0] * j / nv, o[1] + u[1] * i / nu + v[1] * j / nv, o[2] + u[2] * i / nu + v[2] * j / nv));
    const at = (i: number, j: number) => id[j * (nu + 1) + i];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) idx.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
  };
  grid([0, 0, 0], [40, 0, 0], [0, 30, 0], 8, 6);
  grid([0, 0, 0], [0, 30, 0], [0, 0, -12], 6, 4);
  const m: MeshData = { name: 'step', positions: new Float32Array(pos), indices: new Uint32Array(idx) };
  computeNormals(m);
  return m;
}

describe('line in the selected auxiliary plane', () => {
  const mesh = step();
  const topo = new MeshTopology(mesh);
  const top = face(mesh, (c, n) => n[2] > 0.9 && c[2] > -1);
  const side = face(mesh, (c, n) => Math.abs(n[0]) > 0.9 && c[2] < -2);
  it('either order uses the horizontal face and returns a line', () => {
    expect(top.tri).toBeGreaterThanOrEqual(0);
    expect(side.tri).toBeGreaterThanOrEqual(0);
    const r = curveFromPlaneAndWall(mesh, topo, top.tri, top.p, side.tri, side.p, { maxAngleDeg: 20, radius: 0, seedR: 1.5 });
    expect(r).not.toBeNull();
    expect(r!.fit.type).toBe('Linie');
    expect(Math.abs(r!.fit.center[2])).toBeLessThan(0.5);
    expect(r!.fit.normal[2]).toBeGreaterThan(0.9);
  });
});
