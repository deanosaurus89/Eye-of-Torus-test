// 2026.0.56: a dimension keeps its plane through a full orbit. Does not touch model-lock baselines.
// node e2e/dim-plane-check.mjs [URL|-]
import { chromium } from 'playwright';
import { requireFixture } from './fixture-path.mjs';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
let BASE = args[0] && args[0] !== '-' ? args[0] : null, srv = null;
if (!BASE) { BASE = 'http://localhost:8776/'; srv = spawn('npx', ['serve', '-l', '8776', 'dist'], { stdio: 'ignore' }); await sleep(2500); }
const STL = requireFixture('beispielteil.stl.gz');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(BASE + '?nodemo');
await sleep(1500);
await page.setInputFiles('#file', STL);
await page.waitForSelector('#unit-dlg', { timeout: 180000 });
await page.click('#unit-dlg [data-ok]');
await sleep(4000);
const report = await page.evaluate(async () => {
  const A = window.__app, S = A.state, w = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = [];
  const T = A.TRAIN_FEATS;
  const mk = async (mode, p, n) => {
    S.preview = null; S.opts.pick = 1.5; A.startFitMode(mode); await w(40);
    await A.previewByClick(A.hitAt(p, n)); await w(80);
    const k = S.features.length; await A.commitPreview(); await w(60);
    return S.features[k];
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const same = (a, b) => len(sub(a, b)) < 1e-6;
  const a = await mk('Ebene', T.A[1], T.A[2]), b = await mk('Ebene', T.B[1], T.B[2]);
  A.startDistanceMode();
  S.mode.a = a.id; S.mode.b = b.id; S.mode.slot = 0; S.mode.comp = '3D';
  A.updateDistancePreview();
  if (!S.mode.plane) out.push('preview plane missing');
  await A.commitPreview(); await w(40);
  const dist = S.features.find((f) => f.type === 'Abstand');
  if (!dist?.dim?.plane) out.push('feature plane not stored');
  const cam = A.viewer.camera, tgt = A.viewer.controls.target;
  const base = cam.position.clone().sub(tgt);
  const axis = base.clone(); axis.set(0.35, -0.2, 0.9).normalize();
  const project = (p) => {
    cam.updateMatrixWorld();
    const mv = cam.matrixWorldInverse.elements, pr = cam.projectionMatrix.elements;
    const x = p[0], y = p[1], z = p[2];
    const wx = mv[0] * x + mv[4] * y + mv[8] * z + mv[12];
    const wy = mv[1] * x + mv[5] * y + mv[9] * z + mv[13];
    const wz = mv[2] * x + mv[6] * y + mv[10] * z + mv[14];
    const ww = mv[3] * x + mv[7] * y + mv[11] * z + mv[15];
    const cx = pr[0] * wx + pr[4] * wy + pr[8] * wz + pr[12] * ww;
    const cy = pr[1] * wx + pr[5] * wy + pr[9] * wz + pr[13] * ww;
    const cw = pr[3] * wx + pr[7] * wy + pr[11] * wz + pr[15] * ww;
    const W = A.viewer.el.clientWidth, H = A.viewer.el.clientHeight;
    return { x: (cx / cw + 1) / 2 * W, y: (1 - cy / cw) / 2 * H };
  };
  const snap = () => {
    const g = A.dimGeometry(dist.measured, dist.dim.comp, dist.dim);
    return { d1: g.d1.slice(), d2: g.d2.slice(), label: g.label.slice(), n: dist.dim.plane.slice(), w1: g.w1.map((p) => p.slice()), u: g.u.slice() };
  };
  const place = (deg) => {
    const o = base.clone().applyAxisAngle(axis, deg * Math.PI / 180);
    cam.position.copy(tgt).add(o);
    A.viewer.controls.update();
    A.renderAll();
  };
  place(0);
  const w0 = snap();
  const s0 = project(w0.label);
  const mid = [(dist.measured.p1[0] + dist.measured.p2[0]) / 2, (dist.measured.p1[1] + dist.measured.p2[1]) / 2, (dist.measured.p1[2] + dist.measured.p2[2]) / 2];
  if (Math.abs(dot(sub(w0.d1, mid), w0.n)) > 1e-4 || Math.abs(dot(sub(w0.d2, mid), w0.n)) > 1e-4 || Math.abs(dot(sub(w0.label, mid), w0.n)) > 1e-4) out.push('dimension not on its plane');
  const wdir = sub(w0.w1[1], w0.w1[0]);
  if (Math.abs(dot(wdir, w0.u)) > 1e-4) out.push('witness not perpendicular ' + dot(wdir, w0.u));
  if (len(sub(w0.w1[0], dist.measured.p1)) < 1e-4) out.push('witness has no gap');
  const circles = () => [...document.querySelectorAll('#leaders circle')].map((c) => ({ x: +c.getAttribute('cx'), y: +c.getAttribute('cy') }));
  const near = (s) => circles().some((c) => Math.hypot(c.x - s.x, c.y - s.y) < 3);
  if (!near(s0)) out.push('label anchor not on screen at 0° ' + JSON.stringify(s0));
  let moved = false;
  for (const deg of [90, 180, 270, 360]) {
    place(deg);
    const w = snap();
    if (!same(w.d1, w0.d1) || !same(w.d2, w0.d2) || !same(w.label, w0.label) || !same(w.n, w0.n)) out.push('world geometry jumped at ' + deg);
    const s = project(w0.label);
    if (!near(s)) out.push('screen anchor left the fixed point at ' + deg);
    if (Math.hypot(s.x - s0.x, s.y - s0.y) > 8) moved = true;
    if (deg === 360 && Math.hypot(s.x - s0.x, s.y - s0.y) > 2) out.push('360° screen drift ' + Math.hypot(s.x - s0.x, s.y - s0.y));
  }
  if (!moved) out.push('orbit did not move the label on screen');
  A.setDistComp('X');
  if (S.mode?.kind === 'dist') { S.mode.a = a.id; S.mode.b = b.id; A.updateDistancePreview(); await A.commitPreview(); await w(30); }
  const xdist = S.features.filter((f) => f.type === 'Abstand').at(-1);
  if (xdist?.dim?.comp === 'X' && xdist.dim.plane) {
    const g = A.dimGeometry(xdist.measured, 'X', xdist.dim);
    const dir = sub(g.d2, g.d1), ln = len(dir) || 1;
    const axisX = A.activeFrame ? (A.activeFrame()?.R?.[0] ?? [1, 0, 0]) : [1, 0, 0];
    if (Math.abs(Math.abs(dot(dir, axisX) / ln) - 1) > 1e-3) out.push('X dimension not along the active axis');
  } else out.push('X distance missing');
  A.startConstruct('Winkel', 'an-2'); A.conPick(a.id); A.conPick(b.id); await w(60);
  if (!document.querySelector('[data-ang="exp"]')) out.push('explement toggle missing');
  await A.commitPreview(); await w(40);
  const ang = S.features.find((f) => f.type === 'Winkel');
  if (!ang) out.push('angle feature missing');
  else {
    ang.measured.angle = 30;
    ang.soll = { source: 'constructed', method: 'Konstruiert', fit: { ...ang.measured, angle: 40 } };
    for (const k of ['Winkelwert', 'Winkel 180', 'Winkel 360']) A.addControl(k, ang.id);
    const row = (kind) => {
      const c = S.controls.find((x) => x.featureIds[0] === ang.id && x.kind === kind);
      const e = A.evaluateControl(c.id);
      return { nominal: c.nominal, measured: e.measured, deviation: e.deviation };
    };
    const acute = row('Winkelwert'), supp = row('Winkel 180'), exp = row('Winkel 360');
    const close = (v, e) => Math.abs(v - e) < 1e-6;
    if (!close(acute.nominal, 40) || !close(acute.measured, 30) || !close(acute.deviation, -10)) out.push('acute ' + JSON.stringify(acute));
    if (!close(supp.nominal, 140) || !close(supp.measured, 150) || !close(supp.deviation, 10)) out.push('supplement ' + JSON.stringify(supp));
    if (!close(exp.nominal, 320) || !close(exp.measured, 330) || !close(exp.deviation, 10)) out.push('explement ' + JSON.stringify(exp));
    ang.ang = { variant: 'explement', supplement: false, flip: false, along: 0.5 };
    A.renderAll();
    const table = document.querySelector('#ctrl-table')?.innerText ?? '';
    if (!/Acute/.test(table) || !/180/.test(table) || !/360/.test(table)) out.push('control rows missing ' + JSON.stringify(table.slice(0, 400)));
    const label = document.querySelector('#labels')?.innerText ?? '';
    if (!/330/.test(label) || !/320/.test(label) || !/Angle/.test(label)) out.push('explement label ' + JSON.stringify(label.slice(0, 240)));
    if (!/σ|pts|Angle/.test(label)) out.push('annotation missing name');
  }
  return out;
});
if (report.length) fail(report.join(' | '));
else console.log('dim-plane: orbit keeps the dimension on its plane; angle variants recompute');
if (errors.length) fail('page errors ' + errors.join(' | '));
await browser.close();
srv?.kill();
console.log(process.exitCode ? 'dim-plane: FEHLER' : 'dim-plane: OK');
