// Stub for the regular web build. The offline Vite config replaces this file
// with a generated module that carries the sample bytes. Returning null keeps
// the existing fetch('./samples/...') path.
export interface OfflineSample {
  key: string;
  name: string;
  file: string;
  kind: string;
  description: string;
  triangles: number;
  bytes: number;
  thumb: string;
  default?: boolean;
  cad?: boolean;
  hidden?: boolean;
}
type Packed = { index: OfflineSample[]; files: Record<string, string> };
function packed(): Packed | null {
  return (globalThis as { __MW_SAMPLES?: Packed }).__MW_SAMPLES ?? null;
}
export function offlineSampleIndex(): OfflineSample[] | null { return packed()?.index ?? null; }
export function offlineSampleBytes(file: string): Uint8Array | null {
  const b64 = packed()?.files[file];
  if (!b64) return null;
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
