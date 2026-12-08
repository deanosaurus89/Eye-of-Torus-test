// 2026.0.90: thin curve highlight, Trimmed/Untrimmed, one CAD colour.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://127.0.0.1:8894/';
  srv = spawn('npx', ['serve', '-l', '8894', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('pageerror', (e) => fail(e.stack || String(e)));

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.startFitMode);
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());

  const curves = await page.evaluate(() => {
    const A = window.__app;
    A.viewer.view('iso');
    const fit = (x) => ({ type: 'Kreis', center: [x, 0, 0], normal: [0, 0, 1], radius: 8, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 16 });
    A.viewer.clearPrims();
    A.viewer.addPrimitive(fit(0), 0xc2410c, true, undefined, false, true);
    A.viewer.addPrimitive(fit(21), 0x1d4ed8, true, undefined, false, true);
    let maxR = 0, tubes = 0;
    A.viewer.prims.traverse((o) => {
      const p = o.geometry?.parameters;
      if (o.geometry?.type === 'TubeGeometry' && p && typeof p.radius === 'number') { tubes++; maxR = Math.max(maxR, p.radius); }
    });
    return { tubes, maxR };
  });
  if (curves.tubes < 2) fail('circle strokes missing ' + JSON.stringify(curves));
  if (!(curves.maxR < 1.5)) fail('circle stroke is too thick to separate a 5 mm gap ' + JSON.stringify(curves));
  const zoomed = await page.evaluate(async () => {
    const A = window.__app;
    const cam = A.viewer.camera;
    const pxOf = () => {
      let radius = 0;
      const at = { x: 0, y: 0, z: 0 };
      A.viewer.prims.traverse((o) => {
        const s = o.userData?.pxStroke;
        if (s) { radius = s.radius; at.x = s.at.x; at.y = s.at.y; at.z = s.at.z; }
      });
      const dx = cam.position.x - at.x, dy = cam.position.y - at.y, dz = cam.position.z - at.z;
      const dist = Math.max(1e-4, Math.hypot(dx, dy, dz));
      const height = 2 * Math.tan((cam.fov * Math.PI) / 360) * dist;
      const px = Math.max(1, A.viewer.renderer.domElement.clientHeight || 800);
      return radius / (height / px);
    };
    const before = pxOf();
    cam.position.multiplyScalar(0.25);
    cam.updateMatrixWorld();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { before, after: pxOf() };
  });
  if (Math.abs(zoomed.before - 1.75) > 0.4 || Math.abs(zoomed.after - 1.75) > 0.4) fail('stroke is not a constant 1.75 px ' + JSON.stringify(zoomed));
  await page.screenshot({ path: 'docs/release090-circles.png' });

  await page.setInputFiles('#cad-file', STEP);
  await page.waitForFunction(() => (window.__app.cad?.faces?.length ?? 0) > 0, null, { timeout: 180000 });
  const cad = await page.evaluate(async () => {
    const A = window.__app;
    const colors = new Set();
    A.viewer.scene.traverse((o) => {
      if (o.userData?.face != null && o.material?.color) colors.add(o.material.color.getHexString());
    });
    A.startFitMode('Zylinder', 'soll');
    const face = A.cad.faces.find((f) => f.geom?.type === 'Zylinder') || A.cad.faces[0];
    await A.previewFromCad({ id: face.id, p: face.center, normal: face.geom?.normal || [0, 0, 1] });
    const half = !!document.querySelector('[data-a="shellhalf"]');
    const trimmed = document.querySelector('[data-a="trimface"]')?.textContent || '';
    const full = document.querySelector('[data-a="trimfull"]')?.textContent || '';
    return { colors: [...colors], half, trimmed, full };
  });
  if (cad.half) fail('half wording is still in the creation panel');
  if (!/Trimmed/.test(cad.trimmed) || !/Untrimmed/.test(cad.full)) fail('extent buttons missing ' + JSON.stringify(cad));
  if (cad.colors.length !== 1) fail('CAD faces are not one colour ' + JSON.stringify(cad.colors));

  if (!process.exitCode) console.log('release090: OK');
} finally {
  await browser.close();
  srv?.kill();
}
