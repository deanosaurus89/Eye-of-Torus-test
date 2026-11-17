// The standalone Quickstart window is a normal scrolling document.
// node e2e/quickstart-scroll.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 8831;
const bad = [];
const fail = (m) => { bad.push(m); console.error('FAIL:', m); };

/** Content is taller than the window, and wheel, keyboard, and a touch drag all move it. */
export async function assertQuickstartScrolls(popup) {
  await popup.setViewportSize({ width: 820, height: 560 });
  await popup.waitForSelector('#qs-9', { timeout: 15000 });
  await popup.waitForFunction(() => {
    const imgs = [...document.images];
    return imgs.length >= 6 && imgs.every((i) => i.complete && i.naturalWidth > 40);
  }, null, { timeout: 20000 });
  const box = await popup.evaluate(() => {
    const html = document.documentElement;
    const st = getComputedStyle(html);
    return { sh: html.scrollHeight, ih: window.innerHeight, overflow: st.overflowY, touch: getComputedStyle(document.body).touchAction };
  });
  if (!(box.sh > box.ih + 80)) throw new Error(`Quickstart is not taller than the viewport (${box.sh} vs ${box.ih})`);
  if (box.overflow === 'hidden') throw new Error('Quickstart document overflow is hidden');
  if (box.touch === 'none') throw new Error('Quickstart touch-action is none');
  await popup.evaluate(() => window.scrollTo(0, 0));
  await popup.mouse.move(200, 240);
  await popup.mouse.wheel(0, 700);
  await popup.waitForFunction(() => window.scrollY > 40, null, { timeout: 3000 });
  const afterWheel = await popup.evaluate(() => window.scrollY);
  await popup.keyboard.press('PageDown');
  await popup.waitForFunction((y) => window.scrollY > y + 10, afterWheel, { timeout: 3000 });
  await popup.evaluate(() => window.scrollTo(0, 120));
  const y0 = await popup.evaluate(() => window.scrollY);
  const cdp = await popup.context().newCDPSession(popup);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 220, y: 460, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 220, y: 160, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(250);
  const y1 = await popup.evaluate(() => window.scrollY);
  if (y1 <= y0 + 15) fail(`touch drag did not scroll the Quickstart (${y0} -> ${y1})`);
}

const own = process.argv[1] && process.argv[1].endsWith('quickstart-scroll.mjs');
if (own) {
  const srv = spawn('npx', ['serve', '-l', String(PORT), 'dist'], { stdio: 'ignore' });
  try {
    await sleep(1500);
    const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => fail('page error ' + e));
    await page.goto('http://127.0.0.1:' + PORT + '/?nodemo');
    await page.waitForSelector('#btn-quickstart', { timeout: 30000 });
    const popupPromise = page.waitForEvent('popup');
    await page.click('#btn-quickstart');
    const popup = await popupPromise;
    popup.on('pageerror', (e) => fail('quickstart error ' + e));
    try { await assertQuickstartScrolls(popup); }
    catch (e) { fail(e && e.message ? e.message : String(e)); }
    await browser.close();
  } finally {
    srv.kill();
  }
  if (bad.length) { console.log('quickstart-scroll: FAIL\n' + bad.join('\n')); process.exit(1); }
  console.log('quickstart-scroll: OK');
}
