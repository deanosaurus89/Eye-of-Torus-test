// 2026.0.70.1: the view-gear menu fits a desktop screen without a vertical scrollbar.
// node e2e/gear-menu.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 8827;
const bad = [];
const fail = (m) => { bad.push(m); console.error('FAIL:', m); };

const srv = spawn('npx', ['serve', '-l', String(PORT), 'dist'], { stdio: 'ignore' });
await sleep(2000);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => fail('page error ' + e));

async function menuFit(width, height) {
  await page.setViewportSize({ width, height });
  await page.goto('http://127.0.0.1:' + PORT + '/?nodemo');
  await page.waitForSelector('#view-gear .vg-btn', { timeout: 30000 });
  await page.evaluate(() => localStorage.removeItem('mw-layout-v1'));
  await page.reload();
  await page.waitForSelector('#view-gear .vg-btn', { timeout: 30000 });
  await page.click('#view-gear .vg-btn');
  await page.waitForSelector('#view-gear.open .vg-menu', { timeout: 5000 });
  const m = await page.evaluate(() => {
    const el = document.querySelector('#view-gear .vg-menu');
    const qs = document.querySelector('#view-gear [data-vg="qs"]');
    const section = document.querySelector('#view-gear [data-mode]');
    const back = document.querySelector('#view-gear [data-back]');
    const home = document.querySelector('#btn-quickstart');
    const help = document.querySelector('#btn-quickstart2');
    return {
      scroll: el.scrollHeight - el.clientHeight,
      wide: el.scrollWidth - el.clientWidth,
      qs: !!qs, section: !!section, back: !!back, home: !!home, help: !!help,
      label: back ? back.parentElement.textContent : '',
    };
  });
  if (m.scroll > 1) fail(`${width}x${height}: view menu scrolls vertically (${m.scroll}px)`);
  if (m.wide > 1) fail(`${width}x${height}: view menu scrolls horizontally (${m.wide}px)`);
  if (m.qs) fail(`${width}x${height}: Quickstart is still in the view menu`);
  if (m.section) fail(`${width}x${height}: section controls are still in the view menu`);
  if (!m.back || !/Hide back faces/.test(m.label)) fail(`${width}x${height}: Hide back faces is missing`);
  if (!m.home || !m.help) fail(`${width}x${height}: Quickstart is missing from Home or Help`);
  await page.click('#view-gear [data-vg="opts"]');
  await page.waitForSelector('#opts-dlg', { timeout: 5000 });
  const optSection = await page.locator('#opts-dlg [data-mode]').count();
  if (optSection) fail(`${width}x${height}: section controls are still in Options`);
  const optBack = await page.locator('#opts-dlg [data-back]').count();
  if (!optBack) fail(`${width}x${height}: Hide back faces is missing from Options`);
}

try {
  await menuFit(1366, 768);
  await menuFit(1920, 1080);
} catch (e) {
  fail(e && e.stack ? e.stack : String(e));
}
await browser.close();
srv.kill();
if (bad.length) { console.log('gear-menu: FAIL\n' + bad.join('\n')); process.exit(1); }
console.log('gear-menu: OK');
