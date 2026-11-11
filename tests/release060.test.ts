import { describe, expect, it } from 'vitest';
import { add, norm, scale, sub, type Vec3 } from '../src/core/linalg';
import {
  anglePlacementFromHit, angleSectors, autoLinePad, extendLineEnds, extendPastEnd, freeArcRadius,
  moveAnchor, moveArc, moveArcAnchor, moveLine, moveWitness, sectorContaining,
} from '../src/core/dimplace';
import { buildProjectedDim } from '../src/core/dimplane';

const N: Vec3 = [0, 0, 1];
const A: Vec3 = [1, 0, 0];
const B: Vec3 = [0, 1, 0];

describe('2026.0.60 four angle sectors', () => {
  const sectors = angleSectors(A, B, N);
  const at = (dir: Vec3) => sectorContaining(sectors, dir, N, A);

  it('offers both acute wedges, including the opposite vertical angle, and both supplements', () => {
    expect(sectors).toHaveLength(4);
    expect(new Set(sectors.map((s) => s.index)).size).toBe(4);
    const acute = at([1, 1, 0]);
    const vertical = at([-1, -1, 0]);
    const suppA = at([-1, 1, 0]);
    const suppB = at([1, -1, 0]);
    expect(acute.variant).toBe('acute');
    expect(acute.flip).toBe(false);
    expect(vertical.variant).toBe('acute');
    expect(vertical.flip).toBe(true);
    expect(vertical.index).not.toBe(acute.index);
    expect(suppA.variant).toBe('supplement');
    expect(suppB.variant).toBe('supplement');
    expect(suppA.flip).not.toBe(suppB.flip);
    const ids = new Set([acute.index, vertical.index, suppA.index, suppB.index]);
    expect(ids.size).toBe(4);
    for (const s of [acute, vertical, suppA, suppB]) {
      expect(s.sweep).toBeGreaterThan(0.4);
      expect(s.sweep).toBeLessThan(Math.PI + 1e-6);
    }
  });

  it('keeps an oblique angle split into the measured wedge and its opposite', () => {
    const legB: Vec3 = [0.5, Math.sqrt(3) / 2, 0];
    const s = angleSectors(A, legB, N);
    const acute = sectorContaining(s, [0.9, 0.4, 0], N, A);
    const vertical = sectorContaining(s, [-0.9, -0.4, 0], N, A);
    expect(acute.variant).toBe('acute');
    expect(acute.flip).toBe(false);
    expect(vertical.variant).toBe('acute');
    expect(vertical.flip).toBe(true);
    expect(acute.sweep).toBeCloseTo(Math.PI / 3, 2);
    expect(vertical.sweep).toBeCloseTo(Math.PI / 3, 2);
  });
});

describe('2026.0.60 drag does not jump and has no pull-out limit', () => {
  const vertex: Vec3 = [0, 0, 0];

  it('grows the radius only by the pointer travel, then keeps going without a cap', () => {
    let radius = 12;
    let hit0: Vec3 = [12, 0, 0];
    for (let x = 14; x <= 40; x += 2) {
      const hit: Vec3 = [x, 0, 0];
      const next = moveArc(radius, hit0, hit, vertex, 80);
      expect(next - radius).toBeLessThan(2.6);
      expect(next).toBeGreaterThanOrEqual(radius - 1e-9);
      radius = next;
      hit0 = hit;
    }
    expect(radius).toBeGreaterThan(30);
    const far = moveArc(radius, hit0, [8000, 0, 0], vertex, 80);
    expect(far).toBeGreaterThan(1000);
    expect(freeArcRadius(1e6, 80)).toBeGreaterThan(1e5);
  });

  it('changes wedge across a leg without a radius step', () => {
    const hit0: Vec3 = [14, 14, 0];
    const hit: Vec3 = [16, -2, 0];
    const next = moveArc(20, hit0, hit, vertex, 80);
    expect(Math.abs(next - 20)).toBeLessThan(6);
    const sectors = angleSectors(A, B, N);
    expect(sectorContaining(sectors, hit0, N, A).index).not.toBe(sectorContaining(sectors, hit, N, A).index);
  });

  it('places a one-shot hit in the wedge under the pointer and does not clamp a long pull', () => {
    const near = anglePlacementFromHit(vertex, A, B, N, [8, 8, 0], 80, { along: 0.4 });
    expect(near.variant).toBe('acute');
    expect(near.flip).toBe(false);
    expect(near.sector).toBe(0);
    expect(near.along).toBeCloseTo(0.4, 6);
    expect(near.radius).toBeGreaterThan(10);
    const opp = anglePlacementFromHit(vertex, A, B, N, [-30, -30, 0], 80, {});
    expect(opp.variant).toBe('acute');
    expect(opp.flip).toBe(true);
    expect(opp.radius).toBeGreaterThan(40);
    const alt = anglePlacementFromHit(vertex, A, B, N, [10, 1, 0], 80, { alt: true });
    expect(alt.variant).toBe('explement');
    expect(alt.sector).toBeNull();
  });
});

