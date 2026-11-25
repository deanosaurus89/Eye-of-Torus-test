import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const version: string = JSON.parse(readFileSync('./package.json', 'utf8')).version;
const rev = (() => { try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'dev'; } })();
const buildInfo = () => JSON.stringify({ version, rev, date: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' });
/** version.json and the tester checklist sit next to index.html. The checklist reads version.json. */
const checklistHtml = () => readFileSync(fileURLToPath(new URL('./e2e/test-checklist.html', import.meta.url)));
const versionJson = {
  name: 'version-json',
  generateBundle(this: any) {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: buildInfo() });
    this.emitFile({ type: 'asset', fileName: 'test.html', source: checklistHtml() });
  },
  configureServer(server: any) {
    server.middlewares.use((req: any, res: any, next: any) => {
      const path = req.url?.split('?')[0] ?? '';
      if (path.endsWith('/version.json')) { res.setHeader('Content-Type', 'application/json'); res.end(buildInfo()); }
      else if (path.endsWith('/test.html')) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(checklistHtml()); }
      else next();
    });
  },
};
/** Public base path. Default '/' is a domain root (a future host such as Vercel).
 *  Set VITE_BASE to override (include the trailing slash), e.g. VITE_BASE=./ for relative
 *  asset URLs. PAGES_BASE is still read when VITE_BASE is unset; nothing sets it for GitHub Pages anymore. */
const publicBase = (): string => {
  const fromEnv = process.env.VITE_BASE ?? process.env.PAGES_BASE;
  if (fromEnv == null || fromEnv === '') return '/';
  return fromEnv;
};
const threeSrc = fileURLToPath(new URL('./node_modules/three/src/Three.js', import.meta.url));
/** One three chunk and one BVH chunk. Workers keep only the math they import, not the renderer. */
function manualChunks(id: string): string | undefined {
  if (id.includes('three-mesh-bvh')) return 'three-mesh-bvh';
  if (id.includes('/three/src/')) return 'three';
}
export default defineConfig({
  plugins: [versionJson],
  base: publicBase(),
  define: { __OFFLINE__: 'false', __BUILD__: JSON.stringify({ version, rev, date: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' }) },
  resolve: {
    // The prebundled `three` entry is one file, so any import pulls the renderer.
    // The source graph tree-shakes: the app keeps one three chunk, workers only the math they use.
    alias: [{ find: /^three$/, replacement: threeSrc }],
  },
  worker: { format: 'es', rollupOptions: { output: { manualChunks } } },
  build: {
    target: 'es2020',
    outDir: 'dist',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },
  test: { globals: true, environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 120000 },
});
