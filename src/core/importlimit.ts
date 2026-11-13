/**
 * Unpacked size limit for a mesh or a project zip entry.
 * Gzip and zip imports already refuse to expand past this; a raw STL, PLY or OBJ uses the same ceiling.
 * 256 MB covers a dense scan and stops a zip bomb or an accidental huge export.
 */
export const MESH_BYTE_CAP = 256 * 1024 * 1024;

export function meshTooLarge(bytes: number): string | null {
  if (!Number.isFinite(bytes) || bytes < 0 || bytes > MESH_BYTE_CAP)
    return `This mesh is larger than ${MESH_BYTE_CAP / 1048576} MB. Export a coarser mesh or a smaller region.`;
  return null;
}
