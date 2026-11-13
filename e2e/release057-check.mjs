// 2026.0.57: import filter, dimension pairs, saved view, angle quadrant, phone handle.
// Does not touch model-lock baselines.
// node e2e/release057-check.mjs [URL|-] [--shots dir]
import { chromium, devices } from 'playwright';
import { requireFixture } from './fixture-path.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const shotAt = argv.indexOf('--shots');
const shotDir = shotAt >= 0 ? argv[shotAt + 1] : '';
const args = argv.filter((a, i) => a !== '--shots' && (shotAt < 0 || i !== shotAt + 1) && !a.startsWith('--'));
let BASE = args[0] && args[0] !== '-' ? args[0] : null, srv = null;
if (!BASE) { BASE = 'http://localhost:8778/'; srv = spawn('npx', ['serve', '-l', '8778', 'dist'], { stdio: 'ignore' }); await sleep(2500); }
if (shotDir) mkdirSync(shotDir, { recursive: true });
const STL = requireFixture('beispielteil.stl.gz');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(BASE + (BASE.includes('?') ? '&' : '?') + 'nodemo');
await sleep(1200);

const accept = await page.locator('#file').getAttribute('accept');
if (!accept || !accept.includes('application/octet-stream') || !accept.includes('.csv') || !accept.includes('.stl') || !accept.includes('.stp') || !accept.includes('.igs'))
  fail('desktop accept filter ' + accept);
const ios = await page.evaluate(() => window.__app.importAcceptAttribute('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'));
if (ios !== null) fail('iOS accept should be omitted, got ' + ios);

await page.setInputFiles('#file', STL);
await page.waitForSelector('#unit-dlg', { timeout: 180000 });
await page.click('#unit-dlg [data-ok]');
await sleep(3000);

