// 2026.0.84: smooth color map, legend, alignment on the Start ribbon.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8876/';
  srv = spawn('npx', ['serve', '-l', '8876', 'dist'], { stdio: 'ignore' });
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
  if (await page.locator('button.tab[data-tab="align"]').count()) fail('Alignment tab is still there');
  await page.click('button.tab[data-tab="merkmale"]');
  const groups = await page.locator('.panel[data-tab="merkmale"] > .group .glabel').allInnerTexts();
  if (!groups.some((t) => /Color map/.test(t)) || !groups.some((t) => /Alignment/i.test(t) && /Beta/i.test(t))) fail('Start groups ' + groups.join(' | '));
  const csHasMap = await page.locator('.panel[data-tab="merkmale"] .group:has(#btn-cs-new) #btn-home-cmap').count();
  if (csHasMap) fail('color map is still inside Coordinate Systems');

  await page.setInputFiles('#cad-file', STEP);
  await page.waitForFunction(() => (window.__app.cad?.name || '').includes('mini-round'), null, { timeout: 180000 });
  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });
  await page.click('#btn-home-cmap');
  await page.waitForFunction(() => !!document.getElementById('cad-colorbar')?.querySelector('.cb-curve'), null, { timeout: 180000 });
  const legend = await page.evaluate(() => {
    const el = document.getElementById('cad-colorbar');
    return { tol: /Tolerance band/.test(el?.innerText || ''), curve: !!el?.querySelector('.cb-curve'), bars: el?.querySelectorAll('.cb-hist i').length ?? 0 };
  });
  if (!legend.tol || !legend.curve || legend.bars < 8) fail('legend ' + JSON.stringify(legend));
  await page.click('#cad-colorbar .cb-fold');
  await page.waitForFunction(() => document.getElementById('cad-colorbar')?.classList.contains('collapsed') && getComputedStyle(document.querySelector('#cad-colorbar .cb-body')).display === 'none');
  await page.click('#cad-colorbar .cb-tab');
  await page.waitForFunction(() => !document.getElementById('cad-colorbar')?.classList.contains('collapsed'));

  const picked = await page.evaluate(() => {
    const A = window.__app;
    const pose = A.alignPoseCopy();
    pose[12] += 1;
    const id = A.pushAlign(pose);
    A.renderAll();
    const before = A.activeAlign;
    const row = [...document.querySelectorAll('#tree .indent2')].find((n) => /Shift/.test(n.textContent || ''));
    const icon = /⌖|◎|⊞|⬡|✧|↺/.test(row?.textContent || '');
    row?.click();
    const again = [...document.querySelectorAll('#tree .indent2')].find((n) => /Shift/.test(n.textContent || ''));
    return { before, after: A.activeAlign, sel: !!again?.classList.contains('sel'), icon };
  });
  if (picked.after !== picked.before || !picked.sel || !picked.icon) fail('alignment click ' + JSON.stringify(picked));
  if (!process.exitCode) console.log('release084: OK');
} finally {
  await browser.close();
  srv?.kill();
}
