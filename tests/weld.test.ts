import { describe, expect, it } from 'vitest';
import {
  buildNominalBridge,
  evaluateWeldSeam,
  extractWeldSections,
  footLineFromCadFaces,
  footLineFromPolyline,
  generateSyntheticButtJoint,
  generateSyntheticFilletJoint,
  iso5817Limits,
  nominalAZ,
  weldCorridorMask,
  weldReportCSV,
  type WeldSpec,
} from '../src/core/weld';

function makeFilletSpec(overrides: Partial<WeldSpec> = {}): WeldSpec {
  return {
    name: 'WS-01',
    type: 'fillet',
    source: { kind: 'cad_faces', faceA: 0, faceB: 1 },
    nominalLetter: 'a',
    nominalSize: 4.0,
    nominalLength: 120,
    arrowSide: 'A',
    offsetA: 8.0,
    offsetB: 8.0,
    gapThreshold: 2.0,
    sectionSpacing: 2.0,
    plateThickness: 10.0,
    qualityLevel: 'C',
    ...overrides,
  };
}

describe('Weld Seam Inspection — Phase A (Foot Line, Bridge, Mask)', () => {
  it('computes exact analytic plane-plane foot line and 90-degree dihedral frame', () => {
    const joint = generateSyntheticFilletJoint({ length: 100, plateSpan: 30, throat: 4.0 });
    const fl = footLineFromCadFaces(joint.cadFaces[0], joint.cadFaces[1], 'fillet', 2.0);
    expect(fl.totalLength).toBeCloseTo(100, 1);
    expect(fl.plateAngleDeg).toBeCloseTo(90, 1);
    expect(fl.stations.length).toBeGreaterThanOrEqual(50);

    // Every station should sit along x=0, y=0 with outward bisector ~(1/sqrt2, 1/sqrt2, 0)
    const mid = fl.stations[Math.floor(fl.stations.length / 2)];
    expect(Math.abs(mid.p[0])).toBeLessThan(1e-4);
    expect(Math.abs(mid.p[1])).toBeLessThan(1e-4);
    expect(mid.bisect[0]).toBeGreaterThan(0.65);
    expect(mid.bisect[1]).toBeGreaterThan(0.65);

    const bridge = buildNominalBridge(fl, 8.0, 8.0, 'fillet');
    expect(bridge.offsetCurveA.length).toBe(fl.stations.length);
    expect(bridge.offsetCurveB.length).toBe(fl.stations.length);
    expect(bridge.indices.length).toBeGreaterThan(0);
    // Offset curves should lie at ~8 mm along plate A and plate B
    const pA = bridge.offsetCurveA[Math.floor(fl.stations.length / 2)];
    const pB = bridge.offsetCurveB[Math.floor(fl.stations.length / 2)];
    expect(Math.hypot(pA[0], pA[1])).toBeCloseTo(8.0, 1);
    expect(Math.hypot(pB[0], pB[1])).toBeCloseTo(8.0, 1);
  });

  it('builds foot line from user-drawn polyline without CAD', () => {
    const fl = footLineFromPolyline([[0, 0, 0], [0, 0, 50], [0, 0, 100]], 'fillet', 5.0);
    expect(fl.totalLength).toBeCloseTo(100, 1);
    expect(fl.stations.length).toBeGreaterThanOrEqual(20);
  });

  it('masks vertices inside the weld corridor for Scan-to-CAD color map suppression (W4)', () => {
    const joint = generateSyntheticFilletJoint({ length: 80, plateSpan: 30, throat: 4.0, nz: 40, nu: 40 });
    const fl = footLineFromCadFaces(joint.cadFaces[0], joint.cadFaces[1], 'fillet', 2.0);
    const mask = weldCorridorMask(joint.scan.positions, fl, 8.0, 8.0, 1.0);
    let inside = 0, outside = 0;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i]) inside++;
      else outside++;
    }
    expect(inside).toBeGreaterThan(100);
    expect(outside).toBeGreaterThan(100);
  });
});

