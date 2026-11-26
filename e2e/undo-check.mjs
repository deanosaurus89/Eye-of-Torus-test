// 2026.0.77.2: each Undo / Redo is one user action. Loading the sample is not a step.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8844/';
  srv = spawn('npx', ['serve', '-l', '8844', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

function plane(z) {
  return {
    fit: { type: 'Ebene', center: [0, 0, z], normal: [0, 0, 1], rms: 0, form: 0.01, maxPos: 0.01, maxNeg: -0.01, n: 3 },
    indices: new Uint32Array([0, 1, 2]), candidates: [], method: 'Klick',
  };
}

async function snap() {
  return page.evaluate(() => {
    const A = window.__app;
    const pos = A.viewer?.model?.geometry?.getAttribute('position')?.array;
    return {
      mesh: A.state.data?.name ?? '',
      x0: pos ? pos[0] : null,
      names: A.state.features.map((f) => f.name),
      measured: A.state.features.map((f) => f.measured ? [f.measured.type, f.measured.center[2], f.indices.length, f.pointCount] : null),
      controls: A.state.controls.map((c) => c.kind + '@' + c.featureIds.join('+')),
      labels: [...A.state.labelOffsets.entries()],
    };
  });
}

function same(a, b, what) {
  const ja = JSON.stringify(a), jb = JSON.stringify(b);
  if (ja !== jb) fail(what + '\n got ' + ja + '\n want ' + jb);
}

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.commitPreview);
  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => window.__app.state.data && window.__app.state.data.triCount > 1000, null, { timeout: 180000 });
  await sleep(300);
  const loaded = await snap();
  const undo0 = await page.evaluate(() => ({ off: !!document.querySelector('#q-undo')?.disabled, title: document.querySelector('#q-undo')?.title ?? '' }));
  if (!loaded.mesh) fail('form demo did not load');
  if (loaded.names.length) fail('sample load created features');
  if (!undo0.off) fail('sample load enabled Undo: ' + undo0.title);

  await page.evaluate((p) => { window.__app.state.preview = p; window.__app.commitPreview(); }, plane(1));
  const afterA = await snap();
  await page.evaluate((p) => { window.__app.state.preview = p; window.__app.commitPreview(); }, plane(2));
  const afterB = await snap();
  await page.evaluate(() => window.__app.addControl('Form', window.__app.state.features[0].id));
  const afterC = await snap();
  await page.evaluate(() => {
    const id = window.__app.state.features[1].id;
    window.__app.viewer.labels.onMoved(id, [4, 5, 6]);
    window.__app.viewer.labels.onDragEnd(id, true);
  });
  const afterL = await snap();
  await page.evaluate(() => window.__app.selectFeature(window.__app.state.features[1].id));
  await page.waitForSelector('#d-name');
  await page.fill('#d-name', 'Side plane');
  await page.dispatchEvent('#d-name', 'change');
  const afterR = await snap();
  await page.evaluate(() => { window.__app.selectFeature(window.__app.state.features[0].id); window.__app.deleteSelection(); });
  const afterD = await snap();

  if (afterA.names.length !== 1 || !afterA.measured[0]) fail('plane A was not created ' + JSON.stringify(afterA));
  if (afterB.names.length !== 2) fail('plane B was not created');
  if (afterC.controls.length !== 1) fail('check feature was not created');
  if (!afterL.labels.length) fail('label move was not stored');
  if (afterR.names[1] !== 'Side plane') fail('rename did not stick ' + JSON.stringify(afterR.names));
  if (afterD.names.length !== 1 || afterD.names[0] !== 'Side plane') fail('delete did not remove plane A ' + JSON.stringify(afterD.names));
  if (afterD.mesh !== loaded.mesh) fail('mesh name changed during edits');

  const back = [afterR, afterL, afterC, afterB, afterA, loaded];
  for (const want of back) {
    await page.click('#q-undo');
    await page.waitForFunction((n) => window.__app.state.features.map((f) => f.name).join('|') === n, want.names.join('|'), { timeout: 20000 });
    same(await snap(), want, 'undo');
  }
  const dead = await page.evaluate(() => !!document.querySelector('#q-undo')?.disabled);
  if (!dead) fail('Undo stayed enabled on the loaded sample');

  for (const want of [afterA, afterB, afterC, afterL, afterR, afterD]) {
    await page.click('#q-redo');
    await page.waitForFunction((n) => window.__app.state.features.map((f) => f.name).join('|') === n, want.names.join('|'), { timeout: 20000 });
    same(await snap(), want, 'redo');
  }

  const field = await page.evaluate(() => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    return document.activeElement === input;
  });
  if (!field) fail('could not focus a text field');
  await page.keyboard.press('Control+z');
  await sleep(200);
  same(await snap(), afterD, 'Ctrl+Z in a text field');

  const nudged = await page.evaluate(async () => {
    const A = window.__app;
    const g = A.viewer.model.geometry;
    const pos = g.getAttribute('position').array.slice();
    const idx = g.index.array.slice();
    const before = pos[0];
    pos[0] = before + 1.25;
    await A.applyEditedMesh(pos, idx, 'Nudge mesh');
    return { before, after: A.viewer.model.geometry.getAttribute('position').array[0] };
  });
  if (Math.abs(nudged.after - (nudged.before + 1.25)) > 1e-4) fail('mesh edit did not move a vertex ' + JSON.stringify(nudged));
  await page.click('#q-undo');
  await page.waitForFunction((x) => {
    const p = window.__app.viewer.model?.geometry?.getAttribute('position')?.array;
    return p && Math.abs(p[0] - x) < 1e-4;
  }, nudged.before, { timeout: 60000 });
  same(await snap(), afterD, 'undo mesh edit');

  if (errors.length) fail(errors.join(' | '));
  else if (!process.exitCode) console.log('undo-check: OK');
} finally {
  await browser.close();
  srv?.kill();
}
