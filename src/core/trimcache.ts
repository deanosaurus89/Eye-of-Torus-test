// A trimmed feature surface is built from the scan and the fit in import coordinates.
// A rigid alignment is the model matrix, so it does not change that surface.
// The cache key is the CAD identity and the trim settings. The pose is applied
// only when the already built triangles are drawn.

export interface TrimSpec {
  /** CAD identity and trim settings. Not the alignment. */
  cad: string;
  indices: number;
  seals: number;
  zone: string;
}

export interface TrimBuilt { tri: Float32Array; edges: Float32Array }

export interface TrimEntry extends TrimBuilt {
  key: string;
  localTri: Float32Array;
  localEdges: Float32Array;
  /** Pose array the world buffers were last transformed with. */
  pose: number[] | null;
}

export function trimSurfaceKey(spec: TrimSpec): string {
  return spec.cad + '|' + spec.indices + '|' + spec.seals + '|' + spec.zone;
}

export function poseMoves(pose: number[] | null | undefined): boolean {
  if (!pose || pose.length !== 16) return false;
  return Math.abs(pose[0] - 1) > 1e-12 || Math.abs(pose[5] - 1) > 1e-12 || Math.abs(pose[10] - 1) > 1e-12
    || Math.abs(pose[1]) > 1e-12 || Math.abs(pose[2]) > 1e-12 || Math.abs(pose[4]) > 1e-12
    || Math.abs(pose[6]) > 1e-12 || Math.abs(pose[8]) > 1e-12 || Math.abs(pose[9]) > 1e-12
    || Math.abs(pose[12]) > 1e-9 || Math.abs(pose[13]) > 1e-9 || Math.abs(pose[14]) > 1e-9;
}

/** Column-major rigid pose. An identity pose returns the same buffer. */
export function applyPose(src: Float32Array, pose: number[] | null | undefined): Float32Array {
  if (!poseMoves(pose) || !pose) return src;
  const out = new Float32Array(src.length);
  const m = pose;
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i], y = src[i + 1], z = src[i + 2];
    out[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }
  return out;
}

/**
 * Return the trimmed surface for this feature. `build` runs only when the CAD
 * identity or the trim settings change. A new pose reuses the same triangles.
 */
export function lookupTrim(
  memo: Map<number, TrimEntry>,
  id: number,
  spec: TrimSpec,
  pose: number[] | null,
  build: () => TrimBuilt,
): TrimEntry {
  const key = trimSurfaceKey(spec);
  let e = memo.get(id);
  if (!e || e.key !== key) {
    const built = build();
    e = { key, localTri: built.tri, localEdges: built.edges, pose: null, tri: built.tri, edges: built.edges };
    memo.set(id, e);
  }
  if (e.pose !== pose) {
    e.tri = applyPose(e.localTri, pose);
    e.edges = applyPose(e.localEdges, pose);
    e.pose = pose;
  }
  return e;
}
