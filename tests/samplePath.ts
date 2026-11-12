// Demo parts: public ones in public/samples (shown in the app), test-only ones in tests/fixtures/samples.
// pruefplatte/freiform STLs are committed. .cursorignore omits them from the Cursor app publish pack.
// If a checkout is missing them:
//   python3 scripts/make_scan_parts.py tests/fixtures/samples pruefplatte freiform
import { existsSync } from 'node:fs';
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
  return trySamplePath(name) != null;
}
