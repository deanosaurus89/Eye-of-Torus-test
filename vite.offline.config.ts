// Single-file test build. OpenCascade is replaced by a stub. The regular vite.config.ts is unchanged.
import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const version: string = JSON.parse(readFileSync('./package.json', 'utf8')).version;
const rev = (() => { try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'dev'; } })();
const threeSrc = fileURLToPath(new URL('./node_modules/three/src/Three.js', import.meta.url));
const ocJs = fileURLToPath(new URL('./src/offline/oc-stub.js', import.meta.url));
/** The worker imports the wasm with ?url. Alias does not catch that query, so a plugin does. */
function hideOpenCascade() {
  return {
    name: 'oc-offline',
    enforce: 'pre' as const,
    resolveId(id: string) {
      if (id.includes('opencascade.full.js')) return ocJs;
      if (id.includes('opencascade.full.wasm')) return '\0oc-wasm-url';
    },
    load(id: string) {
      if (id === '\0oc-wasm-url') return 'export default ""';
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [hideOpenCascade()],
  define: {
    __OFFLINE__: 'true',
    __BUILD__: JSON.stringify({ version, rev, date: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' }),
  },
  resolve: {
    alias: [{ find: /^three$/, replacement: threeSrc }],
  },
  worker: { format: 'iife', plugins: () => [hideOpenCascade()] },
  build: {
    target: 'es2020',
    outDir: 'dist-offline',
    emptyOutDir: true,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 8000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