const report = await page.evaluate(async () => {
  const A = window.__app, S = A.state, w = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = [];
  const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
  const add = (type, fit) => {
    const f = { id: S.nextId++, name: type + ' ' + S.nextId, type, measured: { ...Z, type, ...fit }, pointCount: 0, method: 'Konstruiert', color: 0x1565c0, indices: new Uint32Array(0) };
    S.features.push(f); S.typeCount[type] = (S.typeCount[type] ?? 0) + 1; return f;
  };
  const distOf = async (a, b) => {
    A.startDistanceMode();
    S.mode.a = a.id; S.mode.b = b.id; S.mode.slot = 0; S.mode.comp = '3D';
    A.updateDistancePreview();
    const style = S.preview?.fit?.dimStyle;
    const pair = S.preview?.fit?.dimPair;
    const before = S.features.length;
    await A.commitPreview(); await w(30);
    const f = S.features[before];
    const g = A.dimGeometry(f.measured, '3D', f.dim);
    return { f, style, pair, connector: !!g.connector, wlen: Math.hypot(g.w1[0][0] - g.w1[1][0], g.w1[0][1] - g.w1[1][1], g.w1[0][2] - g.w1[1][2]) };
  };
  const look = (ids) => { S.sel = ids; const f = S.features.find((x) => x.id === ids[0]); const c = f.measured.center; A.viewer.focus(c, 40, [0.4, -0.7, 0.5]); A.renderAll(); };

  const c1 = add('Kreis', { center: [0, 0, 30], normal: [0, 0, 1], radius: 6, diameter: 12 });
  const c2 = add('Kreis', { center: [22, 0, 30], normal: [0, 0, 1], radius: 4, diameter: 8 });
  const co = await distOf(c1, c2);
  if (co.pair !== 'circle-circle' || co.style !== 'witness' || co.connector || co.wlen < 0.05) out.push('coplanar circles ' + JSON.stringify({ pair: co.pair, style: co.style, connector: co.connector, wlen: co.wlen }));
  look([co.f.id]);

  const c3 = add('Kreis', { center: [0, 28, 30], normal: [0, 0, 1], radius: 5, diameter: 10 });
  const c4 = add('Kreis', { center: [14, 28, 42], normal: [0, 0, 1], radius: 5, diameter: 10 });
  const off = await distOf(c3, c4);
  // 0.58 draws the offset in the dimension plane (witness lines). The pair rule stays connector.
  if (off.pair !== 'circle-offset' || off.style !== 'connector' || off.connector || off.wlen < 0.05) out.push('offset circles ' + JSON.stringify({ pair: off.pair, style: off.style, connector: off.connector, wlen: off.wlen }));
  look([off.f.id]);

  const pl = add('Ebene', { center: [40, 0, 20], normal: [0, 0, 1] });
  const cy = add('Zylinder', { center: [40, 16, 34], normal: [1, 0, 0], direction: [1, 0, 0], radius: 5, diameter: 10, length: 20 });
  const pc = await distOf(pl, cy);
  if (pc.pair !== 'plane-axis' || pc.style !== 'witness' || pc.connector) out.push('plane-cylinder ' + JSON.stringify({ pair: pc.pair, style: pc.style, connector: pc.connector }));
  if (Math.abs(pc.f.measured.distance - 14) > 1e-6) out.push('plane-cylinder distance ' + pc.f.measured.distance);
  look([pc.f.id]);

  A.saveDimView(co.f.id, false);
  const savedPlane = co.f.dim.plane.slice();
  const savedCam = A.viewer.getCamera();
  co.f.dim.plane = [1, 0, 0];
  A.viewer.view('iso');
  const view = S.dimViews.at(-1);
  if (!view || !view.planes[String(co.f.id)] || !view.camera?.position) out.push('saved view missing');
  A.recallDimView(view.id);
  const back = A.viewer.getCamera();
  const drifted = savedCam.position.some((v, i) => Math.abs(v - back.position[i]) > 1e-4);
  if (drifted) out.push('recall camera drifted');
  if (co.f.dim.plane.some((v, i) => Math.abs(v - savedPlane[i]) > 1e-9)) out.push('recall plane drifted');
  const round = await A.roundtrip();
  if (!round || !S.dimViews.length) out.push('project dropped the dimension view');

  const pa = add('Ebene', { center: [0, -30, 0], normal: [1, 0, 0] });
  const pb = add('Ebene', { center: [0, -30, 0], normal: [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6), 0] });
  A.startConstruct('Winkel', 'an-2'); A.conPick(pa.id); A.conPick(pb.id); await w(40);
  if (S.preview?.fit?.type !== 'Winkel') out.push('angle preview missing');
  else {
    const fit = S.preview.fit;
    const place = (dir) => {
      const p = [fit.center[0] + dir[0], fit.center[1] + dir[1], fit.center[2] + dir[2]];
      A.viewer.focus(fit.center, 30, [0, 0, 1]);
      const s = A.viewer.camera.position.clone().set(p[0], p[1], p[2]).project(A.viewer.camera);
      const r = A.viewer.renderer.domElement.getBoundingClientRect();
      return { x: r.left + (s.x + 1) / 2 * r.width, y: r.top + (1 - s.y) / 2 * r.height };
    };
    const acutePt = place([1, 0.05, 0]);
    const suppPt = place([0, 1, 0]);
    A.angleHover(acutePt.x, acutePt.y, false);
    if (S.mode.variant !== 'acute') out.push('acute quadrant ' + S.mode.variant);
    A.angleHover(suppPt.x, suppPt.y, false);
    if (S.mode.variant !== 'supplement') out.push('supplement quadrant ' + S.mode.variant);
    A.angleHover(acutePt.x, acutePt.y, true);
    if (S.mode.variant !== 'explement') out.push('alt explement ' + S.mode.variant);
    if (!A.angleDoubleTap(10, 10)) { /* first tap arms */ }
    if (!A.angleDoubleTap(12, 11)) out.push('double-tap did not register');
    if (S.mode.variant !== 'explement' || !S.mode.expLock) out.push('double-tap explement ' + S.mode.variant);
    await A.commitPreview(); await w(20);
    const ang = S.features.find((f) => f.type === 'Winkel');
    if (ang?.ang?.variant !== 'explement') out.push('committed variant ' + ang?.ang?.variant);
    for (const k of ['Winkelwert', 'Winkel 180', 'Winkel 360']) A.addControl(k, ang.id);
    const kinds = S.controls.filter((c) => c.featureIds[0] === ang.id).map((c) => c.kind);
    if (kinds.join(',') !== 'Winkelwert,Winkel 180,Winkel 360') out.push('controls ' + kinds.join(','));
  }
  return { out, ids: { co: co.f.id, off: off.f.id, pc: pc.f.id } };
});
if (report.out.length) fail(report.out.join(' | '));
else console.log('release057: pairs, saved view, angle quadrant');

