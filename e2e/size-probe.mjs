// Measure import / pick / plane-fit against triangle count. Not a regression test.
// node e2e/size-probe.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { writeFileSync, closeSync, openSync, writeSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 8821;
const sizes = [100_000, 500_000, 1_000_000, 2_000_000];

function gridStl(path, tris) {
  const cells = Math.ceil(tris / 2);
  const n = Math.ceil(Math.sqrt(cells));
  const faces = n * n * 2;
  const fd = openSync(path, 'w');
  const head = Buffer.alloc(84);
  head.writeUInt32LE(faces, 80);
  writeSync(fd, head);
  const rec = Buffer.alloc(50);
  rec.writeFloatLE(0, 0); rec.writeFloatLE(0, 4); rec.writeFloatLE(1, 8);
  const s = 200 / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * s, y = j * s, x2 = x + s, y2 = y + s;
    const put = (ax, ay, bx, by, cx, cy) => {
      const p = [ax, ay, 0, bx, by, 0, cx, cy, 0];
      for (let k = 0; k < 9; k++) rec.writeFloatLE(p[k], 12 + 4 * k);
      writeSync(fd, rec);
    };
    put(x, y, x2, y, x2, y2);
    put(x, y, x2, y2, x, y2);
  }
  closeSync(fd);
  return faces;
}

const srv = spawn('npx', ['serve', '-l', String(PORT), 'dist'], { stdio: 'ignore' });
await sleep(1500);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const rows = [];
try {
  await page.goto('http://127.0.0.1:' + PORT + '/?nodemo');
  await page.waitForSelector('#btn-sample');
  for (const want of sizes) {
    const file = `/tmp/mw-probe-${want}.stl`;
    const tWrite = Date.now();
    const faces = gridStl(file, want);
    console.log('wrote', faces, 'tris in', Date.now() - tWrite, 'ms');
    const t0 = Date.now();
    await page.locator('#file').setInputFiles(file);
    const unit = page.locator('#unit-dlg');
    try { await unit.waitFor({ state: 'visible', timeout: 15000 }); await page.click('#unit-dlg [data-u="mm"]'); await page.click('#unit-dlg [data-ok]'); } catch { /* none */ }
    await page.waitForFunction((n) => (window.__app.state.data?.triCount ?? 0) >= n * 0.9, faces, { timeout: 180000 });
    const importMs = Date.now() - t0;
    const timed = await page.evaluate(async () => {
      const A = window.__app, v = A.viewer;
      v.view('+Z');
      const r = v.renderer.domElement.getBoundingClientRect();
      const t1 = performance.now();
      const h = v.pick(r.left + r.width / 2, r.top + r.height / 2);
      const pickMs = performance.now() - t1;
      let fitMs = null, pts = 0;
      if (h) {
        A.startFitMode('Ebene');
        const t2 = performance.now();
        await A.previewByClick(h);
        fitMs = performance.now() - t2;
        pts = A.state.preview?.indices?.length ?? 0;
        A.state.preview = null;
        A.state.mode = null;
      }
      const g = v.model.geometry;
      const bytes = g.getAttribute('position').array.byteLength + (g.getIndex()?.array.byteLength ?? 0);
      return { tris: A.state.data.triCount, pickMs, fitMs, pts, bytes };
    });
    const row = { want, faces, importMs, ...timed, fileMB: faces * 50 / 1048576 };
    rows.push(row);
    console.log(JSON.stringify(row));
    await page.evaluate(() => window.__app.emptyProject());
    await sleep(300);
  }
  writeFileSync('/tmp/mw-size-probe.json', JSON.stringify(rows, null, 2));
} catch (e) {
  console.error(e);
  writeFileSync('/tmp/mw-size-probe.json', JSON.stringify({ rows, error: String(e) }, null, 2));
  process.exitCode = 1;
}
await browser.close();
srv.kill();
