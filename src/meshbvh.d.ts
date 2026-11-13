/** Runtime module is the MeshBVH file alone, so workers do not pull the package barrel. */
declare module 'three-mesh-bvh/src/core/MeshBVH.js' {
  import type { BufferGeometry, Vector3 } from 'three';
  export class MeshBVH {
    constructor(geometry: BufferGeometry, options?: { indirect?: boolean });
    closestPointToPoint(point: Vector3, target?: object, minThreshold?: number, maxThreshold?: number): { point: Vector3; distance: number; faceIndex: number } | null;
  }
}