const shot = async (name, id) => {
  if (!shotDir || id == null) return;
  await page.evaluate((id) => {
    const A = window.__app, S = A.state;
    const f = S.features.find((x) => x.id === id);
    const keep = new Set([id, ...(f.refs ?? [])]);
    for (const g of S.features) { if (keep.has(g.id)) S.hidden.delete(g.id); else S.hidden.add(g.id); }
    const span = Math.max(18, f.measured.distance || 18);
    A.viewer.focus(f.measured.center, span, [0.35, -0.75, 0.55]);
    A.renderAll();
  }, id);
  await sleep(300);
  await page.screenshot({ path: `${shotDir}/${name}.png` });
};
await shot('coplanar-circles', report.ids?.co);
await shot('offset-circles', report.ids?.off);
await shot('plane-cylinder', report.ids?.pc);
if (shotDir) {
  await page.evaluate(() => {
    const A = window.__app, S = A.state;
    const ang = S.features.find((f) => f.type === 'Winkel');
    if (!ang) return;
    const keep = new Set([ang.id, ...(ang.refs ?? [])]);
    for (const g of S.features) { if (keep.has(g.id)) S.hidden.delete(g.id); else S.hidden.add(g.id); }
    S.sel = [ang.id]; A.viewer.focus(ang.measured.center, 25, [0, 0, 1]); A.renderAll();
  });
  await sleep(200);
  await page.screenshot({ path: `${shotDir}/angle-quadrant.png` });
}

await page.close();
const phone = await browser.newPage({ ...devices['iPhone 13'] });
phone.on('pageerror', (e) => errors.push(String(e)));
await phone.goto(BASE + (BASE.includes('?') ? '&' : '?') + 'nodemo');
await sleep(800);
const handle = await phone.evaluate(async () => {
  const el = document.getElementById('dialog-edge');
  const mark = el.querySelector('i');
  const box = el.getBoundingClientRect();
  const markBox = mark.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  el.click();
  await wait(350);
  const open = document.body.classList.contains('show-dialog');
  const pane = document.getElementById('dialog-pane').getBoundingClientRect();
  const scene = document.getElementById('scene').getBoundingClientRect();
  el.click();
  await wait(50);
  const closed = !document.body.classList.contains('show-dialog');
  return {
    display: cs.display, w: box.width, h: box.height, mw: markBox.width, mh: markBox.height,
    right: window.innerWidth - box.right, top: box.top, bottomGap: window.innerHeight - box.bottom,
    open, closed, paneTop: pane.top, paneRight: window.innerWidth - pane.right,
    sceneTop: scene.top, side: Math.abs(pane.top - scene.top) < 4 && pane.bottom > scene.bottom - 4,
  };
});
if (handle.display === 'none') fail('phone handle hidden');
if (Math.abs(handle.w - 44) > 2 || Math.abs(handle.h - 88) > 2) fail('tap target ' + handle.w + 'x' + handle.h);
if (Math.abs(handle.mw - 12) > 2 || Math.abs(handle.mh - 44) > 2) fail('visible mark ' + handle.mw + 'x' + handle.mh);
if (handle.right > 2) fail('handle not on the right edge ' + handle.right);
if (handle.bottomGap < 40) fail('handle sits on the bottom edge');
if (!handle.open || !handle.closed) fail('handle did not toggle the dialog ' + JSON.stringify(handle));
if (!handle.side || Math.abs(handle.paneRight) > 4) fail('dialog is not a right-edge sheet ' + JSON.stringify(handle));
if (shotDir) await phone.screenshot({ path: `${shotDir}/phone-handle.png` });
console.log('release057: phone handle', JSON.stringify(handle));
await phone.close();

if (errors.length) fail('page errors ' + errors.join(' | '));
await browser.close();
srv?.kill();
console.log(process.exitCode ? 'release057: FEHLER' : 'release057: OK');
