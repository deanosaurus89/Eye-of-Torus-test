// Meshes the app does not ship. They stay on disk under tests/fixtures/samples and are gitignored.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function fixtureMesh(name) {
  const p = fileURLToPath(new URL('../tests/fixtures/samples/' + name, import.meta.url));
  return existsSync(p) ? p : null;
}

/** Path to a local fixture, or a clean skip when this checkout does not have the file. */
export function requireFixture(name) {
  const p = fixtureMesh(name);
  if (!p) {
    console.log('skip: ' + name + ' is not on disk (gitignored test fixture)');
    process.exit(0);
  }
  return p;
}
