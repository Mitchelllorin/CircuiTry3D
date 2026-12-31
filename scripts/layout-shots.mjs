#!/usr/bin/env node
/**
 * Pictures of the app at laptop, desktop and phone window sizes, from the real
 * build, on a GitHub runner. Also films the first open (cold, slow laptop) so a
 * blank start can be seen and timed.
 *
 *   node scripts/layout-shots.mjs --url http://127.0.0.1:4173/ --out shots
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--url', 'http://127.0.0.1:4173/');
const OUT = flag('--out', 'shots');
mkdirSync(OUT, { recursive: true });
const report = { sizes: {}, firstOpen: {} };

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const EDGE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';

// ── First open, cold, on a slow laptop ────────────────────────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, userAgent: EDGE_UA });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: 1.5 * 1024 * 1024 / 8 * 8, uploadThroughput: 512 * 1024 });
  const t0 = Date.now();
  const marks = [];
  page.on('console', (m) => marks.push(`${Date.now() - t0}ms ${m.type()}: ${m.text().slice(0, 160)}`));
  page.on('pageerror', (e) => marks.push(`${Date.now() - t0}ms pageerror: ${String(e).slice(0, 200)}`));
  await page.goto(BASE, { waitUntil: 'commit', timeout: 180000 });
  for (const at of [500, 1000, 2000, 3000, 5000, 8000, 12000, 20000]) {
    const wait = at - (Date.now() - t0);
    if (wait > 0) await page.waitForTimeout(wait);
    await page.screenshot({ path: join(OUT, `first-open-${String(at).padStart(5, '0')}ms.png`) }).catch(() => {});
    const state = await page.evaluate(() => ({
      loader: !!document.getElementById('initial-loader'),
      status: document.getElementById('loader-status')?.textContent || '',
      root: document.getElementById('root')?.childElementCount || 0,
      iframe: (() => { const f = document.querySelector('iframe'); try { return f ? (f.contentDocument?.readyState || 'x') : 'none'; } catch { return 'cross'; } })(),
    })).catch((e) => ({ error: String(e) }));
    marks.push(`${at}ms state ${JSON.stringify(state)}`);
  }
  report.firstOpen = marks;
  await ctx.close();
}

// ── The workspace at each window size ──────────────────────────────────────
const SIZES = [
  { id: 'laptop-1366x768', w: 1366, h: 768 },
  { id: 'laptop-1536x864', w: 1536, h: 864 },
  { id: 'desktop-1920x1080', w: 1920, h: 1080 },
  { id: 'window-1280x720', w: 1280, h: 720 },
  { id: 'window-1024x640', w: 1024, h: 640 },
  { id: 'phone-360x640', w: 360, h: 640, phone: true },
];
const RAIL_SELECTORS = [
  '.unified-action-bar', '.unified-action-bar > *', '.circuit-zoom-controls', '.circuit-zoom-controls > *',
  '.builder-menu-stage-left', '.builder-menu-toggle-left', '.builder-menu-stage-right', '.builder-menu-toggle-right',
  '.workspace-mode-bar--global', '.arena-rail', '[class*="rail"]',
];
for (const s of SIZES) {
  const ctx = await browser.newContext(s.phone
    ? { viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' }
    : { viewport: { width: s.w, height: s.h }, userAgent: EDGE_UA });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('circuitry3d:circuit-sweep:dismissed:v1', '1'); } catch {}
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (/Arena|shader/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(new URL('#/app', BASE).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForTimeout(15000);
  await page.screenshot({ path: join(OUT, `${s.id}.png`) });
  const boxes = await page.evaluate((sels) => {
    const out = [];
    const docs = [document];
    document.querySelectorAll('iframe').forEach((f) => { try { if (f.contentDocument) docs.push(f.contentDocument); } catch {} });
    docs.forEach((d, di) => sels.forEach((sel) => d.querySelectorAll(sel).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      out.push({ doc: di, sel, cls: String(el.className).slice(0, 80), label: el.getAttribute('aria-label') || el.textContent.trim().slice(0, 24),
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) });
    })));
    return out;
  }, RAIL_SELECTORS);
  report.sizes[s.id] = { boxes, errors };
  if (s.id === 'laptop-1366x768') {
    const arena = page.getByRole('button', { name: 'Open the Arena' });
    if (await arena.count()) {
      await arena.first().click().catch(() => {});
      await page.waitForTimeout(12000);
      await page.screenshot({ path: join(OUT, 'arena-1366x768.png') });
      const battle = page.getByRole('button', { name: /^Battle$/ });
      if (await battle.count()) { await battle.first().click().catch(() => {}); await page.waitForTimeout(8000); }
      await page.screenshot({ path: join(OUT, 'arena-battle-1366x768.png') });
      report.arenaLog = errors.slice(0, 10);
    }
  }
  await ctx.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
console.log('done');