describe('Weld Seam Inspection — Phase B (Cross-Sections, Metrology & Gaps)', () => {
  it('measures fillet throat a, legs z1/z2, convexity h, toe angle, and volume accurately', () => {
    const joint = generateSyntheticFilletJoint({
      length: 100,
      plateSpan: 32,
      throat: 4.0,
      convexity: 0.7,
      nz: 160,
      nu: 80,
      noise: 0.01,
    });
    const spec = makeFilletSpec({ nominalLength: 100, sectionSpacing: 2.0 });
    const fl = footLineFromCadFaces(joint.cadFaces[0], joint.cadFaces[1], 'fillet', spec.sectionSpacing);
    const { sections, presence } = extractWeldSections(joint.scan, fl, spec);

    expect(presence.gaps.length).toBe(0);
    expect(presence.effectiveLength).toBeGreaterThan(94);

    // Inspect interior sections (skip very first/last boundary slice)
    const interior = sections.slice(3, -3);
    expect(interior.every((s) => s.present && s.evaluable)).toBe(true);
    const meanA = interior.reduce((sum, s) => sum + s.a, 0) / interior.length;
    const meanZ1 = interior.reduce((sum, s) => sum + s.z1, 0) / interior.length;
    const meanZ2 = interior.reduce((sum, s) => sum + s.z2, 0) / interior.length;
    const meanH = interior.reduce((sum, s) => sum + s.h, 0) / interior.length;

    // Inscribed isosceles throat a excludes convexity (~4.0 mm), legs z1/z2 ~ 4*sqrt(2) = 5.66 mm
    expect(meanA).toBeGreaterThan(3.7);
    expect(meanA).toBeLessThan(4.35);
    expect(meanZ1).toBeGreaterThan(5.1);
    expect(meanZ1).toBeLessThan(6.2);
    expect(meanZ2).toBeGreaterThan(5.1);
    expect(meanZ2).toBeLessThan(6.2);
    expect(meanH).toBeGreaterThan(0.35);
    expect(meanH).toBeLessThan(1.1);
  });

  it('detects gaps, thin throat zones, and undercut grooves reliably', () => {
    const joint = generateSyntheticFilletJoint({
      length: 120,
      plateSpan: 32,
      throat: 4.2,
      convexity: 0.5,
      gaps: [[46, 58]],
      thinZone: { s0: 82, s1: 96, throat: 3.0 },
      undercutZone: { s0: 18, s1: 30, depth: 0.45 },
      nz: 240,
      nu: 84,
      noise: 0.01,
    });
    const spec = makeFilletSpec({ nominalLength: 120, sectionSpacing: 2.0, gapThreshold: 2.0 });
    const fl = footLineFromCadFaces(joint.cadFaces[0], joint.cadFaces[1], 'fillet', spec.sectionSpacing);
    const { sections, presence } = extractWeldSections(joint.scan, fl, spec);

    expect(presence.gaps.length).toBe(1);
    expect(presence.gaps[0].length).toBeGreaterThanOrEqual(8);
    expect(presence.gaps[0].length).toBeLessThanOrEqual(16);
    expect(presence.effectiveLength).toBeLessThan(114);

    // Thin zone near z = 89 mm (invariant to foot-line start/end direction)
    const thinSec = sections.find((s) => Math.abs(s.origin[2] - 89) < 1.5)!;
    expect(thinSec.present).toBe(true);
    expect(thinSec.a).toBeLessThan(3.4);

    // Undercut zone near z = 24 mm
    const ucSec = sections.find((s) => Math.abs(s.origin[2] - 24) < 1.5)!;
    expect(ucSec.present).toBe(true);
    expect(ucSec.undercut).toBeGreaterThan(0.25);
  });

  it('measures butt weld linear misalignment and reinforcement', () => {
    const joint = generateSyntheticButtJoint({
      length: 80,
      plateSpan: 30,
      beadWidth: 10,
      reinforcement: 1.8,
      misalignment: 1.4,
      nz: 120,
      nu: 80,
    });
    const spec = makeFilletSpec({
      name: 'WS-BUTT',
      type: 'butt',
      nominalLength: 80,
      offsetA: 12,
      offsetB: 12,
      sectionSpacing: 4.0,
      plateThickness: 10,
      qualityLevel: 'B',
    });
    const fl = footLineFromCadFaces(joint.cadFaces[0], joint.cadFaces[1], 'butt', spec.sectionSpacing);
    const { sections } = extractWeldSections(joint.scan, fl, spec);
    const mid = sections[Math.floor(sections.length / 2)];
    expect(mid.present).toBe(true);
    expect(mid.evaluable).toBe(true);
    expect(mid.misalignment).toBeGreaterThan(1.0);
    expect(mid.misalignment).toBeLessThan(1.8);
    expect(mid.h).toBeGreaterThan(1.2);
  });

  it('marks occluded / missing-scan sections as not_evaluable rather than pass', () => {
    const fl = footLineFromPolyline([[0, 0, 0], [0, 0, 40]], 'fillet', 4.0);
    const emptyScan = { positions: new Float32Array(0), indices: new Uint32Array(0) };
    const spec = makeFilletSpec({ nominalLength: 40, sectionSpacing: 4.0 });
    const { sections, presence } = extractWeldSections(emptyScan, fl, spec);
    const ev = evaluateWeldSeam(spec, sections, presence);
    expect(ev.overall).not.toBe('pass');
    expect(sections.every((s) => !s.evaluable || !s.present)).toBe(true);
  });
});

