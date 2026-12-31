#!/usr/bin/env node
/**
 * Opens the app in Microsoft Edge on a Windows runner, drawing through Direct3D
 * (ANGLE's D3D11 path, the one Edge uses on a Windows laptop), and records what
 * a Store user sees: the first open, the workspace, and the Arena bench.
 *
 *   node scripts/windows-probe.mjs --url http://127.0.0.1:4173/ --out probe
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--url', 'http://127.0.0.1:4173/');
const OUT = flag('--out', 'probe');
const ANGLE = flag('--angle', 'd3d11-warp');
mkdirSync(OUT, { recursive: true });
const log = [];
const note = (m) => { log.push(m); console.log(m); };

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-gl=angle', `--use-angle=${ANGLE}`, '--ignore-gpu-blocklist', '--enable-gpu'],
});
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
await ctx.addInitScript(() => {
  try { localStorage.setItem('circuitry3d:circuit-sweep:dismissed:v1', '1'); } catch {}
  // Time every shader program as it links: on Direct3D the browser turns each
  // one into HLSL and compiles it, and that wait blocks the page.
  const wrap = (proto) => {
    if (!proto || proto.__timed) return;
    proto.__timed = true;
    const link = proto.linkProgram, get = proto.getProgramParameter, src = proto.shaderSource, attach = proto.attachShader;
    const srcs = new WeakMap(), progs = new WeakMap();
    proto.shaderSource = function (sh, text) { srcs.set(sh, text); return src.call(this, sh, text); };
    proto.attachShader = function (p, sh) { const l = progs.get(p) || []; l.push(srcs.get(sh) || ''); progs.set(p, l); return attach.call(this, p, sh); };
    proto.linkProgram = function (p) { p.__linkAt = performance.now(); return link.call(this, p); };
    proto.getProgramParameter = function (p, name) {
      const t = performance.now();
      const r = get.call(this, p, name);
      const ms = performance.now() - t;
      if (p && !p.__reported && name === this.LINK_STATUS) {
        p.__reported = true;
        const fs = (progs.get(p) || [])[1] || '';
        const tag = (fs.match(/#define SHADER_NAME ([^\n]+)/) || [])[1] || '';
        const mark = /uDmgSpread/.test(fs) ? ' [damage shader]' : '';
        const info = r ? '' : ' LINK FAILED: ' + String(this.getProgramInfoLog(p)).slice(0, 300);
        console.log(`[probe] program ${tag}${mark} waited ${ms.toFixed(0)} ms, ${fs.length} chars, link ${r}${info} in ${location.pathname}`);
      }
      return r;
    };
  };
  try { wrap(WebGLRenderingContext.prototype); wrap(WebGL2RenderingContext.prototype); } catch (e) {}
});
const page = await ctx.newPage();
page.setDefaultTimeout(240000);
const t0 = Date.now();
page.on('console', (m) => { if (m.type() === 'error' || /\[probe\]|shader|webgl|THREE|WebGL/i.test(m.text())) note(`${Date.now() - t0}ms ${m.type()}: ${m.text().slice(0, 600)}`); });
page.on('pageerror', (e) => note(`${Date.now() - t0}ms pageerror: ${String(e).slice(0, 400)}`));

const gpu = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  if (!gl) return 'no webgl';
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
}).catch((e) => String(e));
note(`renderer: ${gpu}`);

await page.goto(BASE, { waitUntil: 'commit', timeout: 180000 });
for (const at of [500, 1500, 3000, 6000, 10000]) {
  const wait = at - (Date.now() - t0);
  if (wait > 0) await page.waitForTimeout(wait);
  await page.screenshot({ path: join(OUT, `edge-first-open-${String(at).padStart(5, '0')}ms.png`) }).catch(() => {});
}

await page.goto(new URL('#/app', BASE).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForTimeout(15000);
await page.screenshot({ path: join(OUT, 'edge-workspace-1366x768.png'), timeout: 240000 }).catch((e) => note('workspace shot: ' + e));
note(`${Date.now() - t0}ms workspace shot taken`);

const arenaBtn = page.getByRole('button', { name: 'Open the Arena' });
if (await arenaBtn.count()) {
  await arenaBtn.first().click({ timeout: 240000 }).catch((e) => note(`arena click: ${e}`));
  await page.waitForTimeout(12000);
  await page.screenshot({ path: join(OUT, 'edge-arena-bench.png'), timeout: 240000 }).catch((e) => note('arena shot: ' + e));
  note(`${Date.now() - t0}ms arena shot taken`);
  const stats = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('canvas').forEach((c) => out.push(`${c.className || c.id || 'canvas'} ${c.width}x${c.height}`));
    return out;
  });
  note(`canvases: ${stats.join(', ')}`);
  await page.waitForTimeout(8000);
  await page.waitForTimeout(30000);
  await page.screenshot({ path: join(OUT, 'edge-arena-bench-later.png'), timeout: 240000 }).catch((e) => note('arena later: ' + e));
  note(`${Date.now() - t0}ms arena later shot taken`);
} else {
  note('no Arena button found');
}
writeFileSync(join(OUT, 'log.txt'), log.join('\n'));
await browser.close();
