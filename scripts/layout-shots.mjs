#!/usr/bin/env node
// Temporary: Arena header and Part vs part at desktop sizes, and the lamp up close.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--url', 'http://127.0.0.1:4173/');
const OUT = flag('--out', 'shots');
mkdirSync(OUT, { recursive: true });
const report = {};
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
const rects = (page) => page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.left), Math.round(b.right)]; };
  return { nav: r('.workspace-mode-bar'), quickbar: r('.arena-quickbar'), bar: r('.arena-quickbar__bar'), inline: document.querySelector('.arena-quickbar')?.style.insetBlockStart };
});
for (const [w, h] of [[1920, 1080], [1920, 992], [1536, 864], [1366, 768], [1280, 720]]) {
  const id = `${w}x${h}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, userAgent: UA });
  await ctx.addInitScript(() => { try { localStorage.setItem('circuitry3d:circuit-sweep:dismissed:v1', '1'); } catch {} });
  const page = await ctx.newPage();
  const log = [];
  page.on('console', (m) => { if (/Arena|shader|error/i.test(m.text())) log.push(m.text().slice(0, 200)); });
  await page.goto(new URL('#/app', BASE).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForTimeout(14000);
  if (w === 1366) {
    // The lamp up close, in Build.
    const frame = page.frames().find((f) => /legacy\.html/.test(f.url()));
    if (frame) {
      await frame.evaluate(() => {
        const lamp = (window.components || components).find((c) => c.type === 'lamp');
        if (!lamp) return;
        cameraTarget.copy(lamp.mesh.position);
        cameraDistance = 4.5;
        updateCameraPosition();
      }).catch((e) => log.push('lamp: ' + e));
      await page.waitForTimeout(2500);
      await page.screenshot({ path: join(OUT, `build-lamp-close.png`) });
    }
  }
  await page.getByRole('button', { name: 'Open the Arena' }).first().click().catch((e) => log.push('arena: ' + e));
  await page.waitForTimeout(10000);
  report[id] = { solo: await rects(page) };
  await page.screenshot({ path: join(OUT, `arena-${id}.png`) });
  const pvp = page.getByRole('button', { name: /^Part vs part$/ });
  if (await pvp.count()) {
    await pvp.first().click().catch((e) => log.push('pvp: ' + e));
    await page.waitForTimeout(8000);
    await page.screenshot({ path: join(OUT, `arena-part-vs-part-${id}.png`) });
    report[id].pvp = await rects(page);
  } else log.push('no Part vs part button');
  report[id].log = log.slice(0, 12);
  await ctx.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
