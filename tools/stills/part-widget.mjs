// Before-and-after stills of the component reel at 360x640 (stills branch, not for main).
//   node tools/stills/drag-part.mjs <base url> <out> <before|after>
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [BASE, OUT, KIND] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const log = [];
const note = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); console.log(s); log.push(s); };

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 });
await ctx.addInitScript((k) => { try { localStorage.setItem(k, '1'); } catch {} }, 'circuitry3d:circuit-sweep:dismissed:v1');
const page = await ctx.newPage();
page.on('pageerror', (e) => note('pageerror', String(e).slice(0, 200)));
await page.goto(`${BASE}#/app`, { waitUntil: 'domcontentloaded', timeout: 240000 });
await page.waitForFunction(() => { const b = document.querySelector('[data-tutorial-id="tutorial-enable-wire"]'); return b && !b.disabled; }, null, { timeout: 120000 }).catch(() => note('builder ready wait timed out'));
await page.waitForTimeout(5000);
const ws = () => page.frames().find((f) => /legacy\.html/.test(f.url())) || page.mainFrame();
const count = () => ws().evaluate(() => (typeof components !== 'undefined' ? components.length : -1)).catch(() => -1);
let n = 0;
const snap = async (name) => { const f = `${KIND}-${String(++n).padStart(2, '0')}-${name}.png`; await page.screenshot({ path: join(OUT, f) }); note('snap', f); };

await snap('board');
await page.evaluate(() => document.querySelector('.builder-menu-toggle-left')?.click());
await page.waitForTimeout(2500);
await snap('library-open');

const card = page.locator('.film-card--center').first();
const bb = await card.boundingBox();
note('centre card', bb, await card.getAttribute('aria-label'));
const before = await count();
if (KIND === 'after' && bb) {
  const sx = bb.x + bb.width / 2, sy = bb.y + bb.height / 2;
  const tx = 260, ty = 330;
  await page.mouse.move(sx, sy); await page.mouse.down();
  for (let i = 1; i <= 4; i++) { await page.mouse.move(sx + 10 * i, sy); await page.waitForTimeout(60); }
  for (let i = 1; i <= 16; i++) { await page.mouse.move(sx + 40 + (tx - sx - 40) * i / 16, sy + (ty - sy) * i / 16); await page.waitForTimeout(80); }
  await page.waitForTimeout(800);
  await snap('dragging');
  await page.mouse.up(); await page.waitForTimeout(2500);
  note('parts', before, '->', await count());
  note('held after drop', await ws().evaluate(() => (typeof isPlacing !== 'undefined' ? isPlacing : 'n/a')).catch(() => 'err'));
  await snap('dropped');
  // Pick the part: tap it where it landed, then turn it from the widget bar.
  await page.mouse.click(260, 330); await page.waitForTimeout(1500);
  await snap('picked-widget');
  const rot = () => ws().evaluate(() => (typeof selectedComponent !== 'undefined' && selectedComponent ? Math.round((selectedComponent.rotation || 0) * 180 / Math.PI) : 'none')).catch(() => 'err');
  note('picked rotation', await rot());
  const w = ws().locator('#part-widget button[aria-label="Turn 90 degrees right"]');
  note('widget buttons', await ws().locator('#part-widget button').count());
  if (await w.count()) { await w.click(); await page.waitForTimeout(1500); }
  note('after turn', await rot());
  await snap('turned');
} else if (bb) {
  await card.click(); await page.waitForTimeout(2500);
  note('parts', before, '->', await count());
  await snap('tapped-held');
}
writeFileSync(join(OUT, `${KIND}-log.txt`), log.join('\n'));
await browser.close();
