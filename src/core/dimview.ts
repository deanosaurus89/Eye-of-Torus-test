// A saved dimension view: the camera and the dimension planes of one distance, or of a set.
// Stored on the project so a report can open the same picture later.
import type { Vec3 } from './linalg';

export interface CameraPose {
  position: number[];
  target: number[];
  near: number;
  far: number;
  up?: number[];
}

export interface DimView {
  id: number;
  name: string;
  /** One id is that dimension. Several ids are a set looked at together. */
  featureIds: number[];
  camera: CameraPose;
  /** Dimension-plane unit normals, keyed by feature id. */
  planes: Record<string, Vec3>;
}

export function dimViewName(featureNames: string[], set: boolean): string {
  if (!featureNames.length) return set ? 'Dimension set' : 'Dimension view';
  if (!set || featureNames.length === 1) return featureNames[0];
  return featureNames.slice(0, 3).join(', ') + (featureNames.length > 3 ? ` +${featureNames.length - 3}` : '');
}

/** Copy of the planes this view stores for the given features. Missing planes are skipped. */
export function planesForView(features: { id: number; plane?: Vec3 | null }[]): Record<string, Vec3> {
  const planes: Record<string, Vec3> = {};
  for (const f of features) if (f.plane) planes[String(f.id)] = [f.plane[0], f.plane[1], f.plane[2]];
  return planes;
}

export function viewsForFeature(views: DimView[], featureId: number): DimView[] {
  return views.filter((v) => v.featureIds.includes(featureId));
}

/** Write the stored planes back onto features that belong to the view. Returns the ids that changed. */
export function applyDimView(view: DimView, features: { id: number; dim?: { plane?: Vec3 } | null }[]): number[] {
  const hit: number[] = [];
  const ids = new Set(view.featureIds);
  for (const f of features) {
    const p = view.planes[String(f.id)];
    if (!p || !ids.has(f.id) || !f.dim) continue;
    f.dim.plane = [p[0], p[1], p[2]];
    hit.push(f.id);
  }
  return hit;
}
