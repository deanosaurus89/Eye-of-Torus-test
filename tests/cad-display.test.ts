// Display-mesh defaults for CAD import (2026.0.78.1). No OpenCascade — the formula is pure.
import { describe, expect, it } from 'vitest';
import { displayDeflection } from '../src/cad/occcore';

describe('CAD display deflection', () => {
  it('uses a tight chord and about 8 degrees on a normal part', () => {
    for (const diag of [40, 120, 360]) {
      const d = displayDeflection(diag, 52);
      const want = Math.min(0.15, Math.max(0.01, diag * 0.0005));
      expect(d.linear).toBeCloseTo(want, 6);
      expect(d.linear).toBeGreaterThanOrEqual(0.01);
      expect(d.linear).toBeLessThanOrEqual(0.15);
      expect(d.angular).toBeGreaterThanOrEqual(0.12);
      expect(d.angular).toBeLessThanOrEqual(0.18);
    }
  });
  it('does not ask a 360 mm model for a coarse millimetre chord', () => {
    const d = displayDeflection(360, 52);
    expect(d.linear).toBeCloseTo(0.15, 6);
    expect(d.angular).toBeCloseTo(0.15, 6);
  });
});
