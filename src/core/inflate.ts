// Bounded decompression for user-supplied gzip/ZIP (project + mesh import).
import { gunzipSync, unzipSync, type Unzipped } from 'fflate';

/** Hard caps so a crafted archive cannot exhaust the tab. */
export const MAX_COMPRESSED_BYTES = 200 * 1024 * 1024;
export const MAX_UNCOMPRESSED_BYTES = 512 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 64;
export const MAX_EXPANSION_RATIO = 200;

function checkCompressed(data: Uint8Array, kind: string): void {
  if (data.byteLength > MAX_COMPRESSED_BYTES) throw new Error(`${kind} is too large to open`);
}

function checkOutput(compressed: number, out: number, kind: string): void {
  if (out > MAX_UNCOMPRESSED_BYTES) throw new Error(`${kind} expands beyond the size limit`);
  if (compressed > 0 && out / compressed > MAX_EXPANSION_RATIO) throw new Error(`${kind} has a suspicious compression ratio`);
}

/** gunzip with size / expansion-ratio limits. */
export function safeGunzip(data: Uint8Array, kind = 'File'): Uint8Array<ArrayBuffer> {
  checkCompressed(data, kind);
  const out = gunzipSync(data);
  checkOutput(data.byteLength, out.byteLength, kind);
  return new Uint8Array(out); // copy onto ArrayBuffer for TS + callers that reassign TypedArrays
}

/** unzipSync with entry count, per-entry, and total uncompressed limits. */
export function safeUnzip(data: Uint8Array, kind = 'Project'): Unzipped {
  checkCompressed(data, kind);
  let entries = 0;
  let declared = 0;
  const z = unzipSync(data, {
    filter(file) {
      entries++;
      if (entries > MAX_ZIP_ENTRIES) throw new Error(`${kind} has too many entries`);
      if (file.originalSize > MAX_UNCOMPRESSED_BYTES) throw new Error(`${kind} entry is too large`);
      declared += file.originalSize;
      if (declared > MAX_UNCOMPRESSED_BYTES) throw new Error(`${kind} expands beyond the size limit`);
      return true;
    },
  });
  let total = 0;
  for (const u of Object.values(z)) total += u.byteLength;
  checkOutput(data.byteLength, total, kind);
  return z;
}
