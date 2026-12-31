#!/usr/bin/env node
// Temporary (not for main): a tour of every screen at one window size, with a
// picture of each and a check of every button: cut off, covered, too small,
// or sitting over the middle of the model.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--url', 'http://127.0.0.1:4173/');
const SIZE = flag('--size', '1366x768');
const PHONE = args.includes('--phone');
const OUT = flag('--out', 'shots');
const ONLY = args.includes('--before');
const [W, H] = SIZE.split('x').map(Number);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const UA = PHONE
  ? 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
  : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
const ctx = await browser.newContext({ viewport: { width: W, height: H }, userAgent: UA, isMobile: PHONE, hasTouch: PHONE, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('circuitry3d:circuit-sweep:dismissed:v1', '1'); } catch {} });
const page = await ctx.newPage();
const report = { size: SIZE, phone: PHONE, screens: [] };
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

// The check runs in the page (and in each same-origin frame for landing).
const audit = (mid) => page.evaluate((mid) => {
  const vw = innerWidth, vh = innerHeight;
  const out = { offscreen: [], covered: [], small: [], middle: [] };
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.className || e.tagName).toString().replace(/\s+/g, ' ').trim().slice(0, 50);
  const shown = (e) => {
    const s = getComputedStyle(e);
    if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.05) return false;
    let p = e; while (p) { const ps = getComputedStyle(p); if (+ps.opacity < 0.05 || ps.visibility === 'hidden') return false; p = p.parentElement; }
    const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2;
  };
  const scroller = (e) => { let p = e.parentElement; while (p && p !== document.body) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowX + s.overflowY) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) return p; p = p.parentElement; } return null; };
  const els = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=slider]')].filter(shown);
  for (const e of els) {
    const r = e.getBoundingClientRect();
    const sc = scroller(e);
    const entirelyOut = r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh;
    const partOut = !entirelyOut && (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1);
    if ((partOut || entirelyOut) && !sc) out.offscreen.push({ n: name(e), r: [r.left, r.top, r.right, r.bottom].map(Math.round), whole: entirelyOut });
    const cx = Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
    if (!entirelyOut) {
      const hit = document.elementFromPoint(cx, cy);
      if (hit && hit !== e && !e.contains(hit) && !hit.contains(e)) out.covered.push({ n: name(e), by: name(hit) + ' <' + hit.tagName.toLowerCase() + '.' + String(hit.className).split(' ')[0] + '>', at: [Math.round(cx), Math.round(cy)] });
    }
    if (Math.min(r.width, r.height) < 32 && !entirelyOut) out.small.push({ n: name(e), wh: [Math.round(r.width), Math.round(r.height)] });
  }
  if (mid) {
    // What sits over the middle of the model: a 5x5 grid over the central 30%.
    const seen = new Set();
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const x = vw * (0.35 + 0.075 * i), y = vh * (0.35 + 0.075 * j);
      const hit = document.elementFromPoint(x, y); if (!hit) continue;
      if (/^(CANVAS|IFRAME|HTML|BODY|MAIN)$/.test(hit.tagName)) continue;
      const s = getComputedStyle(hit);
      const k = hit.tagName.toLowerCase() + '.' + String(hit.className).split(' ')[0];
      if (s.backgroundColor === 'rgba(0, 0, 0, 0)' && !hit.textContent.trim()) continue;
      if (!seen.has(k)) { seen.add(k); out.middle.push(k + ' "' + name(hit) + '"'); }
    }
  }
  out.scroll = { w: document.documentElement.scrollWidth > vw + 1, h: document.documentElement.scrollHeight > vh + 1 };
  return out;
}, mid);

let n = 0;
async function shot(id, { mid = false, wait = 2500 } = {}) {
  await page.waitForTimeout(wait);
  const file = `${String(++n).padStart(2, '0')}-${id}.png`;
  await page.screenshot({ path: join(OUT, file), timeout: 120000 }).catch((e) => errors.push(id + ' shot: ' + e));
  let a = null; try { a = await audit(mid); } catch (e) { a = { error: String(e).slice(0, 200) }; }
  report.screens.push({ id, file, url: page.url(), ...a });
}
const click = async (loc, what) => {
  try { await loc.first().click({ timeout: 8000 }); return true; } catch (e) {
    let why = String(e).split('\n')[0];
    try {
      why += ' | ' + await loc.first().evaluate((el) => {
        const r = el.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return JSON.stringify({ r: [r.left, r.top, r.width, r.height].map(Math.round), hit: h ? h.tagName + '.' + String(h.className).slice(0, 60) + ' "' + (h.textContent || '').trim().slice(0, 40) + '"' : null, anim: getComputedStyle(el).animationName });
      }, null, { timeout: 3000 });
    } catch (e2) { why += ' | not found'; }
    errors.push(what + ': ' + why); return false;
  }
};
const fresh = async (hash, wait) => { await page.goto('about:blank'); await page.goto(new URL(hash, BASE).href, { waitUntil: 'domcontentloaded', timeout: 180000 }); await page.waitForTimeout(wait); };
const legacy = () => page.frames().find((f) => /legacy\.html/.test(f.url()));

