// 2026.0.64: the previewed sector is the dialog type and the one check feature, and a drag keeps the chosen plane.
import { describe, expect, it } from 'vitest';
import { angleControlOf, angleVariantOfControl } from '../src/core/anglevar';
import { angleSectors, sectorMatching, stableSector } from '../src/core/dimplace';
import { planeOnDrag, placementAfterPlaneChange } from '../src/core/dimplane';
import { keepFirstAngleControls, selectedAngleVariant, selectedDistanceComp } from '../src/core/features';
import type { Vec3 } from '../src/core/linalg';

const N: Vec3 = [0, 0, 1];
const A: Vec3 = [1, 0, 0];
const B: Vec3 = [0, 1, 0];

describe('2026.0.64 sector matches the dialog and the check feature', () => {
  const sectors = angleSectors(A, B, N);

  it('maps each drawn sector to the dialog type and back, and to one control', () => {
    for (const s of sectors) {
      const back = sectorMatching(sectors, s.variant, s.flip);
      expect(back.index).toBe(s.index);
      expect(angleVariantOfControl(angleControlOf(s.variant))).toBe(s.variant);
    }
    expect(angleControlOf('acute')).toBe('Winkelwert');
    expect(angleControlOf('supplement')).toBe('Winkel 180');
    expect(angleControlOf('explement')).toBe('Winkel 360');
    expect(angleVariantOfControl('Winkel 180')).toBe('supplement');
  });

  it('keeps the current sector inside the dead zone and switches once the pointer is clearly past the leg', () => {
    const home = sectors[0];
    const justOver = stableSector(sectors, [Math.cos(home.sweep + 2 * Math.PI / 180), Math.sin(home.sweep + 2 * Math.PI / 180), 0], N, A, home.index);
    expect(justOver.index).toBe(home.index);
    const clear = stableSector(sectors, [Math.cos(home.sweep + 25 * Math.PI / 180), Math.sin(home.sweep + 25 * Math.PI / 180), 0], N, A, home.index);
    expect(clear.index).not.toBe(home.index);
  });
});

describe('2026.0.64 one angle control, and the label follows it', () => {
  it('keeps the first ticked angle and drops the later ones', () => {
    const migrated = keepFirstAngleControls([
      { id: 1, kind: 'Winkelwert', featureIds: [4] },
      { id: 2, kind: 'Winkel 180', featureIds: [4] },
      { id: 3, kind: 'Form', featureIds: [4] },
      { id: 4, kind: 'Winkel 360', featureIds: [9] },
    ]);
    expect(migrated.controls.map((c) => c.id)).toEqual([1, 3, 4]);
    expect(migrated.byFeature.get(4)).toEqual({ variant: 'acute', flip: false });
    expect(migrated.byFeature.get(9)).toEqual({ variant: 'explement', flip: false });
  });

  it('shows the ticked component on the label after a switch', () => {
    expect(selectedDistanceComp(['Abstand 3D'], '3D')).toBe('3D');
    expect(selectedDistanceComp(['Abstand Z'], '3D')).toBe('Z');
    expect(selectedDistanceComp(['Form', 'Abstand X'], '3D')).toBe('X');
    expect(selectedAngleVariant(['Winkelwert'], 'acute')).toBe('acute');
    expect(selectedAngleVariant(['Winkel 180'], 'acute')).toBe('supplement');
    expect(selectedAngleVariant([], 'explement')).toBe('explement');
  });
});

describe('2026.0.64 a drag after a plane change stays on that plane', () => {
  it('keeps the plane the user picked and does not fall back to the view', () => {
    expect(planeOnDrag('XZ', 'XY', true)).toBe('XZ');
    expect(planeOnDrag('XY', 'XZ', false)).toBe('XZ');
  });

  it('drops the old offset when the plane changes, so the next drag sits in the new plane', () => {
    const next = placementAfterPlaneChange({ planeId: 'XY' as const, height: 40, along: 1.4, extStart: 3, extEnd: 12 }, 'XZ');
    expect(next.planeId).toBe('XZ');
    expect(next.height).toBeUndefined();
    expect(next.along).toBe(0.5);
    expect(next.extStart).toBe(0);
    expect(next.extEnd).toBe(0);
    const same = placementAfterPlaneChange({ planeId: 'XZ' as const, height: 8, along: 0.4, extStart: 0, extEnd: 0 }, 'XZ');
    expect(same.height).toBe(8);
  });
});
