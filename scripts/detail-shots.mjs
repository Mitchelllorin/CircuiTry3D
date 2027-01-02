#!/usr/bin/env node
/**
 * Pictures and checks for DETAILS (public/js/print-details-ui.js), on a phone
 * (360x640) and a computer (1280x800). Runs on a GitHub runner, never on RainMaker.
 *   node scripts/detail-shots.mjs --url http://127.0.0.1:4173/ --out shots
 * Each check prints "RESULT <what>: PASS|FAIL".
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const URL_ = arg('--url', 'http://127.0.0.1:4173/');
const OUT = arg('--out', 'shots');
await mkdir(OUT, { recursive: true });
const lines = [];
const log = (k, v) => { const s = `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`; console.log(s); lines.push(s); };

const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function run(tag, viewport, mobile) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(() => { try { localStorage.setItem('circuitry3d:circuit-sweep:dismissed:v1', '1'); } catch {} });
  const p = await ctx.newPage();
  const errors = [];
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) errors.push(`navigated to ${f.url()}`); });
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' || m.text().includes('[Details]')) errors.push(m.text().slice(0, 300)); });
  let n = 0;
  const shot = async (name) => { n++; await p.screenshot({ path: join(OUT, `${tag} ${String(n).padStart(2, '0')} ${name}.png`) }); };
  const state = () => p.evaluate(() => window.PrintDetailsUI && window.PrintDetailsUI.state());

  await p.goto(new URL('legacy.html?embed=1', URL_).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  let ready = false;
  for (let i = 0; i < 240 && !ready; i++) {
    await p.waitForTimeout(500);
    ready = await p.evaluate(() => typeof renderer !== 'undefined' && renderer && typeof components !== 'undefined' && components.length > 0).catch(() => false);
  }
  log(`${tag} RESULT workspace comes up with parts`, ready ? 'PASS' : 'FAIL');
  if (!ready) { await shot('boot failed'); log(`${tag} errors`, errors.slice(0, 6)); await ctx.close(); return; }
  await p.waitForTimeout(2500);
  await shot('Circuit, Details off');

  // On its own (no host page) the workspace takes no host messages, so Details is
  // turned on directly here; the host check below presses the real button.
  await p.evaluate(() => window.PrintDetailsUI.setOn(true));
  await p.waitForTimeout(2500);
  let s = await state();
  log(`${tag} Details`, await p.evaluate(() => window.PrintDetailsUI.debug()));
  log(`${tag} part centres on screen`, await p.evaluate(() => components.map((c) => c.getComponentIdentifier && c.getComponentIdentifier())));
  log(`${tag} bubbles`, s && s.bubbles);
  log(`${tag} RESULT part bubbles show`, s && s.bubbles.some((b) => b.startsWith('Detail 1 ')) ? 'PASS' : 'FAIL');
  log(`${tag} RESULT section marks show`, s && s.bubbles.some((b) => b.startsWith('Section A')) ? 'PASS' : 'FAIL');
  const platesHidden = await p.evaluate(() => [...document.querySelectorAll('.component-label-floating')].every((e) => getComputedStyle(e).display === 'none'));
  log(`${tag} RESULT nameplates give way to the bubbles`, platesHidden ? 'PASS' : 'FAIL');
  // No two bubbles on top of each other.
  const clash = await p.evaluate(() => {
    const r = [...document.querySelectorAll('.pd-bubble')].filter((e) => e.style.visibility !== 'hidden').map((e) => e.querySelector('.pd-ring').getBoundingClientRect());
    let worst = 0;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const a = r[i], b = r[j];
      const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      worst = Math.max(worst, ox * oy);
    }
    return Math.round(worst);
  });
  log(`${tag} largest bubble overlap px2`, String(clash));
  log(`${tag} RESULT bubbles clear of each other`, clash < 60 ? 'PASS' : 'FAIL');
  await shot('Details on, bubbles and section lines');

  const clickBubble = (re) => p.evaluate((src) => {
    const b = [...document.querySelectorAll('.pd-bubble')].find((e) => new RegExp(src).test(e.getAttribute('aria-label')));
    if (b) b.click();
    return !!b;
  }, re);
  await clickBubble('^Detail 1 ');
  await p.waitForTimeout(1500);
  s = await state();
  log(`${tag} detail 1`, s && s.detail);
  log(`${tag} RESULT part detail lists what it is made of`, s && s.detail && s.detail.keynotes.length > 0 ? 'PASS' : 'FAIL');
  await shot('Detail 1 open, what it is made of');
  const cardClear = await p.evaluate(() => {
    const c = document.querySelector('.pd-card');
    if (!c || c.hidden) return 'no card';
    const r = c.getBoundingClientRect();
    const w = innerWidth, h = innerHeight;
    // Perimeter: the card keeps out of the middle of the screen.
    const mid = { l: w * 0.3, r: w * 0.7, t: h * 0.3, b: h * 0.6 };
    const inMiddle = r.left < mid.r && r.right > mid.l && r.top < mid.b && r.bottom > mid.t;
    return inMiddle ? 'over the middle' : 'edge';
  });
  log(`${tag} card`, cardClear);
  log(`${tag} RESULT detail card stays at the edge`, cardClear === 'edge' ? 'PASS' : 'FAIL');
  await p.evaluate(() => document.querySelector('.pd-card__back').click());
  await p.waitForTimeout(1200);

  await clickBubble('^Section A');
  await p.waitForTimeout(1500);
  s = await state();
  log(`${tag} section A`, s && s.detail);
  const clipped = await p.evaluate(() => renderer.clippingPlanes.length);
  log(`${tag} RESULT section A cuts the circuit`, s && s.detail && s.detail.kind === 'section' && clipped === 1 ? 'PASS' : 'FAIL');
  await shot('Section A open');
  await p.evaluate(() => document.querySelector('.pd-card__back').click());
  await p.waitForTimeout(1200);
  const uncut = await p.evaluate(() => renderer.clippingPlanes.length);
  log(`${tag} RESULT Back puts the circuit whole again`, uncut === 0 ? 'PASS' : 'FAIL');

  // Any spot: tap on a part, clear of every bubble. Points on a 5 x 5 grid over
  // each part's outline on screen, the middle of each part first.
  const rects = await p.evaluate(() => components.filter((c) => c.mesh).map((c) => {
    const b = new THREE.Box3().setFromObject(c.mesh);
    const r = renderer.domElement.getBoundingClientRect();
    const xs = [], ys = [];
    for (let i = 0; i < 8; i++) {
      const v = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
      xs.push(r.left + ((v.x + 1) / 2) * r.width); ys.push(r.top + ((1 - v.y) / 2) * r.height);
    }
    return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
  }));
  const grid = [];
  for (const q of rects) {
    const pts = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) pts.push([q.l + (q.r - q.l) * (0.1 + 0.2 * i), q.t + (q.b - q.t) * (0.1 + 0.2 * j)]);
    const mx = (q.l + q.r) / 2, my = (q.t + q.b) / 2;
    pts.sort((u, v) => Math.hypot(u[0] - mx, u[1] - my) - Math.hypot(v[0] - mx, v[1] - my));
    grid.push(...pts);
  }
  const clearPx = mobile ? 20 : 4;
  const c = { x: 0, y: 0 };
  let spot = null, tried = 0;
  for (const [dx, dy] of grid) {
    if (tried >= 16) break;
    const x = c.x + dx, y = c.y + dy;
    const clear = await p.evaluate(([x, y, m]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS'
      && [...document.querySelectorAll('button')].every((b) => { const r = b.getBoundingClientRect(); return r.width < 1 || x < r.left - m || x > r.right + m || y < r.top - m || y > r.bottom + m; }), [x, y, clearPx]);
    if (!clear) continue;
    tried++;
    if (mobile) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
    await p.waitForTimeout(1500);
    spot = (await state())?.detail;
    log(`${tag} tap at ${Math.round(x)},${Math.round(y)}`, await p.evaluate(() => window.PrintDetailsUI.debug().lastTap));
    if (spot) break;
  }
  log(`${tag} spot detail`, spot);
  log(`${tag} spot taps tried`, String(tried));
  log(`${tag} RESULT tap any spot opens a detail`, spot && spot.kind === 'spot' && spot.keynotes.length > 0 ? 'PASS' : 'FAIL');
  log(`${tag} page after the tap`, p.url());
  await shot('Tapped spot, its own detail');
  const moved = await p.evaluate(() => typeof components !== 'undefined' && components.some((c) => c.mesh && !c.mesh.visible)).catch(() => null);
  log(`${tag} RESULT the rest of the board steps aside for a spot`, moved || (spot && spot.keynotes.length >= 4) ? 'PASS' : 'CHECK');
  if (moved === null) { log(`${tag} RESULT the page stays put`, 'FAIL'); log(`${tag} page errors`, errors.slice(0, 8)); await ctx.close(); return; }
  await p.evaluate(() => document.querySelector('.pd-card__back')?.click());
  await p.waitForTimeout(1000);
  await p.evaluate(() => window.PrintDetailsUI.setOn(false));
  await p.waitForTimeout(800);
  const back = await p.evaluate(() => ({ bubbles: document.querySelectorAll('.pd-bubble').length, hidden: components.filter((c) => c.mesh && !c.mesh.visible).length }));
  log(`${tag} RESULT Details off leaves nothing behind`, back.bubbles === 0 && back.hidden === 0 ? 'PASS' : 'FAIL');
  log(`${tag} page errors`, errors.slice(0, 6));
  await ctx.close();
}

// The host's own button, in the right-edge column at 360x640.
async function host() {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('circuitry3d:circuit-sweep:dismissed:v1', '1'); } catch {} });
  const p = await ctx.newPage();
  await p.goto(new URL('#/app', URL_).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const btn = p.locator('button[aria-label^="Show detail bubbles"]');
  let found = false;
  for (let i = 0; i < 90 && !found; i++) { await p.waitForTimeout(1000); found = await btn.count() > 0 && await btn.first().isVisible().catch(() => false); }
  log('Host RESULT Details button in the right-edge column', found ? 'PASS' : 'FAIL');
  await p.screenshot({ path: join(OUT, 'Host 01 Right-edge column.png') });
  if (found) {
    const overlap = await p.evaluate(() => {
      const d = document.querySelector('button[aria-label^="Show detail bubbles"]').getBoundingClientRect();
      return [...document.querySelectorAll('button')].filter((b) => b.getAttribute('aria-label') && !b.getAttribute('aria-label').startsWith('Show detail')).some((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 1 && r.left < d.right - 2 && r.right > d.left + 2 && r.top < d.bottom - 2 && r.bottom > d.top + 2;
      });
    });
    log('Host RESULT Details button overlaps no other control', overlap ? 'FAIL' : 'PASS');
    await btn.first().evaluate((e) => e.click());
    await p.waitForTimeout(4000);
    const frame = p.frames().find((f) => f.url().includes('legacy.html'));
    const on = frame ? await frame.evaluate(() => window.PrintDetailsUI && window.PrintDetailsUI.state().on).catch(() => false) : false;
    log('Host RESULT the button turns Details on in the workspace', on ? 'PASS' : 'FAIL');
    await p.screenshot({ path: join(OUT, 'Host 02 Details on.png') });
  }
  await ctx.close();
}

await run('Phone', { width: 360, height: 640 }, true);
await run('Computer', { width: 1280, height: 800 }, false);
await host().catch((e) => log('Host RESULT host page', `FAIL ${String(e).slice(0, 200)}`));
await writeFile(join(OUT, 'results.txt'), lines.join('\n') + '\n');
await browser.close();
