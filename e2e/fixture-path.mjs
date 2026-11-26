// Compressed meshes used by the browser checks. Training, flange and island parts also live under public/samples.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function fixtureMesh(name) {
  for (const rel of ['../tests/fixtures/samples/' + name, '../public/samples/' + name]) {
    const p = fileURLToPath(new URL(rel, import.meta.url));
    if (existsSync(p)) return p;
  }
  return null;
}

/** Path to a local fixture, or a clean skip when this checkout does not have the file. */
export function requireFixture(name) {
  const p = fixtureMesh(name);
  if (!p) {
    console.log('skip: ' + name + ' is not in this checkout (tests/fixtures/samples is not stored in git)');
    process.exit(0);
  }
  return p;
}
