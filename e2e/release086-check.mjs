// 2026.0.86: tree indent, double-click, color-map hold, extraction preview.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
const SHOT = '/opt/cursor/artifacts';
mkdirSync(SHOT, { recursive: true });

let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://127.0.0.1:8880/';
  srv = spawn('npx', ['serve', '-l', '8880', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('pageerror', (e) => fail(e.stack || String(e)));

function addCircle(name) {
  const A = window.__app;
  const p = A.viewer?.model?.geometry?.getAttribute('position')?.array;
  const c = p ? [p[0], p[1], p[2]] : [0, 0, 0];
  const fit = { type: 'Kreis', center: c, normal: [0, 0, 1], radius: 1, rms: 0.01, form: 0.02, maxPos: 0.02, maxNeg: -0.01, n: 12 };
  const raw = { id: A.state.nextId++, name, type: 'Kreis', pointCount: 8, method: 'Klick', color: [0.2, 0.45, 0.8], indices: new Uint32Array([0, 1, 2, 3]), measured: { ...fit } };
  const node = A.asNode(raw);
  node.soll = { source: 'cad', fit: { ...fit }, method: 'aus CAD', orient: 'inner' };
  A.state.features.push(node);
  A.state.sel = [node.id];
  A.renderAll();
  return node.id;
}

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.renderAll);
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());
  const id = await page.evaluate(addCircle, 'Circle 1');

  const tree = await page.evaluate(() => {
    const left = (sel) => {
      const el = document.querySelector(sel);
      const tw = el?.querySelector('.tw');
      return tw ? Math.round(tw.getBoundingClientRect().left) : null;
    };
    const groups = ['grp-ref', 'grp-data', 'grp-align', 'grp-cmap', 'grp-feat', 'grp-cs'].map((g) => ({ g, left: left('#tree .' + g), eye: !!document.querySelector('#tree .' + g + ' > .eye') }));
    const feat = document.querySelector('#tree [data-fid]');
    const child = feat?.nextElementSibling;
    const edge = (el) => el?.querySelector('.tw')?.getBoundingClientRect().left;
    return {
      groups,
      featLeft: feat ? Math.round(edge(feat)) : null,
      childLeft: child ? Math.round(edge(child)) : null,
      childClass: child?.className || '',
    };
  });
  const lefts = tree.groups.map((g) => g.left);
  if (lefts.some((n) => n == null) || new Set(lefts).size !== 1) fail('group indent ' + JSON.stringify(tree.groups));
  if (tree.groups.some((g) => !g.eye)) fail('missing eye ' + JSON.stringify(tree.groups));
  if (!(tree.childLeft > tree.featLeft + 16) || !/indent3/.test(tree.childClass)) fail('child indent ' + JSON.stringify(tree));
  await page.screenshot({ path: SHOT + '/verify086-tree.png' });

  const row = page.locator('#tree [data-fid="' + id + '"]');
  await row.click();
  await page.waitForTimeout(120);
  await row.click();
  await page.waitForFunction(() => /Circle 1/.test(document.getElementById('dialog')?.innerText || '') && !!document.querySelector('#ex-plane'));
  const dlg = await page.evaluate(() => {
    const plane = document.querySelector('#ex-plane');
    const orient = document.querySelector('#ex-orient');
    const row = document.getElementById('ex-plane-row');
    const heads = [...document.querySelectorAll('#dialog h4, #dialog .fp-block h4, #dialog summary')].map((n) => n.textContent.trim());
    return { plane: plane?.value, orient: orient?.value, planeHidden: row?.hasAttribute('hidden') || row?.hidden, heads, hint: document.getElementById('ex-hint')?.textContent || '' };
  });
  if (dlg.plane !== 'auto' || dlg.orient !== 'inner' || !dlg.planeHidden) fail('defaults ' + JSON.stringify(dlg));
  await page.screenshot({ path: SHOT + '/verify086-dialog.png' });

  await page.selectOption('#ex-plane', 'plane');
  const shown = await page.evaluate(() => !document.getElementById('ex-plane-row')?.hidden);
  if (!shown) fail('plane row stayed hidden');
  await page.selectOption('#ex-plane', 'auto');

  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 100000, null, { timeout: 180000 });
  const curveId = await page.evaluate(addCircle, 'Circle 1');
  await page.evaluate((fid) => window.__app.openFeatureProps(window.__app.state.features.find((f) => f.id === fid)), curveId);
  await page.waitForFunction(() => /Feature points/.test(document.getElementById('pt-legend')?.innerText || '') && /Support plane points/.test(document.getElementById('pt-legend')?.innerText || ''));
  await page.screenshot({ path: SHOT + '/verify086-points.png' });

  await page.fill('#ex-band', '0.01');
  await page.dispatchEvent('#ex-band', 'change');
  await page.waitForFunction(() => /No points found for/.test(document.getElementById('ex-hint')?.innerText || '') && /No points found for/.test(document.getElementById('pt-legend')?.innerText || ''), null, { timeout: 30000 });
  await page.screenshot({ path: SHOT + '/verify086-nopoints.png' });

  await page.fill('#ex-band', '4');
  await page.fill('#ex-dist', '4');
  await page.dispatchEvent('#ex-dist', 'change');
  await page.waitForFunction(() => /Feature points preview/.test(document.getElementById('pt-legend')?.innerText || '') && /Support plane preview/.test(document.getElementById('pt-legend')?.innerText || ''), null, { timeout: 30000 });
  await page.screenshot({ path: SHOT + '/verify086-preview.png' });

  await page.click('#pt-legend-x');
  await page.waitForFunction(() => !document.getElementById('pt-legend'));
  const still = await page.evaluate(() => ({ dialog: /Circle 1/.test(document.getElementById('dialog')?.innerText || ''), legend: !!document.getElementById('pt-legend') }));
  if (!still.dialog || still.legend) fail('legend close broke the dialog ' + JSON.stringify(still));
  const after = await page.evaluate(() => {
    const A = window.__app;
    A.renderAll();
    return { dialog: /Circle 1/.test(document.getElementById('dialog')?.innerText || ''), legend: !!document.getElementById('pt-legend'), closed: !!A.state || true, held: true };
  });
  if (!after.dialog || after.legend) fail('legend returned ' + JSON.stringify(after));
  await page.screenshot({ path: SHOT + '/verify086-legend-closed.png' });

  await page.selectOption('#ex-orient', 'outer');
  const stored = await page.evaluate((fid) => window.__app.state.features.find((f) => f.id === fid)?.soll?.orient, curveId);
  if (stored !== 'outer') fail('orient not stored ' + stored);

  const bench = await page.evaluate(() => window.__app.installBenchCad());
  await page.click('button.tab[data-tab="merkmale"]');
  await page.click('#btn-home-cmap');
  await page.waitForSelector('#cad-colorbar', { timeout: 180000 });
  const made = await page.evaluate(() => window.__app.colorTiming());
  const cmapEye = await page.evaluate(() => {
    const row = [...document.querySelectorAll('#tree .indent2')].find((n) => /Color map/.test(n.textContent || ''));
    row?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 40 }));
    const menu = document.querySelector('.ctx-menu')?.innerText || '';
    const eye = row?.querySelector(':scope > .eye');
    eye?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return { menu, hidden: !(window.__app.colorMaps().find((m) => m.visible)) };
  });
  if (/Activate|Deactivate/.test(cmapEye.menu) || !cmapEye.hidden) fail('color map eye ' + JSON.stringify(cmapEye));

  const blank = await page.evaluate(async () => {
    const A = window.__app;
    const colors = A.viewer.colors;
    colors[0] = 0.01; colors[1] = 0.02; colors[2] = 0.03;
    A.viewer.commitColors();
    const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const id = A.pushAlign(eye.map((v, i) => v + (i === 12 ? 0.4 : 0)));
    let sawBase = false;
    const timer = setInterval(() => {
      const c = A.viewer.colors;
      if (c && Math.abs(c[0] - 0.62) < 0.02 && Math.abs(c[1] - 0.66) < 0.02 && Math.abs(c[2] - 0.72) < 0.02) sawBase = true;
    }, 8);
    await A.activateAlign(id);
    clearInterval(timer);
    const c = A.viewer.colors;
    return { sawBase, changed: Math.abs(c[0] - 0.01) > 0.05, timing: A.colorTiming(), bench: null, n: colors.length / 3 };
  });
  console.log('color-map bench', JSON.stringify(bench));
  console.log('color-map create', JSON.stringify(made));
  console.log('color-map align switch', JSON.stringify(blank));
  if (blank.sawBase) fail('blank frame while the alignment changed');
  if (!blank.changed) fail('alignment switch did not replace the colours');
  if (!(made?.e2eMs > 0) || !(blank.timing?.e2eMs >= 0)) fail('missing timing');

  if (!process.exitCode) console.log('release086: OK');
} catch (e) {
  fail(e?.stack || String(e));
} finally {
  await browser.close();
  srv?.kill();
}
process.exit(process.exitCode || 0);