if (ONLY) {
  await page.goto(new URL('#/app', BASE).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await shot('build', { mid: true, wait: 15000 });
  if (await click(page.getByRole('button', { name: 'Arcade mode' }), 'Arcade')) await shot('mode-arcade', { wait: 4500 });
  report.errors = errors; writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1)); await browser.close(); process.exit(0);
}
// 1. Start screen
await page.goto(new URL('#/', BASE).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
await shot('start', { wait: 9000 });
// 2. Build
await page.goto(new URL('#/app', BASE).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
await shot('build', { mid: true, wait: 15000 });
if (await click(page.locator('.builder-menu-toggle-left'), 'library')) { await shot('build-library-open', { mid: true }); await click(page.locator('.builder-menu-toggle-left'), 'library close'); }
if (await click(page.getByRole('button', { name: 'Toggle quick actions and tools' }), 'quick tools')) { await shot('build-quick-tools', { mid: true }); await click(page.getByRole('button', { name: 'Toggle quick actions and tools' }), 'quick tools close'); }
// Dancers
const f = legacy();
if (f) { await f.evaluate(() => window.__ct3dShowNow && window.__ct3dShowNow()).catch((e) => errors.push('dancers: ' + e)); await shot('build-dancers', { mid: true, wait: 6000 }); }
// 3. Each mode in the top bar
for (const label of ['Practice', 'Troubleshoot', 'Learn', 'Help', 'Wire Guide', 'Textbook', 'Pricing', 'Arcade', 'Classroom', 'Community', 'Gallery', 'Account', 'Settings']) {
  await fresh('#/app', 9000);
  const btn = label === 'Settings' ? page.getByRole('button', { name: 'Settings', exact: true }) : page.getByRole('button', { name: `${label} mode` });
  if (await click(btn, label)) await shot('mode-' + label.toLowerCase().replace(/\s+/g, '-'), { wait: 4500, mid: ['Practice', 'Troubleshoot', 'Learn'].includes(label) });
}
for (const r of ['upgrade', 'pricing', 'settings']) { await fresh('#/' + r, 2000); await shot('route-' + r, { wait: 4000 }); }
// The numbers behind the readout
await fresh('#/app', 12000);
if (await click(page.locator('.ticker-wire-metric--watts'), 'readout')) await shot('build-numbers', { mid: true, wait: 3000 });
// The background drift, three moments apart
await page.evaluate(() => { const k = 'circuitry:app-settings'; const v = JSON.parse(localStorage.getItem(k) || '{}'); v.workspace = { ...(v.workspace || {}), bgDrift: true }; localStorage.setItem(k, JSON.stringify(v)); });
await fresh('#/app', 12000);
await shot('build-drift-a', { wait: 1000 }); await shot('build-drift-b', { wait: 12000 }); await shot('build-drift-c', { wait: 12000 });
await page.evaluate(() => { const k = 'circuitry:app-settings'; const v = JSON.parse(localStorage.getItem(k) || '{}'); v.workspace = { ...(v.workspace || {}), bgDrift: false }; localStorage.setItem(k, JSON.stringify(v)); });
// 4. The Arena and each of its modes and sheets
await fresh('#/app', 12000);
if (await click(page.getByRole('button', { name: 'Open the Arena' }), 'arena')) {
  await shot('arena-solo', { mid: true, wait: 10000 });
  for (const s of ['Parts', 'Conditions', 'Results']) {
    const b = page.locator('.arena-quickbar__btn', { has: page.locator('.arena-quickbar__label', { hasText: new RegExp('^' + s + '$') }) });
    if (await click(b, 'sheet ' + s)) { await shot('arena-solo-' + s.toLowerCase(), { mid: true }); await click(b, 'close ' + s); }
  }
  const run = page.locator('button', { has: page.locator('.arena-quickbar__label', { hasText: /^Run$/ }) });
  if (await click(run, 'run')) { await shot('arena-solo-running', { mid: true, wait: 4000 }); await shot('arena-solo-fail-moment', { mid: true, wait: 9000 }); await shot('arena-solo-after', { mid: true, wait: 12000 }); }
  for (const m of ['Battle', 'Part vs part']) {
    if (await click(page.locator('button', { hasText: new RegExp('^\\s*' + m) }), 'mode ' + m)) {
      const id = 'arena-' + m.toLowerCase().replace(/\s+/g, '-');
      await shot(id, { mid: true, wait: 7000 });
      const b = page.locator('.arena-quickbar__btn', { has: page.locator('.arena-quickbar__label', { hasText: /^Parts$/ }) });
      if (await click(b, id + ' parts')) { await shot(id + '-parts', { mid: true }); await click(b, 'close'); }
    }
  }
}
report.errors = errors;
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
