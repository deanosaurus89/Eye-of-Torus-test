// 2026.0.55: distance and angle annotations. Does not touch model-lock baselines.
// node e2e/dim-display-check.mjs [URL|-]
import { chromium } from 'playwright';
import { requireFixture } from './fixture-path.mjs';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
let BASE = args[0] && args[0] !== '-' ? args[0] : null, srv = null;
if (!BASE) { BASE = 'http://localhost:8774/'; srv = spawn('npx', ['serve', '-l', '8774', 'dist'], { stdio: 'ignore' }); await sleep(2500); }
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
  const a = await mk('Ebene', T.A[1], T.A[2]), b = await mk('Ebene', T.B[1], T.B[2]);
  const planeFlat = a.measured.form;
  A.startDistanceMode();
  const comps = [...document.querySelectorAll('[data-comp]')].map((el) => el.dataset.comp);
  if (comps.join(',') !== '3D,X,Y,Z') out.push('comp buttons ' + comps.join(','));
  S.mode.a = a.id; S.mode.b = b.id; S.mode.slot = 0;
  A.updateDistancePreview();
  A.setDistComp('X');
  if (S.mode.comp !== 'X' || !S.preview) out.push('X preview missing');
  const previewText = document.querySelector('#labels')?.innerText ?? '';
  if (!/Distance/.test(previewText) || !/\d+\.\d+/.test(previewText)) out.push('preview label ' + JSON.stringify(previewText.slice(0, 180)));
  await A.commitPreview(); await w(40);
  const dist = S.features.find((f) => f.type === 'Abstand');
  if (!dist?.dim || dist.dim.comp !== 'X') out.push('distance comp not kept');
  const g = A.dimGeometry(dist.measured, dist.dim.comp, dist.dim);
  const midGap = Math.hypot(...[0, 1, 2].map((i) => (g.d1[i] + g.d2[i]) / 2 - g.label[i]));
  if (midGap > 1e-4) out.push('label not between arrows ' + midGap);
  const nudged = A.nudgeDim(dist.measured, dist.dim.comp, dist.dim, [8, -5, 3]);
  if (!(Math.abs(nudged.height - (dist.dim.height ?? nudged.height)) > 1e-4 || Math.abs(nudged.along - (dist.dim.along ?? 0.5)) > 1e-4)) out.push('drag did not move the dimension');
  dist.dim.height = nudged.height; dist.dim.along = nudged.along; A.renderAll();
  const distText = document.querySelector('#labels')?.innerText ?? '';
  if (!/Distance/.test(distText) || !/\d+\.\d+/.test(distText)) out.push('feature label ' + JSON.stringify(distText.slice(0, 180)));
  A.startConstruct('Winkel', 'an-2'); A.conPick(a.id); A.conPick(b.id); await w(80);
  if (!document.querySelector('[data-ang="supp"]') || !document.querySelector('[data-ang="flip"]')) out.push('angle toggles missing');
  if (S.preview?.fit?.type !== 'Winkel') out.push('angle preview missing');
  await A.commitPreview(); await w(40);
  const ang = S.features.find((f) => f.type === 'Winkel');
  if (!ang) out.push('angle feature missing');
  else {
    ang.measured.angle = 30; ang.ang = { supplement: false, flip: false, along: 0.5 }; A.renderAll();
    const acute = document.querySelector('#labels')?.innerText ?? '';
    ang.ang.supplement = true; A.renderAll();
    const supp = document.querySelector('#labels')?.innerText ?? '';
    if (!/30/.test(acute) || !/150/.test(supp)) out.push('supplement label acute=' + JSON.stringify(acute.slice(0, 120)) + ' supp=' + JSON.stringify(supp.slice(0, 120)));
    if (!/Angle/.test(supp)) out.push('angle name missing');
    ang.ang.flip = true; A.renderAll();
    if (!document.querySelector('#labels .lbl')) out.push('flipped arc lost its label');
  }
  if (Math.abs(a.measured.form - planeFlat) > 1e-9) out.push('plane form changed');
  return out;
});
if (report.length) fail(report.join(' | '));
else console.log('dim-display: distance view-plane label, drag, angle supplement/flip');
if (errors.length) fail('page errors ' + errors.join(' | '));
await browser.close();
srv?.kill();
console.log(process.exitCode ? 'dim-display: FEHLER' : 'dim-display: OK');
