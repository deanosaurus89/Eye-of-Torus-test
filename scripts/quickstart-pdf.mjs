// English PDF of the full Quickstart, from the built web app.
// node scripts/quickstart-pdf.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url).pathname;
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const name = `Eye-of-Torus-Quickstart-${version}.pdf`;
const destDir = '/opt/cursor/artifacts';
mkdirSync(destDir, { recursive: true });
const dest = join(destDir, name);
const PORT = 8833;

const srv = spawn('npx', ['serve', '-l', String(PORT), 'dist'], { cwd: root, stdio: 'ignore' });
try {
  await sleep(1500);
  const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await page.goto(`http://127.0.0.1:${PORT}/?nodemo`);
  await page.waitForSelector('#btn-quickstart', { timeout: 30000 });
  const popupPromise = page.waitForEvent('popup');
  await page.click('#btn-quickstart');
  const popup = await popupPromise;
  await popup.waitForSelector('#qs-9', { timeout: 15000 });
  await popup.waitForFunction(() => {
    const imgs = [...document.images];
    return imgs.length >= 6 && imgs.every((i) => i.complete && i.naturalWidth > 40);
  }, null, { timeout: 20000 });
  await popup.evaluate((v) => {
    const p = document.createElement('p');
    p.className = 'qs-pdf-title';
    p.innerHTML = '<b>Eye of Torus</b> · Quickstart · Version ' + v;
    p.style.cssText = 'font:600 14px system-ui,sans-serif;margin:0 0 12px;color:#1e3a5c';
    document.body.insertBefore(p, document.body.firstChild);
  }, version);
  await popup.pdf({
    path: dest,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: `<div style="font:11px system-ui,sans-serif;width:100%;padding:0 14mm;color:#1e3a5c"><span>Eye of Torus</span><span style="float:right">Quickstart</span></div>`,
    footerTemplate: `<div style="font:10px system-ui,sans-serif;width:100%;padding:0 14mm;color:#334"><span>Eye of Torus · Version ${version}</span><span style="float:right"><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    margin: { top: '16mm', bottom: '16mm', left: '14mm', right: '14mm' },
  });
  await browser.close();
  console.log(dest);
} finally {
  srv.kill();
}
