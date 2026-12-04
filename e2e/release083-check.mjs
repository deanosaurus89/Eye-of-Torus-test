// 2026.0.83: tree order, color-map menu and scale, extract from the nominal.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8874/';
  srv = spawn('npx', ['serve', '-l', '8874', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('pageerror', (e) => fail(String(e)));

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.startFitMode);
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());
  const homeHas = await page.locator('.panel[data-tab="start"] #btn-home-cmap').count();
  const startHas = await page.locator('.panel[data-tab="merkmale"] #btn-home-cmap').count();
  if (homeHas !== 0 || startHas !== 1) fail('color map is not on the Start ribbon');
  await page.click('button.tab[data-tab="merkmale"]');
  if (!(await page.locator('#cm-mode').inputValue()).match(/average/)) fail('default display is not neighbourhood average');
  await page.setInputFiles('#cad-file', STEP);
  await page.waitForFunction(() => (window.__app.cad?.name || '').includes('mini-round'), null, { timeout: 180000 });
  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });

  const order = await page.evaluate(() => {
    const text = [...document.querySelectorAll('#tree .indent1')].map((n) => n.textContent || '');
    const at = (s) => text.findIndex((t) => t.includes(s));
    return { text, ref: at('Reference'), data: at('Data'), align: at('Alignments'), cmap: at('Color maps'), feat: at('Features'), cs: at('Coordinate') };
  });
  const seq = [order.ref, order.data, order.align, order.cmap, order.feat, order.cs];
  if (seq.some((n) => n < 0) || seq.some((n, i) => i && n <= seq[i - 1])) fail('tree order ' + JSON.stringify(order));

  await page.click('#btn-home-cmap');
  await page.waitForFunction(() => !!document.getElementById('cad-colorbar'), null, { timeout: 120000 });
  const bar = await page.evaluate(() => {
    const el = document.getElementById('cad-colorbar');
    const top = el ? parseFloat(getComputedStyle(el).top) : 999;
    const xs = document.querySelectorAll('#tree .tlink, #tree [data-cmx], #tree [data-del]');
    return { top, hist: !!el?.querySelector('.cb-hist'), outs: el?.querySelectorAll('.cb-out').length ?? 0, edit: getComputedStyle(el?.querySelector('.cb-edit') || document.body).display, xs: xs.length };
  });
  if (!(bar.top < 40) || !bar.hist || bar.outs !== 2 || bar.edit !== 'none' || bar.xs !== 0) fail('color scale ' + JSON.stringify(bar));
  await page.click('#cad-colorbar .cb-title');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#cad-colorbar .cb-edit')).display !== 'none');

  const menu = await page.evaluate(() => {
    const row = [...document.querySelectorAll('#tree .indent2')].find((n) => /Color map/.test(n.textContent || ''));
    row?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 80, clientY: 80 }));
    return document.querySelector('.ctx-menu')?.innerText || '';
  });
  const eye = await page.evaluate(() => !!document.querySelector('#tree .grp-cmap > .eye'));
  if (/Activate|Deactivate/.test(menu) || !/Delete/.test(menu) || !/Properties/.test(menu) || !eye) fail('color map menu ' + menu + ' eye ' + eye);

  const moved = await page.evaluate(() => {
    const A = window.__app;
    const nominal = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 4, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push([4 * Math.cos(a), 4 * Math.sin(a), 0.15], [4 * Math.cos(a), 4 * Math.sin(a), 12]);
    }
    return A.pointsNearNominal(nominal, pts, 1).length;
  });
  if (moved !== 12) fail('nominal neighbourhood ' + moved);
  const recomputed = await page.evaluate(async () => {
    const A = window.__app;
    const map = A.colorMaps()[0];
    const before = map.dist;
    const pose = A.alignPoseCopy();
    pose[14] += 4;
    const id = A.pushAlign(pose);
    await A.activateAlign(id);
    return { id, active: A.activeAlign, fresh: map.dist !== before };
  });
  if (recomputed.active !== recomputed.id || !recomputed.fresh) fail('color map was not recomputed ' + JSON.stringify(recomputed));
  if (!process.exitCode) console.log('release083: OK');
} finally {
  await browser.close();
  srv?.kill();
}
