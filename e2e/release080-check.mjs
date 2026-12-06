// 2026.0.80: curve stroke on a CAD face, N-point split view Solve, Auto pre-align and best fit.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8866/';
  srv = spawn('npx', ['serve', '-l', '8866', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.startFitMode && window.__app.cadOpen);
  await page.setInputFiles('#cad-file', STEP);
  await page.waitForFunction(() => (window.__app.cad?.name || '').includes('mini-round'), null, { timeout: 180000 });
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());

  const curve = await page.evaluate(async () => {
    const A = window.__app;
    A.startFitMode('Kreis', 'soll');
    const face = A.cad.faces.find((f) => f.geom?.edges?.some((e) => e.kind === 'circle' && (e.radius ?? 0) > 2));
    const edge = face?.geom?.edges?.find((e) => e.kind === 'circle' && (e.radius ?? 0) > 2);
    if (!edge) return { missing: true };
    await A.previewFromCad({ id: face.id, p: edge.mid, normal: edge.normal ?? [0, 0, 1] });
    let tubes = 0;
    A.viewer.prims.traverse((o) => {
      if (o.isMesh && o.geometry?.type === 'TubeGeometry' && o.material && o.material.depthTest === false) tubes++;
    });
    return { type: A.state.preview?.fit?.type ?? '', tubes };
  });
  if (curve.missing || curve.type !== 'Kreis' || curve.tubes < 2) fail('circle preview is not a stroke on top of the face ' + JSON.stringify(curve));

  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());

  await page.click('[data-tab="merkmale"]');
  await page.click('#btn-align-open');
  await page.click('[data-pre="points"]');
  await page.waitForSelector('#align-split canvas');
  const panes = await page.locator('#align-split canvas').count();
  if (panes !== 2) fail('N-point did not open two viewports ' + panes);

  const placed = await page.evaluate(() => {
    const A = window.__app;
    const g = A.viewer.model.geometry.getAttribute('position').array;
    const at = (i) => [g[3 * i], g[3 * i + 1], g[3 * i + 2]];
    const n = g.length / 3;
    const pts = [at(0)];
    for (let i = 1; i < n && pts.length < 3; i += Math.max(1, Math.floor(n / 40))) {
      const p = at(i);
      if (pts.length === 1) { if (Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1], p[2] - pts[0][2]) > 8) pts.push(p); continue; }
      const ax = pts[1][0] - pts[0][0], ay = pts[1][1] - pts[0][1], az = pts[1][2] - pts[0][2];
      const bx = p[0] - pts[0][0], by = p[1] - pts[0][1], bz = p[2] - pts[0][2];
      const area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
      if (area > 30) pts.push(p);
    }
    const before = at(0).slice();
    for (const p of pts) A.alignAddPair(p, [p[0] + 5, p[1], p[2]]);
    return { before, n: pts.length };
  });
  if (placed.n < 3) fail('could not place 3 pairs');
  await page.waitForFunction(() => {
    const tags = [...document.querySelectorAll('#align-split .split-tag')].map((el) => el.textContent.trim());
    return tags.includes('1') && tags.includes('2') && tags.includes('3');
  }, null, { timeout: 5000 });
  const solve = page.locator('#dialog [data-solve]');
  if (await solve.isDisabled()) fail('Solve stays disabled after 3 pairs');
  await solve.click();
  await page.waitForFunction(() => window.__app.activeAlign !== 0 && window.__app.alignments.length >= 1, null, { timeout: 20000 });
  const moved = await page.evaluate((before) => {
    const A = window.__app;
    const g = A.viewer.model.geometry.getAttribute('position').array;
    const m = A.alignPoseCopy?.() || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const x = m[0] * g[0] + m[4] * g[1] + m[8] * g[2] + m[12];
    const note = document.querySelector('#dialog .align-rms')?.textContent || '';
    return { x, dx: x - before[0], note, active: A.activeAlign };
  }, placed.before);
  if (Math.abs(moved.dx - 5) > 0.2) fail('Solve did not move the mesh ' + JSON.stringify(moved));
  if (!/RMS/.test(moved.note)) fail('Solve did not show the RMS ' + moved.note);

  const beforeFit = await page.evaluate(() => { const A = window.__app; const g = A.viewer.model.geometry.getAttribute('position').array; const m = A.alignPoseCopy(); return m[0] * g[0] + m[4] * g[1] + m[8] * g[2] + m[12]; });
  await page.click('#dialog [data-pre="auto"]');
  await page.waitForFunction((n) => window.__app.alignments.length > n, 1, { timeout: 30000 });
  await page.click('#dialog [data-icp]');
  await page.waitForFunction(() => /Best-fit|RMS/.test(document.querySelector('#dialog .align-rms')?.textContent || ''), null, { timeout: 30000 });
  await page.click('#dialog [data-orig]');
  await page.waitForFunction(() => window.__app.activeAlign === 0);
  const back = await page.evaluate(() => { const A = window.__app; const g = A.viewer.model.geometry.getAttribute('position').array; const m = A.alignPoseCopy(); return m[0] * g[0] + m[4] * g[1] + m[8] * g[2] + m[12]; });
  if (Math.abs(back - placed.before[0]) > 0.3) fail('Original did not restore the scan ' + back + ' vs ' + placed.before[0]);
  await page.evaluate(() => document.querySelector('#q-undo').click());
  await page.waitForFunction(() => window.__app.activeAlign !== 0);
  await page.evaluate(() => document.querySelector('#q-redo').click());
  await page.waitForFunction(() => window.__app.activeAlign === 0);
  if (beforeFit === undefined) fail('missing mesh');

  if (errors.length) fail(errors.join(' | '));
  else if (!process.exitCode) console.log('release080: OK');
} finally {
  await browser.close();
  srv?.kill();
}
