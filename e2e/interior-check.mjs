// 2026.0.69: interior view of an enclosing scan. Display only.
// node e2e/interior-check.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 8819;
const bad = [];
const fail = (m) => { bad.push(m); console.error('FEHLER:', m); };

function triNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}
function addTri(out, a, b, c, want) {
  const n = triNormal(a, b, c);
  const dot = n[0] * want[0] + n[1] * want[1] + n[2] * want[2];
  const [p, q, r] = dot >= 0 ? [a, b, c] : [a, c, b];
  const nn = dot >= 0 ? n : n.map((v) => -v);
  const l = Math.hypot(nn[0], nn[1], nn[2]) || 1;
  out.push([nn[0] / l, nn[1] / l, nn[2] / l, ...p, ...q, ...r]);
}
function writeStl(file, tris) {
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.writeUInt32LE(tris.length, 80);
  let o = 84;
  for (const t of tris) {
    for (let k = 0; k < 12; k++) buf.writeFloatLE(t[k], o + 4 * k);
    o += 50;
  }
  writeFileSync(file, buf);
}
function gridFace(origin, ux, uy, nrm, n, tris) {
  const p = (i, j) => [origin[0] + ux[0] * i / n + uy[0] * j / n, origin[1] + ux[1] * i / n + uy[1] * j / n, origin[2] + ux[2] * i / n + uy[2] * j / n];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    addTri(tris, p(i, j), p(i + 1, j), p(i + 1, j + 1), nrm);
    addTri(tris, p(i, j), p(i + 1, j + 1), p(i, j + 1), nrm);
  }
}
function boxMesh(inward) {
  const s = 10, k = inward ? -1 : 1, tris = [];
  const faces = [
    [[-s, -s, s], [2 * s, 0, 0], [0, 2 * s, 0], [0, 0, k]],
    [[-s, -s, -s], [2 * s, 0, 0], [0, 2 * s, 0], [0, 0, -k]],
    [[s, -s, -s], [0, 2 * s, 0], [0, 0, 2 * s], [k, 0, 0]],
    [[-s, -s, -s], [0, 2 * s, 0], [0, 0, 2 * s], [-k, 0, 0]],
    [[-s, s, -s], [2 * s, 0, 0], [0, 0, 2 * s], [0, k, 0]],
    [[-s, -s, -s], [2 * s, 0, 0], [0, 0, 2 * s], [0, -k, 0]],
  ];
  for (const [o, ux, uy, nrm] of faces) gridFace(o, ux, uy, nrm, 4, tris);
  return tris;
}
function tubeMesh() {
  const R = 10, z0 = -15, z1 = 15, seg = 24, tris = [];
  for (let i = 0; i < seg; i++) {
    const a0 = (2 * Math.PI * i) / seg, a1 = (2 * Math.PI * (i + 1)) / seg;
    const p = (a, z) => [R * Math.cos(a), R * Math.sin(a), z];
    const mid = p((a0 + a1) / 2, 0);
    addTri(tris, p(a0, z0), p(a1, z0), p(a1, z1), [-mid[0], -mid[1], 0]);
    addTri(tris, p(a0, z0), p(a1, z1), p(a0, z1), [-mid[0], -mid[1], 0]);
  }
  return tris;
}

writeStl('/tmp/mw-room-in.stl', boxMesh(true));
writeStl('/tmp/mw-room-out.stl', boxMesh(false));
writeStl('/tmp/mw-tube.stl', tubeMesh());

const srv = spawn('npx', ['serve', '-l', String(PORT), 'dist'], { stdio: 'ignore' });
await sleep(2000);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

async function loadStl(file) {
  await page.evaluate(() => window.__app.emptyProject());
  await page.locator('#file').setInputFiles(file);
  const unit = page.locator('#unit-dlg');
  try {
    await unit.waitFor({ state: 'visible', timeout: 20000 });
    await page.click('#unit-dlg [data-u="mm"]');
    await page.click('#unit-dlg [data-ok]');
  } catch { /* already in mm */ }
  await page.waitForFunction(() => window.__app?.viewer?.model && document.querySelector('#scene')?.clientWidth > 200, null, { timeout: 60000 });
  await sleep(400);
}

