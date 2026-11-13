// Demo parts live in public/samples. The two large test scans (pruefplatte, freiform) are local
// only: they are gitignored so the publish pack stays small. Regenerate with
//   python3 scripts/make_scan_parts.py tests/fixtures/samples pruefplatte freiform
// Tests that need them skip when the files are absent.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

export function trySamplePath(name: string): string | null {
  for (const d of ['../public/samples/', './fixtures/samples/']) {
    const p = fileURLToPath(new URL(d + name, import.meta.url));
    if (existsSync(p)) return p;
  }
  return null;
}

export function samplePath(name: string): string {
  const p = trySamplePath(name);
  if (!p) throw new Error('sample not found: ' + name);
  return p;
}

export function sampleExists(name: string): boolean {
  return trySamplePath(name) != null || (name.endsWith('.stl') && trySamplePath(name + '.gz') != null);
}

/** File bytes, gunzipped when the sample is stored as .gz. */
export function readSample(name: string): ArrayBuffer {
  const p = trySamplePath(name) ?? (name.endsWith('.gz') ? null : trySamplePath(name + '.gz'));
  if (!p) throw new Error('sample not found: ' + name);
  let b: Buffer = readFileSync(p);
  if (p.endsWith('.gz') || (b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b)) b = gunzipSync(b);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}