describe('Weld Seam Inspection — Phase C (ISO 5817 B / C / D & CSV)', () => {
  it('converts ISO 2553 a <-> z and differentiates quality levels B, C, and D', () => {
    expect(nominalAZ(makeFilletSpec({ nominalLetter: 'a', nominalSize: 4 })).z).toBeCloseTo(4 * Math.SQRT2, 3);
    expect(nominalAZ(makeFilletSpec({ nominalLetter: 'z', nominalSize: 5.65685 })).a).toBeCloseTo(4.0, 3);

    const limB = iso5817Limits(makeFilletSpec({ qualityLevel: 'B', plateThickness: 10 }), 4.0);
    const limC = iso5817Limits(makeFilletSpec({ qualityLevel: 'C', plateThickness: 10 }), 4.0);
    const limD = iso5817Limits(makeFilletSpec({ qualityLevel: 'D', plateThickness: 10 }), 4.0);
    expect(limB.throatDeficitMax).toBe(0);
    expect(limC.throatDeficitMax).toBeCloseTo(0.7, 3);
    expect(limB.undercutMax).toBeLessThanOrEqual(limC.undercutMax);
    expect(limC.undercutMax).toBeLessThanOrEqual(limD.undercutMax);
    expect(limB.toeAngleMin).toBeGreaterThan(limC.toeAngleMin);
    expect(limC.toeAngleMin).toBeGreaterThan(limD.toeAngleMin);
  });

  it('fails strict ISO 5817-B on a short throat deficit and exports a complete CSV report', () => {
    const joint = generateSyntheticFilletJoint({
      length: 100,
      plateSpan: 32,
      throat: 4.1,
      convexity: 0.5,
      thinZone: { s0: 44, s1: 52, throat: 3.45 }, // ~0.55 mm below a=4.0 -> fails B (0 allowed), passes short-imperfection C (<=0.7 mm)
      nz: 200,
      nu: 72,
      noise: 0.01,
    });
    const fl = footLineFromCadFaces(joint.cadFaces[0], joint.cadFaces[1], 'fillet', 2.0);
    const specB = makeFilletSpec({ nominalLength: 100, qualityLevel: 'B' });
    const specC = makeFilletSpec({ nominalLength: 100, qualityLevel: 'C' });

    const { sections: secsB, presence: prB } = extractWeldSections(joint.scan, fl, specB);
    const evB = evaluateWeldSeam(specB, secsB, prB);
    const rowAB = evB.rows.find((r) => r.characteristic === 'a')!;
    expect(rowAB.status).toBe('fail');

    const { sections: secsC, presence: prC } = extractWeldSections(joint.scan, fl, specC);
    const evC = evaluateWeldSeam(specC, secsC, prC);
    const rowAC = evC.rows.find((r) => r.characteristic === 'a')!;
    expect(['pass', 'near']).toContain(rowAC.status);

    const csv = weldReportCSV('WS-01', evB);
    expect(csv).toContain('5213 / 5214');
    expect(csv).toContain('ISO 17637');
    expect(csv).toContain('WS-01');
  });

  it('slices and evaluates 125 cross-sections on a 200k-triangle mesh in under 300 ms', () => {
    // 500 x 200 grid = 200,000 triangles
    const joint = generateSyntheticFilletJoint({
      length: 250,
      plateSpan: 32,
      throat: 4.0,
      convexity: 0.5,
      nz: 500,
      nu: 200,
      noise: 0.01,
    });
    const triCount = joint.scan.indices.length / 3;
    expect(triCount).toBe(200000);

    const spec = makeFilletSpec({ nominalLength: 250, sectionSpacing: 2.0 });
    const fl = footLineFromCadFaces(joint.cadFaces[0], joint.cadFaces[1], 'fillet', spec.sectionSpacing);
    expect(fl.stations.length).toBeGreaterThanOrEqual(125);

    const t0 = performance.now();
    const { sections, presence } = extractWeldSections(joint.scan, fl, spec);
    const ev = evaluateWeldSeam(spec, sections, presence);
    const dt = performance.now() - t0;

    expect(ev.rows.length).toBeGreaterThan(5);
    expect(dt).toBeLessThan(300);
  });
});