try {
  await page.goto('http://127.0.0.1:' + PORT + '/?nodemo');
  await page.waitForSelector('#view-gear .vg-btn', { timeout: 30000 });

  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(200);
  await page.click('#view-gear .vg-btn');
  const back = page.locator('#view-gear [data-back]');
  await back.waitFor({ state: 'visible', timeout: 5000 });
  const box = await back.boundingBox();
  if (!box || box.y < 0 || box.y > 844) fail('A6 Rückseiten ausblenden is outside the phone viewport');
  await back.click();
  const on = await page.evaluate(() => window.__app.interior.backHide === true);
  if (!on) fail('A6 toggle did not turn back-face hiding on');
  const sectionButtons = await page.locator('#view-gear [data-mode], #opts-dlg [data-mode]').count();
  if (sectionButtons) fail('section controls are still in the UI');
  console.log('section UI hidden until reworked');
  await page.evaluate(() => window.__app.setBackHide(false));
  await page.setViewportSize({ width: 1400, height: 900 });

  await loadStl('/tmp/mw-room-in.stl');
  const room = await page.evaluate(async () => {
    const A = window.__app, v = A.viewer, bad = [];
    const pick = () => {
      const r = v.renderer.domElement.getBoundingClientRect();
      return v.pick(r.left + r.width / 2, r.top + r.height / 2);
    };
    v.view('+Z');
    A.setBackHide(false);
    const near = pick();
    A.setBackHide(true);
    const far = pick();
    if (!(near && near.point[2] > 5)) bad.push('near wall not hit with hiding off: ' + JSON.stringify(near && near.point));
    if (!(far && far.point[2] < -5)) bad.push('far inner wall not hit with hiding on: ' + JSON.stringify(far && far.point));
    if (v.model.material.side !== 0) bad.push('scan material is not FrontSide while hiding');
    A.setBackHide(false);
    if (v.model.material.side !== 2) bad.push('hiding off did not restore DoubleSide');
    const back = pick();
    if (!(back && back.point[2] > 5)) bad.push('turning hiding off did not restore the near wall');
    A.setBackHide(true);
    v.view('+Z');
    A.startFitMode('Ebene');
    const h = pick();
    await A.previewByClick(h);
    if (!A.state.preview) bad.push('no plane preview on the inner face: ' + (document.getElementById('statusbar')?.textContent || ''));
    else {
      const pos = v.model.geometry.getAttribute('position');
      A.commitPreview();
      const f = A.state.features.at(-1);
      let maxZ = -Infinity, onFace = 0;
      for (const i of f.indices) { const z = pos.getZ(i); maxZ = Math.max(maxZ, z); if (z < -9) onFace++; }
      if (!(maxZ < 0 && onFace >= f.indices.length * 0.8)) bad.push('plane points are not on the visible inner face, max z ' + maxZ + ' on face ' + onFace + '/' + f.indices.length);
      const form = f.measured.form, z = f.measured.center[2], n = f.pointCount;
      A.setBackHide(false);
      A.setSection({ mode: 'plane', axis: 'Z', t: 0.3, flip: true });
      A.setSection({ mode: 'box', box: [0.1, 0.1, 0.1, 0.9, 0.9, 0.9] });
      A.resetSection();
      A.setBackHide(true);
      if (f.measured.form !== form || f.measured.center[2] !== z || f.pointCount !== n) bad.push('toggle changed the plane fit');
      const saved = JSON.stringify(A.projectJSON());
      if (saved.includes('backHide') || saved.includes('viewDir')) bad.push('interior state was written into the project');
    }
    return bad;
  });
  room.forEach(fail);

  await loadStl('/tmp/mw-room-out.stl');
  const clip = await page.evaluate(async () => {
    const A = window.__app, v = A.viewer, bad = [];
    const pick = () => {
      const r = v.renderer.domElement.getBoundingClientRect();
      return v.pick(r.left + r.width / 2, r.top + r.height / 2);
    };
    A.setBackHide(false);
    A.resetSection();
    v.view('+Z');
    const whole = pick();
    if (!(whole && whole.point[2] > 5)) bad.push('outward box near face missing: ' + JSON.stringify(whole && whole.point));
    A.setSection({ mode: 'plane', axis: 'Z', t: 0.5, flip: true });
    if (v.model.material.clippingPlanes.length !== 1) bad.push('plane section did not install one clip plane');
    const cut = pick();
    if (!(cut && cut.point[2] < -5)) bad.push('clip plane did not reveal the far side: ' + JSON.stringify(cut && cut.point));
    A.setSection({ flip: false });
    const other = pick();
    if (!(other && other.point[2] > 5)) bad.push('flip did not restore the near side: ' + JSON.stringify(other && other.point));
    A.setSection({ mode: 'box', box: [0, 0, 0, 1, 1, 0.5] });
    if (v.model.material.clippingPlanes.length !== 6) bad.push('box section does not have six planes');
    const boxed = pick();
    if (!(boxed && boxed.point[2] < -5)) bad.push('clip box did not open the outward mesh: ' + JSON.stringify(boxed && boxed.point));
    A.startFitMode('Ebene');
    await A.previewByClick(boxed);
    if (!A.state.preview) bad.push('no plane preview through the clip box');
    else {
      const pos = v.model.geometry.getAttribute('position');
      let maxZ = -Infinity;
      for (const i of A.state.preview.indices) maxZ = Math.max(maxZ, pos.getZ(i));
      if (!(maxZ < 1)) bad.push('clipped plane picked the hidden side, max z ' + maxZ);
      A.commitPreview();
    }
    A.resetSection();
    if (v.model.material.clippingPlanes.length !== 0) bad.push('reset left clip planes on the scan');
    v.view('+Z');
    const restored = pick();
    if (!(restored && restored.point[2] > 5)) bad.push('reset did not restore the near face');
    return bad;
  });
  clip.forEach(fail);

  await loadStl('/tmp/mw-tube.stl');
  const tube = await page.evaluate(async () => {
    const A = window.__app, v = A.viewer, bad = [];
    const pick = () => {
      const r = v.renderer.domElement.getBoundingClientRect();
      return v.pick(r.left + r.width / 2, r.top + r.height / 2);
    };
    A.resetSection();
    A.setBackHide(true);
    v.view('+X');
    const h = pick();
    if (!(h && h.point[0] < -5)) bad.push('inner cylinder wall not picked: ' + JSON.stringify(h && h.point));
    A.startFitMode('Zylinder');
    await A.previewByClick(h);
    if (!A.state.preview) bad.push('no cylinder preview on the inner wall: ' + (document.querySelector('#statusbar')?.textContent || ''));
    else {
      A.commitPreview();
      const f = A.state.features.at(-1);
      const pos = v.model.geometry.getAttribute('position');
      let maxX = -Infinity, n = 0;
      for (const i of f.indices) { maxX = Math.max(maxX, pos.getX(i)); n++; }
      if (n < 8) bad.push('cylinder has too few visible points: ' + n);
      if (!(maxX < 1)) bad.push('cylinder includes the hidden near wall, max x ' + maxX);
      const rad = f.measured.radius ?? f.measured.diameter / 2;
      if (!(rad > 7 && rad < 14)) bad.push('inner cylinder radius ' + rad);
      const form = f.measured.form;
      A.setBackHide(false);
      A.setSection({ mode: 'plane', axis: 'X', t: 0.5, flip: false });
      A.resetSection();
      if (f.measured.form !== form) bad.push('toggle changed the cylinder fit');
    }
    return bad;
  });
  tube.forEach(fail);
} catch (e) {
  fail(e && e.stack ? e.stack : String(e));
}

if (errors.length) fail('page errors ' + errors.join(' | '));
await browser.close();
srv.kill();
if (bad.length) { console.log('interior: FEHLER\n' + bad.join('\n')); process.exit(1); }
console.log('interior: OK');