describe('2026.0.60 dimension handles', () => {
  it('moves the dimension line without a limit and lengthens the grabbed end', () => {
    const mid = moveLine({ height0: 6, extStart0: 0, extEnd0: 0, side: [0, 1, 0], u: [1, 0, 0], grabT: 0.5 }, [0, 40, 0]);
    expect(mid.height).toBeCloseTo(46, 6);
    expect(mid.extEnd).toBe(0);
    expect(mid.extStart).toBe(0);
    const end = moveLine({ height0: 6, extStart0: 1, extEnd0: 2, side: [0, 1, 0], u: [1, 0, 0], grabT: 0.9 }, [15, -3, 0]);
    expect(end.height).toBeCloseTo(3, 6);
    expect(end.extEnd).toBeCloseTo(17, 6);
    expect(end.extStart).toBeCloseTo(1, 6);
    const start = moveLine({ height0: 0, extStart0: 0, extEnd0: 0, side: [0, 1, 0], u: [1, 0, 0], grabT: -0.2 }, [-9, 0, 0]);
    expect(start.extStart).toBeCloseTo(9, 6);
  });

  it('extends a witness outward and slides the anchor onto the extension', () => {
    expect(moveWitness(2, [0, 5, 0], [0, 1, 0])).toBeCloseTo(7, 6);
    expect(moveWitness(2, [0, -9, 0], [0, 1, 0])).toBe(0);
    expect(moveAnchor(0.5, [8, 0, 0], [1, 0, 0], 10)).toBeCloseTo(1.3, 6);
    expect(moveAnchor(0.2, [-20, 0, 0], [1, 0, 0], 10)).toBeCloseTo(-0.65, 6);
    const along = moveArcAnchor(0.5, [1, 0, 0], [0, 1, 0], [0, 0, 0], A, N, Math.PI / 2);
    expect(along).toBeGreaterThan(0.5);
    expect(along).toBeLessThanOrEqual(0.98);
  });

  it('lengthens the drawn line past the feet and leaves a short dimension readable', () => {
    const [a, b] = extendLineEnds([0, 0, 0], [10, 0, 0], 4, 6);
    expect(a[0]).toBeCloseTo(-4, 6);
    expect(b[0]).toBeCloseTo(16, 6);
    const w = extendPastEnd([[0, 0, 0], [0, 8, 0]], 3);
    expect(w[1][1]).toBeCloseTo(11, 6);
    expect(w[0]).toEqual([0, 0, 0]);
    expect(autoLinePad(20)).toBe(0);
    expect(autoLinePad(2)).toBeCloseTo(3, 6);
    const g = buildProjectedDim([0, 0, 5], [10, 0, 0], [0, 0, 0], [10, 0, 0], [1, 0, 0], 10, [0, 0, 1], 4, 0.5, 0.4, 0.5);
    expect(g.dash1 || g.dash2).toBeTruthy();
    const flat = buildProjectedDim([0, 0, 0], [10, 0, 0], [0, 0, 0], [10, 0, 0], [1, 0, 0], 10, [0, 0, 1], 4, 0.5, 0.4, 0.5);
    expect(flat.dash1).toBeNull();
    expect(flat.dash2).toBeNull();
    expect(norm(sub(flat.d2, flat.d1))).toBeGreaterThan(1);
    expect(add(flat.d1, scale(sub(flat.d2, flat.d1), 0.5))[0]).toBeCloseTo(flat.label[0], 4);
  });
});
